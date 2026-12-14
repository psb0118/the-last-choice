# THE LAST CHOICE

A browser-first, first-person psychological horror prototype built with Three.js, TypeScript, and Vite. The project is structured so the same game can later be packaged for Windows with Electron or Tauri.

## Requirements

- Node.js 20.19+ or 22.12+
- npm

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (usually http://localhost:5173).

## Controls

- Click **게임 시작** to lock the mouse and enter the game.
- WASD: move
- Mouse: look
- E: inspect / interact
- Esc: release the mouse

## Current prototype

- Procedural 3D abandoned bedroom and hallway
- First-person movement with collision bounds
- Inspectable photograph, clock, mirror, note, and door
- A first story choice with persistent local save
- A short cinematic camera glance when the story choice is revealed
- Atmospheric lighting, fog, and procedural ambient audio

All current environment art is procedural placeholder geometry. Replaceable licensed models, textures, and sound assets can be added as the project grows.

## Build

```bash
npm run build
npm run preview
```

## Desktop packaging roadmap

The browser build is the source of truth. After gameplay is stable, add Electron or Tauri as a separate packaging layer. Do not duplicate game logic for the desktop build.
