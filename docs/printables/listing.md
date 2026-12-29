# Printables Apps listing

Text and images for [printables.com/app](https://www.printables.com/app) → **Add app**. The rules are in [Introducing Apps](https://www.printables.com/article/introducing-apps-a-new-home-for-3d-printing-tools-0dByyy5).

| Field    | Value                                                                                                        |
| -------- | ------------------------------------------------------------------------------------------------------------ |
| Name     | Carbon Cockpit for Elegoo Centauri Carbon                                                                    |
| App URL  | https://fabiobaglione.github.io/carbon-cockpit/ (the page in `site/`; a GitHub release link is not accepted) |
| Category | Printer management                                                                                           |
| Pricing  | Free                                                                                                         |
| Flags    | Open source, if the form offers it                                                                           |
| Images   | `01-cover.png` first (it becomes the preview), then `02`, `07`, and `03` to `06`                             |

## Summary

Watch and control your Elegoo Centauri Carbon from your computer or phone. Free and open source.

## Description

Carbon Cockpit puts your Elegoo Centauri Carbon on one screen: the print, the camera and the controls. It connects over your local network and needs no account.

**Features**

- Print progress, layer, time left, finish time and camera
- Upload a G-code file and start it, with bed leveling, timelapse and build plate options
- Choose the CANVAS tray for each filament of a print
- Pause, resume, stop and the four speed modes
- Nozzle and bed temperature, three fans, chamber light
- Homing and jogging in 0.1 to 50 mm steps
- Material, color and temperature range of each CANVAS slot
- Load a CANVAS slot into the nozzle
- Printer details, printer errors and a log of the raw messages
- Find the printer on your network

**Install**

Download it from the website for Linux, macOS or Windows, open Settings and enter the printer's IP address. To use it from a phone, run the server version or the Docker image on a computer at home and open it in the phone's browser.

**Limits**

- Centauri Carbon only, developed against firmware V1.4.49. The Centauri Carbon 2 is not supported.
- It does not slice: it prints `.gcode` files you sliced elsewhere.
- Bed leveling, timelapse and the smooth plate options have not been tried on a real printer yet.
- There is no password. Anyone who can open the app can heat the printer, move it and start prints, so keep it on a trusted network.
- The macOS and Windows builds are not signed, so the system warns on the first launch.
- On firmware V1.4.49 homing can stop and wait for a nozzle temperature. The app shows a button to continue.
- CANVAS support is based on community protocol notes. Loading a slot prints a short file, so the build plate must be empty. Watch the first multi-color print and tell me if a slot is wrong.

Source (MIT): https://github.com/fabiobaglione/carbon-cockpit

Screenshots use sample data and the camera image is a drawing. Not affiliated with or endorsed by Elegoo.

## Verification

The **Meta tag** check is already set up: the tag is in the `<head>` of `site/index.html`. Leave it there. Printables checks it daily and moves the app back to drafts if it is missing.
