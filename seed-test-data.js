const db = require("./database/db");

const existing = db.prepare(
  "SELECT COUNT(*) AS total FROM inspections"
).get();

if (existing.total > 0) {
  console.log("Test data already exists. Skipping insertion.");
} else {
  const insertData = db.transaction(() => {
    const batch = db.prepare(`
      INSERT INTO batches (line_id, status)
      VALUES (1, 'open')
    `).run();

    const inspection = db.prepare(`
      INSERT INTO inspections (
        batch_id, line_id, product_type, status,
        confidence, defect_type, needs_review, image_path
      )
      VALUES (?, 1, 'apple', 'defective', 0.65, 'rot', 1, NULL)
    `).run(batch.lastInsertRowid);

    db.prepare(`
      INSERT INTO alerts (inspection_id, message)
      VALUES (?, 'Inspection needs review')
    `).run(inspection.lastInsertRowid);

    db.prepare(`
      INSERT INTO reviews (inspection_id, decision, notes)
      VALUES (?, 'rejected', 'Fruit shows signs of spoilage')
    `).run(inspection.lastInsertRowid);

    return {
      batchId: batch.lastInsertRowid,
      inspectionId: inspection.lastInsertRowid
    };
  });

  const result = insertData();

  console.log("Test data inserted successfully!");
  console.log(result);
}

db.close();