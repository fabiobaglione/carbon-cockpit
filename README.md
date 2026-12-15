<h1><picture><source media="(prefers-color-scheme: dark)" srcset="docs/logo-light.svg"><img src="docs/logo-dark.svg" alt="" width="40" height="40" align="absmiddle"></picture> Carbon Cockpit</h1>

Read-only web UI for an Elegoo Centauri Carbon (SDCP over WebSocket, port 3030). Protocol notes: [docs/SDCP.md](docs/SDCP.md).

```sh
pnpm install
cp apps/server/.env.example apps/server/.env   # set PRINTER_IP
pnpm dev                                        # API on :3000, web on :5173
```

![Carbon Cockpit dashboard (sample data)](docs/screenshot.png)

The page shows live status, the camera, a message log, and collapsible raw status and attributes.
