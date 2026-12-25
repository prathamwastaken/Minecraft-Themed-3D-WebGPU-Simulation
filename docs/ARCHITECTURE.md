# Architecture & Technical Notes

This document explains how the browser simulation maps live weather and time data onto a 3D WebGPU scene.

---

## 1. Startup & Asset Preloading Flow (`index.html` + `src/main.js`)

1. **Entry Prompt (`ENTER WORLD`):** Browsers block audio playback until a user gesture occurs. Clicking `ENTER WORLD` unlocks the audio context (`unlockAudioOnInteraction()`) while terrain and shaders preload in the background.
2. **Loading Progress:** `initScene()` reports incremental progress while initializing `WebGPURenderer`, loading Draco-compressed `.glb` terrain, and warming up atmospheric systems.
3. **Initial Weather Sync:** `initWeatherApp()` requests browser geolocation (`navigator.geolocation`) and falls back to a default city (`Mumbai`) if permission is denied.

---

## 2. WebGPU Rendering & TSL Shaders (`src/scene.js`)

- **Renderer:** Uses `THREE.WebGPURenderer` bound to `#webGPU-canvas` (`await renderer.init()`), paired with `THREE.RenderPipeline` and `bloom` (`three/addons/tsl/display/BloomNode.js`) when shader bloom mode is enabled.
- **Tone Mapping:** Switches dynamically between `ACESFilmicToneMapping`, `NeutralToneMapping`, and `NoToneMapping`.
- **TSL Procedural Snow Accumulation & Campfire Melt:**
  - `createSnowBlendedMaterial(mat)` filters materials whose names include `leaves` / `leaf`.
  - Computes an upward surface mask via `smoothstep(0.70, 0.92, normalWorld.y)` so snow settles on top faces of foliage while leaving trunks, sides, and stone untouched.
  - Computes horizontal distance to the campfire (`positionWorld.xz.distance(campfirePosUniform.xz)`) and blends a melt falloff (`smoothstep(1.8, campfireMeltRadius, distToFire)`) driven by uniform values (`snowAccumulationUniform`, `campfireMeltRadius`).

---

## 3. World & Atmosphere Modules (`src/`)

| Module | Responsibility |
| :--- | :--- |
| `weather.js` | Fetches current conditions, 5-day forecast, and city autocomplete suggestions from OpenWeatherMap; computes target city local time from timezone offset and updates the 3D Almanac Book & scene state. |
| `celestial.js` | Drives sun and moon orbital angles from time of day and calculates lunar phase indices (`setMoonPhaseForDate`). |
| `clouds.js` | Renders cloud geometry using NodeMaterial compatible with WebGPU transparency sorting and atmospheric color transitions. |
| `fog.js` | Adjusts fog density and color across day/night transitions and weather severity (with manual override support). |
| `weatherFx.js` | Controls rain, snow intensity, and storm/lightning state. |
| `aurora.js` | Manages night-sky aurora intensity/auto-visibility and shooting star triggers. |
| `campfire.js` & `petals.js` | Animate campfire flame/smoke sprites and ambient cherry blossom petals. |
| `hands.js`, `book.js`, `torch.js` | Manage first-person held camera-space props (clock, torch, and interactive 6-tab Weather Almanac Book + numeric transform gizmo HUD). |
| `audio.js` | Handles mute state, output device selection, UI click SFX, and ambient weather audio loops. |

---

## 4. Terrain Asset Tiers (`public/3D models/`)

Multiple landscape `.glb` tiers (`mountain_landscape_low.glb`, `mountain_landscape.glb`, `mountain_landscape_ultra.glb`) are decoded client-side via `DRACOLoader` using the local decoder files in `public/draco/`.
