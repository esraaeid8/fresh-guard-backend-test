
const db = require("../database/db");

// ==========================================
// Latest Human Review
// ==========================================

function reviewColumns() {
  const exists = db
    .prepare(
      "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'reviews'"
    )
    .get();

  if (!exists) {
    return `
      NULL AS human_decision,
      NULL AS review_notes,
      NULL AS reviewed_at
    `;
  }

  const latest = (column) => `
    (
      SELECT r.${column}
      FROM reviews r
      WHERE r.inspection_id = inspections.id
      ORDER BY r.reviewed_at DESC, r.id DESC
      LIMIT 1
    )
  `;

  return `
    ${latest("decision")} AS human_decision,
    ${latest("notes")} AS review_notes,
    ${latest("reviewed_at")} AS reviewed_at
  `;
}

function mapInspection(row) {
  if (!row) return row;

  return {
    ...row,
    needs_review: Boolean(row.needs_review),
    human_decision: row.human_decision ?? null,
    review_notes: row.review_notes ?? null,
    reviewed_at: row.reviewed_at ?? null,
  };
}

// ==========================================
// Inspections
// ==========================================

function pageInspections(
  condition,
  {
    from,
    to,
    productType,
    defectType,
    lineId,
    limit = 20,
    offset = 0,
  } = {}
) {
  const where = `
    WHERE ${condition}
      AND (? IS NULL OR captured_at >= ?)
      AND (? IS NULL OR captured_at <= ?)
      AND (? IS NULL OR product_type = ?)
      AND (? IS NULL OR defect_type = ?)
      AND (? IS NULL OR line_id = ?)
  `;

  const params = [
    from || null,
    from || null,
    to || null,
    to || null,
    productType || null,
    productType || null,
    defectType || null,
    defectType || null,
    lineId || null,
    lineId || null,
  ];

  const total = db
    .prepare(`SELECT COUNT(*) AS total FROM inspections ${where}`)
    .get(...params).total;

  const rows = db
    .prepare(`
      SELECT
        inspections.*,
        image_path AS image_url,
        ${reviewColumns()}
      FROM inspections
      ${where}
      ORDER BY captured_at DESC, id DESC
      LIMIT ? OFFSET ?
    `)
    .all(...params, limit, offset)
    .map(mapInspection);

  return { rows, total };
}

function getInspectionsPage(filters = {}) {
  return pageInspections("1 = 1", filters);
}

function getDefectsPage(filters = {}) {
  return pageInspections("status = 'defective'", filters);
}

function getNeedsReviewPage(filters = {}) {
  return pageInspections("needs_review = 1", filters);
}

function getInspection(id) {
  const row = db
    .prepare(`
      SELECT
        inspections.*,
        image_path AS image_url,
        ${reviewColumns()}
      FROM inspections
      WHERE inspections.id = ?
    `)
    .get(id);

  return mapInspection(row);
}

// ==========================================
// Alerts
// ==========================================

function getAlertsPage({
  since,
  unread = false,
  limit = 20,
  offset = 0,
} = {}) {
  const where = `
    WHERE (? IS NULL OR julianday(created_at) > julianday(?))
      AND (? = 0 OR is_read = 0)
  `;

  const params = [
    since || null,
    since || null,
    unread ? 1 : 0,
  ];

  const total = db
    .prepare(`SELECT COUNT(*) AS total FROM alerts ${where}`)
    .get(...params).total;

  const rows = db
    .prepare(`
      SELECT *
      FROM alerts
      ${where}
      ORDER BY created_at DESC, id DESC
      LIMIT ? OFFSET ?
    `)
    .all(...params, limit, offset)
    .map((alert) => ({
      ...alert,
      is_read: Boolean(alert.is_read),
    }));

  return { rows, total };
}

function markAlertRead(id) {
  return (
    db
      .prepare("UPDATE alerts SET is_read = 1 WHERE id = ?")
      .run(id).changes > 0
  );
}

// ==========================================
// Batches
// ==========================================

function getOpenBatch(lineId) {
  return db
    .prepare(`
      SELECT *
      FROM batches
      WHERE status = 'open'
        AND (? IS NULL OR line_id = ?)
      ORDER BY started_at DESC, id DESC
      LIMIT 1
    `)
    .get(lineId || null, lineId || null);
}

function getBatchInspectionStats(batchId) {
  return db
    .prepare(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'good' THEN 1 ELSE 0 END) AS good,
        SUM(CASE WHEN status = 'defective' THEN 1 ELSE 0 END) AS defective
      FROM inspections
      WHERE batch_id = ?
    `)
    .get(batchId);
}

// ==========================================
// Defects Statistics
// ==========================================

function getDefectsByType({ from, to } = {}) {
  return db
    .prepare(`
      SELECT
        defect_type,
        COUNT(*) AS count
      FROM inspections
      WHERE status = 'defective'
        AND defect_type IS NOT NULL
        AND (? IS NULL OR captured_at >= ?)
        AND (? IS NULL OR captured_at <= ?)
      GROUP BY defect_type
      ORDER BY count DESC
    `)
    .all(
      from || null,
      from || null,
      to || null,
      to || null
    );
}

// ==========================================
// Exports
// ==========================================

module.exports = {
  getInspectionsPage,
  getDefectsPage,
  getNeedsReviewPage,
  getInspection,
  getAlertsPage,
  markAlertRead,
  getOpenBatch,
  getBatchInspectionStats,
  getDefectsByType,
};
