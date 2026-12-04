
const {
  AppError,
  dateText,
  optionalText,
  positiveInteger,
  nonNegativeInteger
} = require("../middleware/validate");

function readPage(req) {
  const limit =
    positiveInteger(req.query.limit, "limit", true) ?? 20;

  const offset =
    nonNegativeInteger(req.query.offset, "offset", true) ?? 0;

  if (limit > 100) {
    throw new AppError(400, "limit cannot be greater than 100");
  }

  return { limit, offset };
}

function readFilters(req) {
  const from = dateText(req.query.from, "from", true);
  const to = dateText(req.query.to, "to", true);

  if (from && to && new Date(from) > new Date(to)) {
    throw new AppError(400, "from cannot be later than to");
  }

  const productType = optionalText(
    req.query.product_type,
    "product_type"
  );

  const lineId = positiveInteger(
    req.query.line_id,
    "line_id",
    true
  );

  return { from, to, productType, lineId };
}

function withImageUrl(req, row) {
  if (!row) return row;

  const result = {
    ...row,
    human_decision:
      row.human_decision ?? row.decision_human ?? null,
    review_notes: row.review_notes ?? null,
    reviewed_at: row.reviewed_at ?? null,
    image_url: row.image_url ?? null
  };

  if (!result.image_url) return result;

  if (
    result.image_url.startsWith("http://") ||
    result.image_url.startsWith("https://")
  ) {
    return result;
  }

  const cleanPath = result.image_url.replace(/^\/+/, "");

  return {
    ...result,
    image_url: `${req.protocol}://${req.get("host")}/${cleanPath}`
  };
}

function listResponse(items, total, limit, offset) {
  return {
    items,
    total,
    limit,
    offset
  };
}

module.exports = {
  readPage,
  readFilters,
  withImageUrl,
  listResponse
};
