import { AlertDialog, Button, Stack } from "@codeui/solid";
import { createSignal } from "solid-js";
import { loadFilament } from "./api.ts";
import { unwrap } from "./unwrap.ts";

/** Kept above the tray list, which is rebuilt whenever the trays are read again. */
export function createLoader(onDone: () => Promise<void>) {
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  const load = async (canvas_id: number, tray_id: number) => {
    setBusy(true);
    setError("");
    try {
      await unwrap(loadFilament({ canvas_id, tray_id }));
      await onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, load };
}

export function LoadButton(props: {
  name: string;
  disabled: boolean;
  onConfirm: () => Promise<void>;
}) {
  return (
    <AlertDialog>
      <AlertDialog.Trigger as={Button} variant="secondary" size="md" disabled={props.disabled}>
        Load…
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay />
        {/* Cancel comes first, so it takes the initial focus and Enter does not move the printer. */}
        <AlertDialog.Content>
          <AlertDialog.Title>Load {props.name}?</AlertDialog.Title>
          <AlertDialog.Description>
            The printer will home, heat the nozzle, swap the filament and purge it. Make sure the
            build plate is empty.
          </AlertDialog.Description>
          <Stack direction="row" gap="2" justify="end">
            <AlertDialog.CloseButton>Cancel</AlertDialog.CloseButton>
            <AlertDialog.CloseButton
              as={Button}
              variant="primary"
              onClick={() => void props.onConfirm()}
            >
              Load filament
            </AlertDialog.CloseButton>
          </Stack>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog>
  );
}
