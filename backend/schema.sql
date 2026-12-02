CREATE TABLE IF NOT EXISTS saved_defences (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    layers_json TEXT NOT NULL,
    tool_tier TEXT NOT NULL,
    efficiency INTEGER NOT NULL,
    hand_seconds REAL NOT NULL,
    tool_seconds REAL NOT NULL,
    tnt_required INTEGER NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
