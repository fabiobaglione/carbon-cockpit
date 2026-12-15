import { Stack, Text } from "@codeui/solid";
import type { JSX } from "@solidjs/web";

export const FAN_NAMES: Record<string, string> = {
  ModelFan: "Model fan",
  AuxiliaryFan: "Auxiliary fan",
  BoxFan: "Chamber fan",
};

/** An island: a recessed section that sits in a wrapping row. */
export function Group(props: { title: string; action?: JSX.Element; children?: JSX.Element; wide?: boolean }) {
  return (
    <section class={props.wide ? "island wide" : "island"} aria-label={props.title}>
      <Stack direction="row" justify="between" align="center" gap="2">
        <Text as="h2" size="md" weight="semibold">{props.title}</Text>
        {props.action}
      </Stack>
      {props.children}
    </section>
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

/** A large number with a caption, on a field. */
export function Tile(props: { name: string; value: string; hint?: string }) {
  return (
    <div class="tile">
      <Text tone="muted" size="xs">{props.name}</Text>
      <Text class="value" size="lg" weight="semibold">{props.value}</Text>
      <Text tone="muted" size="xs">{props.hint ?? "\xa0"}</Text>
    </div>
  );
}
