import { AlertDialog, Button, IconButton, Stack, Text } from "@codeui/solid";
import { createSignal, Show } from "solid-js";
import { controlPrint } from "./api.ts";
import type { Action } from "./server/commands.ts";
import { unwrap } from "./unwrap.ts";
import { PauseIcon, PlayIcon, StopIcon } from "./ui";

/** Pause or resume, and stop behind a confirmation. Always visible; disabled when the server does not allow the action. */
export function PrintControls(props: {
  actions: Action[];
  filename?: string;
  /** Only pause or resume, as an icon button for the header. */
  compact?: boolean;
  onDone: () => Promise<void>;
}) {
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  const can = (action: Action) => props.actions.includes(action);
  const run = async (action: Action) => {
    setBusy(true);
    setError("");
    try {
      await unwrap(controlPrint(action));
      await props.onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  if (props.compact)
    return (
      <>
        <IconButton
          size="md"
          variant="secondary"
          aria-label={can("resume") ? "Resume print" : "Pause print"}
          title={can("resume") ? "Resume print" : "Pause print"}
          disabled={busy() || !(can("resume") || can("pause"))}
          onClick={() => void run(can("resume") ? "resume" : "pause")}
        >
          <Show when={can("resume")} fallback={<PauseIcon />}>
            <PlayIcon />
          </Show>
        </IconButton>
        <Show when={error()}>
          <Text tone="danger" role="alert">
            {error()}
          </Text>
        </Show>
      </>
    );
  return (
    <>
      <Stack direction="row" gap="2">
        <Show
          when={can("resume")}
          fallback={
            <Button
              variant="secondary"
              size="md"
              leftIcon={<PauseIcon />}
              disabled={busy() || !can("pause")}
              onClick={() => void run("pause")}
            >
              Pause
            </Button>
          }
        >
          <Button
            variant="primary"
            size="md"
            leftIcon={<PlayIcon />}
            disabled={busy()}
            onClick={() => void run("resume")}
          >
            Resume
          </Button>
        </Show>
        {/* Not disabled while busy: a pause the printer is slow to answer must not block a stop. */}
        <AlertDialog>
          <AlertDialog.Trigger
            as={Button}
            ghost
            size="md"
            class="outline danger"
            leftIcon={<StopIcon />}
            disabled={!can("stop")}
          >
            Stop…
          </AlertDialog.Trigger>
          <AlertDialog.Portal>
            <AlertDialog.Overlay />
            {/* Cancel comes first, so it takes the initial focus and Enter does not stop the print. */}
            <AlertDialog.Content>
              <AlertDialog.Title>Stop the print?</AlertDialog.Title>
              <AlertDialog.Description>
                {props.filename
                  ? `${props.filename} will be cancelled.`
                  : "The print will be cancelled."}{" "}
                A stopped print cannot be resumed.
              </AlertDialog.Description>
              <Stack direction="row" gap="2" justify="end">
                <AlertDialog.CloseButton>Cancel</AlertDialog.CloseButton>
                <AlertDialog.CloseButton
                  as={Button}
                  variant="negative"
                  onClick={() => void run("stop")}
                >
                  Stop print
                </AlertDialog.CloseButton>
              </Stack>
            </AlertDialog.Content>
          </AlertDialog.Portal>
        </AlertDialog>
      </Stack>
      <Show when={error()}>
        <Text tone="danger" role="alert">
          {error()}
        </Text>
      </Show>
    </>
  );
}
