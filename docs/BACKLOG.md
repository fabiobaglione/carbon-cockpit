# BACKLOG

## Done

- Scaffold: Fastify API with a read-only SDCP printer client, SolidJS status page.
- Status, attributes, raw JSON, message log, camera stream and collapsible raw data.
- Web UI in the CodeUI (Inkstone) design: islands for print, temperatures, fans, lights, machine and a full-width camera.

## Features

- Retest file list (258) and history (320, 321) on an idle printer, one command at a time. On firmware V1.4.49 they dropped the connection while printing and the printer later rebooted.
- Camera: confirm the stream shows in the browser (the server now adds `http://` to the URL).
- Confirm machine status 5 ("Leveling", seen during hotbed leveling) also covers other calibration steps, and record any other `CurrentStatus` values as they are seen.
- Print state labels: only 0 to 10 (resin spec) and 13 (printing) are known. Record the others as they are seen.
- Confirm on the real printer what `LightStatus.SecondLight` and `RgbLight` mean (the UI assumes chamber light and on when any value is above 0).
- Control commands: pause, resume, stop, start print, speed, fans, lights.
- Status history chart.
