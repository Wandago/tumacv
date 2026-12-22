"use client";
import { useState } from "react";
import { Card } from "@astryxdesign/core/Card";
import { VStack, HStack } from "@astryxdesign/core/Stack";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Button } from "@astryxdesign/core/Button";
import { TextArea } from "@astryxdesign/core/TextArea";
import { Token } from "@astryxdesign/core/Token";
import { Divider } from "@astryxdesign/core/Divider";
import { Icon } from "@astryxdesign/core/Icon";
import { PlusIcon } from "../../lib/icons";
import { supabaseBrowser } from "../../lib/supabaseClient";
import { MAX_SUGGESTION_LENGTH, hasBlanks, settleSuggestion } from "../../lib/suggestions";

const SHOWN = 3;

// Saves the choice on the stored application and returns what changed. If the
// application never got saved (no id), the change still applies on screen.
async function settle(result, id, text) {
  if (!result.id) {
    const local = settleSuggestion(result, id, text);
    if (local.error) throw new Error(local.error);
    return local.result;
  }
  const { data: sess } = await supabaseBrowser().auth.getSession();
  const res = await fetch("/api/applications/suggestion", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${sess?.session?.access_token}` },
    body: JSON.stringify({ id: result.id, suggestionId: id, text }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Couldn't save that. Try again.");
  return data;
}

function where(s, cv) {
  if (s.type === "skill") return "Goes in your skills";
  const job = cv.experience?.[s.role];
  const place = [job?.role, job?.company].filter(Boolean).join(", ");
  return s.replaces ? `Replaces a point under ${place}` : `Goes under ${place}`;
}

function Suggestion({ s, cv, busy, isLocked, onSettle }) {
  const [text, setText] = useState(s.text);
  const [err, setErr] = useState("");
  const blanks = hasBlanks(text);

  async function choose(value) {
    setErr("");
    try {
      await onSettle(s.id, value);
    } catch (e) {
      setErr(e.message);
    }
  }

  return (
    <VStack gap={3}>
      <HStack justify="between" align="start" gap={3} wrap="wrap">
        <VStack gap={0}>
          <Text weight="semibold">{s.question || "Is this true for you?"}</Text>
          <Text type="supporting" color="secondary">{where(s, cv)}</Text>
        </VStack>
        {s.covers && <Token label={`Job asks for: ${s.covers}`} color="yellow" size="sm" />}
      </HStack>
      {s.replaces && <Text type="supporting" color="secondary">Now: {s.replaces}</Text>}
      <TextArea
        label={s.question || "Suggested wording"}
        isLabelHidden
        rows={s.type === "skill" ? 1 : 2}
        maxLength={MAX_SUGGESTION_LENGTH}
        value={text}
        onChange={setText}
        isDisabled={isLocked}
        status={
          err
            ? { type: "error", message: err }
            : blanks
            ? { type: "warning", message: "Swap the [blanks] for your real figures, or reword it without them." }
            : undefined
        }
      />
      <HStack gap={2} wrap="wrap">
        <Button
          label="It's true, add it"
          size="sm"
          variant="primary"
          icon={<Icon icon={PlusIcon} />}
          isLoading={busy === "add"}
          isDisabled={isLocked || blanks || !text.trim()}
          onClick={() => choose(text)}
        />
        <Button label="Not me, skip" size="sm" variant="ghost" isLoading={busy === "skip"} isDisabled={isLocked} onClick={() => choose(null)} />
      </HStack>
    </VStack>
  );
}

// Points the job asks for that the CV doesn't show yet, drafted and ready.
// Only the person knows if they're true, so each one goes in on their say-so.
export default function SuggestionsPanel({ result, onChange }) {
  const [pending, setPending] = useState(null);
  const [added, setAdded] = useState(0);
  const suggestions = result.suggestions || [];
  if (!suggestions.length && !added) return null;

  async function onSettle(id, text) {
    setPending({ id, kind: text === null ? "skip" : "add" });
    try {
      const { cv, fit, suggestions: rest } = await settle(result, id, text);
      if (text !== null) setAdded((n) => n + 1);
      onChange({ cv, fit, suggestions: rest });
    } finally {
      setPending(null);
    }
  }

  const waiting = suggestions.length - SHOWN;

  return (
    <Card padding={8} className="no-print">
      <VStack gap={5}>
        <VStack gap={1}>
          <Heading level={2} type="display-3">
            {suggestions.length ? "Did you leave anything out?" : "That's everything"}
          </Heading>
          <Text color="secondary" textWrap="pretty">
            {suggestions.length
              ? "This job wants things your CV doesn't mention, so we drafted them. Edit the wording and add the ones that are true. Expect to be asked about them in the interview."
              : `${added} ${added === 1 ? "point" : "points"} added. Your CV below is up to date.`}
          </Text>
        </VStack>
        {suggestions.slice(0, SHOWN).map((s) => (
          <VStack key={s.id} gap={5}>
            <Divider />
            <Suggestion s={s} cv={result.cv} busy={pending?.id === s.id ? pending.kind : null} isLocked={!!pending} onSettle={onSettle} />
          </VStack>
        ))}
        {suggestions.length > 0 && (waiting > 0 || added > 0) && (
          <Text type="supporting" color="secondary">
            {[added > 0 && `${added} added`, waiting > 0 && `${waiting} more after these`].filter(Boolean).join(" · ")}
          </Text>
        )}
      </VStack>
    </Card>
  );
}
