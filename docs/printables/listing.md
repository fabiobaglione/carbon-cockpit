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

Your Elegoo Centauri Carbon on your computer or phone: watch the print, pause it, start the next one. Free and open source.

## Description

Check on your print from the sofa. Carbon Cockpit puts your Elegoo Centauri Carbon on one screen, with the camera, the progress and the controls side by side. It stays on your home network and needs no account.

**What you can do**

- See how your print is going: camera, time left and when it will finish
- Pause, resume or stop it, and change the speed
- Send a sliced file to the printer and start it
- Pick which color goes where when you print with the CANVAS
- See what is loaded in each CANVAS slot, and load one into the nozzle
- Set temperatures, fans and the light
- Home and move the print head and bed

**Getting started**

1. Download it for Windows, macOS or Linux from the website.
2. Open it and go to **Settings**.
3. Press **Find my printer**, or type your printer's IP address.

Want it on your phone? Turn on **Settings → Share on my network** and open the address it shows. If you have a home server, there is a Docker image too.

**Good to know**

- It is made for the Centauri Carbon, and tested with firmware V1.4.49. The Centauri Carbon 2 is not supported.
- It is not a slicer: slice your model as usual, then send the `.gcode` file.
- There is no password, so anyone on your network who can open it can control the printer. Keep it on a network you trust.
- Windows and macOS will warn you the first time you open it, because the app is not signed.
- Before loading a CANVAS slot, clear the build plate: the app runs a short print to do it.
- If homing pauses to ask for a nozzle temperature, press the button the app shows to continue.
- Bed leveling, timelapse and the smooth plate options have not been tried on a real printer yet.
- CANVAS support is new, so keep an eye on your first multi-color print and tell me if a color is wrong.

Free and open source (MIT): https://github.com/fabiobaglione/carbon-cockpit

Screenshots use sample data and the camera image is a drawing. Not affiliated with or endorsed by Elegoo.

## Verification

The **Meta tag** check is already set up: the tag is in the `<head>` of `site/index.html`. Leave it there. Printables checks it daily and moves the app back to drafts if it is missing.
