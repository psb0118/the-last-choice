# THE LAST CHOICE

A browser-first, first-person psychological horror game built with Three.js, TypeScript, and Vite. The browser version is the source of truth; the project keeps game logic separate from its future desktop packaging layer.

## Play

- Live game: https://psb0118.github.io/the-last-choice/
- Recommended browser: current desktop version of Chrome or Microsoft Edge.
- Platform: desktop/laptop with a keyboard, mouse, and WebGL 2 support.
- Mobile touch controls are not implemented. Phones and tablets are not currently supported.

If the game does not start, update your browser and graphics driver, make sure hardware acceleration is enabled, and reload the page. The game uses WebGL, so a browser or device without WebGL 2 support cannot run it.

## Controls

| Input | Action |
| --- | --- |
| Click **게임 시작** | Start the game and capture the mouse |
| W / A / S / D | Move |
| Mouse | Look around |
| E | Inspect or interact with the highlighted object |
| N | Open or close the investigation notebook |
| Esc | Release the mouse / open the pause flow |
| Click **계속하기** | Resume and recapture the mouse |

When a reading panel is open, use its on-screen button to close it. Click the game view to recapture the mouse if it has been released.

## Current game

- Ten-day campaign with a daily investigation objective and a final-day evidence gate.
- Procedural abandoned bedroom, corridor, archive, and maintenance annex.
- Eight core evidence items plus optional maintenance investigations.
- First-person movement, collision, object targeting, puzzle interaction, and a multi-stage final conversation.
- Branching endings and locally stored run history.
- NPC responses that use recorded choices, evidence, investigation order, and previous-run history.
- World events including a delayed mirror silhouette, corridor shadow, changing room props, lighting changes, and procedural audio.

The environment is still made primarily from procedural geometry and lightweight generated surface textures. Some story anomalies are intentionally communicated through notebook or dialogue text; not every written anomaly has a matching physical world event yet. Visual quality and horror pacing remain active development areas.

## Performance notes

The renderer uses a low-power profile intended to remain usable on integrated graphics:
- Antialiasing is disabled.
- Device pixel ratio is capped at 0.7 in Performance mode and 0.9 in Balanced mode.
- Real-time shadow maps are disabled in Performance mode and enabled in Balanced mode.
- Lighting and textures are kept relatively lightweight.

Performance depends on the device, browser, resolution, and background applications. A stable 60 FPS is not guaranteed. Close demanding browser tabs and plug in a laptop when performance is poor.


### Optional performance measurement

Append `?perf=1` to the game URL to print a rolling 10-second performance summary in the browser developer console. It reports rendered FPS, average and 95th-percentile frame interval, average JavaScript update time, CPU render-submission time, draw calls, and triangles. The render-submission value is not GPU execution time; use the browser's performance/GPU profiling tools for actual GPU timing. Compare Performance and Balanced quality modes on the same device, browser, resolution, and scene, and record the results separately. This diagnostic is opt-in and does not add an in-game HUD or alter gameplay.

## Save data

Campaign progress and ending history are stored in the browser's local storage. They are local to the browser profile and are not synchronized between devices. Clearing site data can erase the save.

## Development

Requirements:
- Node.js 20.19+ or 22.12+
- npm

Install and run locally:

```bash
npm install
npm run dev
```

Run automated tests and production build:

```bash
npm test
npm run build
npm run preview
```

The GitHub Actions workflow runs tests and the production build before deploying the site to GitHub Pages.

## Architecture and desktop roadmap

The web build remains the single source of truth. Gameplay systems are implemented in TypeScript modules and rendered with Three.js. Electron or Tauri can be added later as a separate Windows packaging layer without maintaining a second copy of the game logic.

Desktop packaging is a roadmap item, not a currently released Windows executable. Before packaging, the game needs further gameplay, visual, accessibility, and performance validation.

## Known limitations

- Desktop keyboard-and-mouse controls only; no touch control scheme.
- Procedural placeholder-style environment art remains in use; licensed production assets have not been integrated.
- Horror events and their visual timing still require hands-on playtesting.
- Minimum/recommended hardware requirements have not been benchmarked formally.
- No Windows installer or Steam release is currently provided.
