"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Layout, LayoutContent } from "@astryxdesign/core/Layout";
import { VStack, HStack, StackItem } from "@astryxdesign/core/Stack";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Grid } from "@astryxdesign/core/Grid";
import { Button } from "@astryxdesign/core/Button";
import { Banner } from "@astryxdesign/core/Banner";
import { Icon } from "@astryxdesign/core/Icon";
import { Center } from "@astryxdesign/core/Center";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { Link } from "@astryxdesign/core/Link";
import { supabaseBrowser } from "../../lib/supabaseClient";
import { FREE_MODE, isUnlimited } from "../../lib/plans";
import { gamificationStats, streakState, nextBadge } from "../../lib/gamification";
import { DEFAULT_TEMPLATE, resolveTemplate } from "../../lib/templates";
import { statusOf } from "../../lib/applicationStatus";
import { clearLegacySharedDraft } from "../../lib/storage";
import CountUp from "../../components/CountUp";
import Tile from "../../components/brand/Tile";
import Accent from "../../components/brand/Accent";
import WeekDots from "../../components/brand/WeekDots";
import { PaperPlaneIllustration, TrophyIllustration } from "../../components/brand/Illustration";
import TalentHubCard from "../../components/TalentHubCard";
import ReferralCard from "../../components/ReferralCard";
import InAppMarketingBanner from "../../components/InAppMarketingBanner";
import ResultScreen from "../../components/result/ResultScreen";
import ApplicationsCard from "../../components/dashboard/ApplicationsCard";
import JobsForYou from "../../components/dashboard/JobsForYou";
import BadgesCard from "../../components/dashboard/BadgesCard";
import TopUpCard from "../../components/dashboard/TopUpCard";
import useOneTapApply from "../../components/jobs/useOneTapApply";
import { ApplyScreen, ApplyDialogs } from "../../components/jobs/ApplyFlow";
import { BriefcaseIcon, LogOutIcon, PlusIcon, SettingsIcon } from "../../lib/icons";

// One number worth a glance, with what it means and, where there is one,
// what to do about it.
function StatTile({ tone, label, value, caption, className, children }) {
  return (
    <Tile tone={tone} padding={6} className={className}>
      <VStack gap={4} height="100%">
        <VStack gap={0}>
          <Text weight="semibold" color="secondary">{label}</Text>
          <Heading level={2} type="display-1">{value}</Heading>
          <Text color="secondary">{caption}</Text>
        </VStack>
        <StackItem size="fill" />
        {children}
      </VStack>
    </Tile>
  );
}

// "3 tailored this week. 2 sent, 1 at interview."
function summaryLine(history, weekCount) {
  if (!history.length) return "Paste a job or pick one from the live list, and your first tailored CV is about a minute away.";
  const at = (v) => history.filter((h) => statusOf(h).value === v).length;
  const stages = [
    at("applied") && `${at("applied")} sent`,
    at("interview") && `${at("interview")} at interview`,
    at("offer") && `${at("offer")} ${at("offer") === 1 ? "offer" : "offers"}`,
  ].filter(Boolean);
  const week = weekCount ? `${weekCount} tailored this week.` : `${history.length} tailored so far.`;
  return stages.length ? `${week} ${stages.join(", ")}.` : week;
}

export default function Dashboard() {
  const router = useRouter();
  const [user, setUser] = useState(undefined);
  const [profile, setProfile] = useState(null);
  const [history, setHistory] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [viewTemplate, setViewTemplate] = useState(DEFAULT_TEMPLATE);
  const [paidBanner, setPaidBanner] = useState(false);
  const [insight, setInsight] = useState(null);
  const [insightLoading, setInsightLoading] = useState(false);
  const [hiredBusy, setHiredBusy] = useState(false);
  const flow = useOneTapApply(user || null);

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.search.includes("paid=1")) {
      setPaidBanner(true);
    }
    supabaseBrowser().auth.getUser().then(({ data }) => {
      if (!data?.user) router.replace("/login");
      else setUser(data.user);
    });
  }, [router]);

  async function loadData(u) {
    const sb = supabaseBrowser();
    const [{ data: p }, { data: h }] = await Promise.all([
      sb.from("profiles").select("*").eq("id", u.id).single(),
      sb.from("generations").select("id, job_title, template, created_at, result")
        .eq("user_id", u.id).order("created_at", { ascending: false }).limit(50),
    ]);
    setProfile(p);
    setHistory(h || []);
  }

  useEffect(() => {
    if (user) loadData(user);
  }, [user]);

  // After a payment, credits land via webhook — poll for up to 40s.
  useEffect(() => {
    if (!paidBanner || !user) return;
    const t = setInterval(() => loadData(user), 4000);
    const stop = setTimeout(() => clearInterval(t), 40000);
    return () => { clearInterval(t); clearTimeout(stop); };
  }, [paidBanner, user]);

  useEffect(() => {
    if (!user || !profile?.industry) return;
    setInsightLoading(true);
    (async () => {
      try {
        const { data: sess } = await supabaseBrowser().auth.getSession();
        const res = await fetch("/api/insight", { headers: { authorization: `Bearer ${sess?.session?.access_token}` } });
        const data = await res.json();
        setInsight(data.insight || null);
      } catch {
        setInsight(null);
      } finally {
        setInsightLoading(false);
      }
    })();
  }, [user, profile?.industry]);

  async function toggleHired(value) {
    setHiredBusy(true);
    await supabaseBrowser().from("profiles").update({ hired: value, hired_at: value ? new Date().toISOString() : null }).eq("id", user.id);
    setProfile((p) => ({ ...p, hired: value }));
    setHiredBusy(false);
  }

  function toTopUp() {
    document.getElementById("top-up")?.scrollIntoView({ behavior: "smooth" });
  }

  async function signOut() {
    clearLegacySharedDraft();
    await supabaseBrowser().auth.signOut();
    router.push("/");
  }

  if (!user || history === null) {
    return (
      <Center minHeight="60vh">
        <Spinner size="lg" />
      </Center>
    );
  }

  // Coming back from an application: its status, wording or design may have
  // changed, and a new one may have been added.
  function backToDashboard() {
    setViewing(null);
    flow.reset();
    loadData(user);
    window.scrollTo({ top: 0 });
  }

  if (flow.state.phase === "generating" || flow.state.phase === "done") {
    return <ApplyScreen flow={flow} onBack={backToDashboard} backLabel="Back to dashboard" />;
  }

  if (viewing) {
    return (
      <ResultScreen
        key={viewing.id}
        result={{ ...viewing.result, id: viewing.id, jobTitle: viewing.job_title || viewing.result?.jobTitle }}
        template={viewTemplate}
        setTemplate={setViewTemplate}
        backLabel="Back to dashboard"
        onBack={backToDashboard}
        isFresh={false}
      />
    );
  }

  const unlimited = isUnlimited(profile);
  const weekCount = history.filter((h) => Date.now() - new Date(h.created_at).getTime() < 7 * 86400000).length;
  const gStats = gamificationStats(history, profile);
  const streak = streakState(profile);
  const upcoming = nextBadge(gStats);
  const firstName = (profile?.full_name || history[0]?.result?.cv?.name || "").split(" ")[0];

  // Which of the last seven days had an application, oldest first. Days are
  // UTC, the same as the streak itself (app/api/generate).
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.now() - (6 - i) * 86400000);
    const key = d.toISOString().slice(0, 10);
    return { letter: "SMTWTFS"[d.getUTCDay()], isOn: history.some((h) => h.created_at?.slice(0, 10) === key) };
  });
  const activeDays = week.filter((d) => d.isOn).length;

  const outOfCredits = !FREE_MODE && !unlimited && profile?.credits === 0;

  const hired = !!profile?.hired;
  const newApplication = () => router.push("/");

  return (
    <Layout
      height="auto"
      contentWidth={1180}
      content={
        <LayoutContent padding={6} isScrollable={false}>
          <VStack gap={10}>
            <VStack gap={4}>
              <InAppMarketingBanner />
              {paidBanner && (
                <Banner status="success" title="Payment received" description="Your balance updates within a minute of M-Pesa or card confirmation." isDismissable onDismiss={() => setPaidBanner(false)} />
              )}
              {outOfCredits && (
                <Banner
                  status="warning"
                  title="You're out of applications"
                  description="Top up to keep tailoring. Everything you've made is saved."
                  endContent={<Button size="sm" label="Top up" onClick={toTopUp} />}
                />
              )}

              <Tile tone={hired ? "kijani" : "forest"} padding={8}>
                <HStack gap={6} align="center">
                  <StackItem size="fill">
                    <VStack gap={5}>
                      <VStack gap={2}>
                        <Heading level={1} type="display-1" textWrap="balance">
                          {hired ? (
                            <>You got the <Accent>job{firstName ? `, ${firstName}` : ""}!</Accent></>
                          ) : firstName ? (
                            <>Hi, <Accent>{firstName}</Accent></>
                          ) : (
                            <>{history.length ? "Welcome " : "Let's get "}<Accent>{history.length ? "back" : "started"}</Accent></>
                          )}
                        </Heading>
                        <Text type="large" color="secondary" textWrap="pretty">
                          {hired ? "Congratulations. Everything you made is saved here for the next move." : summaryLine(history, weekCount)}
                        </Text>
                      </VStack>
                      <HStack gap={2} wrap="wrap">
                        <Button label="New application" variant="primary" size="lg" icon={<Icon icon={PlusIcon} />} onClick={newApplication} />
                        <Button label="Browse jobs" size="lg" icon={<Icon icon={BriefcaseIcon} />} href="/jobs" />
                      </HStack>
                      <HStack gap={1} wrap="wrap">
                        <Button label="Edit profile" variant="ghost" size="sm" icon={<Icon icon={SettingsIcon} />} onClick={() => router.push("/onboarding")} />
                        {hired && <Button label="Still looking? Undo" variant="ghost" size="sm" isLoading={hiredBusy} onClick={() => toggleHired(false)} />}
                        <Button label="Sign out" variant="ghost" size="sm" icon={<Icon icon={LogOutIcon} />} onClick={signOut} />
                      </HStack>
                    </VStack>
                  </StackItem>
                  {hired ? <TrophyIllustration size={210} hideOnPhones float /> : <PaperPlaneIllustration size={210} hideOnPhones float />}
                </HStack>
              </Tile>

              <Grid columns={{ minWidth: 150, repeat: "fit" }} gap={4}>
                <StatTile
                  tone="lime"
                  label="Balance"
                  value={FREE_MODE || unlimited ? "∞" : profile?.credits != null ? <CountUp value={profile.credits} /> : "…"}
                  caption={
                    FREE_MODE
                      ? "free during beta"
                      : unlimited
                      ? `unlimited until ${new Date(profile.plan_expires).toLocaleDateString("en-KE", { day: "numeric", month: "short" })}`
                      : `${profile?.credits === 1 ? "application" : "applications"} left`
                  }
                >
                  {!FREE_MODE && !unlimited && (
                    <HStack><Button label="Top up" size="sm" variant="primary" onClick={toTopUp} /></HStack>
                  )}
                </StatTile>
                {history.length > 0 && (
                  <StatTile
                    tone="sunshine"
                    label="Streak"
                    value={streak.streak > 0 ? <CountUp value={streak.streak} /> : "0"}
                    caption={
                      streak.status === "at-risk"
                        ? `${streak.streak === 1 ? "day" : "days"}. Apply today to keep it`
                        : streak.status === "safe"
                        ? `${streak.streak === 1 ? "day" : "days"} in a row, best is ${gStats.longestStreak}`
                        : gStats.longestStreak > 0
                        ? `days. Your best is ${gStats.longestStreak}`
                        : "days in a row"
                    }
                  >
                    <WeekDots className="hide-on-phones" days={week} label={`Applications on ${activeDays} of the last 7 days`} />
                  </StatTile>
                )}
                {gStats.averageScore !== null && (
                  <StatTile tone="mint" className="hide-on-phones" label="Average match" value={`${gStats.averageScore}%`} caption={`your best is ${gStats.bestScore}%`}>
                    <ProgressBar label="Average match" isLabelHidden value={gStats.averageScore} />
                  </StatTile>
                )}
              </Grid>
            </VStack>

            <ApplicationsCard
              history={history}
              onOpen={(h) => {
                setViewing(h);
                setViewTemplate(resolveTemplate(h.template));
                window.scrollTo({ top: 0 });
              }}
              onNew={newApplication}
              hired={hired}
              hiredBusy={hiredBusy}
              onHired={() => {
                toggleHired(true);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />

            {!hired && <JobsForYou history={history} profile={profile} onApply={flow.begin} />}

            {!hired && (
              <Tile tone="cream" padding={6}>
                <VStack gap={1}>
                  <Text weight="semibold" color="secondary">{profile?.industry ? `Today's tip for ${profile.industry}` : "A daily tip for your field"}</Text>
                  {!profile?.industry ? (
                    <Text type="large">
                      <Link href="/onboarding">Tell us your industry</Link> and get a short job-hunting tip here every day.
                    </Text>
                  ) : insightLoading ? (
                    <Skeleton height={40} />
                  ) : (
                    <Text type="large" textWrap="pretty">{insight || "Check back tomorrow for a fresh one."}</Text>
                  )}
                </VStack>
              </Tile>
            )}

            {!FREE_MODE && (
              <TopUpCard user={user} onPaymentStarted={() => setPaidBanner(true)} onCreditsChanged={() => loadData(user)} />
            )}

            <BadgesCard stats={gStats} upcoming={upcoming} />

            <Grid columns={{ minWidth: 340, max: 2 }} gap={4} align="start">
              <TalentHubCard user={user} profile={profile} latestGeneration={history[0]} />
              <ReferralCard user={user} />
            </Grid>
          </VStack>
          <ApplyDialogs flow={flow} user={user} />
        </LayoutContent>
      }
    />
  );
}
