import { createSignal } from "solid-js";
import { errorText } from "./unwrap.ts";

/** The busy and error state of a control. A second call while one runs is dropped. */
export function createAction() {
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  // Signal writes are batched, so `busy` alone would let two clicks in one tick through.
  let running = false;
  const run = async (task: () => Promise<void>) => {
    if (running) return;
    running = true;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (e) {
      setError(errorText(e));
    } finally {
      running = false;
      setBusy(false);
    }
  };
  return { busy, error, run };
}
