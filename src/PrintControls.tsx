import { AlertDialog, Button, Stack, Text } from "@codeui/solid";
import { Show } from "solid-js";
import { createAction } from "./action.ts";
import { controlPrint } from "./api.ts";
import type { Action } from "./server/commands.ts";
import { unwrap } from "./unwrap.ts";
import { PauseIcon, PlayIcon, StopIcon } from "./ui";

/** Pause or resume, and stop behind a confirmation. Always visible; disabled when the server does not allow the action. */
export function PrintControls(props: {
  actions: Action[];
  filename?: string;
  onDone: () => Promise<void>;
}) {
  // Stop has its own guard: a pause the printer is slow to answer must not block it.
  const toggle = createAction();
  const halt = createAction();
  const can = (action: Action) => props.actions.includes(action);
  const run = (action: Action) =>
    (action === "stop" ? halt : toggle).run(async () => {
      await unwrap(controlPrint(action));
      await props.onDone();
    });
  const error = () => halt.error() || toggle.error();
  return (
    <>
      <div class="print-actions">
        <Show
          when={can("resume")}
          fallback={
            <Button
              variant="secondary"
              size="lg"
              leftIcon={<PauseIcon />}
              disabled={toggle.busy() || !can("pause")}
              onClick={() => void run("pause")}
            >
              Pause
            </Button>
          }
        >
          <Button
            variant="primary"
            size="lg"
            leftIcon={<PlayIcon />}
            disabled={toggle.busy()}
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
            size="lg"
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
      </div>
      <Show when={error()}>
        <Text tone="danger" role="alert" class="full-row">
          {error()}
        </Text>
      </Show>
    </>
  );
}
