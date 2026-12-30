<h1><picture><source media="(prefers-color-scheme: dark)" srcset="docs/logo-light.svg"><img src="docs/logo-dark.svg" alt="" width="40" height="40" align="absmiddle"></picture> Carbon Cockpit</h1>

Web UI for an Elegoo Centauri Carbon (SDCP over WebSocket, port 3030). Protocol notes: [docs/SDCP.md](docs/SDCP.md).

```sh
pnpm install
pnpm dev               # http://127.0.0.1:3000
```

Set the printer IP with the **Settings** button (**Find my printer** searches the network), or with `PRINTER_IP` in `.env` (see `.env.example`).

![Carbon Cockpit dashboard (sample data)](docs/screenshot.png)

The dashboard puts the camera beside the time left and the print controls, with the CANVAS slots under it and temperatures, fans and lights below. The **Print** page uploads a `.gcode` file and starts it, with bed leveling, timelapse, build plate and, with a CANVAS, the tray for each filament. **Debug** shows the printer's details, its errors and a message log. **Filament** can load a CANVAS slot into the nozzle: the app prints a short file that heats, swaps and purges, so the build plate must be empty. The app can also pause, resume and stop a print, set temperatures, speed, fans and the light, and home or jog the axes.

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

## Docker

Each release publishes `ghcr.io/fabiobaglione/carbon-cockpit` for amd64 and arm64.

```sh
docker compose -f docker/docker-compose.example.yml up -d   # http://<this machine>:3000
```

Or without Compose or a checkout:

```sh
docker run -d --init --restart unless-stopped -p 3000:3000 -v carbon-cockpit:/data ghcr.io/fabiobaglione/carbon-cockpit
```

- **Printer:** enter its IP in **Settings**, or set `PRINTER_IP` ([docker/docker-compose.example.yml](docker/docker-compose.example.yml), or `-e` with `docker run`). **Find my printer** needs `network_mode: host` (`--network host`, Linux only).
- **Access:** there is no login, and the commands above open port 3000 to your network (Docker bypasses `ufw`). To keep it to this machine, publish `127.0.0.1:3000:3000`.
- **Settings:** kept in the volume mounted on `/data`.
- **User:** the app runs as UID and GID 1000. With Compose, set `PUID` and `PGID` in your shell or in `docker/.env`; with `docker run`, use `--user 1234:5678`.
- **Update:** `docker compose -f docker/docker-compose.example.yml pull`, then `up -d` again. Add `--build` to `up` to build from your checkout instead.

**`EACCES: permission denied` when saving:** the app's user cannot write to `/data`, usually a folder from your machine or a volume first used under another UID. Give it to that user, with the UID and GID the app runs as:

```sh
sudo chown -R 1000:1000 ./data   # a folder mounted as ./data:/data
docker run --rm -v carbon-cockpit_config:/data alpine chown -R 1000:1000 /data   # the Compose volume
```

With `docker run` as above, the volume is named `carbon-cockpit`.

## Settings and hosting

The app runs as a web server or as a desktop app. In both, the server or app process connects to the printer, so the printer IP is the one reachable from that machine.

What you save in **Settings** goes to `config.json` on that machine (`~/.config/carbon-cockpit/` on Linux, under `XDG_CONFIG_HOME` if set; `~/Library/Application Support/` on macOS; `%APPDATA%` on Windows). A saved printer IP and mainboard ID win over `PRINTER_IP` and `PRINTER_MAINBOARD_ID`; saved domains are added to `ALLOWED_HOSTS`.

**Web server.** `HOST` and `PORT` come from the environment only. To reach it from other devices set `HOST=0.0.0.0`.

- There is no login: put your own protection in front (a VPN, or a proxy with authentication).
- A server outside your home network needs a route to the printer, such as a VPN. Set the mainboard ID if discovery does not get through.
- A proxy must accept large request bodies for printing (nginx: `client_max_body_size 512m`).
- Behind a proxy, pass the original `Host` header and list your domain in `ALLOWED_HOSTS`. The app must be at the root of its domain, not under a path. HTTP/2 avoids the browser's limit of about 6 connections, as each open camera holds one.
- In a container, mount a volume on the config folder (`/data` in the [Docker image](#docker)), or saved settings are lost with it.

**Desktop app.** **Settings → Share on my network** serves the app to other devices on a port you choose (3000 by default) and shows the address. Anyone on that network can control the printer. Sharing stops when you quit the app.

**Find my printer** broadcasts on the local network. A firewall on the app's machine can drop the answers (`ufw` does by default); typing the IP address still works. To let them in, for a `192.168.1.x` network: `sudo ufw allow proto udp from 192.168.1.0/24 port 3000`.

## Desktop app (Linux, macOS, Windows)

Download the installer for your system from the [releases](https://github.com/fabiobaglione/carbon-cockpit/releases): the `.dmg` for macOS (Apple silicon or Intel), the `-Setup.zip` for Windows, the AppImage for Linux. The macOS and Windows builds are not signed, so Gatekeeper and SmartScreen warn on the first launch. To build one yourself, run `sh desktop/build-installer.sh` on that OS (needs Bun); the result lands in `release/assets`.

### Linux

```sh
pnpm appimage   # builds release/CarbonCockpit-x86_64.AppImage
```

A downloaded AppImage must be made executable before you run it.

Running it needs x86_64, glibc 2.38 or newer (Ubuntu 24.04, Debian 13) and `webkit2gtk-4.1` from your distribution. If the window stays blank or misrenders, try `WEBKIT_DISABLE_DMABUF_RENDERER=0` (it is `1` by default). Building it needs Bun, zstd and curl.

## Security

The server has no authentication, so anyone who can open the app can control the printer, including heating it, moving its axes and starting prints: keep it on a trusted network (it binds to `127.0.0.1` by default).

The app opens only by IP address or as `localhost`, and changes are accepted only from its own page, to keep other websites out. To use a domain, open the app by IP address and add it with **Settings → Whitelist an IP or domain**, or list it in `ALLOWED_HOSTS`, comma-separated (`ALLOWED_HOSTS=nas.lan,printer.home`).

The browser only talks to the app, which relays the camera at `/video`: only the server needs to reach the printer.

This is an independent project, not affiliated with or endorsed by Elegoo.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Acknowledgements

The interface is built with [CodeUI](https://github.com/riccardoperra/codeui), the UI kit behind [CodeImage](https://github.com/riccardoperra/codeimage), by [Riccardo Perra](https://github.com/riccardoperra). Thank you for the components and the design system.

## License

[MIT](LICENSE)
