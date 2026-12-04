const express = require("express");
const router = express.Router();
const supervisorController = require("../controllers/supervisorController");

router.get("/inspections", supervisorController.listInspections);
router.get("/current-batch", supervisorController.currentBatch);
router.get("/alerts", supervisorController.listAlerts);

module.exports = router;