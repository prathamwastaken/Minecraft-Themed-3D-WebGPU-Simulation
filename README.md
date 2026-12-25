# Minecraft-Themed 3D WebGPU Simulation

An interactive, first-person 3D Minecraft-inspired world in the browser that syncs its **in-game climate, lighting, sky, and day/night cycle** with live real-world weather data.

Built with **Three.js** (`three/webgpu` + TSL shading nodes) and **Vite**, running on a **WebGPU** rendering pipeline.

**Live Demo:** [simulation.prathamwastaken.com](https://simulation.prathamwastaken.com)

---

## Features

- **Real-World Weather & Time Sync**
  - Auto-detects location via Browser Geolocation (falls back cleanly, with city search and autocomplete via OpenWeatherMap Geo & Weather APIs).
  - Drives in-game sun/moon position, local clock time, authentic lunar phases, sky tint, clouds, fog density, rain, snow, lightning/thunderstorms, and aurora visibility.
- **WebGPU & TSL Procedural Shaders**
  - Uses `THREE.WebGPURenderer` and `THREE.RenderPipeline` with bloom post-processing (`BloomNode`).
  - **Procedural Leaf Snow & Campfire Melt (`three/tsl`):** Accumulates snow selectively on upward-facing leaf surfaces (`normalWorld.y`) while melting snow smoothly within a configurable radius around the campfire.
- **Interactive First-Person Props**
  - **3D Clock & Torch** held in first-person view, synced to the target city's local time.
  - **3D Weather Almanac Book:** Toggleable in-hand UI displaying Current conditions, Hourly, Radar, Daily, Details, and Location tabs.
- **Dynamic Audio Soundscape**
  - Unlocked on entry (`ENTER WORLD`) with weather-reactive sound effects (rain intensity, thunder, wind/howling wind, campfire crackle, and UI clicks).
- **Selectable Terrain Detail**
  - Draco-compressed `.glb` landscape tiers (`low`, default, `ultra`) loaded via `GLTFLoader` + `DRACOLoader`.

---

## Controls

| Key / Input | Action |
| :--- | :--- |
| **`B`** | Toggle the 3D Weather Almanac Book |
| **`◄` / `►`** | Switch between Almanac Book tabs |
| **`H`** | Toggle first-person hands visibility |
| **Mouse Drag / Scroll** | Orbit / look around the scene (`OrbitControls`) |

---

## Tech Stack

- **3D / Graphics:** Three.js (`^0.185.1` — `three/webgpu`, `three/tsl`, `OrbitControls`, `GLTFLoader`, `DRACOLoader`)
- **Build Tool:** Vite (`^8.2.2`)
- **Weather & Geocoding:** OpenWeatherMap Current Weather, 5-Day Forecast, & Direct Geocoding APIs
- **Assets:** Draco-compressed `.glb` terrain & prop models, Minecraft-style font (`MinecraftRegular`), `.ogg` environmental audio

---

## Getting Started (Local)

### Prerequisites
- **Node.js** (18+ recommended)
- A **WebGPU-capable browser** (e.g., recent Chrome, Edge, or Chromium-based browser)

### Run Locally
```bash
git clone https://github.com/prathamwastaken/Minecraft-Themed-3D-WebGPU-Simulation.git
cd Minecraft-Themed-3D-WebGPU-Simulation
npm install
npm run dev
```

### Build for Production
```bash
npm run build
npm run preview
```

> **Note on API Key:** `src/weather.js` queries OpenWeatherMap directly from the client. If you fork or host your own copy, replace `API_KEY` in `src/weather.js` with your own OpenWeatherMap key.

---

## Project Structure

```text
├── index.html              # Entry screen, loading HUD, WebGPU canvas, controls hint
├── public/
│   ├── 3D models/          # Draco-compressed terrain tiers, clock, torch, and book models
│   ├── draco/              # Local Draco WASM/JS decoders
│   ├── sounds/             # Rain, thunder, wind, campfire, and UI .ogg audio
│   └── textures/           # Book UI pages and campfire sprite textures
├── src/
│   ├── main.js             # App boot, loading screen, keyboard & UI event wiring
│   ├── scene.js            # WebGPURenderer, RenderPipeline, TSL snow/melt shaders, scene loop
│   ├── weather.js          # Geolocation, city autocomplete, OpenWeatherMap fetch & sync
│   ├── celestial.js        # Sun/moon orbit, day/night lighting, lunar phase calculation
│   ├── clouds.js           # NodeMaterial cloud layer & atmospheric tinting
│   ├── fog.js              # Time-of-day & weather-responsive fog
│   ├── weatherFx.js        # Rain, snow, storm, and lightning effects
│   ├── aurora.js           # Aurora borealis & shooting stars
│   ├── campfire.js         # Campfire flame & smoke particles
│   ├── petals.js           # Sakura petal particles & lighting transitions
│   ├── hands.js / book.js / torch.js  # First-person held props & 3D Almanac Book
│   ├── audio.js            # Web Audio unlock, mute, and weather sound mixing
│   └── style.css           # Minecraft-styled HUD, loading bar, and overlays
└── docs/
    └── ARCHITECTURE.md     # Deeper module & rendering pipeline notes
```

---

## Further Reading

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for a breakdown of the WebGPU/TSL shader pipeline, weather-to-world mapping, and asset loading flow.
