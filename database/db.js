
const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");

// Database location
const databasePath = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(__dirname, "freshguard.sqlite");

// Create database folder if it does not exist
fs.mkdirSync(path.dirname(databasePath), { recursive: true });

// Open SQLite database
const db = new Database(databasePath);

db.pragma("foreign_keys = ON");
db.pragma("journal_mode = WAL");
db.pragma("busy_timeout = 5000");

// Tables required by Supervisor and Quality APIs
db.exec(`
  CREATE TABLE IF NOT EXISTS batches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    line_id INTEGER,
    status TEXT NOT NULL DEFAULT 'open',
    started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS inspections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_id INTEGER,
    line_id INTEGER,
    product_type TEXT NOT NULL,
    status TEXT NOT NULL,
    confidence REAL NOT NULL DEFAULT 0,
    defect_type TEXT,
    needs_review INTEGER NOT NULL DEFAULT 0,
    image_path TEXT,
    captured_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (batch_id) REFERENCES batches(id)
  );

  CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    inspection_id INTEGER,
    message TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (inspection_id) REFERENCES inspections(id)
  );

  CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    inspection_id INTEGER NOT NULL,
    decision TEXT,
    notes TEXT,
    reviewed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (inspection_id) REFERENCES inspections(id)
  );

  CREATE INDEX IF NOT EXISTS idx_inspections_captured_at
    ON inspections(captured_at);

  CREATE INDEX IF NOT EXISTS idx_inspections_status
    ON inspections(status);

  CREATE INDEX IF NOT EXISTS idx_alerts_created_at
    ON alerts(created_at);

  CREATE INDEX IF NOT EXISTS idx_reviews_inspection
    ON reviews(inspection_id);
`);

module.exports = db;
