<h1><picture><source media="(prefers-color-scheme: dark)" srcset="docs/logo-light.svg"><img src="docs/logo-dark.svg" alt="" width="40" height="40" align="absmiddle"></picture> Carbon Cockpit</h1>

Read-only web UI for an Elegoo Centauri Carbon (SDCP over WebSocket, port 3030). Protocol notes: [docs/SDCP.md](docs/SDCP.md).

```sh
pnpm install
cp apps/server/.env.example apps/server/.env   # set PRINTER_IP
pnpm dev                                        # API on :3000, web on :5173
```

![Carbon Cockpit dashboard (sample data)](docs/screenshot.png)

The page shows live status, the camera, a message log, and collapsible raw status and attributes.

## Requirements

- Node.js 24 or newer and pnpm (the exact version is pinned in `package.json`).
- An Elegoo Centauri Carbon on the same network. Without `PRINTER_IP` the server starts with no printer, which is useful for UI work.

## Scripts

| Command          | What it does                     |
| ---------------- | -------------------------------- |
| `pnpm dev`       | API and web app with live reload |
| `pnpm typecheck` | Type-check both apps             |
| `pnpm lint`      | ESLint                           |
| `pnpm format`    | Prettier (`format:check` in CI)  |
| `pnpm test`      | Run the server tests             |
| `pnpm build`     | Production build of both apps    |

## Status

The UI only reads from the printer. Control commands are not implemented yet. The server has no authentication, so keep it on a trusted network (it binds to `127.0.0.1` by default).

This is an independent project, not affiliated with or endorsed by Elegoo.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Acknowledgements

The interface is built with [CodeUI](https://github.com/riccardoperra/codeui), the UI kit behind [CodeImage](https://github.com/riccardoperra/codeimage), by [Riccardo Perra](https://github.com/riccardoperra). Thank you for the components and the design system.

## License

[MIT](LICENSE)
