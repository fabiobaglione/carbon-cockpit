# Contributing

Carbon Cockpit: a web UI for an Elegoo Centauri Carbon 3D printer (SDCP over WebSocket, port 3030). One SolidJS 2 app (CodeUI) built with `@solidjs/vite-plugin` in start mode: the browser UI and the server functions that talk to the printer ship together. Run `pnpm install` first.

## Workflow

1. Branch from an up-to-date `origin/main`. Build only what the issue asks for.
   When a change spans several issues, list the modules they share (API client, UI helpers, test helpers) and build those first, so each reuses them instead of copying.
2. Make the smallest change that solves it. Remove before you add. For a bug, fix the root cause, not the symptom.
3. Verify: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build` (`pnpm format` fixes formatting). Check the real result, and never delete or weaken a test to get green.
4. Open a pull request using the template. CI runs the same checks as step 3.

## Releases

Versions follow [semver](https://semver.org). To release, on an up-to-date `main`:

```sh
pnpm pkg set version=X.Y.Z   # bumps package.json
git commit -am "chore: release vX.Y.Z"                  # merge it through a PR
git tag vX.Y.Z && git push origin vX.Y.Z
```

The tag triggers `.github/workflows/release.yml`. It checks that the tag matches `package.json`, runs the CI checks, builds, smoke-tests each build, and publishes a GitHub Release with generated notes, the Linux AppImage, the macOS (arm64, x64) and Windows installers built by `desktop/build-installer.sh` on their own runners, and a tarball of the build output (runs with `node dist/server/node.js`, no install needed). It also pushes the container image (amd64 and arm64) to `ghcr.io`. Nothing is published unless every build passes. Pull requests do not build the installers: after a packaging change, run `gh workflow run release.yml --ref <branch>` to build them without a release; this pushes the container image tagged with the branch name.

## Documentation

Read the types in `node_modules` first. For web docs, `curl` the Markdown version of the page and read the whole file: web fetch tools return summaries with the middle cut out, and HTML pages come back unusable.

The printer speaks Elegoo SDCP v3 (UDP discovery on port 3000, JSON over WebSocket on `ws://<ip>:3030/websocket`). Read [docs/SDCP.md](docs/SDCP.md) before touching `src/server/printer.ts`: the official spec is for resin printers and the Centauri Carbon differs from it. Check anything not listed there against the real printer.

## Server (`src/server`, `src/api.ts`)

- The browser reaches the printer through server functions: `src/api.ts` starts with `"use server"` and exports async functions that the UI imports and calls like any function. The logic lives in `src/server/printer-api.ts`. A thrown error loses its message in production, so a command that can fail returns `{ error }` and the client unwraps it with `src/unwrap.ts`.
- A server function that changes anything runs through `command()` in `src/api.ts`, which checks the request origin. An action on the printer gets an entry in `ACTIONS` in `src/server/commands.ts`, with the states it is allowed in, and is sent with `runAction`. `Printer.request()` rejects with `AckError` on a non-zero `Ack`.
- Node runs the `.ts` sources directly in the tests: use only erasable TypeScript (no `enum`, `namespace` or parameter properties) and import relative files with `.ts`.
- Test `printerApi(printer)` with a stub, as in `test/printer-api.test.ts`.
- The printer sits behind the `Printer` interface in `src/server/printer.ts`. `src/server/instance.ts` holds the one connection of the process: `SdcpPrinter` for the IP saved from the UI (`src/server/config.ts`) or else `PRINTER_IP`, otherwise `NoPrinter`. Saving a new IP replaces the connection. `src/server-setup.ts` connects it when the server starts.

## Web (`src`)

- Solid 2 is not Solid 1: read the primer in `node_modules/solid-js/skills/solid-2.0/SKILL.md` and check signatures in `node_modules/solid-js/CHEATSHEET.md` (both ship with the package, so they always match the installed version); `skills/reactivity-diagnostics` explains reactivity warnings. `src/api.ts` and `src/App.tsx` show the data-fetching pattern.
- UI uses `@codeui/solid`. Follow the [CodeUI docs](https://codeui-docs.pages.dev). Before using a component, read its props in `node_modules/@codeui/solid/dist/types/components/<Name>/<Name>.d.ts`, then `curl` its `.md` page (`https://codeui-docs.pages.dev/docs/components/<name>.md`) for usage. Read `node_modules/@codeui/solid/DESIGN.md` before building a screen. Check where a component will sit before choosing it: a `Sheet` is 24rem wide (`--cui-sheet-width`), and each section (`Group` in `src/ui.tsx`) is a flex item from 360px in a wrapping row, so wide tables need `TableScrollArea`. The dashboard is the exception once the printer reports a status: `.layout.hero` in `src/index.css` is a grid (camera, filament, print, settings). In short:
  - ready components first; `Stack` with `gap` for layout, `Text` for text;
  - only `var(--cui-*)` tokens in CSS, unlayered (resets go in the `reset` layer, see `src/index.css`);
  - every control has a `label` or `aria-label`;
  - `--cui-surface-panel` is the page, `--cui-surface-canvas` is the island (the names are inverted).
