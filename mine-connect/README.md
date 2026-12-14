# Mine Connect

Standalone assistance queue for a mine surface facility. A button press opens one request. A named person accepts it, and the request stays open until someone closes it.

This app does not share a server, port, or data file with Hublio wellness. Hublio stays on port 3000. Mine Connect uses port 3100.

## Run

```bat
cd C:\Projects\Hublio\mine-connect
node api\server.js
```

Or double-click `Start Mine Connect.bat` in this folder, or `Start Mine Connect.bat` in the Hublio folder.

Open http://localhost:3100

Demo secret for every account: `demo`

| Person | Email | Role |
|---|---|---|
| Thabiso Maboe | thabiso@surface.local | Duty supervisor, day shift |
| Kholofelo Mabilo | kholofelo@surface.local | Backup, day shift |
| Megan Wright | megan@surface.local | Control room |
| Johan Pretorius | johan@surface.local | Duty supervisor, night shift |
| Elize van der Merwe | elize@surface.local | Backup, night shift |

## What the first version does

- Register a fixed button against one facility and one request type. Issue and return a wearable against a test identifier.
- Receive a press, keep the event id, and attach a retry to the open job instead of opening a second one.
- Show the registered facility. For a wearable, show a permitted lookup and mark it stale or missing.
- Keep system receipt separate from a person accepting.
- Flag the named backup when the duty supervisor does not accept within the agreed interval.
- Hand unresolved requests to the next shift.
- Close with an outcome, a person responsible, and an optional debrief confirmation. Reopen if needed.
- Hold presses while a device is offline, then deliver them when it returns. Late events are flagged.
- Shift report and CSV. Facilities, device ids, test identifiers, and the staff who responded. No worker names.

## Out of scope

Emergency calls, underground use, hazardous areas, audio, and continuous tracking. A successful service trial here does not establish emergency reliability. No Flic gateway is connected; the Bench screen is the stand-in for a button event.
