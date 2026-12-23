// server/src/routes/apiLogRoutes.js
import express from "express";
import {
  submitVGM,
  saveVGM,
  getVGMStatus,
  getAuthorization,
  autoLogin,
  editApiLog,
  updateApiLog,
  getLogById,
  getLogsByModule,
  getVGMRequests,
  updateVGMRequest,
  getVGMRequestById,
  logout,
  getCurrentUser,
  cancelVGMRequest,
} from "../controllers/apiLogController.js";
import auditMiddleware from "../middleware/auditTrail.js";
import { upsertOdexWorkSession } from "../services/auditTrailService.js";
import { fetchDocumentBase64 } from "../utils/fetchDocumentHelper.js";

const router = express.Router();

router.post("/audit/session/ping", async (req, res) => {
  await upsertOdexWorkSession(req.body || {});
  return res.json({ success: true });
});

// Proxy download for Exim Export S3/HTTP documents (PDF or image) as base64
router.post("/fetch-document", async (req, res) => {
  try {
    const data = await fetchDocumentBase64(req.body?.url);
    return res.json({ success: true, data });
  } catch (error) {
    const status = error.statusCode || error.response?.status || 500;
    return res.status(status).json({
      success: false,
      error: error.message || "Failed to fetch document",
    });
  }
});

// Third-party API endpoints
router.post("/vgm/submit", auditMiddleware("ODEX_VGM"), submitVGM);
router.post("/vgm/save", auditMiddleware("ODEX_VGM"), saveVGM);
router.get("/status/:vgmId", getVGMStatus);
router.post("/auth/login", getAuthorization);
router.get("/auth/auto-login", autoLogin);  // Auto-login using env credentials
router.post("/auth/logout", logout);
router.get("/auth/me", getCurrentUser);

// Log management endpoints
router.get("/logs/:logId", getLogById);
router.get("/logs/module/:moduleName", getLogsByModule);
router.patch("/logs/:logId/edit", auditMiddleware("ODEX_VGM"), editApiLog); // Edit specific fields
router.put("/logs/:logId/update", auditMiddleware("ODEX_VGM"), updateApiLog); // Complete update
router.get("/vgm/requests", getVGMRequests);
router.put("/vgm/requests/:vgmId", auditMiddleware("ODEX_VGM"), updateVGMRequest);
router.put("/vgm/requests/:vgmId/cancel", auditMiddleware("ODEX_VGM"), cancelVGMRequest);
router.get("/vgm/requests/:vgmId", getVGMRequestById);

export default router;
