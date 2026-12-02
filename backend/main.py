import json
import math
import sqlite3
from pathlib import Path
from typing import List
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI(title="Bed Defence Lab API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

DB_PATH = Path(__file__).parent / "bedlab.db"
SCHEMA_PATH = Path(__file__).parent / "schema.sql"


def init_db():
    with sqlite3.connect(DB_PATH) as conn:
        conn.executescript(SCHEMA_PATH.read_text())


init_db()

BLOCKS = {
    "wool": {"name": "Wool", "hardness": 0.8, "tool": "shears", "blast_res": 0.8},
    "wood": {"name": "Oak planks", "hardness": 2.0, "tool": "axe", "blast_res": 3.0},
    "terracotta": {"name": "Terracotta", "hardness": 1.25, "tool": "pickaxe", "blast_res": 4.2},
    "endstone": {"name": "End stone", "hardness": 3.0, "tool": "pickaxe", "blast_res": 9.0},
    "glass": {"name": "Glass", "hardness": 0.3, "tool": "none", "blast_res": 0.3},
    "blastglass": {"name": "Blast-proof glass", "hardness": 0.6, "tool": "none", "blast_res": 999.0},
    "obsidian": {"name": "Obsidian", "hardness": 50.0, "tool": "pickaxe", "blast_res": 1200.0},
}

TIER_SPEED = {"wood": 2, "stone": 4, "iron": 6, "diamond": 8, "gold": 12}


class CalcRequest(BaseModel):
    layers: List[str]
    tool_tier: str
    efficiency: int


class SaveRequest(CalcRequest):
    name: str


def calc_hand(key: str) -> float:
    if key == "wool":
        return 1.2
    if key == "glass":
        return 0.45
    if key == "blastglass":
        return 0.9
    if key == "wood":
        return 3.0
    return round(BLOCKS[key]["hardness"] * 5.0, 2)


def calc_tool(key: str, tier: str, eff: int) -> float:
    b = BLOCKS[key]
    if b["tool"] == "none":
        return calc_hand(key)
    if b["tool"] == "shears":
        return 0.25
    if key == "obsidian" and tier != "diamond":
        return round(b["hardness"] * 5.0, 2)

    speed = TIER_SPEED.get(tier, 8)
    if eff > 0:
        speed += eff * eff + 1
    raw = (b["hardness"] * 1.5) / speed
    return max(0.05, round(math.ceil(raw * 20) / 20, 2))


def compute_tnt(layers: List[str]):
    remaining = list(layers)
    tnt_used = 0
    while remaining:
        outer = remaining[-1]
        if outer in ("blastglass", "obsidian"):
            return True, 0
        tnt_used += 1
        if BLOCKS[outer]["blast_res"] >= 9.0:
            remaining.pop()
        else:
            while remaining and BLOCKS[remaining[-1]]["blast_res"] < 9.0:
                remaining.pop()
    return False, tnt_used


@app.post("/api/calculate")
def calculate(req: CalcRequest):
    total_hand = round(sum(calc_hand(k) for k in req.layers), 1)
    total_tool = round(sum(calc_tool(k, req.tool_tier, req.efficiency) for k in req.layers), 2)
    immune, tnt_count = compute_tnt(req.layers)
    return {
        "total_hand": total_hand,
        "total_tool": total_tool,
        "immune": immune,
        "total_tnt": tnt_count,
    }


@app.post("/api/builds")
def save_build(req: SaveRequest):
    res = calculate(req)
    with sqlite3.connect(DB_PATH) as conn:
        cur = conn.execute(
            """
            INSERT INTO saved_defences (name, layers_json, tool_tier, efficiency, hand_seconds, tool_seconds, tnt_required)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                req.name,
                json.dumps(req.layers),
                req.tool_tier,
                req.efficiency,
                res["total_hand"],
                res["total_tool"],
                -1 if res["immune"] else res["total_tnt"],
            ),
        )
        return {"id": cur.lastrowid, **res}


@app.get("/api/builds")
def list_builds():
    with sqlite3.connect(DB_PATH) as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute("SELECT * FROM saved_defences ORDER BY id DESC LIMIT 10").fetchall()
        return [dict(r) for r in rows]

def calc_tool(key: str, tier: str, eff: int) -> float:
    b = BLOCKS[key]
    if b["tool"] == "none":
        return calc_hand(key)
    if b["tool"] == "shears":
        return 0.25
    if key == "obsidian" and tier != "diamond":
        return round(b["hardness"] * 5.0, 2)

    speed = TIER_SPEED.get(tier, 8)
    if eff > 0:
        speed += eff * eff + 1
    raw = (b["hardness"] * 1.5) / speed
    return max(0.05, round(math.ceil(raw * 20) / 20, 2))
