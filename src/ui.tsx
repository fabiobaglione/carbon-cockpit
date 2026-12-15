import { Island, IslandContent, Stack, Text } from "@codeui/solid";
import type { JSX } from "@solidjs/web";

export const FAN_NAMES: Record<string, string> = {
  ModelFan: "Model fan",
  AuxiliaryFan: "Auxiliary fan",
  BoxFan: "Chamber fan",
};

/** A main island that sits in a wrapping row. Its title and children stack inside the padded content. */
export function Group(props: {
  title: string;
  action?: JSX.Element;
  children?: JSX.Element;
  wide?: boolean;
  primary?: boolean;
}) {
  return (
    <Island
      as="section"
      class={props.wide ? "group wide" : props.primary ? "group primary" : "group"}
      aria-label={props.title}
    >
      <IslandContent>
        <Stack gap="3">
          <Stack direction="row" justify="between" align="center" gap="2">
            <Text as="h2" size="md" weight="semibold">
              {props.title}
            </Text>
            {props.action}
          </Stack>
          {props.children}
        </Stack>
      </IslandContent>
    </Island>
  );
}

/** A label on the left, a tabular value on the right. */
export function Row(props: { name: string; value: unknown }) {
  return (
    <div class="row">
      <Text tone="muted">{props.name}</Text>
      <Text class="value">{String(props.value ?? "-")}</Text>
    </div>
  );
}

/** Pre-formatted text on an inset island. */
export function Raw(props: { children?: JSX.Element }) {
  return (
    <Island variant="inset">
      <IslandContent as="pre" padding="3" class="raw">
        {props.children}
      </IslandContent>
    </Island>
  );
}

/** A large number with a caption, on a nested island. */
export function Tile(props: { name: string; value: string; hint?: string }) {
  return (
    <Island>
      <IslandContent padding="3">
        <Stack gap="0.5">
          <Text tone="muted" size="xs">
            {props.name}
          </Text>
          <Text class="value" size="lg" weight="semibold">
            {props.value}
          </Text>
          <Text tone="muted" size="xs">
            {props.hint ?? "\xa0"}
          </Text>
        </Stack>
      </IslandContent>
    </Island>
  );
}
