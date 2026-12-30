# Ella Odyssey — 3D Train Journey 🚂

![Ella Odyssey preview](preview.png)

A complete 3D endless-runner game built with **Next.js, React, TypeScript and Three.js**. Drive the famous Sri Lanka blue train on the Kandy–Ella line — through tea estates and pine forests, into tunnels, over the Nine Arches Bridge, past a waterfall, and into the sunset.

Everything is generated in code with Three.js primitives: no external 3D models, textures or audio files. Sounds (horn, pickup chimes, crashes) are synthesized live with the Web Audio API.

## Features

- **Full 3D world** — rolling green hills, tea terraces, pine trees, clouds, a moving sun, and a day → sunset → night → dawn sky cycle as you travel.
- **The blue train** — engine with chimney smoke particles, headlamp that switches on at night and in tunnels, and two carriages following behind.
- **Landmarks** — dark tunnels the train passes through, the Nine Arches Bridge over a valley, and a cliff waterfall.
- **Gameplay** — 3 lanes, collect gems ◆, stars ★ and tea leaves for points, dodge rocks and barriers. 3 lives, combo multiplier for consecutive pickups, screen shake and red flash on crash, brief invulnerability after a hit.
- **Speed control** — the train gently accelerates; boost or brake yourself. Live speedometer HUD.
- **3 camera views** — Chase, Side and Driver (press `C`).
- **Polished game UI** — glassmorphism HUD (score, distance, gems, combo, lives), start / pause / game-over screens, best score saved in `localStorage`.
- **Sound** — synthesized horn, pickup chimes that rise with your combo, and crash thuds. Toggle on/off.
- **Mobile friendly** — swipe to change lanes and control speed, or use the on-screen buttons.

## Controls

| Key | Action |
|---|---|
| `◀` `▶` or `A` / `D` | Switch lane |
| `▲` `▼` or `W` / `S` | Speed up / slow down |
| `Space` | Train horn 📯 |
| `C` | Change camera (Chase / Side / Driver) |
| `P` or `Esc` | Pause / resume |
| `Enter` | Start / restart |
| Swipe | Lane change & speed on mobile |

## How to Run Locally

You need [Node.js](https://nodejs.org) installed. Then:

```bash
# 1. Open the project folder in VS Code (or a terminal)
cd ella-odyssey-3d

# 2. Install dependencies (only needed the first time)
npm install

# 3. Start the development server
npm run dev
```

Then open **http://localhost:3000** in your browser and press **Start the Journey**.

To build for production:

```bash
npm run build
npm start
```

## Tech Stack

- **Next.js 15** (App Router) + **React 19**
- **TypeScript**
- **Three.js** for the 3D scene (procedural geometry, object pooling, shadows, fog)
- **Web Audio API** for synthesized sound — no audio files
- **localStorage** for the best score

## Project Structure

```
ella-odyssey-3d/
├── app/
│   ├── layout.tsx        # Page shell & metadata
│   ├── page.tsx          # Home page
│   └── globals.css       # Game UI styling (glassmorphism HUD)
├── components/
│   └── EllaGame.tsx      # The whole game: Three.js scene, gameplay, HUD
├── preview.png           # Preview image
├── package.json
└── README.md
```

## License

MIT License — Copyright (c) 2026 Sethumi Senethma. See [LICENSE](LICENSE).
