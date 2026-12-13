<div align="center">

# 👁️ چشمِ کرکس | Cheshm-e Karkas

**A 3D First-Person Psychological Horror & Escape-Room Mystery**  
*Inspired by Edgar Allan Poe's "The Tell-Tale Heart"*

[![Play Live](https://img.shields.io/badge/Play_Live-game.archgu.ir-E8A246?style=for-the-badge)](https://game.archgu.ir)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Three.js](https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=three.js&logoColor=white)](https://threejs.org/)
[![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)

</div>

---

## 📖 About The Game

**Cheshm-e Karkas (چشمِ کرکس)** is a browser-based, first-person psychological horror and escape-room mystery set inside a decaying, rain-lashed mansion at midnight. Armed with a brass oil lantern and fragmented clues, you must explore interconnected rooms, uncover dark family secrets, and confront a creeping sense of guilt as reality itself begins to bend around you.

Designed from the ground up for the web without heavy external game engines, the game combines custom Three.js shaders, spatial 3D audio, non-Euclidean architectural shifts, and tactile puzzle mechanics into a cohesive narrative experience.

---

## ✨ Key Features

- **Atmospheric 3D Environments & Custom Shaders:** Procedurally textured rooms, dynamic dust particles reacting to lantern beams, custom slit-beam reveal shaders, and moody real-time lighting.
- **Tactile & Varied Escape-Room Puzzles:**
  - **Brass Lantern & Slit-Beam Mechanics:** Assemble the smoked lens and oil can to switch between closed, narrow-slit, and full-glow beam modes.
  - **The Four Paintings (`CanvasRotationPuzzle`):** Align nature-cycle canvases using real-world logic to unseal hidden passages.
  - **Library & Jigsaw Reconstruction:** Decipher reversed doctor notes, reconstruct torn archive scraps, and uncover hollow books.
  - **Old Kitchen Radio, Morse & Grandfather Clock:** Tune frequencies, decode Morse transmissions, and pry open hidden mechanisms.
  - **Attic Endgame & Non-Euclidean Hallways:** Solve a two-move chess endgame, decipher poetic floorboard riddles, and experience seamless non-Euclidean room loops and collapsing corridors.
- **Full Bilingual Support (Persian & English):** Native RTL Persian and LTR English localization across UI, voice-over subtitles, 3D inspectable documents, and hand-drawn hint sketches.
- **Progressive Child-Sketch Hint System:** Stuck on a puzzle? Request progressive, hand-drawn wax-crayon sketches tucked directly into your inventory notebook.
- **Accessibility & Performance Scaling:**
  - **6 Graphics Tiers** (`Potato`, `Low`, `Medium-Low`, `Medium`, `High`, and `Auto`) with predictive zone staging and memory disposal.
  - **Comfort & Accessibility Options:** Heart-condition / reduced-jumpscare mode, anxiety shake reduction, SDH (Deaf/Hard-of-Hearing) closed captions, brightness calibration, and full keybind remapping.
  - **Desktop & Mobile Ready:** Supports Pointer Lock + WASD on desktop and dual-zone touch controls + landscape orientation lock on mobile devices.

---

## 🎮 Controls

| Action | Desktop | Mobile |
| :--- | :--- | :--- |
| **Move** | `W` `A` `S` `D` / Arrow Keys | Left Virtual Joystick |
| **Look Around** | Mouse Move / Drag | Drag on Right Half of Screen |
| **Interact / Inspect** | `E` or Left Click | On-Screen Interact Button |
| **Toggle Lantern Mode** | `F` | On-Screen Lantern Button |
| **Crouch** | `C` or `Ctrl` | On-Screen Crouch Button |
| **Inventory & Notebook** | `I` | On-Screen Bag Button |
| **Pause / Settings / Hints** | `ESC` or `Tab` | On-Screen Pause Button |

---

## 🛠️ Tech Stack & Architecture

- **Core Engine:** Custom Three.js (`v0.187`) engine (`src/game/CheshmEngine.ts`) with zone lifecycle management (`zoneManager.ts`) and predictive asset staging (`predictiveStager.ts`).
- **UI & HUD:** React 19, TypeScript, Tailwind CSS v4, and Motion.
- **Audio Engine:** Spatial Web Audio / HRTF soundscape (`soundManager.ts` & `audio.ts`) with dynamic music ducking and synchronized voice dialogue (`voiceDialogueManager.ts`).
- **Build & Deployment:** Vite 8 with a custom virtual asset manifest plugin (`virtual:active-asset-manifest`) and automated GitHub Pages deployment via GitHub Actions.

---

## 🚀 Getting Started (Local Development)

### Prerequisites
- **Node.js** (v20 or higher recommended)
- **npm** or **bun**

### Installation & Run

1. **Clone the repository:**
   ```bash
   git clone https://github.com/<your-username>/<your-repo-name>.git
   cd <your-repo-name>
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Start the development server:**
   ```bash
   npm run dev
   ```
   The game will be available at `http://localhost:3000`.

4. **Build for production:**
   ```bash
   npm run build
   ```

---

## 📁 Project Structure

```text
src/
├── components/          # React UI overlays (MainMenu, GameHUD, Settings, Notebook, ChildDrawingHintPaper)
├── game/
│   ├── CheshmEngine.ts  # Main 3D game loop, physics, camera, lighting & state machine
│   ├── core/            # Puzzles, predictive stager, save manager, audio & hint systems
│   ├── kitchen/         # Kitchen radio, Morse & clock puzzle modules
│   ├── rooms/           # Procedural room builders (Living Room, Hallway, Study, Stairwell, Attic)
│   ├── audio.ts         # Low-level Web Audio synthesizer & spatial emitters
│   ├── lantern.ts       # Brass lantern rig & shader uniforms
│   ├── localization.ts  # Full Persian (FA) & English (EN) copy & SDH captions
│   └── textures.ts      # Procedural PBR texture generator
└── App.tsx              # Application shell, settings persistence & orientation handling
```

---

## 📄 License

This project is open-source for educational and portfolio purposes. All custom story assets, audio, and visual designs belong to the creator of **Cheshm-e Karkas**.
