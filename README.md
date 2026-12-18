# JARVIS Personal Intelligence MVP

A local-first, voice-ready personal assistant prototype built around the JARVIS product brief. It demonstrates briefing, task management, opportunity ranking, structured memory, approval-gated actions, settings, export, and a conversational interface.

## Run

```powershell
node server.js
```

Open http://localhost:3000.

## Features

- Persistent JSON data store
- Responsive briefing dashboard
- Task creation and completion
- Verified-opportunity presentation
- Editable/deletable personal memory
- Consequential-action approval queue
- Emergency autonomy pause
- Browser speech-recognition entry where supported
- Data export
- REST API

## Production gaps

This prototype intentionally uses deterministic local responses and sample data. Before production use, replace the in-memory adapter boundaries with authenticated connectors for Gmail/Outlook, Canvas, calendars, fitness, smart-home systems, vector memory, and a hosted LLM/real-time speech provider.

## Desktop wake-word mode

The browser cannot listen after it is closed. Run JARVIS as a desktop app to keep a hidden Electron tray process alive:

```powershell
npm.cmd install
npm.cmd run desktop
```

Closing the JARVIS window minimizes it to the system tray instead of ending the process. Say "Hey JARVIS" or "JARVIS" to restore the window and start voice capture.

Use the **Microphone on/off** control in the sidebar or say "JARVIS, stop listening" (also "mute the microphone" or "go quiet") to stop wake-word and active voice recognition. Text chat remains available while the microphone is off.
