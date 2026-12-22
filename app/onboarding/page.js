"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Layout, LayoutContent } from "@astryxdesign/core/Layout";
import { VStack, HStack, StackItem } from "@astryxdesign/core/Stack";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { Button } from "@astryxdesign/core/Button";
import { Selector } from "@astryxdesign/core/Selector";
import { SelectableCard } from "@astryxdesign/core/SelectableCard";
import { TextInput } from "@astryxdesign/core/TextInput";
import { TextArea } from "@astryxdesign/core/TextArea";
import { FileInput } from "@astryxdesign/core/FileInput";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { Banner } from "@astryxdesign/core/Banner";
import { Icon } from "@astryxdesign/core/Icon";
import { Center } from "@astryxdesign/core/Center";
import { Spinner } from "@astryxdesign/core/Spinner";
import { supabaseBrowser } from "../../lib/supabaseClient";
import { extractPdfText } from "../../lib/pdfText";
import { extractImagesToText } from "../../lib/imageExtract";
import { INDUSTRIES, EXPERIENCE_LEVELS as LEVELS } from "../../lib/gamification";
import { getSavedProfile, setSavedProfile, hasPendingJob } from "../../lib/storage";
import { getStoredReferralCode, clearStoredReferralCode } from "../../lib/referral";
import { normalizeKenyanPhone } from "../../lib/daraja";
import LinkedInGuide from "../../components/LinkedInGuide";
import { looksLikeBareLinkedInUrl } from "../../lib/linkedin";
import Tile from "../../components/brand/Tile";
import Accent from "../../components/brand/Accent";
import StepPills from "../../components/brand/StepPills";
import { CvIllustration, JobSearchIllustration, WaveIllustration } from "../../components/brand/Illustration";
import { ArrowLeftIcon, ArrowRightIcon } from "../../lib/icons";

const REFERRAL_SOURCES = [
  { id: "whatsapp", label: "WhatsApp", emoji: "💬" },
  { id: "friend", label: "Friend / referral", emoji: "🤝" },
  { id: "facebook", label: "Facebook", emoji: "📘" },
  { id: "instagram", label: "Instagram", emoji: "📸" },
  { id: "tiktok", label: "TikTok", emoji: "🎵" },
  { id: "x", label: "X / Twitter", emoji: "𝕏" },
  { id: "google", label: "Google search", emoji: "🔍" },
  { id: "jobsboard", label: "Another jobs site", emoji: "💼" },
  { id: "other", label: "Other", emoji: "✨" },
];

// New accounts answer one thing at a time. Editing later shows everything at
// once, under the same section titles.
const STEPS = [
  {
    id: "work",
    tone: "kijani",
    Illustration: JobSearchIllustration,
    title: <>What do you <Accent>do?</Accent></>,
    sub: "Your field and level shape the tips and jobs we show you.",
    section: "Your work",
  },
  {
    id: "cv",
    tone: "lime",
    Illustration: CvIllustration,
    title: <>Add your CV <Accent>once</Accent></>,
    sub: "Every application is tailored from it. A LinkedIn PDF, a photo of a printed CV, or pasted text all work.",
    section: "Your CV",
  },
  {
    id: "contact",
    tone: "forest",
    Illustration: WaveIllustration,
    title: <>Last thing, then <Accent>you're in</Accent></>,
    sub: "How you found us, and whether you'd like to hear from us.",
    section: "Staying in touch",
  },
];

const wordCount = (s) => (s.trim() ? s.trim().split(/\s+/).length : 0);

export default function Onboarding() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState(0);
  const [isEditing, setIsEditing] = useState(false);
  const [industry, setIndustry] = useState("");
  const [level, setLevel] = useState("");
  const [referral, setReferral] = useState("");
  const [phone, setPhone] = useState("");
  const [sendUpdates, setSendUpdates] = useState(true);
  const [profileText, setProfileText] = useState("");
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfErr, setPdfErr] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoErr, setPhotoErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const sb = supabaseBrowser();
    sb.auth.getUser().then(async ({ data }) => {
      if (!data?.user) { router.replace("/login"); return; }
      const { data: profile } = await sb
        .from("profiles")
        .select("industry, experience_level, profile_text, onboarded, referral_source, phone, marketing_opt_out")
        .eq("id", data.user.id)
        .single();

      setIsEditing(!!profile?.onboarded);
      if (profile?.industry) setIndustry(profile.industry);
      if (profile?.experience_level) setLevel(profile.experience_level);
      if (profile?.referral_source) setReferral(profile.referral_source);
      if (profile?.phone) setPhone(profile.phone);
      setSendUpdates(!profile?.marketing_opt_out);
      if (profile?.profile_text) {
        setProfileText(profile.profile_text);
      } else {
        // Scoped to this account's id — never a different person's leftover draft.
        const draft = getSavedProfile(data.user.id);
        if (draft) setProfileText(draft);
      }
      setReady(true);
    });
  }, [router]);

  async function handlePdf(file) {
    setPdfErr("");
    if (file.type !== "application/pdf") {
      setPdfErr("Please upload a PDF file.");
      return;
    }
    setPdfBusy(true);
    try {
      const text = await extractPdfText(file);
      if (text.length < 80) setPdfErr("Couldn't read much text from that PDF — try the photo option, or paste instead.");
      else setProfileText(text);
    } catch {
      setPdfErr("Couldn't read that PDF. Try re-saving it, or paste your details instead.");
    } finally {
      setPdfBusy(false);
    }
  }

  async function handlePhotos(files) {
    setPhotoErr("");
    if (files.length > 4) {
      setPhotoErr("Please choose up to 4 photos at a time.");
      return;
    }
    setPhotoBusy(true);
    try {
      const { data: sess } = await supabaseBrowser().auth.getSession();
      const text = await extractImagesToText(files, sess?.session?.access_token);
      setProfileText(text);
    } catch (err) {
      setPhotoErr(err.message || "Couldn't read those photos. Try again, or type your details instead.");
    } finally {
      setPhotoBusy(false);
    }
  }

  async function applyReferralIfPending() {
    const code = getStoredReferralCode();
    if (!code) return;
    try {
      const sb = supabaseBrowser();
      const { data: sess } = await sb.auth.getSession();
      const res = await fetch("/api/account/apply-referral", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${sess?.session?.access_token}` },
        body: JSON.stringify({ code }),
      });
      // Anything but a server hiccup is a terminal outcome (applied,
      // self-referral, already used, bad code) — stop retrying either way.
      if (res.status !== 500) clearStoredReferralCode();
    } catch {}
  }

  // Where a finished signup lands: back to the job they came with, if they
  // pasted or picked one before making an account.
  const next = () => (hasPendingJob() ? "/" : "/dashboard");

  // Saves whatever has been filled in. `skipping` finishes setup early, so an
  // unfinished phone number is dropped rather than blocking the way out.
  async function save({ skipping = false } = {}) {
    setErr("");
    setSaved(false);
    const cleanPhone = phone.trim() ? normalizeKenyanPhone(phone) : null;
    if (phone.trim() && !cleanPhone && !skipping) {
      setErr("That doesn't look like a valid Kenyan phone number.");
      return;
    }
    setBusy(true);
    try {
      const sb = supabaseBrowser();
      const { data: userData } = await sb.auth.getUser();
      const { error } = await sb
        .from("profiles")
        .update({
          industry: industry || null,
          experience_level: level || null,
          profile_text: profileText || null,
          onboarded: true,
          phone: cleanPhone,
          marketing_opt_out: !sendUpdates,
          ...(isEditing ? {} : { referral_source: referral || null }),
        })
        .eq("id", userData.user.id);
      if (error) throw error;
      if (profileText) setSavedProfile(userData.user.id, profileText);
      if (isEditing) {
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
      } else {
        await applyReferralIfPending();
        router.push(next());
      }
    } catch (e) {
      setErr("Could not save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function goTo(i) {
    setErr("");
    setStep(i);
    window.scrollTo({ top: 0 });
  }

  if (!ready) {
    return (
      <Center minHeight="60vh">
        <Spinner size="lg" />
      </Center>
    );
  }

  const readingFile = pdfBusy || photoBusy;
  const words = wordCount(profileText);

  const fields = {
    work: (
      <VStack gap={6}>
        <Selector
          label="Industry"
          placeholder="Choose your field"
          hasSearch
          value={industry}
          onChange={setIndustry}
          options={INDUSTRIES.map((i) => ({ value: i, label: i }))}
        />
        <VStack gap={2}>
          <Text weight="medium">Experience</Text>
          <Grid columns={{ minWidth: 200 }} gap={3}>
            {LEVELS.map((l) => (
              <SelectableCard key={l.id} label={l.label} isSelected={level === l.id} onChange={() => setLevel(l.id)} padding={4}>
                <Text weight="medium">{l.label}</Text>
              </SelectableCard>
            ))}
          </Grid>
        </VStack>
      </VStack>
    ),
    cv: (
      <VStack gap={5}>
        <Grid columns={{ minWidth: 240, repeat: "fit" }} gap={4}>
          <FileInput
            label="PDF"
            description="Your CV, or your LinkedIn profile saved as a PDF."
            accept="application/pdf"
            value={null}
            onChange={(f) => f && handlePdf(Array.isArray(f) ? f[0] : f)}
            isLoading={pdfBusy}
            placeholder="Choose a PDF"
            status={pdfErr ? { type: "error", message: pdfErr } : undefined}
          />
          <FileInput
            label="Photos"
            description="Up to 4. Usually easiest on an iPhone."
            accept="image/*"
            isMultiple
            maxFiles={4}
            value={null}
            onChange={(f) => f && handlePhotos(Array.isArray(f) ? f : [f])}
            isLoading={photoBusy}
            placeholder="Choose photos"
            status={photoErr ? { type: "error", message: photoErr } : undefined}
          />
        </Grid>
        <LinkedInGuide />
        <TextArea
          label="Your CV as text"
          description="Check what we read, fix anything that's off, or paste it here yourself."
          rows={10}
          placeholder={"Jane Wanjiku\nNairobi · jane@email.com · +254 7...\n\nSales Assistant, Naivas — 2023 to now\n- Served 100+ customers daily..."}
          value={profileText}
          onChange={setProfileText}
          status={
            looksLikeBareLinkedInUrl(profileText)
              ? { type: "error", message: "That's a LinkedIn link, not your profile content — save it as a PDF (steps above) and upload that." }
              : words >= 20
              ? { type: "success", message: `${words.toLocaleString()} words. Looks good.` }
              : undefined
          }
        />
      </VStack>
    ),
    contact: (
      <VStack gap={6}>
        {!isEditing && (
          <VStack gap={2}>
            <Text weight="medium">How did you hear about TumaCV?</Text>
            <Grid columns={{ minWidth: 160 }} gap={3}>
              {REFERRAL_SOURCES.map((r) => (
                <SelectableCard key={r.id} label={r.label} isSelected={referral === r.id} onChange={() => setReferral(r.id)} padding={4}>
                  <Text weight="medium">{r.emoji} {r.label}</Text>
                </SelectableCard>
              ))}
            </Grid>
          </VStack>
        )}
        <TextInput
          label="Phone number"
          isOptional
          description="Only used for the tips below, if you want them. Never shared."
          placeholder="07XX XXX XXX"
          value={phone}
          onChange={setPhone}
          width={260}
        />
        <CheckboxInput
          label={`Send me occasional tips, credit reminders and new features by email${phone.trim() ? ", WhatsApp or SMS" : ""}`}
          description="You can turn this off here any time."
          value={sendUpdates}
          onChange={setSendUpdates}
        />
      </VStack>
    ),
  };

  const feedback = (
    <>
      {err && <Banner status="error" title={err} />}
      {saved && <Banner status="success" title="Saved" />}
    </>
  );

  if (isEditing) {
    return (
      <Layout
        height="auto"
        contentWidth={960}
        content={
          <LayoutContent padding={6} isScrollable={false}>
            <VStack gap={5}>
              <HStack>
                <Button label="Back to dashboard" variant="ghost" icon={<Icon icon={ArrowLeftIcon} />} onClick={() => router.push("/dashboard")} />
              </HStack>
              <Tile tone="kijani" padding={8}>
                <HStack gap={6} align="center">
                  <StackItem size="fill">
                    <VStack gap={2}>
                      <Heading level={1} type="display-1">Your <Accent>profile</Accent></Heading>
                      <Text type="large" color="secondary" textWrap="pretty">New job, new skills, new CV? Update it here and every application from now on uses it.</Text>
                    </VStack>
                  </StackItem>
                  <CvIllustration size={170} hideOnPhones float />
                </HStack>
              </Tile>
              {[STEPS[1], STEPS[0], STEPS[2]].map((s) => (
                <Card key={s.id} padding={8}>
                  <VStack gap={5}>
                    <Heading level={2} type="display-3">{s.section}</Heading>
                    {fields[s.id]}
                  </VStack>
                </Card>
              ))}
              {feedback}
              <HStack justify="end" gap={2}>
                <Button label="Save changes" variant="primary" size="lg" isLoading={busy} isDisabled={readingFile} onClick={() => save()} />
              </HStack>
            </VStack>
          </LayoutContent>
        }
      />
    );
  }

  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  return (
    <Layout
      height="auto"
      contentWidth={960}
      content={
        <LayoutContent padding={6} isScrollable={false}>
          <VStack gap={5}>
            <Tile tone={current.tone} padding={8}>
              <HStack gap={6} align="center">
                <StackItem size="fill">
                  <VStack gap={4}>
                    <StepPills total={STEPS.length} current={step} />
                    <VStack gap={2}>
                      <Heading level={1} type="display-1" textWrap="balance">{current.title}</Heading>
                      <Text type="large" color="secondary" textWrap="pretty">{current.sub}</Text>
                    </VStack>
                  </VStack>
                </StackItem>
                <current.Illustration size={190} hideOnPhones float />
              </HStack>
            </Tile>
            <Card padding={8}>
              <VStack gap={6}>
                {fields[current.id]}
                {feedback}
                <HStack justify="between" align="center" gap={3} wrap="wrap">
                  {step > 0 ? (
                    <Button label="Back" variant="ghost" icon={<Icon icon={ArrowLeftIcon} />} isDisabled={busy} onClick={() => goTo(step - 1)} />
                  ) : (
                    <Button label="Finish later" variant="ghost" isDisabled={busy} onClick={() => save({ skipping: true })} />
                  )}
                  <HStack gap={2}>
                    {step > 0 && !isLast && <Button label="Finish later" variant="ghost" isDisabled={busy || readingFile} onClick={() => save({ skipping: true })} />}
                    <Button
                      label={isLast ? "Finish" : "Continue"}
                      variant="primary"
                      size="lg"
                      endContent={isLast ? undefined : <Icon icon={ArrowRightIcon} />}
                      isLoading={busy}
                      isDisabled={readingFile}
                      onClick={() => (isLast ? save() : goTo(step + 1))}
                    />
                  </HStack>
                </HStack>
              </VStack>
            </Card>
          </VStack>
        </LayoutContent>
      }
    />
  );
}
