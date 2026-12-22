"use client";
import { useState } from "react";
import { Card } from "@astryxdesign/core/Card";
import { VStack, HStack } from "@astryxdesign/core/Stack";
import { Heading, Text } from "@astryxdesign/core/Text";
import { List, ListItem } from "@astryxdesign/core/List";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Button } from "@astryxdesign/core/Button";
import { Avatar } from "@astryxdesign/core/Avatar";
import { Token } from "@astryxdesign/core/Token";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Divider } from "@astryxdesign/core/Divider";
import { CvIllustration } from "../brand/Illustration";
import { matchScore } from "../../lib/gamification";
import { APPLICATION_STATUSES, statusOf } from "../../lib/applicationStatus";

const SHOWN = 6;
const fmtDate = (d) => new Date(d).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" });

// Everything the user has tailored, as rows, filterable by where each one is
// at. Opening a row is also where its status gets updated.
export default function ApplicationsCard({ history, onOpen, onNew, hired, onHired, hiredBusy }) {
  const [q, setQ] = useState("");
  const [stage, setStage] = useState("all");
  const [showAll, setShowAll] = useState(false);

  const stages = APPLICATION_STATUSES.map((s) => ({ ...s, count: history.filter((h) => statusOf(h).value === s.value).length })).filter((s) => s.count > 0);
  const matches = history.filter(
    (h) =>
      (stage === "all" || statusOf(h).value === stage) &&
      (!q || (h.job_title || "Application").toLowerCase().includes(q.trim().toLowerCase()))
  );
  const rows = showAll ? matches : matches.slice(0, SHOWN);

  return (
    <Card padding={0}>
      <VStack gap={0}>
        <VStack gap={4} padding={6}>
          <VStack gap={0}>
            <Heading level={2} type="display-3">Your applications</Heading>
            {history.length > 0 && <Text color="secondary">Open one to download it again, change its design, or update where it's at.</Text>}
          </VStack>
          {stages.length > 1 && (
            <HStack gap={2} wrap="wrap" role="group" aria-label="Filter by status">
              {[{ value: "all", label: "All", count: history.length }, ...stages].map((s) => (
                <Button
                  key={s.value}
                  label={`${s.label} ${s.count}`}
                  size="sm"
                  variant={stage === s.value ? "primary" : "secondary"}
                  aria-pressed={stage === s.value}
                  onClick={() => setStage(s.value)}
                />
              ))}
            </HStack>
          )}
          {history.length > SHOWN && (
            <TextInput label="Search applications" isLabelHidden placeholder="Search by job title" value={q} onChange={setQ} startIcon="search" hasClear />
          )}
        </VStack>

        {history.length === 0 ? (
          <VStack padding={6}>
            <EmptyState
              icon={<CvIllustration size={140} />}
              title="Your first one takes about a minute"
              description="Paste a job, add your CV once, and it shows up here ready to download."
              actions={<Button label="Tailor my first CV" variant="primary" onClick={onNew} />}
            />
          </VStack>
        ) : matches.length === 0 ? (
          <VStack padding={6}>
            <Text color="secondary">Nothing here matches{q ? ` “${q}”` : " that"}.</Text>
          </VStack>
        ) : (
          <List hasDividers>
            {rows.map((h) => {
              const score = matchScore(h.result?.fit);
              const status = statusOf(h);
              const job = h.result?.job;
              return (
                <ListItem
                  key={h.id}
                  label={h.job_title || "Application"}
                  description={[fmtDate(h.created_at), job?.source && `via ${job.source}`].filter(Boolean).join(" · ")}
                  startContent={<Avatar name={job?.company || h.job_title || "A"} size="md" tooltip={false} />}
                  endContent={
                    <HStack gap={2} align="center">
                      {score !== null && <Text type="supporting" color="secondary" hasTabularNumbers className="hide-on-phones">{score}% match</Text>}
                      <Token size="sm" label={status.label} color={status.color} />
                    </HStack>
                  }
                  onClick={() => onOpen(h)}
                />
              );
            })}
          </List>
        )}

        {history.length > 0 && (matches.length > SHOWN || !hired) && (
          <VStack gap={0}>
            <Divider />
            <HStack justify="between" align="center" gap={3} wrap="wrap" padding={4}>
              {matches.length > SHOWN ? (
                <Button label={showAll ? "Show fewer" : `Show all ${matches.length}`} size="sm" variant="ghost" onClick={() => setShowAll(!showAll)} />
              ) : (
                <Text color="secondary">Did one of these get you the job?</Text>
              )}
              {!hired && <Button label="I got hired" size="sm" isLoading={hiredBusy} onClick={onHired} />}
            </HStack>
          </VStack>
        )}
      </VStack>
    </Card>
  );
}
