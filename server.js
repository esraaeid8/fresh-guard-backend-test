
require("dotenv").config();

const express = require("express");
const multer = require("multer");
const path = require("path");

const supervisorRoutes = require("./routes/supervisor");
const qualityRoutes = require("./routes/quality");

const app = express();

const uploadDirectory = path.resolve(
    process.env.UPLOAD_DIR || "uploads"
);

// Read JSON request bodies
app.use(express.json());

// Serve uploaded images
app.use("/uploads", express.static(uploadDirectory));

// Home route
app.get("/", (req, res) => {
    res.send("FreshGuard API is running!");
});

// Mobile APIs
app.use("/api/supervisor", supervisorRoutes);
app.use("/api/quality", qualityRoutes);

// Central error handler
app.use((err, req, res, next) => {

    // Handle Multer errors
    if (err instanceof multer.MulterError) {

        if (err.code === "LIMIT_FILE_SIZE") {
            return res.status(400).json({
                message: "Image is too large. Maximum size is 5MB."
            });
        }

        return res.status(400).json({
            message: err.message
        });
    }

    const statusCode = err.statusCode || 500;

    // Log only unexpected server errors
    if (statusCode >= 500) {
        console.error("Internal Server Error:", err);
    }

    return res.status(statusCode).json({
        message: err.message || "Internal server error"
    });
});

// Export app for testing
module.exports = app;

// Start server only when running this file directly
if (require.main === module) {

    const port = Number(process.env.PORT || 3000);

    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error(
            "PORT must be an integer between 1 and 65535"
        );
    }

    app.listen(port, () => {
        console.log(`Server running on port ${port}`);
    });
}
