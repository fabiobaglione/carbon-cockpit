# Controlling the Centauri Carbon (CC1)

Research notes for adding controls to Carbon Cockpit, collected on 2026-12-16. The connection, envelope and status basics are in [SDCP.md](SDCP.md). None of this applies to the Centauri Carbon 2.

## Sources and how much to trust them

In descending order of trust:

1. **Logs**: OrcaSlicer 2.5.4 debug logs (`~/.config/OrcaSlicer/log/`) of real uploads and print starts against our printer.
2. **Printer UI**: the JS of the web page our printer serves at `http://<ip>/` (also what OrcaSlicer shows in its Device tab). Read statically, the commands were not sent by us. Bundles at the time: `main.f1485af82d8237b5b3c1.js` (command enum, envelope) and `25.a66e4a8918f0e5d04852.js` (control panel), listed by `runtime.*.js`. Look there first for anything missing here.
3. **OrcaSlicer**: [`ElegooLink.cpp` at v2.5.4](https://github.com/OrcaSlicer/OrcaSlicer/blob/v2.5.4/src/slic3r/Utils/ElegooLink.cpp).
4. **OpenCentauri**: [community API notes](https://github.com/OpenCentauri/OpenCentauri/blob/main/docs/software/api.md).
5. **Other clients**: [elegoo-homeassistant](https://github.com/danielcherubini/elegoo-homeassistant), [Centauri-Dashboard](https://github.com/AJMakesStuff/Centauri-Dashboard), [CarbonProxy](https://github.com/c0deirl/CarbonProxy).

"Seen in a source" is not "tested by us". Proven on our printer: upload and start print (`128`, with leveling, plate and timelapse at 0), home and jog (`402`, `401`), a nozzle target (`403`) and `slot_map` with a single `T0` (see [Loading a CANVAS tray](#loading-a-canvas-tray)).

## Controls

| Control                 | Cmd | `Data`                                                                       | Evidence                                         | Notes                                                                                                                                                                   |
| ----------------------- | --- | ---------------------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Start print             | 128 | see [Upload and print](#upload-and-print)                                    | Logs, printer UI, Orca, OpenCentauri             | 11 logged starts, all `Ack: 0`                                                                                                                                          |
| Pause                   | 129 | `{}`                                                                         | Printer UI, OpenCentauri, HA                     |                                                                                                                                                                         |
| Stop                    | 130 | `{}`                                                                         | Printer UI, OpenCentauri, HA                     | Destructive: confirm first                                                                                                                                              |
| Resume                  | 131 | `{}`                                                                         | Printer UI, OpenCentauri, HA                     |                                                                                                                                                                         |
| Jog                     | 401 | `{ "Axis": "X", "Step": 10 }`                                                | Printer UI                                       | `Axis` is `X`, `Y` or `Z`. `Step` is signed mm; the UI offers 0.1, 1, 10, 100. The UI blocks it while `CurrentStatus` contains 1                                        |
| Home                    | 402 | `{ "Axis": "XYZ" }`                                                          | Printer UI, HA                                   | `Axis` is `X`, `Y`, `Z` or `XYZ`. Blocked while printing, like jog. CarbonProxy sends 140 instead; the printer UI says 402                                              |
| Chamber light           | 403 | `{ "LightStatus": { "SecondLight": 1 } }`                                    | Printer UI, HA, Centauri-Dashboard               | The UI sends back the whole `LightStatus` object from the status, modified                                                                                              |
| RGB light               | 403 | `{ "LightStatus": { "RgbLight": [255, 255, 255] } }`                         | HA                                               | HA sends it together with `SecondLight`. Unclear whether the CC1 has an RGB light                                                                                       |
| Fans                    | 403 | `{ "TargetFanSpeed": { "ModelFan": 100, "AuxiliaryFan": 70, "BoxFan": 0 } }` | Printer UI, OpenCentauri, HA, Centauri-Dashboard | 0–100. The UI always sends all three (from `CurrentFanSpeed`); HA and Centauri-Dashboard send a single key. UI steps by 10; its toggles turn a fan on at 100, aux at 70 |
| Print speed             | 403 | `{ "PrintSpeedPct": 100 }`                                                   | Printer UI, OpenCentauri, HA                     | Presets: Silent 50, Balanced 100, Sport 130, Ludicrous 160. HA clamps to 0–160                                                                                          |
| Nozzle target           | 403 | `{ "TempTargetNozzle": 210 }`                                                | Printer UI, HA, Centauri-Dashboard               | HA and Centauri-Dashboard cap at 320 °C. The UI asks for confirmation                                                                                                   |
| Bed target              | 403 | `{ "TempTargetHotbed": 60 }`                                                 | Printer UI, HA, Centauri-Dashboard               | HA and Centauri-Dashboard cap at 110 °C. The UI asks for confirmation                                                                                                   |
| Resume after power loss | 135 | `{ "action": 1 }`                                                            | Printer UI                                       | 1 resumes, 0 discards. The UI offers it when command 134 replies `Ack: 1`                                                                                               |
| Timelapse on/off        | 387 | `{ "Enable": 1 }`                                                            | Printer UI (enum only), OpenCentauri             | Not needed for a new print: use `Tlp_Switch` on 128                                                                                                                     |
| Skip preheating         | 133 | `{}`                                                                         | OpenCentauri, HA (constant only)                 | Not in the printer UI's enum                                                                                                                                            |
| Stop material feeding   | 132 | `{}`                                                                         | OpenCentauri, HA (constant only)                 | Not in the printer UI's enum. Unclear what it does on FDM                                                                                                               |
| Rename printer          | 192 | `{ "Name": "..." }`                                                          | Printer UI (enum only), OpenCentauri             |                                                                                                                                                                         |

**Homing (402) over SDCP stalls.** Seen on firmware V1.4.49 (2026-12-16): a home sent from this app or from the printer's own web UI leaves the printer in `CurrentStatus: [9]` (homing) without finishing, for minutes. Setting a nozzle target (403, `TempTargetNozzle: 40`) while it was stalled made it carry on: it set the target to 140 itself, finished homing, went back to `[0]` and set the target to 0. Home X and Home Y do the same as home all, including the heating to 140. Do not cancel the heating while it homes. A jog (401) before any homing is refused with `Ack: 3` ("Please zero the moving axis before moving"; the printer UI's codes are in `assets/i18n/network-en.json`, `axisError`). After a completed home, jog works. The bed is the Z axis: a positive Z step moves it down, away from the nozzle.

## Upload and print

What OrcaSlicer does, in order.

### 1. Upload

`POST http://<ip>:3030/uploadFile/upload`, `multipart/form-data`, one request per 1 MiB (1048576 bytes) chunk, sequentially. The printer UI posts to the same path on port 80.

| Field        | Value                                       |
| ------------ | ------------------------------------------- |
| `Check`      | `1`                                         |
| `S-File-MD5` | MD5 of the whole file                       |
| `Offset`     | Byte offset of this chunk                   |
| `Uuid`       | One UUID per file, the same for every chunk |
| `TotalSize`  | Size of the whole file in bytes             |
| `File`       | The chunk, with the target filename         |

Success is HTTP 200 with a JSON body whose `code` is `"000000"`. A failure has another `code` and `messages: [{ field, message }]`; OpenCentauri lists -1 offset error, -2 offset mismatch, -3 file open failed, -4 unknown.

### 2. Wait for the file check

Orca waits 1 s, then sends command 0 and reads the status. While `CurrentStatus` contains `8`, it waits 1 s and asks again, for up to 60 s. Once 8 is gone it waits another 1 s before starting.

`8` is **file checking**, and it shows up as `[8]` in our logs.

### 3. Start

Command 128, then wait up to 30 s for the response with `Cmd: 128` (the default 5 s timeout of `Printer.request()` is too short).

```json
{
  "Filename": "/local/my-part.gcode",
  "StartLayer": 0,
  "Calibration_switch": 0,
  "PrintPlatformType": 0,
  "Tlp_Switch": 0
}
```

| Field                | Meaning                                            | Values                                                                                   |
| -------------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `Filename`           | Path on the printer, **with the `/local/` prefix** |                                                                                          |
| `StartLayer`         | First layer                                        | `0`                                                                                      |
| `Calibration_switch` | Bed leveling before the print                      | 0 off, 1 on                                                                              |
| `PrintPlatformType`  | Build plate                                        | 0 textured PEI (side A), 1 smooth / PC (side B)                                          |
| `Tlp_Switch`         | Timelapse                                          | 0 off, 1 on                                                                              |
| `slot_map`           | CANVAS only: which tray feeds each tool            | `[{ "t": 0, "canvas_id": 0, "tray_id": 1 }]`. From the printer UI, Orca does not send it |

All 11 logged starts used `0 / 0 / 0` and no `slot_map`. Leveling on, timelapse on, the smooth plate and a `slot_map` with several tools are not yet seen working on our printer.

In `slot_map`, `t` is the tool number of the G-code (`T0`, `T2`, ...), with an entry for each tool the file uses, and `tray_id` counts from 0. The printer's own UI numbers `t` by position in the file details it gets from command 260; the tool number is what [OrcaSlicer PR 18178](https://github.com/OrcaSlicer/OrcaSlicer/pull/18178) sends, tried there on a CC1 with a single-filament print. A file that skips a tool number is the case to check.

Carbon Cockpit does this from `POST /upload` (`src/server/upload.ts`).

`Ack` values:

| Ack | Meaning                           |
| --- | --------------------------------- |
| 0   | OK                                |
| 1   | Printer busy                      |
| 2   | File not found                    |
| 3   | MD5 check failed                  |
| 4   | File I/O error                    |
| 5   | Invalid resolution                |
| 6   | Unknown file format               |
| 7   | File is for another printer model |

## Files and history

All of these are in the printer UI. **258, 320 and 321 probably crashed our printer's SDCP service when we probed them** (firmware V1.4.49, see [SDCP.md](SDCP.md)).

| Purpose          | Cmd | `Data`                                                           |
| ---------------- | --- | ---------------------------------------------------------------- |
| Rename file      | 257 | Not extracted yet                                                |
| List files       | 258 | `{ "Url": "/local" }`                                            |
| Delete files     | 259 | `{ "FileList": [], "FolderList": [] }` (shape from OpenCentauri) |
| File details     | 260 | Not extracted yet (enum only)                                    |
| History ids      | 320 | `{}`, replies `HistoryData: [ids]`                               |
| History details  | 321 | `{ "Id": [ids] }`, the UI sends it 2 s after the 320 reply       |
| Delete history   | 322 | `{ "Id": [ids] }`                                                |
| Timelapse videos | 323 | Not extracted yet (enum only)                                    |

The printer UI also downloads files with a plain `GET http://<ip>:80<path of the file>`.

Open question: why the UI can use 258 when our probes crashed the printer. Differences between its envelope and ours are listed below, but none is known to be the cause. Test only with the printer idle and someone next to it.

## Envelopes

How each client fills the request envelope:

| Field         | Carbon Cockpit      | Printer UI             | OrcaSlicer       |
| ------------- | ------------------- | ---------------------- | ---------------- |
| `Id`          | 32 hex chars        | `""` in the serializer | `""`             |
| `Topic`       | `sdcp/request/<id>` | omitted                | omitted          |
| `RequestID`   | 32 hex chars        | UUID without dashes    | UUID with dashes |
| `MainboardID` | the real id         | `""` by default        | `""`             |
| `TimeStamp`   | seconds             | milliseconds           | milliseconds     |
| `From`        | 0                   | 1                      | 1                |

Quirk: in the responses to Orca's requests, the echoed `RequestID` has a stray `\u0001` appended to its 36 characters. We match responses by `RequestID`, so keep sending the 32-character form.

## Command enum from the printer UI

```
0   GET_PRINTER_STATUS              258 GET_PRINTER_FILE_LIST
1   GET_PRINTER_ATTR                259 DELETE_PRINTER_FILE_LIST
64  SEND_PRINTER_DISCONNECT         260 GET_PRINTER_FILE_DETAIL
128 SEND_PRINTER_START_PRINT        320 GET_PRINTER_HISTORY_ID
129 SEND_PRINTER_SUSPEND_PRINT      321 GET_PRINTER_TASK_DETAIL
130 SEND_PRINTER_STOP_PRINT         322 DELETE_PRINTER_HISTORY
131 SEND_PRINTER_RESTORE_PRINT      323 GET_PRINTER_HISTORY_VIDEO
134 GET_BLACKOUT_STATUS             324 GET_MATERIAL_DATA
135 SEND_BLACKOUT_ACTION            386 EDIT_PRINTER_VIDEO_STREAMING
192 SEND_PRINTER_EDIT_NAME          387 EDIT_PRINTER_TIME_LAPSE_STATUS
255 SEND_PRINTER_SEND_FILE_END      401 EDIT_PRINTER_AXIS_NUMBER
257 EDIT_PRINTER_FILE_NAME          402 EDIT_PRINTER_AXIS_ZERO
                                    403 EDIT_PRINTER_STATUS_DATA
                                    503 GET_FILE_COLOR_DATA
```

## No known way over SDCP

- Raw G-code
- Setting the Z offset (it is only reported)
- A chamber temperature target (the CC1 has no chamber heater)
- Running a bed mesh calibration on its own (only as `Calibration_switch` on a print start)
- Excluding objects from a running print
- A CANVAS load or unload command (loading works through a print file, see [Loading a CANVAS tray](#loading-a-canvas-tray)), or editing a slot's filament

Tried on 2026-12-27 with the printer idle (stock firmware, V1.4.49 when last recorded): `1024` (load filament) and `1025` (unload), each sent once with `Data: {}`. Neither got a response, the reported status and nozzle target did not change, and the printer kept answering. The numbers come from [pycentauri's notes](https://github.com/bjan/pycentauri/blob/main/docs/PROTOCOL.md), which list them as commented out in Elegoo's SDK and warn that unrecognised commands sent in quick succession crash the printer's control service and any running print. The printer's own web page offers no filament controls either.

## Loading a CANVAS tray

Upload and start a G-code file with `slot_map` mapping `T0` to the tray. The file homes, heats and runs `M6211 A1 L200 T0 Q<temp> R<temp> S<temp>` then `T0`, as Elegoo's slicer profile does (`src/server/load.ts`).

Run twice on our printer on 2026-12-27 (V1.4.49), at 230 °C, judged from the reported state:

- Nothing loaded to slot 3: `active_tray_id` went from -1 to 2, in about 3 minutes.
- Slot 3 to slot 2: `active_tray_id` went 2, -1, 1, so it unloaded and loaded, in about 6 minutes. `PrintInfo.Status` showed 6 (paused) for about 16 s; the cause is unknown.

The app uses at least 250 °C, as the touchscreen does, even for PLA and TPU; loading at 250 °C has not been run from the app yet.

Unloading without loading another tray is still not possible.

## Plan

Agreed order of work as proposed on 2026-12-16; 0 to 4 are done; 5 is built, with a manual workaround for the homing stall; of 6, CANVAS slot mapping is built. First milestone: 0–2.

0. **Foundation**: a command layer that treats `Ack != 0` as an error (today `request()` resolves on any Ack), gates actions by printer state, and checks the request origin. The server has no auth, so once it can write, a web page open in the browser could try to drive the printer.
1. **Print control**: pause, resume, stop with a confirmation.
2. **Upload and print**: drop a `.gcode`, pick leveling / plate / timelapse, show upload and file-check progress.
3. **Live tuning**: light, speed presets, the three fans.
4. **Temperatures**: nozzle and bed, clamped on the server, with a confirmation.
5. **Motion**: home and jog, idle only. See the note on homing under [Controls](#controls).
6. **Later**: power-loss resume, CANVAS slot mapping, file browser and history (after the crash is understood).
