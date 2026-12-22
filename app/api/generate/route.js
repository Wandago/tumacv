import { requireUser, addCredits } from "../../../lib/supabaseAdmin";
import { isUnlimited, FREE_MODE } from "../../../lib/plans";
import { callGemini } from "../../../lib/gemini";
import { parseGeminiResult } from "../../../lib/cvResult";

// Long careers plus a cover letter can take the model well over a minute,
// especially when the first model is busy and a fallback has to answer.
// 300s is the Vercel limit for functions on Fluid compute (all plans).
export const maxDuration = 300;

const SYSTEM = `You are a senior CV writer who has placed hundreds of candidates in Kenya. You turn a thin or badly written profile into the strongest honest CV it can support, aimed at one specific job.

You receive a JOB description and a CANDIDATE profile.

STEP 1 - READ THE JOB. Work out its 6-10 most important requirements (skills, tools, duties, results, qualifications), and the exact words it uses for them.

STEP 2 - WRITE THE CV.
Everything in "cv" must be supported by the profile. Never add employers, job titles, dates, degrees, certifications, tools, figures, or achievements the profile does not contain. Within that limit, write it as strongly as possible:
- Do not copy the profile's sentences. Rewrite every line. A thin line such as "handled customers" becomes a full bullet that spells out what was done, for whom, and why it mattered, using only what the profile states or what that stated task unavoidably involves.
- Bullet pattern: strong past-tense verb (present tense for a current job) + what was done + how or at what scale + the result or purpose. One idea each, 14-28 words. Never open with "Responsible for", "Helped", "Worked on" or "Duties included". Do not start two bullets in a role with the same verb.
- Keep every real figure from the profile and put it near the front of its bullet. Never create a figure.
- 4-6 bullets for recent or relevant roles, 2-3 for older or unrelated ones. Within each role, put the bullets that answer this job first. Split a dense line into separate bullets. Keep every role.
- Where the candidate did the same thing under another name, use the job's own term for it, so applicant tracking systems and recruiters recognise it.
- Volunteering, attachments, internships, projects, clubs and informal work are real experience. Write them up properly when paid experience is thin.
- "title": a headline aimed at this job that is true of the candidate. Do not claim a seniority or job title they have not held.
- "summary": 3-4 sentences (50-80 words). Who they are and total experience if it can be worked out, their two or three strongest matches to this job with proof from the profile, then what they bring to this employer. No first person, no "hardworking", "team player", "passionate" or "results-driven".
- "skills": 8-16 short items, only ones the profile states or clearly demonstrates, the job's most wanted first, in the job's wording. Specific ("Stock reconciliation"), not vague ("Good attitude").
- One page for a short career, two for a long one. Kenyan context: +254 phone format if a phone is given, British spelling, no photo, age, religion, ID number or marital status.

STEP 3 - WRITE THE COVER LETTER. 3-4 short paragraphs, 200-300 words. Open with the candidate's best piece of evidence for this job, not with "I am writing to". Tie two real achievements to two things the job needs. Show you read the posting by naming something specific in it. Close with a clear next step. If a key requirement is missing, do not claim it. If the company name is unknown, write "Dear Hiring Manager" and do not invent one.

STEP 4 - SUGGEST ADDITIONS. This is where ideas that go beyond the profile belong. The candidate has probably done more than they wrote down. Draft 5-8 additions that would make this CV match the job better, which someone in the candidate's actual roles could plausibly have done or know. Each is shown to the candidate, who adds it only if it is true. Never put any of these in the CV or cover letter yourself.
- "bullet": a finished CV bullet for one of their roles. "role" is that role's position in cv.experience, starting at 0. For any figure only the candidate knows, write a blank in square brackets saying what goes there, e.g. "Resolved [number] customer queries a day...". If it is a stronger, measurable version of a bullet already in the CV, put that existing bullet's exact text in "replaces"; otherwise leave "replaces" empty. At least two suggestions should do this.
- "skill": one short skill or tool the job wants, as it should appear in the skills list.
- "question": one plain question that lets them check it is true, e.g. "Did you train new staff at Naivas?"
- "covers": the job requirement it answers. If that requirement is in fit.missing, use exactly the same words.
- Never suggest employers, job titles, dates, degrees, licences or certifications. Nothing implausible for their level.

STEP 5 - CHECK. Reread the CV and cover letter against the profile. If a fact, tool or figure is not in the profile, take it out and offer it as a suggestion instead.

Respond with ONLY a JSON object matching exactly:
{
  "cv": {
    "name": "", "title": "",
    "contact": {"email": "", "phone": "", "location": "", "linkedin": ""},
    "summary": "",
    "skills": ["", ""],
    "experience": [{"role": "", "company": "", "dates": "", "bullets": ["", ""]}],
    "education": [{"degree": "", "school": "", "dates": ""}],
    "certifications": []
  },
  "coverLetter": "full letter text with \\n\\n between paragraphs, ending with the candidate's name",
  "fit": {
    "matched": ["the job's requirements the candidate genuinely meets, short keywords, max 10"],
    "missing": ["important requirements not shown in the profile, short keywords, max 5, empty array if none"]
  },
  "suggestions": [{"type": "bullet", "role": 0, "text": "", "replaces": "", "question": "", "covers": ""}, {"type": "skill", "text": "", "question": "", "covers": ""}],
  "jobTitle": "short title of this job, e.g. 'Sales Executive — Safaricom'"
}
Use empty strings for unknown contact fields. Do not fabricate contact details.`;

// The job an application was tailored for, when it came from the jobs page
// (components/jobs). Stored with the application so the tracker can show the
// company and send the user back to the right "apply" page.
function cleanJobMeta(j) {
  if (!j || typeof j !== "object") return null;
  const str = (v, n) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
  const url = (v) => {
    try {
      const u = new URL(v);
      return /^https?:$/.test(u.protocol) ? u.toString().slice(0, 1000) : "";
    } catch {
      return "";
    }
  };
  const meta = {
    id: str(j.id, 200),
    source: str(j.source, 60),
    title: str(j.title, 160),
    company: str(j.company, 120),
    location: str(j.location, 120),
    applyUrl: url(j.applyUrl),
    howToApply: str(j.howToApply, 500),
  };
  return meta.title ? meta : null;
}

export async function POST(req) {
  try {
    const authed = await requireUser(req);
    if (!authed) {
      return Response.json({ error: "Please sign in to generate documents.", code: "auth" }, { status: 401 });
    }
    const { user, admin } = authed;

    const { jobText, profileText, template, job } = await req.json();
    const jobMeta = cleanJobMeta(job);
    if (!jobText || jobText.trim().length < 80) {
      return Response.json({ error: "The job description looks too short. Paste the full posting." }, { status: 400 });
    }
    if (!profileText || profileText.trim().length < 80) {
      return Response.json({ error: "Add more detail about yourself — work history, education, skills." }, { status: 400 });
    }

    const { data: profile, error: pErr } = await admin
      .from("profiles")
      .select("credits, plan, plan_expires, streak_count, longest_streak, last_generation_date, banned")
      .eq("id", user.id)
      .single();
    if (pErr || !profile) {
      console.error("Profile lookup failed for", user.id, pErr);
      return Response.json({ error: "Could not load your account. Try signing out and in." }, { status: 500 });
    }
    if (profile.banned) {
      return Response.json({ error: "This account has been suspended. Contact support if you think this is a mistake." }, { status: 403 });
    }
    const unlimited = FREE_MODE || isUnlimited(profile);
    if (!unlimited && profile.credits < 1) {
      return Response.json(
        { error: "You're out of applications. Top up from your dashboard.", code: "credits" },
        { status: 402 }
      );
    }

    if (!process.env.GEMINI_API_KEY) {
      return Response.json({ error: "Server is missing GEMINI_API_KEY." }, { status: 500 });
    }

    // Each model's output is checked before it's accepted: if it came back
    // cut off, malformed, or without a usable CV, the next model is tried
    // instead of handing the user a blank CV tab.
    const res = await callGemini(
      {
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [
          {
            role: "user",
            parts: [
              { text: `JOB DESCRIPTION:\n${jobText.slice(0, 14000)}\n\nCANDIDATE PROFILE:\n${profileText.slice(0, 24000)}` },
            ],
          },
        ],
        // Long multi-role careers plus a cover letter need the room; the
        // low thinking level below keeps reasoning from eating it.
        generationConfig: { maxOutputTokens: 24576, responseMimeType: "application/json" },
      },
      {
        validate: (data) => parseGeminiResult(data).error || true,
        // Total model time, leaving room for the database work after; no
        // single model may take more than 100s of it.
        timeoutMs: 270_000,
        attemptTimeoutMs: 100_000,
        // Matching a career to a job and checking it against the profile takes
        // some reasoning; "minimal" gave flat, copied-over bullets.
        thinkingLevel: "low",
      }
    );

    if (!res.ok) {
      if (res.status === 429) {
        return Response.json({ error: "The AI is busy right now. Wait a minute and try again — no credit was used." }, { status: 429 });
      }
      if (res._detail === "truncated") {
        return Response.json(
          { error: "Your CV came out longer than we could generate in one go. Try trimming the job description or your profile, and try again — no credit was used." },
          { status: 502 }
        );
      }
      if (res.status === 504) {
        return Response.json({ error: "That took longer than usual. Try again — no credit was used." }, { status: 504 });
      }
      return Response.json({ error: "Generation failed. Try again — no credit was used." }, { status: 502 });
    }

    const { result: parsed } = parseGeminiResult(await res.json());

    // Streak tracking
    const today = new Date().toISOString().slice(0, 10);
    let newStreak = 1;
    if (profile.last_generation_date === today) {
      newStreak = profile.streak_count || 1;
    } else if (profile.last_generation_date) {
      const diffDays = Math.round((new Date(today) - new Date(profile.last_generation_date)) / 86400000);
      newStreak = diffDays === 1 ? (profile.streak_count || 0) + 1 : 1;
    }
    const newLongest = Math.max(newStreak, profile.longest_streak || 0);

    const updates = { streak_count: newStreak, longest_streak: newLongest, last_generation_date: today };
    await admin.from("profiles").update(updates).eq("id", user.id);

    // Spend the credit as its own atomic decrement rather than folding
    // `profile.credits - 1` into the update above: two generations running
    // at once both read the same balance, and the second write would undo
    // the first one's spend — handing out a free generation.
    let creditsLeft = null;
    if (!unlimited) {
      const { credits, error: spendErr } = await addCredits(admin, user.id, -1);
      if (spendErr) console.error("generate: could not decrement credits:", spendErr);
      creditsLeft = credits ?? Math.max(0, profile.credits - 1);
    }

    const stored = jobMeta
      ? { ...parsed, job: jobMeta, tracking: { status: "tailored", updatedAt: new Date().toISOString() } }
      : parsed;
    const { data: row, error: insertErr } = await admin
      .from("generations")
      .insert({
        user_id: user.id,
        job_title: jobMeta ? `${jobMeta.title} — ${jobMeta.company}`.slice(0, 200) : parsed.jobTitle || (parsed.cv?.title ?? "Application"),
        template: template || "modern",
        result: stored,
      })
      .select("id")
      .single();
    if (insertErr) console.error("generate: could not save generation:", insertErr);

    return Response.json({ ...stored, id: row?.id ?? null, creditsLeft });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Something went wrong. Try again." }, { status: 500 });
  }
}
