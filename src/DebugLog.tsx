import {
  Badge,
  Button,
  SegmentedControl,
  SegmentedControlItem,
  Spinner,
  Stack,
  Switch,
  Text,
  TextField,
} from "@codeui/solid";
import { createEffect, createMemo, createSignal, For, onSettled, Show } from "solid-js";
import { json } from "./labels";
import type { LogEntry } from "./types";
import { Group, Raw } from "./ui";

const text = (m: LogEntry) =>
  `${new Date(m.at).toLocaleTimeString()} ${m.dir === "in" ? "<-" : "->"} ${
    typeof m.message === "string" ? m.message : json(m.message)
  }`;

/** The raw SDCP traffic, with filters that only affect what is shown here. */
export function DebugLog(props: { messages: LogEntry[]; shown: boolean; onToggle: () => void }) {
  const [direction, setDirection] = createSignal("all");
  const [query, setQuery] = createSignal("");
  const [paused, setPaused] = createSignal(false);
  const [frozen, setFrozen] = createSignal<LogEntry[]>([]);
  const [clearedAt, setClearedAt] = createSignal(0);
  // The clipboard needs a secure context, which plain http on the LAN is not.
  const [canCopy, setCanCopy] = createSignal(false);
  onSettled(() => {
    setCanCopy(window.isSecureContext && "clipboard" in navigator);
  });
  createEffect(paused, (value) => {
    if (!value) setFrozen(() => []);
  });

  const visible = createMemo(() => {
    const q = query().trim().toLowerCase();
    return (paused() ? frozen() : props.messages)
      .filter(
        (m) =>
          m.at > clearedAt() &&
          (direction() === "all" || m.dir === direction()) &&
          (!q || text(m).toLowerCase().includes(q)),
      )
      .slice(-50)
      .reverse();
  });

  return (
    <Group
      title="Message log"
      class="full"
      badge={
        <Show when={props.shown}>
          <Badge tone={paused() ? "neutral" : "success"}>{paused() ? "Paused" : "Live"}</Badge>
        </Show>
      }
      action={
        <div class="toolbar">
          <Show when={props.shown}>
            <SegmentedControl
              aria-label="Direction"
              class="segments"
              size="md"
              value={direction()}
              onChange={setDirection}
            >
              <SegmentedControlItem value="all">All</SegmentedControlItem>
              <SegmentedControlItem value="in">Received &lt;-</SegmentedControlItem>
              <SegmentedControlItem value="out">Sent -&gt;</SegmentedControlItem>
            </SegmentedControl>
            <div class="filter">
              <TextField
                aria-label="Filter messages"
                placeholder="Filter, e.g. TempOfNozzle"
                autocomplete="off"
                spellcheck={false}
                value={query()}
                onChange={setQuery}
              />
            </div>
            <Switch
              label="Pause"
              checked={paused()}
              onChange={(value) => {
                if (value) setFrozen(() => props.messages);
                setPaused(value);
              }}
            />
            <Show when={canCopy()}>
              <Button
                variant="secondary"
                size="md"
                disabled={visible().length === 0}
                onClick={() => void navigator.clipboard.writeText(visible().map(text).join("\n"))}
              >
                Copy
              </Button>
            </Show>
            <Button
              variant="secondary"
              size="md"
              disabled={visible().length === 0}
              onClick={() => setClearedAt(Math.max(...visible().map((m) => m.at)))}
            >
              Clear
            </Button>
          </Show>
          <Button class="outline" ghost size="md" onClick={props.onToggle}>
            {props.shown ? "Hide" : "Show"}
          </Button>
        </div>
      }
    >
      <Show when={props.shown}>
        <Show when={props.messages.length === 0}>
          <Stack direction="row" gap="2" align="center">
            <Spinner label="Loading messages" />
            <Text tone="muted">Loading messages…</Text>
          </Stack>
        </Show>
        <For
          each={visible()}
          fallback={
            <Show when={props.messages.length > 0}>
              <Text tone="muted">No messages to show.</Text>
            </Show>
          }
        >
          {(m) => <Raw>{text(m)}</Raw>}
        </For>
        <Text tone="muted" size="xs">
          Showing the last 50 messages. Newest first.
        </Text>
      </Show>
    </Group>
  );
}
