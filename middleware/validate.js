
const DEFAULT_ALLOWED_PRODUCTS = new Set([
  "apple",
  "banana",
  "grape",
  "orange",
  "peach",
  "pepper",
  "tomato"
]);

class AppError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
  }
}

function getAllowedProducts() {
  const configuredProducts = process.env.ALLOWED_PRODUCTS;

  return configuredProducts
    ? new Set(
        configuredProducts
          .split(",")
          .map((product) => product.trim().toLowerCase())
          .filter(Boolean)
      )
    : DEFAULT_ALLOWED_PRODUCTS;
}

// Optional text: returns null when the value is omitted.
function optionalText(value, fieldName) {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  if (typeof value !== "string" || !value.trim()) {
    throw new AppError(400, `${fieldName} must be a non-empty text value`);
  }

  return value.trim();
}

// Positive integer: 1, 2, 3...
function positiveInteger(value, fieldName, optional = false) {
  if (value === undefined || value === null || value === "") {
    if (optional) return null;
    throw new AppError(400, `${fieldName} is required`);
  }

  const parsed = Number(value);

  if (
    !Number.isSafeInteger(parsed) ||
    parsed <= 0 ||
    String(value).trim() === ""
  ) {
    throw new AppError(400, `${fieldName} must be a positive integer`);
  }

  return parsed;
}

// Non-negative integer: 0, 1, 2...
function nonNegativeInteger(value, fieldName, optional = false) {
  if (value === undefined || value === null || value === "") {
    if (optional) return null;
    throw new AppError(400, `${fieldName} is required`);
  }

  const parsed = Number(value);

  if (
    !Number.isSafeInteger(parsed) ||
    parsed < 0 ||
    String(value).trim() === ""
  ) {
    throw new AppError(400, `${fieldName} must be a non-negative integer`);
  }

  return parsed;
}

function positiveId(value, fieldName = "id") {
  return positiveInteger(value, fieldName);
}

// Accepts YYYY-MM-DD or a valid ISO date/time.
function dateText(value, fieldName, optional = false) {
  if (value === undefined || value === null || value === "") {
    if (optional) return null;
    throw new AppError(400, `${fieldName} is required`);
  }

  if (typeof value !== "string") {
    throw new AppError(400, `${fieldName} must be a valid date`);
  }

  const input = value.trim();

  if (!input) {
    throw new AppError(400, `${fieldName} must be a valid date`);
  }

  // Date-only values are expanded to cover the full day.
  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    const parsed = new Date(`${input}T00:00:00.000Z`);

    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== input
    ) {
      throw new AppError(400, `${fieldName} must be a valid date`);
    }

    return fieldName === "to"
      ? `${input}T23:59:59.999Z`
      : `${input}T00:00:00.000Z`;
  }

  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(input) ||
    !Number.isFinite(Date.parse(input))
  ) {
    throw new AppError(400, `${fieldName} must be a valid ISO 8601 date`);
  }

  return input;
}

const DEFAULT_ALLOWED_STATUSES = ["good", "defective"];

function getInspectionValidationError(data) {
  const {
    product,
    status,
    confidence,
    needs_review,
    size_category,
    model_version,
    image_url,
    batch_id,
    created_at,
    line_id
  } = data || {};

  if (
    typeof product !== "string" ||
    !product.trim() ||
    typeof status !== "string" ||
    !status.trim() ||
    confidence === undefined ||
    confidence === null
  ) {
    return "Missing or invalid required fields";
  }

  if (!DEFAULT_ALLOWED_STATUSES.includes(status)) {
    return "status must be good or defective";
  }

  if (!getAllowedProducts().has(product.trim().toLowerCase())) {
    return "Unknown product type";
  }

  if (
    typeof confidence !== "number" ||
    !Number.isFinite(confidence) ||
    confidence < 0 ||
    confidence > 1
  ) {
    return "Confidence must be a number between 0 and 1";
  }

  if (
    needs_review !== undefined &&
    typeof needs_review !== "boolean"
  ) {
    return "needs_review must be true or false";
  }

  if (
    size_category !== undefined &&
    typeof size_category !== "string"
  ) {
    return "size_category must be a string";
  }

  if (
    model_version !== undefined &&
    typeof model_version !== "string"
  ) {
    return "model_version must be a string";
  }

  if (
    image_url !== undefined &&
    typeof image_url !== "string"
  ) {
    return "image_url must be a string";
  }

  if (
    batch_id !== undefined &&
    batch_id !== null &&
    batch_id !== "" &&
    (!Number.isInteger(batch_id) || batch_id <= 0)
  ) {
    return "batch_id must be a positive integer";
  }

  if (
    line_id !== undefined &&
    line_id !== null &&
    (!Number.isInteger(line_id) || line_id <= 0)
  ) {
    return "line_id must be a positive integer";
  }

  if (
    created_at !== undefined &&
    (
      typeof created_at !== "string" ||
      !Number.isFinite(Date.parse(created_at))
    )
  ) {
    return "created_at must be a valid ISO 8601 timestamp";
  }

  return null;
}

function validateInspection(req, res, next) {
  try {
    const message = getInspectionValidationError(req.body);

    if (message) {
      return res.status(400).json({ message });
    }

    next();
  } catch (error) {
    next(error);
  }
}

function validateBatch(req, res, next) {
  try {
    const inspections = req.body && req.body.inspections;

    if (!Array.isArray(inspections) || inspections.length === 0) {
      return res.status(400).json({
        message: "inspections must be a non-empty array"
      });
    }

    for (const [index, item] of inspections.entries()) {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        return res.status(400).json({
          message: `Inspection ${index + 1}: Invalid inspection data`
        });
      }

      const message = getInspectionValidationError(item);

      if (message) {
        return res.status(400).json({
          message: `Inspection ${index + 1}: ${
            message === "Missing or invalid required fields"
              ? "Invalid inspection data"
              : message
          }`
        });
      }
    }

    next();
  } catch (error) {
    next(error);
  }
}

module.exports = {
  AppError,
  dateText,
  optionalText,
  positiveInteger,
  nonNegativeInteger,
  positiveId,
  validateInspection,
  validateBatch,
  getInspectionValidationError
};
