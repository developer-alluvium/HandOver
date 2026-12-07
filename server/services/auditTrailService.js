import mongoose from "mongoose";
import config from "../config.js";

const auditTrailSchema = new mongoose.Schema(
  {
    documentId: { type: mongoose.Schema.Types.ObjectId, required: false },
    documentType: { type: String, required: true },
    source: { type: String, enum: ["export", "odex"], default: "odex" },
    job_no: { type: String },
    year: { type: String },
    custom_house: { type: String },
    mode: { type: String },
    metadata: { type: mongoose.Schema.Types.Mixed },
    userId: { type: String, required: true },
    username: { type: String, required: true },
    userRole: { type: String },
    action: {
      type: String,
      required: true,
      enum: ["CREATE", "UPDATE", "DELETE", "BULK_CREATE_UPDATE", "VIEW", "FILTER", "MODULE_ACCESS", "CUSTOM", "EXPORT", "IMPORT"],
    },
    heading: { type: String, required: true },
    changes: [
      {
        field: { type: String, required: true },
        fieldPath: { type: String },
        oldValue: { type: mongoose.Schema.Types.Mixed },
        newValue: { type: mongoose.Schema.Types.Mixed },
        changeType: {
          type: String,
          enum: ["ADDED", "MODIFIED", "REMOVED", "BULK_OPERATION"],
          required: true,
        },
      },
    ],
    endpoint: { type: String },
    method: { type: String },
    ipAddress: { type: String },
    userAgent: { type: String },
    timestamp: { type: Date, default: Date.now },
    reason: { type: String },
    sessionId: { type: String },
  },
  { timestamps: true, collection: "exportaudittrails" }
);

let cachedConnection = null;
let cachedModel = null;

async function getAuditTrailModel() {
  if (cachedModel) return cachedModel;

  const targetUri =
    process.env.EXPORT_MONGODB_URI ||
    (config.isProduction ? config.mongodbUri : "mongodb://localhost:27017/export");

  // Reuse default connection when HandOver already connects to the same Export database
  if (targetUri && config.mongodbUri && targetUri.trim() === config.mongodbUri.trim()) {
    cachedModel =
      mongoose.models.ExportAuditTrail || mongoose.model("ExportAuditTrail", auditTrailSchema, "exportaudittrails");
    return cachedModel;
  }

  if (!targetUri) return null;

  if (!cachedConnection) {
    cachedConnection = mongoose.createConnection(targetUri, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    cachedConnection.on("error", (err) => {
      console.error("❌ HandOver AuditTrail DB connection error:", err.message);
    });
  }

  cachedModel =
    cachedConnection.models.ExportAuditTrail ||
    cachedConnection.model("ExportAuditTrail", auditTrailSchema, "exportaudittrails");
  return cachedModel;
}

const IGNORED_KEYS = new Set(["__v", "updatedAt", "createdAt", "hashKey", "secretKey", "password"]);
const BLOB_KEYS = new Set(["attData", "fileData", "base64", "pdfData"]);

function sanitizeAuditValue(key, val) {
  if (val === undefined || val === null) return val;
  if (typeof val === "string") {
    if (BLOB_KEYS.has(key) || val.length > 1500) {
      return `[Payload ${Math.round(val.length / 1024)} KB]`;
    }
    return val;
  }
  return val;
}

function isDeepEqual(a, b) {
  if (a === b) return true;
  if (a === null || a === undefined || b === null || b === undefined) return a === b;
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (typeof a === "object" && typeof b === "object") {
    if (a._bsontype === "ObjectID" || b._bsontype === "ObjectID") {
      return String(a) === String(b);
    }
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    if (Array.isArray(a)) {
      if (a.length !== b.length) return false;
      return a.every((item, idx) => isDeepEqual(item, b[idx]));
    }
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    return keysA.every((k) => isDeepEqual(a[k], b[k]));
  }
  return false;
}

export function findChanges(oldDoc, newDoc, parentPath = "", changes = [], depth = 0) {
  if (depth > 5 || changes.length >= 60) return changes;
  if (!oldDoc && !newDoc) return changes;

  const leafKey = parentPath.split(".").pop() || "value";
  if (IGNORED_KEYS.has(leafKey)) return changes;

  if (oldDoc === undefined && newDoc !== undefined) {
    changes.push({
      field: leafKey,
      fieldPath: parentPath,
      oldValue: null,
      newValue: sanitizeAuditValue(leafKey, newDoc),
      changeType: "ADDED",
    });
    return changes;
  }

  if (oldDoc !== undefined && newDoc === undefined) {
    changes.push({
      field: leafKey,
      fieldPath: parentPath,
      oldValue: sanitizeAuditValue(leafKey, oldDoc),
      newValue: null,
      changeType: "REMOVED",
    });
    return changes;
  }

  if (Array.isArray(oldDoc) && Array.isArray(newDoc)) {
    const maxLen = Math.min(Math.max(oldDoc.length, newDoc.length), 25);
    for (let i = 0; i < maxLen; i++) {
      const nextPath = parentPath ? `${parentPath}.${i}` : String(i);
      findChanges(oldDoc[i], newDoc[i], nextPath, changes, depth + 1);
    }
    return changes;
  }

  if (
    typeof oldDoc === "object" &&
    typeof newDoc === "object" &&
    oldDoc !== null &&
    newDoc !== null &&
    !(oldDoc instanceof Date) &&
    !(newDoc instanceof Date)
  ) {
    if (isDeepEqual(oldDoc, newDoc)) return changes;
    const keys = new Set([...Object.keys(oldDoc), ...Object.keys(newDoc)]);
    for (const key of keys) {
      if (key.startsWith("_") || IGNORED_KEYS.has(key)) continue;
      const nextPath = parentPath ? `${parentPath}.${key}` : key;
      const ov = oldDoc[key];
      const nv = newDoc[key];
      if (BLOB_KEYS.has(key)) {
        if (!isDeepEqual(ov, nv)) {
          changes.push({
            field: key,
            fieldPath: nextPath,
            oldValue: sanitizeAuditValue(key, ov),
            newValue: sanitizeAuditValue(key, nv),
            changeType: "MODIFIED",
          });
        }
        continue;
      }
      if (!isDeepEqual(ov, nv)) {
        if (typeof ov === "object" && typeof nv === "object" && ov !== null && nv !== null) {
          findChanges(ov, nv, nextPath, changes, depth + 1);
        } else {
          changes.push({
            field: key,
            fieldPath: nextPath,
            oldValue: sanitizeAuditValue(key, ov),
            newValue: sanitizeAuditValue(key, nv),
            changeType: ov === undefined ? "ADDED" : nv === undefined ? "REMOVED" : "MODIFIED",
          });
        }
      }
    }
    return changes;
  }

  if (!isDeepEqual(oldDoc, newDoc)) {
    changes.push({
      field: leafKey,
      fieldPath: parentPath,
      oldValue: sanitizeAuditValue(leafKey, oldDoc),
      newValue: sanitizeAuditValue(leafKey, newDoc),
      changeType: "MODIFIED",
    });
  }

  return changes;
}

export function getFiscalYear(date = new Date()) {
  const ist = new Date(date.getTime() + 5.5 * 60 * 60 * 1000);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth() + 1;
  const start = month >= 4 ? year : year - 1;
  return `${String(start).slice(-2)}-${String(start + 1).slice(-2)}`;
}

export function extractOdexMetadata(documentType, payload = {}, doc = {}, resData = {}) {
  const egm = payload?.egmRequestVo || {};
  const vgmBody = payload?.request?.body || doc?.request?.body || payload || {};
  const respData = resData?.data || resData || {};

  const bookNo =
    vgmBody?.bookNo ||
    payload?.bookNo ||
    payload?.bnNo ||
    egm?.bookNo ||
    doc?.bookNo ||
    doc?.bnNo ||
    undefined;
  const cntnrNo =
    vgmBody?.cntnrNo ||
    payload?.cntnrNo ||
    doc?.cntnrNo ||
    undefined;
  const odexRefNo =
    respData?.odexRefNo ||
    payload?.odexRefNo ||
    egm?.odexRefNo ||
    doc?.odexRefNo ||
    respData?.vgmId ||
    undefined;
  const sbNo =
    payload?.sbNo ||
    egm?.sbNo ||
    doc?.sbNo ||
    undefined;
  const blNo =
    egm?.blNo ||
    payload?.blNo ||
    doc?.blNo ||
    undefined;
  const vesselNm =
    egm?.vesselNm ||
    payload?.vesselNm ||
    doc?.vesselNm ||
    undefined;

  const job_no = String(
    odexRefNo || bookNo || cntnrNo || sbNo || blNo || doc?._id || resData?.internalRef || resData?.logId || documentType
  );

  return {
    job_no,
    metadata: {
      ...(bookNo ? { bookNo: String(bookNo) } : {}),
      ...(cntnrNo ? { cntnrNo: String(cntnrNo) } : {}),
      ...(odexRefNo ? { odexRefNo: String(odexRefNo) } : {}),
      ...(sbNo ? { sbNo: String(sbNo) } : {}),
      ...(blNo ? { blNo: String(blNo) } : {}),
      ...(vesselNm ? { vesselNm: String(vesselNm) } : {}),
      ...(payload?.formType || doc?.formType ? { formType: payload?.formType || doc?.formType } : {}),
      ...(doc?.status ? { status: doc.status } : {}),
    },
  };
}

export function generateOdexHeading(documentType, action, meta = {}) {
  const parts = [];
  if (meta.odexRefNo) parts.push(`Ref ${meta.odexRefNo}`);
  if (meta.bookNo) parts.push(`Booking ${meta.bookNo}`);
  if (meta.cntnrNo) parts.push(`Container ${meta.cntnrNo}`);
  if (meta.sbNo) parts.push(`SB ${meta.sbNo}`);
  const idStr = parts.length ? ` (${parts.join(", ")})` : "";
  const actionLabel = action.charAt(0) + action.slice(1).toLowerCase();
  return `${documentType}${idStr} ${actionLabel}`;
}

export async function logOdexAudit(data) {
  try {
    const AuditTrailModel = await getAuditTrailModel();
    if (!AuditTrailModel) return null;
    const entry = new AuditTrailModel({
      source: "odex",
      year: data.year || getFiscalYear(),
      timestamp: new Date(),
      ...data,
    });
    return await entry.save();
  } catch (err) {
    console.error("❌ HandOver AuditTrail log failed:", err.message);
    return null;
  }
}

const odexSessionSchema = new mongoose.Schema(
  {
    sessionId: { type: String, required: true, unique: true, index: true },
    source: { type: String, default: "odex", index: true },
    module: { type: String, default: "ODEX_VGM" },
    stage: { type: String, default: "odex_entry" },
    job_no: { type: String, index: true },
    year: { type: String, index: true },
    referenceNo: { type: String, index: true },
    username: { type: String, required: true, index: true },
    userRole: { type: String },
    startedAt: { type: Date, required: true },
    lastActiveAt: { type: Date, required: true },
    endedAt: { type: Date },
    activeSeconds: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ["open", "closed", "submitted"], default: "open" },
  },
  { timestamps: true, collection: "exportjobworksessions" }
);

let cachedSessionModel = null;
async function getOdexSessionModel() {
  if (cachedSessionModel) return cachedSessionModel;
  await getAuditTrailModel();
  if (cachedConnection) {
    cachedSessionModel =
      cachedConnection.models.ExportJobWorkSession ||
      cachedConnection.model("ExportJobWorkSession", odexSessionSchema, "exportjobworksessions");
    return cachedSessionModel;
  }
  cachedSessionModel =
    mongoose.models.ExportJobWorkSession ||
    mongoose.model("ExportJobWorkSession", odexSessionSchema, "exportjobworksessions");
  return cachedSessionModel;
}

export async function upsertOdexWorkSession(payload = {}) {
  try {
    const Model = await getOdexSessionModel();
    if (!Model || !payload.sessionId) return null;
    const started = new Date(payload.startedAt || Date.now());
    const lastActive = new Date(payload.lastActiveAt || Date.now());
    const seconds = Math.max(0, Number(payload.activeSeconds) || 0);
    const update = {
      $set: {
        source: "odex",
        module: String(payload.module || "ODEX_VGM").slice(0, 100),
        stage: "odex_entry",
        ...(payload.job_no ? { job_no: String(payload.job_no).trim() } : {}),
        ...(payload.referenceNo ? { referenceNo: String(payload.referenceNo).trim() } : {}),
        year: payload.year || getFiscalYear(),
        username: String(payload.username || "system").trim(),
        userRole: String(payload.userRole || "User"),
        lastActiveAt: Number.isFinite(lastActive.getTime()) ? lastActive : new Date(),
        status: ["open", "closed", "submitted"].includes(payload.status) ? payload.status : "open",
        ...(payload.endedAt ? { endedAt: new Date(payload.endedAt) } : {}),
      },
      $setOnInsert: {
        startedAt: Number.isFinite(started.getTime()) ? started : new Date(),
      },
      $max: { activeSeconds: seconds },
    };
    return await Model.findOneAndUpdate({ sessionId: payload.sessionId }, update, {
      upsert: true,
      new: true,
      setDefaultsOnInsert: true,
    });
  } catch (err) {
    console.error("❌ HandOver work session ping failed:", err.message);
    return null;
  }
}
