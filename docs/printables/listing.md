# Printables Apps listing

Text and images for [printables.com/app](https://www.printables.com/app) → **Add app**. The rules are in [Introducing Apps](https://www.printables.com/article/introducing-apps-a-new-home-for-3d-printing-tools-0dByyy5).

| Field    | Value                                                                                                        |
| -------- | ------------------------------------------------------------------------------------------------------------ |
| Name     | Carbon Cockpit for Elegoo Centauri Carbon                                                                    |
| App URL  | https://fabiobaglione.github.io/carbon-cockpit/ (the page in `site/`; a GitHub release link is not accepted) |
| Category | Printer management                                                                                           |
| Pricing  | Free                                                                                                         |
| Flags    | Open source, if the form offers it                                                                           |
| Images   | `01-cover.png` first (it becomes the preview), then `02` to `06` in order                                    |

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
- Printer details, printer errors and a log of the raw messages
- Find the printer on your network

**Install**

Download it from the website for Linux, macOS or Windows, open Settings and enter the printer's IP address. To use it from a phone, run the server version on a computer at home and open it in the phone's browser.

**Limits**

- Centauri Carbon only, developed against firmware V1.4.49. The Centauri Carbon 2 is not supported.
- It does not slice: it prints `.gcode` files you sliced elsewhere.
- There is no password. Anyone who can open the app can heat the printer, move it and start prints, so keep it on a trusted network.
- The macOS and Windows builds are not signed, so the system warns on the first launch.
- On firmware V1.4.49 homing can stop and wait for a nozzle temperature. The app shows a button to continue.
- CANVAS support is based on community protocol notes. Watch the first multi-color print and tell me if a slot is wrong.

Source (MIT): https://github.com/fabiobaglione/carbon-cockpit

Screenshots use sample data and the camera image is a drawing. Not affiliated with or endorsed by Elegoo.

## Steps

1. Publish `site/` at the App URL.
2. In the form, choose the **Meta tag** check and paste the tag into the `<head>` of `site/index.html`, where the comment marks the place. The file check does not suit this address: it needs `/.well-known/` at the root of the domain.
3. Publish the site again, click **Verify**, then **Submit for approval**.
4. Leave the tag in place. Printables checks it daily and moves the app back to drafts if it is missing.
