import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import config from "../config.js";
import ApiLog from "../models/ApiLog.js";
import Form13 from "../models/Form13.js";
import ESB from "../models/ESB.js";
import {
  extractOdexMetadata,
  findChanges,
  generateOdexHeading,
  logOdexAudit,
} from "../services/auditTrailService.js";

function extractActor(req) {
  const authHeader = req.headers?.authorization || "";
  const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
  const cookieToken = req.cookies?.odex_auth;
  const token = bearerToken || cookieToken;

  if (token && config.jwt?.secret) {
    try {
      const decoded = jwt.verify(token, config.jwt.secret);
      if (decoded?.username || decoded?.email) {
        return {
          userId: String(decoded.id || decoded.username),
          username: String(decoded.username || decoded.email),
          userRole: decoded.role || "User",
        };
      }
    } catch {
      // Fall back to request headers/body if token is missing or expired
    }
  }

  const hdrUser = req.headers?.["x-username"] || req.headers?.["username"];
  const hdrRole = req.headers?.["x-user-role"] || req.headers?.["user-role"];
  const bodyUser = req.body?.username || req.body?.emailId;

  if (hdrUser || bodyUser) {
    return {
      userId: String(hdrUser || bodyUser),
      username: String(hdrUser || bodyUser),
      userRole: hdrRole ? String(hdrRole) : "User",
    };
  }

  return { userId: "system", username: "system", userRole: "System" };
}

function getModelByType(documentType) {
  switch (documentType) {
    case "ODEX_VGM":
      return ApiLog;
    case "ODEX_Form13":
      return Form13;
    case "ODEX_ESB":
      return ESB;
    default:
      return null;
  }
}

function getTargetId(req) {
  const candidate =
    req.params?.logId ||
    req.params?.vgmId ||
    req.params?.f13Id ||
    req.params?.esbId ||
    req.params?.id ||
    req.body?._id;
  return candidate && mongoose.Types.ObjectId.isValid(candidate) ? candidate : null;
}

export const auditMiddleware = (documentType = "ODEX_VGM") => {
  return async (req, res, next) => {
    if (req.method === "GET") return next();

    const Model = getModelByType(documentType);
    const targetId = getTargetId(req);
    let originalDoc = null;

    if (Model && targetId) {
      try {
        originalDoc = await Model.findById(targetId).lean();
      } catch (err) {
        console.error(`❌ HandOver AuditMiddleware pre-fetch failed (${documentType}):`, err.message);
      }
    }

    const actor = extractActor(req);
    const originalJson = res.json.bind(res);
    let logged = false;

    res.json = function (resBody) {
      if (!logged && res.statusCode >= 200 && res.statusCode < 300) {
        logged = true;
        setImmediate(async () => {
          try {
            const url = req.originalUrl || "";
            const isCancel = url.includes("/cancel");
            const isDelete = req.method === "DELETE" || url.includes("delete-s3-file");
            const isUpdate =
              originalDoc !== null ||
              req.method === "PUT" ||
              req.method === "PATCH" ||
              url.includes("/amend") ||
              isCancel;

            const action = isDelete ? "DELETE" : isUpdate ? "UPDATE" : "CREATE";

            let updatedDoc = null;
            const docId =
              targetId ||
              resBody?.internalRef ||
              resBody?.logId ||
              resBody?.data?._id ||
              originalDoc?._id;

            if (Model && docId && mongoose.Types.ObjectId.isValid(docId)) {
              updatedDoc = await Model.findById(docId).lean();
            }

            let changes = [];
            if (isDelete) {
              changes.push({
                field: req.body?.key ? "s3_key" : "document",
                fieldPath: req.body?.key ? "s3_key" : "",
                oldValue: req.body?.key || "Existed",
                newValue: null,
                changeType: "REMOVED",
              });
            } else if (action === "UPDATE" && originalDoc && updatedDoc) {
              changes = findChanges(originalDoc, updatedDoc);
            } else if (action === "UPDATE") {
              changes = findChanges({}, req.body || {});
            } else {
              // CREATE (submit / save)
              changes = findChanges({}, updatedDoc || req.body || {}).slice(0, 40);
              if (changes.length === 0) {
                changes.push({
                  field: "document",
                  fieldPath: "",
                  oldValue: null,
                  newValue: `${documentType} submitted`,
                  changeType: "ADDED",
                });
              }
            }

            if (changes.length === 0 && isCancel) {
              changes.push({
                field: "status",
                fieldPath: "status",
                oldValue: originalDoc?.status || "SUBMITTED",
                newValue: "CANCELLED",
                changeType: "MODIFIED",
              });
            }

            if (changes.length === 0) return;

            const { job_no, metadata } = extractOdexMetadata(
              documentType,
              req.body,
              updatedDoc || originalDoc,
              resBody
            );

            await logOdexAudit({
              documentId:
                docId && mongoose.Types.ObjectId.isValid(docId)
                  ? new mongoose.Types.ObjectId(docId)
                  : undefined,
              documentType,
              source: "odex",
              job_no,
              mode: "SEA",
              metadata,
              userId: actor.userId,
              username: actor.username,
              userRole: actor.userRole,
              action,
              heading: generateOdexHeading(documentType, action, metadata),
              changes,
              endpoint: url,
              method: req.method,
              ipAddress: req.ip || req.connection?.remoteAddress,
              userAgent: req.get?.("User-Agent"),
              reason: req.body?.remarks || req.body?.reason,
            });
          } catch (err) {
            console.error(`❌ HandOver AuditMiddleware logging failed (${documentType}):`, err.message);
          }
        });
      }

      return originalJson(resBody);
    };

    next();
  };
};

export default auditMiddleware;
