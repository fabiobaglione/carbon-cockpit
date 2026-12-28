// Desktop app only: serving the app's web UI to other devices on the network.
import { createServer, type RequestListener, type Server } from "node:http";
import { networkInterfaces } from "node:os";
import { loadSharing, parsePort, saveSharing, type Sharing } from "./config.ts";
import { errorText } from "../unwrap.ts";

/** Set on requests from the app's own window, which alone may change the sharing. */
const WINDOW_HEADER = "x-carbon-window";

type State = { listener: RequestListener; server?: Server; port?: number; error: string };

const key = Symbol.for("carbon-cockpit.desktop-state");
const g = globalThis as { [key]?: State };

export const fromWindow = (request: Request | undefined) =>
  Boolean(g[key]) && request?.headers.get(WINDOW_HEADER) === "1";

function listen(listener: RequestListener, port: number): Promise<Server> {
  const server = createServer((req, res) => {
    delete req.headers[WINDOW_HEADER];
    listener(req, res);
  });
  return new Promise((resolve, reject) => {
    server.once("error", (e) => reject(new Error(`cannot open port ${port}: ${e.message}`)));
    server.listen(port, "0.0.0.0", () => resolve(server));
  });
}

function close(state: State) {
  state.server?.close();
  // The camera stream never ends by itself.
  state.server?.closeAllConnections();
  state.server = state.port = undefined;
}

/** Opens, moves or closes the shared server. On failure the old one stays. */
async function open(state: State, { share, port }: Sharing) {
  if (!share) close(state);
  else if (state.port !== port) {
    const server = await listen(state.listener, port);
    close(state);
    state.server = server;
    state.port = port;
  }
  state.error = "";
}

export async function setSharing(input: Sharing) {
  const state = g[key];
  if (!state) throw new Error("sharing is only available in the desktop app");
  const port = parsePort(input.port);
  if (port === null) throw new Error("Enter a port between 1024 and 65535");
  const sharing = { share: input.share === true, port };
  await open(state, sharing);
  saveSharing(sharing);
}

/** What the settings show in the app's window. */
export function sharingStatus() {
  const sharing = loadSharing();
  const addresses = Object.values(networkInterfaces())
    .flatMap((list) => list ?? [])
    .filter((a) => a.family === "IPv4" && !a.internal)
    .map((a) => `http://${a.address}:${g[key]?.port ?? sharing.port}`);
  return { ...sharing, addresses, error: g[key]?.error ?? "" };
}

/** Starts sharing as saved, and returns the listener for the app's window. */
export async function startDesktop(listener: RequestListener): Promise<RequestListener> {
  const state: State = (g[key] = { listener, error: "" });
  try {
    await open(state, loadSharing());
  } catch (e) {
    state.error = errorText(e); // shown in the settings
  }
  return (req, res) => {
    req.headers[WINDOW_HEADER] = "1";
    listener(req, res);
  };
}

/** For tests: closes the shared server and forgets the app. */
export function stopDesktop() {
  if (g[key]) close(g[key]);
  delete g[key];
}
