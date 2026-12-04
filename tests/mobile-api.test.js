
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

// Create a temporary database for testing.
const tempDir = fs.mkdtempSync(
  path.join(os.tmpdir(), "freshguard-tests-")
);

process.env.DB_PATH = path.join(tempDir, "test.sqlite");

const app = require("../server");
const db = require("../database/db");

let server;
let baseUrl;

before(async () => {
  // Create a test batch.
  const batch = db.prepare(`
    INSERT INTO batches (line_id, status)
    VALUES (?, ?)
  `).run(1, "open");

  // First inspection: defective apple.
  const inspection = db.prepare(`
    INSERT INTO inspections (
      batch_id, line_id, product_type, status,
      confidence, defect_type, needs_review, captured_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `).run(
    batch.lastInsertRowid,
    1,
    "apple",
    "defective",
    0.65,
    "rot",
    1
  );

  // Second inspection: defective banana.
  db.prepare(`
    INSERT INTO inspections (
      batch_id, line_id, product_type, status,
      confidence, defect_type, needs_review, captured_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `).run(
    batch.lastInsertRowid,
    1,
    "banana",
    "defective",
    0.70,
    "bruise",
    0
  );

  // Third inspection: good banana.
  db.prepare(`
    INSERT INTO inspections (
      batch_id, line_id, product_type, status,
      confidence, defect_type, needs_review, captured_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `).run(
    batch.lastInsertRowid,
    1,
    "banana",
    "good",
    0.98,
    null,
    0
  );

  // Add a human review for the apple.
  db.prepare(`
    INSERT INTO reviews (inspection_id, decision, notes)
    VALUES (?, ?, ?)
  `).run(
    inspection.lastInsertRowid,
    "rejected",
    "Fruit shows signs of spoilage"
  );

  // Add a test alert.
  db.prepare(`
    INSERT INTO alerts (inspection_id, message)
    VALUES (?, ?)
  `).run(
    inspection.lastInsertRowid,
    "Inspection needs review"
  );

  // Start the server on an available port.
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  }

  db.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

async function getJson(endpoint) {
  const response = await fetch(`${baseUrl}${endpoint}`);
  const data = await response.json();

  return { response, data };
}

// Supervisor tests

test("Supervisor: list inspections", async () => {
  const { response, data } =
    await getJson("/api/supervisor/inspections?limit=5");

  assert.equal(response.status, 200);
  assert.equal(data.total, 3);
  assert.equal(data.items.length, 3);

  const apple = data.items.find(
    (item) => item.product_type === "apple"
  );

  assert.ok(apple);
  assert.equal(apple.human_decision, "rejected");
});

test("Supervisor: get current batch", async () => {
  const { response, data } =
    await getJson("/api/supervisor/current-batch");

  assert.equal(response.status, 200);
  assert.equal(data.total, 3);
  assert.equal(data.good, 1);
  assert.equal(data.defective, 2);
  assert.equal(data.defect_rate, 2 / 3);
});

test("Supervisor: list unread alerts", async () => {
  const { response, data } =
    await getJson("/api/supervisor/alerts?unread=true");

  assert.equal(response.status, 200);
  assert.equal(data.total, 1);
  assert.equal(data.items[0].is_read, false);
});

// Quality tests

test("Quality: list defects", async () => {
  const { response, data } =
    await getJson("/api/quality/defects");

  assert.equal(response.status, 200);
  assert.equal(data.total, 2);
});

test("Quality: list inspections needing review", async () => {
  const { response, data } =
    await getJson("/api/quality/needs-review");

  assert.equal(response.status, 200);
  assert.equal(data.total, 1);
  assert.equal(data.items[0].needs_review, true);
});

test("Quality: list alerts", async () => {
  const { response, data } =
    await getJson("/api/quality/alerts");

  assert.equal(response.status, 200);
  assert.equal(data.total, 1);
});

test("Quality: get new alerts", async () => {
  const { response, data } = await getJson(
    "/api/quality/alerts/new?since=2000-01-01T00:00:00.000Z"
  );

  assert.equal(response.status, 200);
  assert.equal(data.total, 1);
  assert.ok(data.server_time);
});

test("Quality: get defects grouped by type", async () => {
  const { response, data } =
    await getJson("/api/quality/stats/defects-by-type");

  assert.equal(response.status, 200);
  assert.equal(data.defects_by_type.length, 2);

  const rot = data.defects_by_type.find(
    (item) => item.defect_type === "rot"
  );

  assert.equal(rot.count, 1);
});

test("Quality: get inspection details", async () => {
  const { response, data } =
    await getJson("/api/quality/inspections/1");

  assert.equal(response.status, 200);
  assert.equal(data.inspection.human_decision, "rejected");
  assert.equal(
    data.inspection.review_notes,
    "Fruit shows signs of spoilage"
  );
});

// Validation tests

test("API: reject invalid pagination limit", async () => {
  const { response } =
    await getJson("/api/supervisor/inspections?limit=abc");

  assert.equal(response.status, 400);
});

test("Quality: mark alert as read", async () => {
  const response = await fetch(
    `${baseUrl}/api/quality/alerts/1/read`,
    { method: "PATCH" }
  );

  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.is_read, true);
});

// Filter tests

test("Supervisor: filter inspections by product type", async () => {
  const { response, data } =
    await getJson("/api/supervisor/inspections?product_type=banana");

  assert.equal(response.status, 200);
  assert.equal(data.total, 2);

  for (const item of data.items) {
    assert.equal(item.product_type, "banana");
  }
});

test("Supervisor: filter inspections by line ID", async () => {
  const { response, data } =
    await getJson("/api/supervisor/inspections?line_id=1");

  assert.equal(response.status, 200);
  assert.equal(data.total, 3);
});

test("Supervisor: filter inspections by date", async () => {
  const { response, data } =
    await getJson(
      "/api/supervisor/inspections?from=2000-01-01&to=2099-12-31"
    );

  assert.equal(response.status, 200);
  assert.equal(data.total, 3);
});

test("Quality: filter defects by defect type", async () => {
  const { response, data } =
    await getJson("/api/quality/defects?defect_type=bruise");

  assert.equal(response.status, 200);
  assert.equal(data.total, 1);
  assert.equal(data.items[0].defect_type, "bruise");
});

// Pagination tests

test("Supervisor: pagination returns one item per page", async () => {
  const firstPage = await getJson(
    "/api/supervisor/inspections?limit=1&offset=0"
  );

  const secondPage = await getJson(
    "/api/supervisor/inspections?limit=1&offset=1"
  );

  assert.equal(firstPage.response.status, 200);
  assert.equal(secondPage.response.status, 200);

  assert.equal(firstPage.data.items.length, 1);
  assert.equal(secondPage.data.items.length, 1);

  assert.equal(firstPage.data.total, 3);
  assert.equal(secondPage.data.total, 3);

  assert.notEqual(
    firstPage.data.items[0].id,
    secondPage.data.items[0].id
  );
});

// Empty state test

test("Supervisor: return empty results for unmatched filter", async () => {
  const { response, data } =
    await getJson("/api/supervisor/inspections?line_id=999");

  assert.equal(response.status, 200);
  assert.equal(data.total, 0);
  assert.equal(data.items.length, 0);
});

test("API: reject negative pagination offset", async () => {
  const { response } =
    await getJson("/api/supervisor/inspections?offset=-1");

  assert.equal(response.status, 400);
});

test("Supervisor: reject invalid line ID", async () => {
  const { response } =
    await getJson("/api/supervisor/current-batch?line_id=abc");

  assert.equal(response.status, 400);
});

test("Supervisor: reject invalid unread value", async () => {
  const { response } =
    await getJson("/api/supervisor/alerts?unread=yes");

  assert.equal(response.status, 400);
});

test("Supervisor: reject invalid date range", async () => {
  const { response } =
    await getJson(
      "/api/supervisor/inspections?from=2026-12-10&to=2026-12-01"
    );

  assert.equal(response.status, 400);
});

test("Quality: return 404 for missing inspection", async () => {
  const { response } =
    await getJson("/api/quality/inspections/999");

  assert.equal(response.status, 404);
});