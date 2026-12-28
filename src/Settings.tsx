import {
  Button,
  Checkbox,
  Dialog,
  DialogPanelContent,
  DialogPanelFooter,
  Stack,
  Text,
  TextField,
} from "@codeui/solid";
import { createSignal, For, Show } from "solid-js";
import { findPrinters, saveSettings } from "./api.ts";
import type { Discovered } from "./server/printer.ts";
import type { PrinterSnapshot } from "./types.ts";
import { unwrap } from "./unwrap.ts";

export function Settings(props: {
  open: boolean;
  printer: PrinterSnapshot | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  // Null until the user types, so each field starts from the current value.
  const [draft, setDraft] = createSignal<string | null>(null);
  const [boardId, setBoardId] = createSignal<string | null>(null);
  const [whitelist, setWhitelist] = createSignal<boolean | null>(null);
  const [hosts, setHosts] = createSignal<string | null>(null);
  const [share, setShare] = createSignal<boolean | null>(null);
  const [port, setPort] = createSignal<string | null>(null);
  const ip = () => props.printer?.ip ?? "";
  const desktop = () => props.printer?.desktop;
  const allowedHosts = () => props.printer?.allowedHosts ?? [];
  const whitelisting = () => whitelist() ?? allowedHosts().length > 0;
  const hostList = () => hosts() ?? allowedHosts().join(", ");
  const sharing = () => share() ?? desktop()?.share ?? false;
  const portText = () => port() ?? String(desktop()?.port ?? "");
  // A mainboard id belongs to one printer: a new address drops it unless it was typed too.
  const mainboardId = () =>
    boardId() ??
    ((draft() ?? ip()).trim() === ip() ? (props.printer?.mainboardIdSetting ?? "") : "");
  const [error, setError] = createSignal("");
  const [saving, setSaving] = createSignal(false);
  // Null until a search has run.
  const [found, setFound] = createSignal<Discovered[] | null>(null);
  const [searching, setSearching] = createSignal(false);
  const find = async () => {
    setSearching(true);
    setFound(null);
    setError("");
    try {
      setFound(await unwrap(findPrinters()));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSearching(false);
    }
  };
  const edit = (set: () => void) => {
    set();
    setError("");
  };
  const reset = () => {
    setDraft(null);
    setBoardId(null);
    setWhitelist(null);
    setHosts(null);
    setShare(null);
    setPort(null);
    setFound(null);
    setError("");
  };
  const close = () => {
    reset();
    props.onClose();
  };
  const save = async (event: SubmitEvent) => {
    event.preventDefault();
    if (saving()) return;
    setSaving(true);
    setError("");
    // Stay open after sharing starts, to show the address.
    const started = sharing() && (!desktop()?.share || portText() !== String(desktop()?.port));
    try {
      await unwrap(
        saveSettings({
          ip: (draft() ?? ip()).trim(),
          mainboardId: mainboardId(),
          allowedHosts: whitelisting() ? hostList() : "",
          // Left out, not undefined: the arguments are sent as JSON.
          ...(desktop() && { sharing: { share: sharing(), port: Number(portText()) } }),
        }),
      );
      if (started) reset();
      else close();
      props.onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={props.open} onOpenChange={(open) => !open && close()} size="xs" title="Settings">
      <form onSubmit={save}>
        <DialogPanelContent>
          <TextField
            label="Printer IP address"
            placeholder="192.168.1.50"
            autocomplete="off"
            spellcheck={false}
            value={draft() ?? ip()}
            onChange={(value) => edit(() => setDraft(value))}
          />
          <Stack gap="3" style={{ "margin-top": "var(--cui-space-4)" }}>
            <Stack gap="2" align="start">
              <Button type="button" variant="secondary" disabled={searching()} onClick={find}>
                {searching() ? "Searching…" : "Find my printer"}
              </Button>
              <Show when={found()}>
                {(list) => (
                  <For
                    each={list()}
                    fallback={
                      <Text tone="muted" role="status">
                        No printer answered. It must be on the same network as this app's server,
                        and a firewall there can block the answers.
                      </Text>
                    }
                  >
                    {(p) => (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() =>
                          edit(() => {
                            setDraft(p.MainboardIP ?? "");
                            setBoardId(p.MainboardID);
                          })
                        }
                      >
                        Use {p.Name || p.MachineName || "printer"} at {p.MainboardIP}
                      </Button>
                    )}
                  </For>
                )}
              </Show>
            </Stack>
            <TextField
              label="Printer mainboard ID (optional)"
              description="Only if the printer is not found, for example over a VPN."
              autocomplete="off"
              spellcheck={false}
              value={mainboardId()}
              onChange={(value) => edit(() => setBoardId(value))}
            />
            <Show when={desktop()}>
              {(d) => (
                <>
                  <Checkbox
                    label="Share on my network"
                    description="Open this app from other devices. Anyone on your network can then control the printer: there is no password."
                    checked={sharing()}
                    onChange={(value) => edit(() => setShare(value))}
                  />
                  <Show when={sharing()}>
                    <TextField
                      label="Port"
                      inputmode="numeric"
                      autocomplete="off"
                      value={portText()}
                      onChange={(value) => edit(() => setPort(value))}
                    />
                    <Show when={d().error}>
                      <Text tone="danger">{d().error}</Text>
                    </Show>
                    <Show
                      when={d().share && !d().error}
                      fallback={<Text tone="muted">Save to start sharing.</Text>}
                    >
                      <Text>
                        Open from other devices:{" "}
                        {d().addresses.join(" or ") || "no network connection"}
                      </Text>
                    </Show>
                  </Show>
                </>
              )}
            </Show>
            {/* The app's own window needs no whitelist: it matters once others can open it. */}
            <Show when={!desktop() || sharing()}>
              <Checkbox
                label="Whitelist an IP or domain"
                description="The app only opens at these names. IP addresses and localhost are always allowed."
                checked={whitelisting()}
                onChange={(value) => edit(() => setWhitelist(value))}
              />
              <Show when={whitelisting()}>
                <TextField
                  label="IP addresses or domains"
                  placeholder="nas.lan, printer.home"
                  description="Separate several with commas."
                  autocomplete="off"
                  spellcheck={false}
                  value={hostList()}
                  onChange={(value) => edit(() => setHosts(value))}
                />
              </Show>
            </Show>
            <Show when={error()}>
              <Text tone="danger" role="alert">
                {error()}
              </Text>
            </Show>
          </Stack>
        </DialogPanelContent>
        <DialogPanelFooter>
          <Button type="button" variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={saving()}>
            Save
          </Button>
        </DialogPanelFooter>
      </form>
    </Dialog>
  );
}
