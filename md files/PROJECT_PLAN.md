# 🌲 Minecraft Weather: Project Blueprint & Beginner Learning Roadmap

## 🌟 1. Project Vision & Architecture

### 🎮 Core Concept
An interactive Minecraft-themed weather application. Real-world weather and local time are fetched dynamically and translated into an immersive, living Minecraft environment.

### 🌄 Scene Composition & World Options
* **Valley Overlook**: Expansive valley view with twin mountain ridges framing the horizon and trees in the foreground.
* **World Asset Pipeline Options**:
  1. **Direct Minecraft World Export (Mineways / `.glb`)**: Export an authentic Minecraft region with pre-culled interior faces and texture atlas.
  2. **Procedural Voxel Code**: Generate blocks directly in Three.js.
* **Dynamic Weather & Time**:
  * Gradual transitions (clear $\to$ rain $\to$ snow $\to$ storm).
  * Metro Exodus-style fast-forward sleeping timelapse for time/sun/moon sweeps.
  * Real-time snow accumulation on top-facing surfaces (leaves/ground).

---

## 🗺️ 2. Beginner-First Step-by-Step Learning Roadmap

We will build this in logical layers, mastering web fundamentals first before stepping into 3D:

```mermaid
graph TD
    A[Phase 1: Working 2D Weather Web App] --> B[Phase 2: Three.js Fundamentals From Scratch]
    B --> C[Phase 3: Building the Minecraft 3D Scene & Valley]
    C --> D[Phase 4: Weather Effects & Particle Systems]
    D --> E[Phase 5: Metro Exodus Timelapse & Snow Accumulation]
```

---

### 📍 Phase 1: The Core 2D Weather Web App (Current Focus)
* **Goal**: Build a fully functional, beautiful Minecraft-themed weather website first.
* **Steps**:
  1. **HTML Skeleton**: Create the search bar, city display, weather icon, temperature, time, and humidity/wind stats.
  2. **CSS Styling Masterclass**: Learn the Box Model (`margin`, `padding` TRBL rule, `border`, `box-shadow`) to create authentic pixel-art Minecraft GUI cards and buttons.
  3. **JavaScript & API Fetching**:
     - Connect to a free weather API (e.g., Open-Meteo).
     - Learn how `fetch()` and `async/await` work.
     - Search any city $\to$ parse temperature, weather condition code, wind, humidity, and local timezone.
     - Update the HTML dynamically with real live data.

---

### 📍 Phase 2: Three.js Fundamentals (Learning 3D From Scratch)
* **Goal**: Understand how 3D works without overwhelming math.
* **Steps**:
  1. The 3 Core Pillars of Three.js: **Scene** (World), **Camera** (Eyes), and **Renderer** (Canvas painter).
  2. The Render Loop (`requestAnimationFrame`).
  3. Creating your first 3D block: Geometry (shape) + Material (skin/texture) = Mesh (object).
  4. Moving, rotating, and scaling 3D objects in $(X, Y, Z)$ space.

---

### 📍 Phase 3: The 3D Minecraft Environment & Terrain
* **Goal**: Place the camera overlooking the valley and mountains.
* **Steps**:
  1. Load either an exported `.glb` model or procedural voxel blocks.
  2. Add lighting (Ambient light + Directional sunlight).
  3. Create the blocky Sun & Moon that orbit across the sky.

---

### 📍 Phase 4: Dynamic 3D Weather & Particles
* **Goal**: Bring the weather to life in 3D.
* **Steps**:
  1. Particle systems for falling Rain streaks and drifting Snow.
  2. Atmospheric distance fog and sky color changes based on live weather.
  3. Thunderstorm lighting flashes.

---

### 📍 Phase 5: Metro Exodus Timelapse & Advanced FX
* **Goal**: Polish and advanced cinematics.
* **Steps**:
  1. Fast-forward sun/moon sweeps during location/time changes.
  2. Dynamic snow accumulation on leaf blocks.
