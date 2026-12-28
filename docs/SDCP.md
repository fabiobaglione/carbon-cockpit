# SDCP v3 on the Centauri Carbon (FDM)

Sources: the official spec (<https://github.com/cbd-tech/SDCP-Smart-Device-Control-Protocol-V3.0.0>, written for CBD resin printers) and the community notes for the Centauri Carbon (<https://github.com/OpenCentauri/OpenCentauri/blob/main/docs/software/api.md>), which list where the printer differs. Where they disagree, the Centauri notes win. Re-fetch the raw files with `gh api -H "Accept: application/vnd.github.raw" repos/<owner>/<repo>/contents/<path>`.

Control commands, upload and print, and what OrcaSlicer and the printer's own web UI send are in [CONTROLS.md](CONTROLS.md).

## Connection

- Discovery: send the UDP string `M99999` to port 3000 (broadcast, or unicast to the printer IP). The reply is JSON with `Data.MainboardID`, `MainboardIP`, `Name`, `FirmwareVersion`.
- WebSocket: `ws://<ip>:3030/websocket`. The printer accepts about 5 clients at once, so keep one connection per server.
- Heartbeat: send the text `ping`, the printer answers `pong` (not JSON).
- Topics, with `<id>` the MainboardID: `sdcp/request/<id>` (we send), and `sdcp/response|status|attributes|error|notice/<id>` (we receive).

## Request envelope

```json
{
  "Id": "<uuid>",
  "Topic": "sdcp/request/<id>",
  "Data": {
    "Cmd": 0,
    "Data": {},
    "RequestID": "<uuid>",
    "MainboardID": "<id>",
    "TimeStamp": 1687069655,
    "From": 0
  }
}
```

`From`: 0 PC on the LAN, 1 PC via web, 2 web, 3 app, 4 server. The response carries `Data.Cmd`, `Data.RequestID` and `Data.Data.Ack` (0 is success).

## Commands we use or plan to use

| Cmd             | Purpose                            | Data                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0               | Refresh status                     |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 1               | Refresh attributes                 |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 128             | Start print                        | `{ Filename, StartLayer, Calibration_switch, PrintPlatformType, Tlp_Switch, slot_map }`, see [CONTROLS.md](CONTROLS.md#upload-and-print)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 129 / 130 / 131 | Pause / stop / continue            |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 258             | List files                         | `{ Url: "/usb/" or "/local/" }`; entries have `name`, `type` (0 folder, 1 file)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 259             | Delete files                       | `{ FileList: [], FolderList: [] }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 320 / 321       | History ids / task details         | `{ Id: [] }` for 321                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 324             | CANVAS trays (multi-filament unit) | `{}`; from the OrcaSlicer ElegooLink PR and community dashboards. Reply: `canvas_list[] { connected, tray_list[] { tray_id, status (0 empty, 1 loaded, 2 in use), filament_type, filament_name, brand, filament_color "#RRGGBB", min_nozzle_temp, max_nozzle_temp } }`, `active_canvas_id`, `active_tray_id`, `auto_refill`. `active_tray_id` followed the tray loads tried on our printer. The app sends it on each new connection, when the printer becomes idle, when a file is chosen for printing, on **Read trays again** and before loading a tray; no control commands for CANVAS are known on the Carbon (CC1) |
| 401             | Jog                                | `{ Axis, Step }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 402             | Home                               | `{ Axis }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 386             | Camera on or off                   | `{ Enable: 0 or 1 }`; the reply has `VideoUrl`, an MJPEG URL such as `http://<ip>:3031/video`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 403             | Light, speed, fans, temperatures   | one of `{ LightStatus }`, `{ PrintSpeedPct }`, `{ TargetFanSpeed: { ModelFan, AuxiliaryFan, BoxFan } }`, `{ TempTargetNozzle }`, `{ TempTargetHotbed }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

Upload: `POST http://<ip>:3030/uploadFile/upload`, multipart, 1 MB chunks, with `S-File-MD5`, `Check`, `Offset`, `Uuid`, `TotalSize` and `File`.

## Status (`sdcp/status/<id>`, key `Status`)

`CurrentStatus` is an array of machine states: 0 idle, 1 printing, 2 file transfer, 3 calibrating (exposure test on resin printers), 4 device self-check, 5 bed leveling (seen on firmware V1.4.49 while the printer levelled the hotbed: `CurrentStatus: [5]`, `PrintInfo.Status` 0, bed target 60 °C, nozzle target 180 °C). 8 is file checking and 9 is homing (the labels the printer's own web UI shows for them). 10 is unloading filament (seen on the Centauri Carbon); it probably covers loading too, as the web UI has a single "Incoming or outgoing materials" label (unverified). Seen on firmware V1.4.49: after a print the printer sat in `CurrentStatus: [9]` for over 15 minutes without moving, refused Stop (130) with `Ack: 1`, and answered home (402) with `Ack: 0` without homing. `PreviousStatus` is a single number.

The FDM fields are `TempOfNozzle`, `TempTargetNozzle`, `TempOfHotbed`, `TempTargetHotbed`, `TempOfBox`, `TempTargetBox`, `CurrenCoord` (a string `"x,y,z"`), `CurrentFanSpeed` (`ModelFan`, `AuxiliaryFan`, `BoxFan`), `LightStatus.SecondLight`, `RgbLight`, `ZOffset` and `PrintSpeed`.

`PrintInfo` has `Status`, `CurrentLayer`, `TotalLayer`, `CurrentTicks`, `TotalTicks`, `Filename`, `ErrorNumber` and `TaskId`. The spec has no `Progress` field, but firmware V1.4.49 sends one (see below): without it, compute it from the layers. The spec says ticks are milliseconds; on our printer they are seconds.

`PrintInfo.Status`: 0 idle, 1 homing, 2 dropping, 3 exposing (printing), 4 lifting, 5 pausing, 6 paused, 7 stopping, 8 stopped, 9 complete, 10 file checking. The value stays at the last one after a print ends.

## Attributes (`sdcp/attributes/<id>`, key `Attributes`)

`Name`, `MachineName`, `FirmwareVersion`, `XYZsize`, `NetworkStatus` (`wlan` or `eth`), `UsbDiskStatus`, `CameraStatus`, `Capabilities`, `SupportFileType` (`GCODE`), `RemainingMemory`, `MaximumVideoStreamAllowed`.

## Misspelled field names (use them as written)

`CurrenCoord`, `RelaseFilmState`, `MaximumCloudSDCPSercicesAllowed`.

## Observed on firmware V1.4.49 (real printer, while printing)

- Status carries extra fields: `PrintInfo.Progress` (percent), `PrintInfo.PrintSpeedPct`, `LightStatus.RgbLight`, `AmsConnectStatus`, `PlatFormType`, `TimeLapseStatus`. `PrintInfo.Status` is 13 while printing. `CurrentTicks` and `TotalTicks` are **seconds**.
- Attributes: `MaximumVideoStreamAllowed` is 4, `SupportFileType` is `gcode`, and `DevicesStatus` has `SgStatus` and the X, Y and Z motors.
- Command 386 replies `VideoUrl` **without a scheme** (`192.168.1.130:3031/video`). Prefix `http://`; the stream is `multipart/x-mixed-replace` MJPEG. The app relays it at `/video`.
- Command 258 (file list) makes the printer **close the WebSocket** for every path tried (`/local`, `/local/`, `/usb`, `/usb/`, `/`, `local`); an empty `Url` returns `Ack: -1`. Commands 320 gets no reply, and 321 closes the connection. Right after those probes the printer stopped answering on ports 3030, 3031 and UDP 3000 (it still answered ping), so these commands probably crash its SDCP service on this firmware (a later reboot supports this). Do not send them while a print is running; the app does not expose them.

## Not covered

The Centauri Carbon 2 uses MQTT instead of this WebSocket protocol, so none of this applies to it.
