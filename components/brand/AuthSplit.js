import { Layout, LayoutContent } from "@astryxdesign/core/Layout";
import { Grid } from "@astryxdesign/core/Grid";
import { Center } from "@astryxdesign/core/Center";
import { VStack, HStack, StackItem } from "@astryxdesign/core/Stack";
import { Heading, Text } from "@astryxdesign/core/Text";
import { List, ListItem } from "@astryxdesign/core/List";
import { Icon } from "@astryxdesign/core/Icon";
import Tile from "./Tile";
import { BrandMark } from "../../lib/icons";

// The account screens (sign in, new password): a green brand tile with a
// headline, a few points and an illustration on wide screens, and the form
// beside it. On phones the form has the screen to itself.
export default function AuthSplit({ headline, points = [], illustration, children }) {
  return (
    <Layout
      height="auto"
      contentWidth={1120}
      content={
        <LayoutContent padding={6} isScrollable={false}>
          <Grid columns={{ minWidth: 340 }} gap={8} align="stretch">
            <Tile tone="kijani" padding={10} className="hide-on-phones">
              <VStack gap={6} height="100%">
                <HStack gap={2} align="center">
                  <BrandMark size={36} />
                  <Text weight="semibold" size="lg">TumaCV</Text>
                </HStack>
                <Heading level={2} type="display-1" textWrap="balance">{headline}</Heading>
                {points.length > 0 && (
                  <List density="compact">
                    {points.map((line) => (
                      <ListItem key={line} label={line} startContent={<Icon icon="check" />} />
                    ))}
                  </List>
                )}
                <StackItem size="fill" />
                <HStack justify="end">{illustration}</HStack>
              </VStack>
            </Tile>
            <Center paddingBlock={6}>
              <VStack gap={5} width="100%" maxWidth={440}>{children}</VStack>
            </Center>
          </Grid>
        </LayoutContent>
      }
    />
  );
}
