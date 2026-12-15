# Carbon Cockpit

Read-only web UI for an Elegoo Centauri Carbon (SDCP over WebSocket, port 3030). Protocol notes: [docs/SDCP.md](docs/SDCP.md).

```sh
pnpm install
cp apps/server/.env.example apps/server/.env   # set PRINTER_IP
pnpm dev                                        # API on :3000, web on :5173
```

The page shows live status, raw status and attributes, the camera, a message log and LAN discovery.
