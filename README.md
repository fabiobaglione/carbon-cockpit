<h1><picture><source media="(prefers-color-scheme: dark)" srcset="docs/logo-light.svg"><img src="docs/logo-dark.svg" alt="" width="40" height="40" align="absmiddle"></picture> Carbon Cockpit</h1>

Web UI for an Elegoo Centauri Carbon (SDCP over WebSocket, port 3030). Protocol notes: [docs/SDCP.md](docs/SDCP.md).

```sh
pnpm install
pnpm dev               # http://127.0.0.1:3000
```

Set the printer IP with the **Settings** button. It is saved per user (`~/.config/carbon-cockpit/config.json` on Linux) and takes precedence over `PRINTER_IP`, which you can still set in `.env` (see `.env.example`).

![Carbon Cockpit dashboard (sample data)](docs/screenshot.png)

The dashboard puts the camera beside the time left and the print controls, with the CANVAS slots under it and temperatures, fans and lights below. The app also has a message log. It can pause, resume and stop a print, set temperatures, speed, fans and the light, and home or jog the axes.

## Requirements

- Node.js 24 or newer and pnpm (the exact version is pinned in `package.json`).
- An Elegoo Centauri Carbon on the same network. Without a printer IP the server starts with no printer, which is useful for UI work.

## Scripts

| Command          | What it does                    |
| ---------------- | ------------------------------- |
| `pnpm dev`       | The app with live reload        |
| `pnpm typecheck` | Type-check                      |
| `pnpm lint`      | Oxlint, with type-aware rules   |
| `pnpm format`    | Prettier (`format:check` in CI) |
| `pnpm test`      | Run the tests                   |
| `pnpm build`     | Production build (`dist/`)      |

## Production

```sh
pnpm build
pnpm start   # serves the UI and the server functions on PORT (default 3000)
```

## Desktop app (Linux, macOS, Windows)

Download the installer for your system from the [releases](https://github.com/fabiobaglione/carbon-cockpit/releases): the `.dmg` for macOS (Apple silicon or Intel), the `-Setup.zip` for Windows, the AppImage for Linux. The macOS and Windows builds are not signed, so Gatekeeper and SmartScreen warn on the first launch. To build one yourself, run `sh desktop/build-installer.sh` on that OS (needs Bun); the result lands in `release/assets`.

### Linux

```sh
pnpm appimage   # builds release/CarbonCockpit-x86_64.AppImage
```

Or download it from the [releases](https://github.com/fabiobaglione/carbon-cockpit/releases), make it executable and run it.

Running it needs x86_64, glibc 2.38 or newer (Ubuntu 24.04, Debian 13) and `webkit2gtk-4.1` from your distribution. If the window stays blank or misrenders, try `WEBKIT_DISABLE_DMABUF_RENDERER=0` (it is `1` by default). Building it needs Bun, zstd and curl.

## Status

The server has no authentication, so anyone who can open the app can control the printer, including heating it and moving its axes: keep it on a trusted network (it binds to `127.0.0.1` by default).

Changes (such as saving the printer IP) are accepted only from the app's own page, opened by IP address or as `localhost`, to keep other websites out. To use a domain, open the app by IP address and add it with **Settings → Whitelist an IP or domain**, or list it in `ALLOWED_HOSTS`, comma-separated (`ALLOWED_HOSTS=nas.lan,printer.home`).

This is an independent project, not affiliated with or endorsed by Elegoo.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Acknowledgements

The interface is built with [CodeUI](https://github.com/riccardoperra/codeui), the UI kit behind [CodeImage](https://github.com/riccardoperra/codeimage), by [Riccardo Perra](https://github.com/riccardoperra). Thank you for the components and the design system.

## License

[MIT](LICENSE)
