import { Card } from "@astryxdesign/core/Card";
import { VStack, HStack } from "@astryxdesign/core/Stack";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Grid } from "@astryxdesign/core/Grid";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import Tile from "../brand/Tile";
import { BADGES, earnedBadges, isEarned, badgeRemaining } from "../../lib/gamification";

export default function BadgesCard({ stats, upcoming }) {
  const earned = earnedBadges(stats).length;

  return (
    <VStack gap={5}>
      <VStack gap={3}>
        <HStack justify="between" align="end" wrap="wrap" gap={2}>
          <VStack gap={0}>
            <Heading level={2} type="display-3">Badges</Heading>
            <Text color="secondary">
              {upcoming ? `Next up: ${upcoming.label}. ${badgeRemaining(upcoming, stats)}.` : "You've earned every one."}
            </Text>
          </VStack>
          <Text weight="semibold" size="lg" hasTabularNumbers>{earned} of {BADGES.length}</Text>
        </HStack>
        <ProgressBar label="Badges earned" isLabelHidden value={earned} max={BADGES.length} />
      </VStack>
      <Grid columns={{ minWidth: 145, max: 5 }} gap={3}>
        {BADGES.map((b) => {
          const on = isEarned(b, stats);
          const body = (
            <VStack gap={1}>
              <Text size="2xl" aria-hidden="true">{on ? b.emoji : "🔒"}</Text>
              <Text weight="semibold" color={on ? "primary" : "secondary"}>{b.label}</Text>
              <Text type="supporting" color="secondary">{b.hint}</Text>
            </VStack>
          );
          return on ? (
            <Tile key={b.id} tone="lime" padding={5}>{body}</Tile>
          ) : (
            <Card key={b.id} variant="muted" padding={5}>{body}</Card>
          );
        })}
      </Grid>
    </VStack>
  );
}
