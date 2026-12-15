# AGENTS.md

Carbon Cockpit: a web UI to view and control an Elegoo Centauri Carbon 3D printer (SDCP over WebSocket, port 3030). A pnpm workspace with `apps/server` (Fastify 5) and `apps/web` (SolidJS 2 + CodeUI). Run `pnpm install` first: it also links the Solid skills into `.agents/skills/`.

## Workflow

1. Branch from an up-to-date `origin/main`. Build only the ticket you were given ([backlog](docs/BACKLOG.md)).
   When a request spans several tickets, list the modules they share (API client, UI helpers, test helpers) and build those first, so each ticket reuses them instead of copying.
2. Make the smallest change that solves it. Remove before you add. For a bug, fix the root cause, not the symptom.
3. Verify: `pnpm typecheck && pnpm test && pnpm build`. Check the real result, and never delete or weaken a test to get green.
4. Open the merge request with the [template](.gitlab/merge_request_templates/Default.md).

## Navigating and editing code

This repo is indexed by CodeGraph. To locate or understand code, call `codegraph_codegraph_explore` before reading files. Edit with `edit`/`write`, never with python, `sed -i` or heredocs, and batch several `edit` calls in one turn.

## Documentation

Read the types in `node_modules` first. For web docs, `curl` the Markdown version of the page and read the whole file: web fetch tools return summaries with the middle cut out, and HTML pages come back unusable.

The printer speaks Elegoo SDCP v3 (UDP discovery on port 3000, JSON over WebSocket on `ws://<ip>:3030/websocket`). Read [docs/SDCP.md](docs/SDCP.md) before touching `apps/server/src/printer.ts`: the official spec is for resin printers and the Centauri Carbon differs from it. Check anything not listed there against the real printer.

## Server (`apps/server`)

- Each route group is a `FastifyPluginAsyncTypebox` in `src/routes/`, registered in `src/app.ts` under `/api`. Declare TypeBox schemas (`typebox`) for the request and the `response`.
- Node runs the `.ts` sources directly: use only erasable TypeScript (no `enum`, `namespace` or parameter properties) and import relative files with `.ts`.
- Test with `app.inject()` on `buildApp()`, as in `test/health.test.ts`.
- The printer sits behind the `Printer` interface in `src/printer.ts`. `buildApp({ printer })` takes it, so tests pass a stub and never need a real printer. `SdcpPrinter` is used only when `PRINTER_IP` is set (see `.env.example`); otherwise `NoPrinter`.

## Web (`apps/web`)

- Solid 2 is not Solid 1. Read [`.agents/skills/solid-2.0`](.agents/skills/solid-2.0/SKILL.md) before writing Solid code, and check signatures in [`solid-2.0-cheatsheet`](.agents/skills/solid-2.0-cheatsheet/SKILL.md). `src/ServerStatus.tsx` shows the data-fetching pattern.
- UI uses `@codeui/solid`. Follow the [agent reference](https://codeui-docs.pages.dev/docs/agents.md). Before using a component, read its props in `node_modules/@codeui/solid/dist/types/components/<Name>/<Name>.d.ts`, then `curl` its `.md` page (`https://codeui-docs.pages.dev/docs/components/<name>.md`) for usage. Read `node_modules/@codeui/solid/DESIGN.md` before building a screen. Check where a component will sit before choosing it: a `Sheet` is 24rem wide (`--cui-sheet-width`), and each section (`Group` in `src/ui.tsx`) is a flex item from 360px in a wrapping row, so wide tables need `TableScrollArea`. In short:
  - ready components first; `Stack` with `gap` for layout, `Text` for text;
  - only `var(--cui-*)` tokens in CSS, unlayered (resets go in the `reset` layer, see `src/index.css`);
  - every control has a `label` or `aria-label`;
  - `--cui-surface-panel` is the page, `--cui-surface-canvas` is the island (the names are inverted).
