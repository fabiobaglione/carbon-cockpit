// Connect to the printer when the server starts, not on the first request.
import { getPrinter } from "./server/instance.ts";

if (!process.env.CARBON_COCKPIT_BUILD) getPrinter();
