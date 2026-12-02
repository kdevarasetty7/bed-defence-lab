# 08 · Bed Lab — Build a Bed Defence

An interactive BedWars bed-defense calculator and cross-section visualizer built to calculate exact break times with bare hands, tools, Efficiency enchantments, and TNT blast counts.

## Tech Stack
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS v4, SVG
- **Graphics Shader:** WebGL + GLSL (`frontend/src/shader.glsl`)
- **Backend API:** Python 3.12 + FastAPI (`backend/main.py`)
- **Database:** SQLite + SQL (`backend/schema.sql`)
- **Containerization:** Docker Compose (`docker-compose.yml`)

## Project Structure
```text
bed-defence-lab/
├── README.md
├── docker-compose.yml
├── backend/
│   ├── requirements.txt
│   ├── schema.sql
│   └── main.py
└── frontend/
    ├── index.html
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts
    └── src/
        ├── vite-env.d.ts
        ├── main.tsx
        ├── index.css
        ├── shader.glsl
        └── App.tsx
```

## Features
- **Interactive 5-Layer Cross-Section:** Stack up to 5 layers around the bed using Wool, Oak planks, Terracotta, End stone, Glass, Blast-proof glass, and Obsidian.
- **Live Break-Time Math:** Calculates Vanilla Java Edition break times for bare hands and best tools (`Wooden` to `Diamond`) with `Efficiency I–V`.
- **TNT Blast Simulation:** Computes total TNT fuses required and triggers a WebGL GLSL shockwave + block scatter animation when clicking **Blast it**.
- **SQLite Persistence:** Saves and retrieves custom bed defence builds via FastAPI REST endpoints (`/api/calculate`, `/api/builds`).

## Getting Started

### Option 1: Run with Docker (Recommended)
```bash
docker compose up --build
```
- **Web App:** http://localhost:5173
- **API Docs:** http://localhost:8000/docs

### Option 2: Run Manually
#### 1. Start the Python Backend
```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

#### 2. Start the TypeScript Frontend
```bash
cd frontend
npm install
npm run dev
```

## Notes
Break times and blast resistance values follow Vanilla Java Edition mechanics (4-second TNT fuse, shears on wool). Custom servers like ArchMC may adjust tool speeds, enchants, or explosion physics.
