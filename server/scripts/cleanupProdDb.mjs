import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import mongoose from "mongoose";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../.env") });

const EXECUTE = process.argv.includes("--execute");
const TARGET_URI = process.env.PROD_MONGODB_URI;

if (!TARGET_URI) {
  console.error("Missing PROD_MONGODB_URI in server/.env");
  process.exit(1);
}

const VERIFIED_VGM_FILTER = {
  moduleName: "VGM_SUBMISSION",
  status: { $ne: "cancelled" },
  $and: [
    {
      $or: [
        { "response.data.cntnrStatus": { $regex: /verified|success/i } },
        { "response.data.response": { $regex: /verified|success/i } },
        { "response.data.message": { $regex: /verified|success/i } },
      ],
    },
    {
      $or: [
        { "request.body.vgmWbAttList": { $exists: true } },
        { "request.body.attachments": { $exists: true } },
        { "request.body.attList": { $exists: true } },
        { "response.data.vgmWbAttList": { $exists: true } },
        { "response.data.attachments": { $exists: true } },
        { "response.data.attList": { $exists: true } },
      ],
    },
  ],
};

const ATTACHMENT_UNSET_FIELDS = {
  "request.body.vgmWbAttList": "",
  "request.body.attachments": "",
  "request.body.attList": "",
  "response.data.vgmWbAttList": "",
  "response.data.attachments": "",
  "response.data.attList": "",
};

const fmtMB = (bytes) => `${((bytes || 0) / (1024 * 1024)).toFixed(2)} MB`;

async function printDbStats(db, label) {
  console.log(`\n=== ${label} ===`);
  const dbStats = await db.stats();
  console.log(
    `DB: ${db.databaseName} | dataSize: ${fmtMB(dbStats.dataSize)} | storageSize: ${fmtMB(dbStats.storageSize)} | indexSize: ${fmtMB(dbStats.indexSize)}`
  );

  const cols = await db.listCollections().toArray();
  const stats = [];
  for (const col of cols) {
    try {
      const s = await db.command({ collStats: col.name });
      stats.push({
        name: col.name,
        count: s.count,
        dataSize: s.size,
        storageSize: s.storageSize,
      });
    } catch {
      // ignore views/system collections
    }
  }
  stats.sort((a, b) => b.dataSize - a.dataSize);
  for (const s of stats) {
    console.log(
      `  - ${s.name.padEnd(28)} count=${String(s.count).padStart(7)}  data=${fmtMB(s.dataSize).padStart(10)}  storage=${fmtMB(s.storageSize).padStart(10)}`
    );
  }
}

async function run() {
  console.log(`Mode: ${EXECUTE ? "EXECUTE (MODIFYING PROD DB)" : "DRY-RUN (READ-ONLY)"}`);
  await mongoose.connect(TARGET_URI, { serverSelectionTimeoutMS: 10000 });
  const db = mongoose.connection.db;

  await printDbStats(db, "BEFORE");

  const cols = new Set((await db.listCollections().toArray()).map((c) => c.name));
  const esbColName = cols.has("esbs") ? "esbs" : null;
  const form13ColName = cols.has("form13") ? "form13" : cols.has("form13s") ? "form13s" : null;
  const apiLogsColName = cols.has("apilogs") ? "apilogs" : null;

  const esbCount = esbColName ? await db.collection(esbColName).countDocuments() : 0;
  const form13Count = form13ColName ? await db.collection(form13ColName).countDocuments() : 0;
  const totalVgmCount = apiLogsColName
    ? await db.collection(apiLogsColName).countDocuments({ moduleName: "VGM_SUBMISSION" })
    : 0;
  const verifiedVgmWithAttCount = apiLogsColName
    ? await db.collection(apiLogsColName).countDocuments(VERIFIED_VGM_FILTER)
    : 0;

  console.log("\n=== PLANNED ACTIONS ===");
  console.log(`1. Delete ALL ESB docs (${esbColName || "none"}): ${esbCount}`);
  console.log(`2. Delete ALL Form13 docs (${form13ColName || "none"}): ${form13Count}`);
  console.log(
    `3. Unset attachments on verified VGM logs (${apiLogsColName || "none"}): ${verifiedVgmWithAttCount} / ${totalVgmCount} total VGM logs`
  );

  if (!EXECUTE) {
    console.log("\nDry-run complete. Re-run with --execute to apply changes.");
    await mongoose.disconnect();
    return;
  }

  console.log("\n=== EXECUTING ===");

  if (esbColName && esbCount > 0) {
    const res = await db.collection(esbColName).deleteMany({});
    console.log(`Deleted ${res.deletedCount} documents from ${esbColName}`);
  } else {
    console.log(`No ESB documents to delete (${esbColName || "collection not found"})`);
  }

  if (form13ColName && form13Count > 0) {
    const res = await db.collection(form13ColName).deleteMany({});
    console.log(`Deleted ${res.deletedCount} documents from ${form13ColName}`);
  } else {
    console.log(`No Form13 documents to delete (${form13ColName || "collection not found"})`);
  }

  if (apiLogsColName && verifiedVgmWithAttCount > 0) {
    const res = await db
      .collection(apiLogsColName)
      .updateMany(VERIFIED_VGM_FILTER, { $unset: ATTACHMENT_UNSET_FIELDS });
    console.log(
      `Unset attachments on ${res.modifiedCount} verified VGM documents in ${apiLogsColName} (matched: ${res.matchedCount})`
    );
  } else {
    console.log("No verified VGM documents with attachments to clean");
  }

  await printDbStats(db, "AFTER");
  await mongoose.disconnect();
}

run().catch(async (err) => {
  console.error("Cleanup script failed:", err.message);
  if (err.codeName) console.error("codeName:", err.codeName);
  try {
    await mongoose.disconnect();
  } catch {}
  process.exit(1);
});
