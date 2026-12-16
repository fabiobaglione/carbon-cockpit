import { Island, IslandContent, Stack, Text } from "@codeui/solid";
import type { JSX } from "@solidjs/web";
import { Show } from "solid-js";

export const FAN_NAMES: Record<string, string> = {
  ModelFan: "Model fan",
  AuxiliaryFan: "Auxiliary fan",
  BoxFan: "Chamber fan",
};

/** A main island that sits in a wrapping row. Its title and children stack inside the padded content. */
export function Group(props: {
  title: string;
  /** Sits right after the title. */
  badge?: JSX.Element;
  /** Sits at the end of the title row. */
  action?: JSX.Element;
  children?: JSX.Element;
  class?: "major" | "minor" | "full";
}) {
  return (
    <Island
      as="section"
      variant="default"
      class={["group", props.class].filter(Boolean).join(" ")}
      aria-label={props.title}
    >
      <IslandContent>
        <Stack gap="3">
          <div class="group-header">
            <Text as="h2" size="md" weight="semibold">
              {props.title}
            </Text>
            {props.badge}
            <span class="spacer" />
            {props.action}
          </div>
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

/** A large number with a caption, on a filled tile. */
export function Tile(props: { name: string; value: string; hint?: string }) {
  return (
    <div class="tile">
      <Text tone="muted" size="xs">
        {props.name}
      </Text>
      <Text class="value" size="lg" weight="semibold">
        {props.value}
      </Text>
      <Show when={props.hint}>
        <Text tone="muted" size="xs">
          {props.hint}
        </Text>
      </Show>
    </div>
  );
}

function Icon(props: { children: JSX.Element }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      {props.children}
    </svg>
  );
}

export const PauseIcon = () => (
  <Icon>
    <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" />
    <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" />
  </Icon>
);

export const PlayIcon = () => (
  <Icon>
    <path d="M7 5l12 7-12 7z" fill="currentColor" stroke="none" />
  </Icon>
);

export const StopIcon = () => (
  <Icon>
    <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none" />
  </Icon>
);

export const HomeIcon = () => (
  <Icon>
    <path d="M3 11l9-7 9 7M5 10v10h14V10" />
  </Icon>
);

export const SettingsIcon = () => (
  <Icon>
    <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
    <circle cx="16" cy="6" r="2" />
    <circle cx="10" cy="12" r="2" />
    <circle cx="18" cy="18" r="2" />
  </Icon>
);
