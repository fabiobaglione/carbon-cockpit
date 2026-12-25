// Connect to the printer when the server starts, not on the first request.
import { startDesktop } from "./server/desktop.ts";
import { getPrinter } from "./server/instance.ts";

if (!process.env.CARBON_COCKPIT_BUILD) getPrinter();

// desktop/main.ts is built apart from the app and reaches it through this.
Object.assign(globalThis, { [Symbol.for("carbon-cockpit.desktop")]: startDesktop });
