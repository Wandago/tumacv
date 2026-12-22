// Suggested additions to a generated CV: things the job asks for that the
// person's profile doesn't mention but plausibly could, drafted ready to use.
// The AI never puts these in the CV itself. Each one waits until the person
// says it's true (editing it first if needed), and only then goes in.
//
// Pure functions, shared by the API routes and the result screen.
//   { id, type: "bullet" | "skill", text, question, covers, role, replaces }
//   role      index into cv.experience the bullet belongs under
//   replaces  for a bullet: the existing bullet it's a stronger version of

export const MAX_SUGGESTION_LENGTH = 400;
const MAX_SUGGESTIONS = 10;

const str = (v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
const same = (a, b) => str(a).toLowerCase() === str(b).toLowerCase();

// Figures only the person knows are left as [blanks] to fill in.
export const hasBlanks = (text) => /\[[^\]]*\]/.test(text || "");

// Cleans the model's list against the CV it came with, dropping anything that
// has nowhere to go (unknown role) or is already there.
export function normalizeSuggestions(raw, cv) {
  if (!Array.isArray(raw) || !cv) return [];
  const seen = new Set();
  const out = [];
  for (const s of raw) {
    if (!s || typeof s !== "object") continue;
    const text = str(s.text).replace(/^[-•*]\s*/, "").slice(0, MAX_SUGGESTION_LENGTH);
    const key = text.toLowerCase();
    if (!text || seen.has(key)) continue;
    const base = { text, question: str(s.question).slice(0, 200), covers: str(s.covers).slice(0, 80) };

    if (s.type === "skill") {
      if (cv.skills.some((k) => same(k, text))) continue;
      out.push({ ...base, type: "skill" });
    } else if (s.type === "bullet") {
      const role = typeof s.role === "string" && s.role.trim() ? Number(s.role) : s.role;
      const job = Number.isInteger(role) ? cv.experience[role] : null;
      if (!job || job.bullets.some((b) => same(b, text))) continue;
      const replaces = job.bullets.find((b) => same(b, s.replaces)) || "";
      out.push({ ...base, type: "bullet", role, replaces });
    } else continue;

    seen.add(key);
    if (out.length === MAX_SUGGESTIONS) break;
  }
  return out.map((s, i) => ({ id: `s${i + 1}`, ...s }));
}

// Settles one suggestion on a stored result. `text` set: the person confirmed
// it, so it goes into the CV as they worded it. `text` null: dismissed.
// Returns { result } or { error }.
export function settleSuggestion(result, id, text) {
  const s = (result?.suggestions || []).find((x) => x.id === id);
  if (!s) return { error: "That suggestion is no longer available." };
  const suggestions = result.suggestions.filter((x) => x.id !== id);
  if (text === null) return { result: { ...result, suggestions } };

  const clean = str(text).slice(0, MAX_SUGGESTION_LENGTH);
  if (!clean) return { error: "Write something first, or skip it." };
  if (hasBlanks(clean)) return { error: "Fill in the [blanks] with your real figures first." };

  const cv = { ...result.cv };
  if (s.type === "skill") {
    if (!(cv.skills || []).some((k) => same(k, clean))) cv.skills = [...(cv.skills || []), clean];
  } else {
    if (!cv.experience?.[s.role]) return { error: "That job is no longer on this CV." };
    cv.experience = cv.experience.map((e, i) => {
      if (i !== s.role) return e;
      const at = s.replaces ? e.bullets.findIndex((b) => same(b, s.replaces)) : -1;
      return { ...e, bullets: at === -1 ? [...e.bullets, clean] : e.bullets.map((b, j) => (j === at ? clean : b)) };
    });
  }

  // Two drafts can improve the same bullet: point the other one at the new
  // wording, so accepting it later replaces that instead of adding a repeat.
  const rest = s.replaces ? suggestions.map((x) => (x.role === s.role && same(x.replaces, s.replaces) ? { ...x, replaces: clean } : x)) : suggestions;

  // A gap the person has now filled counts towards the match.
  const fit = result.fit || { matched: [], missing: [] };
  const gap = (fit.missing || []).find((m) => same(m, s.covers));
  const nextFit = gap ? { matched: [...(fit.matched || []), gap], missing: fit.missing.filter((m) => m !== gap) } : fit;

  return { result: { ...result, cv, fit: nextFit, suggestions: rest } };
}
