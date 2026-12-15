import { ApiLogger } from "../services/apiLogger.js";
import ApiLog from "../models/ApiLog.js";
import config from "../config.js";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import UserModel from "../models/User.js";

const DEFAULT_LOG_LOOKBACK_DAYS = 7;
const DEFAULT_VGM_DEDUP_LOOKBACK_DAYS = 30;

const buildCreatedAtRange = (dateFrom, dateTo, defaultDays = DEFAULT_LOG_LOOKBACK_DAYS) => {
  const dateQuery = {};
  if (dateFrom && dateFrom !== "null" && dateFrom !== "undefined") {
    const parsedFrom = new Date(dateFrom);
    if (!isNaN(parsedFrom.getTime())) {
      dateQuery.$gte = parsedFrom;
    }
  }
  if (dateTo && dateTo !== "null" && dateTo !== "undefined") {
    const parsedTo = new Date(dateTo);
    if (!isNaN(parsedTo.getTime())) {
      const endOfDay = new Date(parsedTo);
      endOfDay.setHours(23, 59, 59, 999);
      dateQuery.$lte = endOfDay;
    }
  }
  if (Object.keys(dateQuery).length === 0) {
    dateQuery.$gte = new Date(Date.now() - defaultDays * 24 * 60 * 60 * 1000);
  }
  return dateQuery;
};

const escapeRegExp = (string) => {
  if (!string) return "";
  return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

const sanitizeVGMPayload = (body) => {
  if (!body) return body;
  
  // List of fields recognized by ODeX VGM API (IVGMWBVo)
  const allowedFields = [
    "linerId", "vesselNm", "voyageNo", "bookNo", "locId", "handoverLoc", 
    "shipperTp", "authPrsnNm", "authDesignation", "authMobNo", "odexRefNo", 
    "vgmEvalMethod", "cntnrNo", "cntnrSize", "cntnrTp", "cargoTp", 
    "cscPlateMaxWtLimit", "cscPlateMaxWtUom", "cargoWt", "cargoWtUom", 
    "tareWt", "tareWtUom", "totWt", "totWtUom", "imoNo1", "unNo1", 
    "shipId", "shipperNm", "shipRegTP", "shipRegNo", "weighBridgeRegNo", 
    "weighBridgeAddrLn1", "weighBridgeAddrLn2", "weighBridgeAddrLn3", 
    "weighBridgeSlipNo", "weighBridgeWtTs", "terminalCode", "vgmWbAttList",
    "hashKey", "vgmId", "status"
  ];

  const cleaned = {};
  allowedFields.forEach(field => {
    if (body[field] !== undefined) {
      cleaned[field] = body[field];
    }
  });

  return cleaned;
};


export const submitVGM = async (req, res) => {
  try {
    // Sanitize input
    req.body.bookNo = req.body.bookNo?.toString().trim();
    req.body.cntnrNo = req.body.cntnrNo?.toString().trim();

    const bookNo = req.body.bookNo;
    const cntnrNo = req.body.cntnrNo;


    // Check if a request already exists for this booking + container combination
    // Use exact compound index lookup first + lightweight selection + bounded createdAt window
    const existingLog = (bookNo && cntnrNo)
      ? await ApiLogger.findLatestVgmLog(bookNo, cntnrNo, {
          selectFields: "_id response status",
          lookbackDays: DEFAULT_VGM_DEDUP_LOOKBACK_DAYS,
        })
      : null;

    if (existingLog && ApiLogger.isLogVerified(existingLog)) {
      return res.json({
        success: true,
        data: { ...existingLog.response?.data, logId: existingLog._id },
        logId: existingLog._id,
        message: "VGM request is already verified",
      });
    }

    const requestData = {
      url: `${config.odex.baseUrl}/RS/iVGMService/json/saveVgmWb`,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: sanitizeVGMPayload(req.body),
    };

    const result = await ApiLogger.logAndForward(
      "VGM_SUBMISSION",
      requestData,
      existingLog?._id
    );

    if (result.success) {
      res.json({
        success: true,
        data: { ...result.data, logId: result.logId },
        logId: result.logId,
      });
    } else {
      res.status(500).json({
        success: false,
        error: result.error,
        logId: result.logId,
      });
    }
  } catch (error) {
    console.error("Submit VGM Error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

export const saveVGM = async (req, res) => {
  try {
    // Sanitize input
    req.body.bookNo = req.body.bookNo?.toString().trim();
    req.body.cntnrNo = req.body.cntnrNo?.toString().trim();

    const bookNo = req.body.bookNo;
    const cntnrNo = req.body.cntnrNo;


    // Check if a draft or request already exists for this booking + container combination
    // Select only _id to prevent loading megabytes of base64 attachment payload into memory
    const existingDraft = (bookNo && cntnrNo)
      ? await ApiLogger.findLatestVgmLog(bookNo, cntnrNo, {
          selectFields: "_id",
          lookbackDays: DEFAULT_VGM_DEDUP_LOOKBACK_DAYS,
        })
      : null;



    const requestData = {
      url: `${config.odex.baseUrl}/RS/iVGMService/json/saveVgmWb`,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: sanitizeVGMPayload(req.body),
      timestamp: new Date()
    };

    let savedLog;

    if (existingDraft) {
      // Update existing draft
      savedLog = await ApiLog.findByIdAndUpdate(
        existingDraft._id,
        {
          request: requestData,
          response: {
            data: { message: "Draft updated" },
            timestamp: new Date()
          },
          status: "saved",
          remarks: `Draft updated on ${new Date().toISOString()}`
        },
        { new: true }
      );
    } else {
      // Create new draft
      savedLog = new ApiLog({
        moduleName: "VGM_SUBMISSION",
        request: requestData,
        response: {
          data: { message: "Saved as draft" },
          timestamp: new Date()
        },
        status: "saved",
        remarks: "Saved by user as draft"
      });
      await savedLog.save();
    }

    res.json({
      success: true,
      data: {
        message: existingDraft ? "Draft updated successfully" : "Draft saved successfully",
        isUpdate: !!existingDraft,
        logId: savedLog._id
      },
      logId: savedLog._id,
    });
  } catch (error) {
    console.error("Save VGM Error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

export const getVGMStatus = async (req, res) => {
  try {
    const { vgmId } = req.params;

    const log = await ApiLog.findById(vgmId).lean();

    if (!log) {
      return res.status(404).json({ error: "VGM request not found" });
    }

    const requestBody = log.request?.body || {};
    const responseData = log.response?.data || {};

    const transformedRequest = {
      vgmId: log._id,
      _id: log._id,
      cntnrNo: requestBody.cntnrNo,
      bookNo: requestBody.bookNo,
      status: log.status,
      cntnrStatus: responseData.cntnrStatus || log.status,
      totWt: requestBody.totWt,
      totWtUom: requestBody.totWtUom,
      vgmEvalMethod: requestBody.vgmEvalMethod,
      weighBridgeSlipNo: requestBody.weighBridgeSlipNo,
      weighBridgeWtTs: requestBody.weighBridgeWtTs,
      createdAt: log.createdAt,
      response: responseData.response || responseData.message || "Pending",
      remarks: log.remarks,
    };

    res.json(transformedRequest);
  } catch (error) {
    console.error("Get VGM status error:", error);
    res.status(500).json({
      error: "Failed to fetch VGM status",
      details: error.message,
    });
  }
};

export const getAuthorization = async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ success: false, error: "Username and password are required" });
    }

    // Connect to User DB and check credentials
    const user = await UserModel.findOne({ username });
    if (!user) {
      return res.status(401).json({ success: false, error: "Invalid username or password" });
    }

    const passwordMatch = bcrypt.compareSync(password, user.password);
    if (!passwordMatch) {
      return res.status(401).json({ success: false, error: "Invalid username or password" });
    }

    // Get credentials from environment config
    const pyrCode = config.odex.pyrCode;
    const hashKey = config.odex.hashKey;

    if (!pyrCode) {
      return res.status(500).json({ success: false, error: "ODeX Payor Code (pyrCode) is not configured in backend" });
    }

    // Generate current timestamp in YYYY-MM-DD HH:mm:ss format
    const now = new Date();
    const pad = (n) => n.toString().padStart(2, '0');
    const fromTs = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

    const requestBody = {
      pyrCode,
      hashKey,
      fromTs,
    };

    // Pass secret key automatically
    if (!requestBody.hashKey) {
      if (config.odex.secretKey) {
        requestBody.hashKey = config.odex.secretKey;
      } else {
        console.warn("ODeX Secret Key is missing in server config");
      }
    }

    const requestData = {
      url: `${config.odex.baseUrl}/RS/iVGMService/json/getVGMAccessInfo`,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: requestBody,
    };

    const result = await ApiLogger.logAndForward("AUTHORIZATION", requestData);

    if (result.success) {
      const shippers = result.data || [];
      
      // Create JWT token containing user details and shippers list
      const token = jwt.sign(
        {
          id: user._id,
          username: user.username,
          first_name: user.first_name,
          last_name: user.last_name,
          email: user.email || "",
          role: user.role,
          pyrCode: pyrCode,
          pyrName: user.company || `${user.first_name || ""} ${user.last_name || ""}`.trim(),
          shippers: shippers
        },
        config.jwt.secret,
        { expiresIn: config.jwt.expiration }
      );

      const isHttps = Boolean(req.secure || req.headers["x-forwarded-proto"] === "https");

      res.cookie("odex_auth", token, {
        httpOnly: true,
        secure: isHttps,
        sameSite: isHttps ? "None" : "Lax",
        maxAge: 24 * 60 * 60 * 1000, // 24 hours
      });

      const userPayload = {
        id: user._id,
        username: user.username,
        first_name: user.first_name,
        last_name: user.last_name,
        email: user.email || "",
        role: user.role,
        pyrCode: pyrCode,
        pyrName: user.company || `${user.first_name || ""} ${user.last_name || ""}`.trim(),
      };

      res.json({
        success: true,
        token,
        user: userPayload,
        userData: userPayload,
        data: {
          user: userPayload,
          userData: userPayload,
          shippers: shippers,
        },
        shippers: shippers,
        logId: result.logId,
      });
    } else {
      res.status(500).json({
        success: false,
        error: result.error,
        logId: result.logId,
      });
    }
  } catch (error) {
    console.error("Get Authorization Error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

export const logout = async (req, res) => {
  res.clearCookie("odex_auth");
  res.json({ success: true, message: "Logged out successfully" });
};

export const getCurrentUser = async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    const bearerToken =
      authHeader && authHeader.startsWith("Bearer ")
        ? authHeader.slice(7).trim()
        : null;
    const token = req.cookies.odex_auth || bearerToken;

    if (!token) {
      return res.status(401).json({ success: false, message: "Not authenticated" });
    }

    const decoded = jwt.verify(token, config.jwt.secret);

    // If environment configurations changed (e.g. PILOT_PYRCODE updated in env),
    // force clean re-authentication so frontend syncs with new credentials.
    if (config.odex.pyrCode && decoded.pyrCode && decoded.pyrCode !== config.odex.pyrCode) {
      res.clearCookie("odex_auth");
      return res.status(401).json({ success: false, message: "Session stale due to configuration change" });
    }

    const userInfo = {
      id: decoded.id,
      username: decoded.username,
      first_name: decoded.first_name,
      last_name: decoded.last_name,
      email: decoded.email || "",
      role: decoded.role,
      pyrCode: decoded.pyrCode,
      pyrName: decoded.pyrName,
    };

    res.json({
      success: true,
      user: userInfo,
      userData: userInfo,
      shippers: decoded.shippers || [],
      data: {
        user: userInfo,
        userData: userInfo,
        shippers: decoded.shippers || [],
      },
    });
  } catch (error) {
    res.status(401).json({ success: false, message: "Invalid session" });
  }
};

// Auto-login using credentials from environment variables
export const autoLogin = async (req, res) => {
  try {
    // Get credentials from environment config
    const pyrCode = config.odex.pyrCode;
    const hashKey = config.odex.hashKey;

    if (!pyrCode || !hashKey) {
      return res.status(500).json({
        success: false,
        error: "Auto-login credentials not configured in environment",
      });
    }

    // Find the first user in the DB to associate with auto-login
    const user = (await UserModel.findOne({ username: "arpit_singhal" })) || (await UserModel.findOne());
    if (!user) {
      return res.status(500).json({
        success: false,
        error: "No users found in user database to associate with auto-login",
      });
    }

    // Generate current timestamp in YYYY-MM-DD HH:mm:ss format
    const now = new Date();
    const pad = (n) => n.toString().padStart(2, "0");
    const fromTs = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

    const requestBody = {
      pyrCode,
      hashKey,
      fromTs,
    };

    const requestData = {
      url: `${config.odex.baseUrl}/RS/iVGMService/json/getVGMAccessInfo`,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: requestBody,
    };

    const result = await ApiLogger.logAndForward("AUTHORIZATION", requestData);

    if (result.success) {
      const shippers = result.data || [];

      // Create JWT token containing user details and shippers list
      const token = jwt.sign(
        {
          id: user._id,
          username: user.username,
          first_name: user.first_name,
          last_name: user.last_name,
          email: user.email || "",
          role: user.role,
          pyrCode: pyrCode,
          pyrName: user.company || `${user.first_name || ""} ${user.last_name || ""}`.trim(),
          shippers: shippers,
        },
        config.jwt.secret,
        { expiresIn: config.jwt.expiration }
      );

      const isHttps = Boolean(req.secure || req.headers["x-forwarded-proto"] === "https");

      res.cookie("odex_auth", token, {
        httpOnly: true,
        secure: isHttps,
        sameSite: isHttps ? "None" : "Lax",
        maxAge: 24 * 60 * 60 * 1000, // 24 hours
      });

      const userPayload = {
        id: user._id,
        username: user.username,
        first_name: user.first_name,
        last_name: user.last_name,
        email: user.email || "",
        role: user.role,
        pyrCode: pyrCode,
        pyrName: user.company || `${user.first_name || ""} ${user.last_name || ""}`.trim(),
      };

      res.json({
        success: true,
        token,
        user: userPayload,
        userData: userPayload,
        data: {
          user: userPayload,
          userData: userPayload,
          shippers: shippers,
        },
        shippers: shippers,
        logId: result.logId,
        message: "Auto-login successful",
      });
    } else {
      console.error("[AUTO-LOGIN] Failed:", result.error);
      res.status(500).json({
        success: false,
        error: result.error,
        logId: result.logId,
      });
    }
  } catch (error) {
    console.error("Auto-Login Error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

// Edit specific fields of a log and retrigger API
export const editApiLog = async (req, res) => {
  try {
    const { logId } = req.params;
    const updates = req.body;

    // Get original log
    const originalLog = await ApiLog.findById(logId);
    if (!originalLog) {
      return res.status(404).json({ error: "Log not found" });
    }

    // Create updated request data with clean headers
    const updatedRequest = {
      ...originalLog.request.toObject(),
      ...updates.request,
      body: { ...originalLog.request.body, ...updates.request?.body },
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...updates.request?.headers,
      },
    };

    // Create new log entry for the edit
    const newLog = new ApiLog({
      ...originalLog.toObject(),
      _id: undefined, // Let MongoDB generate new ID
      request: updatedRequest,
      response: {},
      status: "pending",
      originalLogId: logId,
      remarks: `Edited from log ${logId}`,
    });

    await newLog.save();

    // Retrigger API call with updated data
    const result = await ApiLogger.logAndForward(
      newLog.moduleName,
      updatedRequest,
      newLog._id
    );

    if (result.success) {
      res.json({
        success: true,
        data: { ...result.data, logId: result.logId },
        originalLogId: logId,
        newLogId: result.logId,
        message: "API retriggered successfully with updated data",
      });
    } else {
      res.status(500).json({
        success: false,
        error: result.error,
        originalLogId: logId,
        newLogId: result.logId,
      });
    }
  } catch (error) {
    console.error("Edit API Log Error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

// Update entire log record and retrigger API
export const updateApiLog = async (req, res) => {
  try {
    const { logId } = req.params;
    const { request, moduleName } = req.body;

    // Verify original log exists
    const originalLog = await ApiLog.findById(logId);
    if (!originalLog) {
      return res.status(404).json({ error: "Log not found" });
    }

    // Create completely new log with clean headers
    const newLog = new ApiLog({
      moduleName: moduleName || originalLog.moduleName,
      request: {
        url: request.url || originalLog.request.url,
        method: request.method || originalLog.request.method,
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          ...request.headers,
        },
        body: request.body || originalLog.request.body,
        timestamp: new Date(),
      },
      status: "pending",
      originalLogId: logId,
      remarks: `Complete update from log ${logId}`,
    });

    await newLog.save();

    // Retrigger API call
    const result = await ApiLogger.logAndForward(
      newLog.moduleName,
      newLog.request,
      newLog._id
    );

    if (result.success) {
      res.json({
        success: true,
        data: { ...result.data, logId: result.logId },
        originalLogId: logId,
        newLogId: result.logId,
        message: "API retriggered successfully with new data",
      });
    } else {
      res.status(500).json({
        success: false,
        error: result.error,
        originalLogId: logId,
        newLogId: result.logId,
      });
    }
  } catch (error) {
    console.error("Update API Log Error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

// Get log by ID
export const getLogById = async (req, res) => {
  try {
    const { logId } = req.params;
    const log = await ApiLog.findById(logId);

    if (!log) {
      return res.status(404).json({ error: "Log not found" });
    }

    res.json(log);
  } catch (error) {
    console.error("Get Log By ID Error:", error);
    res.status(500).json({ error: error.message });
  }
};

// Get logs by module with pagination
export const getLogsByModule = async (req, res) => {
  try {
    const { moduleName } = req.params;
    const { page = 1, limit = 10, dateFrom, dateTo } = req.query;
    const createdAtRange = buildCreatedAtRange(dateFrom, dateTo, DEFAULT_LOG_LOOKBACK_DAYS);

    const logs = await ApiLogger.getLogsByModule(
      moduleName,
      parseInt(page),
      parseInt(limit),
      createdAtRange
    );
    const total = await ApiLog.countDocuments({ moduleName, createdAt: createdAtRange });

    res.json({
      logs,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Get Logs By Module Error:", error);
    res.status(500).json({ error: error.message });
  }
};

export const getVGMRequests = async (req, res) => {
  try {
    const {
      status,
      containerNo,
      bookingNo,
      search,
      dateFrom,
      dateTo,
      page = 1,
      limit = 10,
    } = req.query;

    // Build filter query for VGM submissions
    const filterQuery = { moduleName: "VGM_SUBMISSION" };
    const andConditions = [];

    // Status filter - check both status field and response data
    if (status) {
      andConditions.push({
        $or: [
          { status: { $regex: status, $options: "i" } },
          { "response.data.cntnrStatus": { $regex: status, $options: "i" } },
        ],
      });
    }

    // Generic Search (Container OR Booking)
    if (search) {
      andConditions.push({
        $or: [
          { "request.body.cntnrNo": { $regex: search, $options: "i" } },
          { "request.body.bookNo": { $regex: search, $options: "i" } },
        ],
      });
    }

    // Container number filter (specific)
    if (containerNo) {
      andConditions.push({
        "request.body.cntnrNo": { $regex: containerNo, $options: "i" },
      });
    }

    // Booking number filter (specific)
    if (bookingNo) {
      if (req.query.exactMatch === "true") {
        andConditions.push({ "request.body.bookNo": bookingNo });
      } else {
        andConditions.push({
          "request.body.bookNo": { $regex: bookingNo, $options: "i" },
        });
      }
    }

    // Liner/Shipping Line filter
    if (req.query.linerId) {
      andConditions.push({ "request.body.linerId": req.query.linerId });
    }

    // Always bound apilogs search by createdAt (defaults to last 7 days) so { moduleName: 1, createdAt: -1 } is used
    andConditions.push({
      createdAt: buildCreatedAtRange(dateFrom, dateTo, DEFAULT_LOG_LOOKBACK_DAYS),
    });

    // Combine all conditions
    if (andConditions.length > 0) {
      filterQuery.$and = andConditions;
    }

    const skip = (page - 1) * parseInt(limit);
    const parsedLimit = parseInt(limit);

    let requests = null;
    let total = null;

    if (process.env.USE_ATLAS_SEARCH === "true" && (search || containerNo || (bookingNo && req.query.exactMatch !== "true"))) {
      try {
        const createdAtRange = buildCreatedAtRange(dateFrom, dateTo, DEFAULT_LOG_LOOKBACK_DAYS);
        const searchMust = [];
        if (search) {
          const wildcard = `*${String(search).trim()}*`;
          searchMust.push({
            compound: {
              should: [
                { wildcard: { query: wildcard, path: "request.body.cntnrNo", allowAnalyzedField: true } },
                { wildcard: { query: wildcard, path: "request.body.bookNo", allowAnalyzedField: true } },
              ],
              minimumShouldMatch: 1,
            },
          });
        }
        if (containerNo) {
          searchMust.push({
            wildcard: { query: `*${String(containerNo).trim()}*`, path: "request.body.cntnrNo", allowAnalyzedField: true },
          });
        }
        if (bookingNo && req.query.exactMatch !== "true") {
          searchMust.push({
            wildcard: { query: `*${String(bookingNo).trim()}*`, path: "request.body.bookNo", allowAnalyzedField: true },
          });
        }

        const searchFilter = [
          { equals: { path: "moduleName", value: "VGM_SUBMISSION" } },
          { range: { path: "createdAt", ...(createdAtRange.$gte ? { gte: createdAtRange.$gte } : {}), ...(createdAtRange.$lte ? { lte: createdAtRange.$lte } : {}) } },
        ];
        if (req.query.linerId) {
          searchFilter.push({ equals: { path: "request.body.linerId", value: String(req.query.linerId) } });
        }

        const postMatch = {};
        if (status) {
          postMatch.$or = [
            { status: { $regex: status, $options: "i" } },
            { "response.data.cntnrStatus": { $regex: status, $options: "i" } },
          ];
        }
        if (bookingNo && req.query.exactMatch === "true") {
          postMatch["request.body.bookNo"] = bookingNo;
        }

        const pipeline = [
          {
            $search: {
              index: process.env.ATLAS_SEARCH_INDEX_APILOGS || "default",
              compound: { must: searchMust, filter: searchFilter },
            },
          },
          ...(Object.keys(postMatch).length > 0 ? [{ $match: postMatch }] : []),
          { $sort: { createdAt: -1 } },
          {
            $facet: {
              rows: [
                { $skip: skip },
                { $limit: parsedLimit },
                { $project: { "request.body.vgmWbAttList": 0 } },
              ],
              count: [{ $count: "total" }],
            },
          },
        ];

        const [aggRes] = await ApiLog.aggregate(pipeline);
        requests = aggRes?.rows || [];
        total = aggRes?.count?.[0]?.total || 0;
      } catch (searchErr) {
        console.warn("[apiLogController] Atlas $search unavailable, falling back to $regex:", searchErr.message);
      }
    }

    if (requests === null) {
      // Fetch paginated results (exclude the large base64 attachments field for list performance)
      requests = await ApiLog.find(filterQuery, {
        "request.body.vgmWbAttList": 0
      })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parsedLimit)
        .lean();

      total = await ApiLog.countDocuments(filterQuery);
    }

    // Transform data for frontend display
    const transformedRequests = requests.map((log) => {
      const requestBody = log.request?.body || {};
      const responseData = log.response?.data || {};

      // Determine the display status
      const displayStatus = responseData.cntnrStatus || log.status;

      return {
        vgmId: log._id,
        cntnrNo: requestBody.cntnrNo,
        cntnrSize: requestBody.cntnrSize,
        bookNo: requestBody.bookNo,
        linerId: requestBody.linerId, // Shipping Line
        locId: requestBody.locId, // Port
        status: log.status, // Original status
        cntnrStatus: displayStatus, // Display status for UI
        totWt: requestBody.totWt,
        totWtUom: requestBody.totWtUom,
        shipperNm: requestBody.shipperNm,
        vgmEvalMethod: requestBody.vgmEvalMethod,
        weighBridgeSlipNo: requestBody.weighBridgeSlipNo,
        weighBridgeWtTs: requestBody.weighBridgeWtTs,
        createdAt: log.createdAt,
        response: responseData.response || responseData.message || "Pending",
        remarks: log.remarks,
      };
    });

    res.json({
      requests: transformedRequests,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Get VGM requests error:", error);
    res.status(500).json({
      error: "Failed to fetch VGM requests",
      details: error.message,
    });
  }
};

// server/src/controllers/apiLogController.js

// Update VGM request and retrigger third-party API
// server/src/controllers/apiLogController.js

// Update VGM request and retrigger third-party API
// server/src/controllers/apiLogController.js

// Get VGM request by ID for editing
export const getVGMRequestById = async (req, res) => {
  try {
    const { vgmId } = req.params;

    const log = await ApiLog.findById(vgmId).lean();

    if (!log) {
      return res.status(404).json({ error: "VGM request not found" });
    }

    // Return complete log data including original request and response
    res.json({
      _id: log._id,
      vgmId: log._id,
      ...log.request?.body,
      status: log.status,
      cntnrStatus: log.response?.data?.cntnrStatus || log.status,
      response: log.response?.data,
      createdAt: log.createdAt,
      originalRequest: log.request?.body,
      apiResponse: log.response?.data,
    });
  } catch (error) {
    console.error("Get VGM request by ID error:", error);
    res.status(500).json({
      error: "Failed to fetch VGM request",
      details: error.message,
    });
  }
};

// Update VGM request and retrigger third-party API
// Update VGM request and retrigger third-party API
export const updateVGMRequest = async (req, res) => {
  try {
    const { vgmId } = req.params;
    const updateData = req.body;

    // Sanitize input
    if (updateData.bookNo) updateData.bookNo = updateData.bookNo.toString().trim();
    if (updateData.cntnrNo) updateData.cntnrNo = updateData.cntnrNo.toString().trim();


    // Get the original VGM request
    const originalLog = await ApiLog.findById(vgmId);
    if (!originalLog) {
      return res.status(404).json({ error: "VGM request not found" });
    }

    if (ApiLogger.isLogVerified(originalLog)) {
      return res.status(400).json({
        success: false,
        error: "Cannot update a verified VGM request. You must cancel it manually first.",
      });
    }

    // Create updated request data
    const updatedRequestData = {
      ...originalLog.request.toObject(),
      body: sanitizeVGMPayload({
        ...originalLog.request.body,
        ...updateData,
      }),
    };

    // Update the existing log with pending status
    await ApiLog.findByIdAndUpdate(vgmId, {
      request: updatedRequestData,
      status: "pending",
      remarks: `Updated and resubmitted on ${new Date().toISOString()}`,
      $inc: { retryCount: 1 },
    });

    // Retrigger API call to third party with updated data
    const result = await ApiLogger.logAndForward(
      "VGM_SUBMISSION",
      updatedRequestData,
      vgmId
    );

    // Update the log with the response
    if (result.success) {
      await ApiLog.findByIdAndUpdate(vgmId, {
        "response.data": result.data,
        status: "success",
      });

      res.json({
        success: true,
        data: { ...result.data, logId: result.logId },
        message: "VGM request updated and resubmitted successfully",
        vgmId: vgmId,
      });
    } else {

      // Safely handle the error - always ensure it's an object
      let errorData;
      if (!result.error) {
        errorData = { message: "No error information provided" };
      } else if (typeof result.error === "string") {
        errorData = {
          message: result.error,
          originalString: result.error,
        };
      } else if (typeof result.error === "object") {
        errorData = result.error;
      } else {
        errorData = {
          message: "Unknown error type",
          originalValue: String(result.error),
        };
      }

      // Update database with error
      await ApiLog.findByIdAndUpdate(vgmId, {
        "response.data": errorData,
        status: "failed",
      });

      res.status(500).json({
        success: false,
        error: errorData,
        vgmId: vgmId,
        message: "VGM request updated but third-party API call failed",
      });
    }
  } catch (error) {
    console.error("Update VGM request error details:", {
      message: error.message,
      stack: error.stack,
      name: error.name,
      code: error.code,
    });

    res.status(500).json({
      error: "Failed to update VGM request",
      details: error.message,
    });
  }
};

export const cancelVGMRequest = async (req, res) => {
  try {
    const { vgmId } = req.params;

    const log = await ApiLog.findById(vgmId);
    if (!log) {
      return res.status(404).json({ error: "VGM request not found" });
    }

    log.status = "cancelled";
    log.remarks = `Cancelled manually by user on ${new Date().toISOString()}`;
    
    if (log.response && log.response.data) {
      log.response.data.cntnrStatus = "cancelled";
    } else {
      log.response = {
        data: { cntnrStatus: "cancelled" }
      };
    }

    await log.save();

    res.json({
      success: true,
      message: "VGM request cancelled successfully",
      data: log,
    });
  } catch (error) {
    console.error("Cancel VGM request error:", error);
    res.status(500).json({
      error: "Failed to cancel VGM request",
      details: error.message,
    });
  }
};
