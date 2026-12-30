// server/routes/form13.js
import express from "express";
import Form13 from "../models/Form13.js";
import axios from "axios";
import config from "../config.js";
import { validateShipperDetails } from "../controllers/masterDataController.js";
import auditMiddleware from "../middleware/auditTrail.js";
import { fetchDocumentBase64 } from "../utils/fetchDocumentHelper.js";

const router = express.Router();


// ODeX API Configuration
const ODEX_CONFIG = {
  baseURL: config.odex.baseUrl,
  endpoints: {
    vesselMaster: "/RS/iForm13Service/json/getForm13VesselInfo",

    podMaster: "/RS/iForm13Service/json/getForm13PODInfo",
    submitForm13: "/RS/iForm13Service/json/saveF13",
    getStatus: "/RS/iForm13Service/json/getForm13ReqInfo",
    cancelForm13: "/RS/iForm13Service/json/requestF13CancelPyr",
  },
};

// Helper function to get current timestamp in required format
const getCurrentTimestamp = () => {
  const now = new Date();
  return now.toISOString().replace("T", " ").split(".")[0];
};

// Helper function to get hashkey from config
const getHashKey = () => {
  const hashKey = config.odex.hashKey;
  if (!hashKey) {
    throw new Error("ODeX HASHKEY is not configured for this environment");
  }
  return hashKey;
};

// Helper function to call ODeX API with robust error handling

export const callOdexAPI = async (endpoint, requestData, customHeaders = {}) => {
  const url = `${ODEX_CONFIG.baseURL}${endpoint}`;

  try {
    const res = await axios.post(url, requestData, {
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...customHeaders,
      },
      timeout: 30000,
    });


    // ODeX returns JSON even for errors, so no HTML detection needed
    return res.data;
  } catch (error) {
    console.error("❌ ODeX call failed:", error.message);

    if (error.response) {
      // ODeX returned JSON error
      const odexError = error.response.data;
      throw new Error(
        odexError.responseMessage || odexError.error || "ODeX API error"
      );
    } else if (error.request) {
      throw new Error("ODeX service unavailable - no response received");
    } else {
      throw error;
    }
  }
};

// Mock data for testing when API is down
const getMockVesselData = () => {
  return {
    success: true,
    data: [
      {
        vesselCode: "VSL001",
        vesselName: "MAERSK COLUMBUS",
        voyageNo: "234W",
        rotationNo: "ROT12345",
      },
      {
        vesselCode: "VSL002",
        vesselName: "CMA CGM AMERICA",
        voyageNo: "567E",
        rotationNo: "ROT12346",
      },
    ],
  };
};

// Get hashkey for Form 13
router.post("/hashkey", async (req, res) => {
  try {
    const hashKey = getHashKey();

    res.json({
      success: true,
      data: { hashKey },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// Helper to parse chaValidTo in any format (DD-MM-YYYY or YYYY-MM-DD)
const parseValidToDate = (dateStr) => {
  if (!dateStr) return null;
  const clean = String(dateStr).trim();
  if (!clean) return null;

  const dmyMatch = clean.match(/^(\d{2})[-/.](\d{2})[-/.](\d{4})(?:\s+(\d{2}):(\d{2}):(\d{2}))?/);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10) - 1;
    const year = parseInt(dmyMatch[3], 10);
    const hours = dmyMatch[4] !== undefined ? parseInt(dmyMatch[4], 10) : 23;
    const minutes = dmyMatch[5] !== undefined ? parseInt(dmyMatch[5], 10) : 59;
    const seconds = dmyMatch[6] !== undefined ? parseInt(dmyMatch[6], 10) : 59;
    return new Date(year, month, day, hours, minutes, seconds);
  }

  const ymdMatch = clean.match(/^(\d{4})[-/.](\d{2})[-/.](\d{2})(?:\s+(\d{2}):(\d{2}):(\d{2}))?/);
  if (ymdMatch) {
    const year = parseInt(ymdMatch[1], 10);
    const month = parseInt(ymdMatch[2], 10) - 1;
    const day = parseInt(ymdMatch[3], 10);
    const hours = ymdMatch[4] !== undefined ? parseInt(ymdMatch[4], 10) : 23;
    const minutes = ymdMatch[5] !== undefined ? parseInt(ymdMatch[5], 10) : 59;
    const seconds = ymdMatch[6] !== undefined ? parseInt(ymdMatch[6], 10) : 59;
    return new Date(year, month, day, hours, minutes, seconds);
  }

  const d = new Date(clean.replace(' ', 'T'));
  return isNaN(d.getTime()) ? null : d;
};

// Vessel Master API - Calls actual ODeX API
router.post("/vessel-master", async (req, res) => {
  try {
    const { pyrCode } = req.body;

    // Validate required fields
    if (!pyrCode) {
      return res.status(400).json({
        success: false,
        error: "pyrCode is required",
      });
    }

    // Use fromTs from request or default to current timestamp
    const fromTs = req.body.fromTs || getCurrentTimestamp();
    const hashKey = getHashKey();

    // Prepare request for ODeX API
    const vesselRequest = {
      pyrCode,
      fromTs,
      hashKey,
    };

    // Call actual ODeX Vessel Master API
    const odexResponse = await callOdexAPI(
      ODEX_CONFIG.endpoints.vesselMaster,
      vesselRequest
    );

    const list = Array.isArray(odexResponse) ? odexResponse : (Array.isArray(odexResponse?.data) ? odexResponse.data : []);

    // Filter out vessels where today's date is past chaValidTo
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const validVessels = list.filter((v) => {
      if (!v.chaValidTo) return true;
      const vDate = parseValidToDate(v.chaValidTo);
      if (!vDate) return true;
      return vDate >= todayStart;
    });

    res.json({
      success: true,
      data: validVessels,
    });
  } catch (error) {
    console.error("Vessel Master API Error:", error.message);
    const mockData = getMockVesselData();
    res.json(mockData);
  }
});

// POD Master API - Calls actual ODeX API
router.post("/pod-master", async (req, res) => {
  try {
    let odexResponse;
    let success = false;

    if (config.odex.baseUrl && config.odex.hashKey) {
      try {
        const { pyrCode } = req.body;
        if (!pyrCode) {
          return res.status(400).json({
            success: false,
            error: "pyrCode is required",
          });
        }
        const fromTs = req.body.fromTs || getCurrentTimestamp();
        const hashKey = getHashKey();
        const podRequest = {
          pyrCode,
          fromTs,
          hashKey,
        };

        odexResponse = await callOdexAPI(
          ODEX_CONFIG.endpoints.podMaster,
          podRequest
        );
        success = true;
      } catch (configErr) {
        console.warn("ODeX pod-master API call with config failed, trying proxy API fallback:", configErr.message);
      }
    }

    if (!success) {
      const proxyUrl = "https://in.odexglobal.com/RS/iForm13Service/json/getForm13PODInfo";
      const response = await axios.post(proxyUrl, {
        pyrCode: "ODeX/IN/SHP/2511/00001",
        fromTs: "2026-04-27 00:00:00",
        hashKey: "9HTKQ7LWMZRP"
      }, {
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        timeout: 30000,
      });
      odexResponse = response.data;
    }

    res.json({
      success: true,
      data: odexResponse || [],
    });
  } catch (error) {
    console.error("POD Master API Error:", error);

    // Return mock data for testing when API is down
    if (process.env.USE_MOCK_DATA === "true") {
      return res.json({
        success: true,
        data: [
          { portCode: "INBOM", portName: "MUMBAI" },
          { portCode: "INSHA", portName: "SHARJAH" },
        ],
      });
    }

    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// Fetch external document and return base64
router.post("/fetch-document", async (req, res) => {
  try {
    const data = await fetchDocumentBase64(req.body?.url);
    res.json({ success: true, data });
  } catch (err) {
    console.error("Error fetching external document:", err.message);
    res.status(err.statusCode || 500).json({
      success: false,
      error: "Failed to fetch document: " + err.message,
    });
  }
});

// Submit Form 13 - Calls actual ODeX API
// Submit Form 13 - Calls actual ODeX API
// server/routes/form13.js - Update the submit endpoint
router.post("/submit", auditMiddleware("ODEX_Form13"), async (req, res) => {
  try {
    const formData = req.body;
    const { skipOdex = false } = formData;

    // Normalize shipper payload properties according to API guidelines:
    // General Rules:
    // 1. shipperNm is mandatory and should always be provided.
    // 2. shipperCd should always be included in the request. If no code is available, send it as "" (empty string).
    // 3. shipperCity should also be included. It is mandatory only for Tuticorin – DBGT.
    formData.shipperNm = (formData.shipperNm || "").trim();
    formData.shipperCd = formData.shipperCd !== undefined && formData.shipperCd !== null ? formData.shipperCd.toString().trim() : "";
    const shipperCityVal = formData.shipperCity || formData.ShipperCity || "";
    formData.shipperCity = shipperCityVal.trim();
    delete formData.ShipperCity;
    // Preserve odexRefNo if provided for re-request / correction (v6.0 Section 11)
    if (formData.odexRefNo && typeof formData.odexRefNo === "string" && formData.odexRefNo.trim()) {
      formData.odexRefNo = formData.odexRefNo.trim();
    } else {
      delete formData.odexRefNo;
    }

    // Remove integer/ID fields if empty so ODeX never fails deserialization (e.g. bookLinId: "")
    if (formData.bookLinId === "" || formData.bookLinId === null || formData.bookLinId === undefined) {
      delete formData.bookLinId;
    } else if (typeof formData.bookLinId === "string" && /^\d+$/.test(formData.bookLinId.trim())) {
      formData.bookLinId = Number(formData.bookLinId.trim());
    }
    if (formData.reqId === "" || formData.reqId === null || formData.reqId === undefined) {
      delete formData.reqId;
    }

    // Key normalization for ODeX payload compliance
    if (formData.FFCode !== undefined) {
      formData.ffCode = formData.ffCode || formData.FFCode;
      delete formData.FFCode;
    }
    if (formData.IECode !== undefined) {
      formData.ieCode = formData.ieCode || formData.IECode;
      delete formData.IECode;
    }
    if (formData.CHACode !== undefined) {
      formData.chaCode = formData.chaCode || formData.CHACode;
      delete formData.CHACode;
    }
    if (formData.Notify_TO !== undefined) {
      formData.notifyTo = formData.notifyTo || formData.Notify_TO;
      delete formData.Notify_TO;
    }
    if (formData.IsEarlyGateIn !== undefined) {
      formData.isEarlyGateIn = formData.isEarlyGateIn || formData.IsEarlyGateIn;
      delete formData.IsEarlyGateIn;
    }

    // Validate required fields including formType and shipperNm
    const requiredFields = [
      "pyrCode",
      "vesselNm",
      "pod",
      "formType",
      "shipperNm",
    ];
    const missingFields = requiredFields.filter((field) => !formData[field]);

    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        error: `Missing required fields: ${missingFields.join(", ")}`,
      });
    }

    // Special Case – Tuticorin (DBGT)
    if (formData.locId === "INTUT1" && formData.terminalCode === "DBGT") {
      if (!formData.shipperCity) {
        return res.status(400).json({
          success: false,
          error: "Shipper City is required for Tuticorin - DBGT terminal.",
        });
      }
    }

    // CFS Code Validation Rule
    const isCfsNotApplicable =
      formData.formType === "CART_IN" ||
      ["F", "W", "R", "E_TANK"].includes(formData.origin);

    const isCfsMandatory =
      !isCfsNotApplicable &&
      (["C", "CFS_RAIL", "B", "F_CFS"].includes(formData.origin) ||
        formData.terminalCode === "MICT");

    if (isCfsNotApplicable) {
      formData.cfsCode = "";
    } else if (isCfsMandatory && (!formData.cfsCode || !formData.cfsCode.trim())) {
      const reason = formData.terminalCode === "MICT" ? "Terminal is MICT" : `Origin '${formData.origin}'`;
      return res.status(400).json({
        success: false,
        error: `CFS Code is mandatory for ${reason}`,
      });
    }

    // Shipper Master Validation Error 1024
    const shipperCheck = await validateShipperDetails(
      formData.shipperNm,
      formData.shipperCd,
      formData.locId || formData.portCd || formData.portId || "",
      formData.terminalCode || formData.terminal || ""
    );
    if (!shipperCheck.isValid) {
      return res.status(400).json({
        success: false,
        errorCode: 1024,
        error: "Shipper Name or Shipper Code is invalid. Shipper details should match with the master data value.",
      });
    }

    if (shipperCheck.matchedCd) {
      formData.shipperCd = shipperCheck.matchedCd;
    } else if (!formData.shipperCd || formData.shipperCd === "") {
      formData.shipperCd = "OTHR";
    }

    // Always inject correct hashKey from server configuration
    formData.hashKey = getHashKey();

    // Save the EXACT payload as-is
    const form13 = new Form13(formData);
    form13.status = formData.status || (skipOdex ? "SAVED" : "PENDING");
    await form13.save();


    if (skipOdex) {
      return res.json({
        success: true,
        data: { _id: form13._id, message: "Form saved as draft" },
        internalRef: form13._id,
      });
    }

    // Call ODeX API
    const odexResponse = await callOdexAPI(
      ODEX_CONFIG.endpoints.submitForm13,
      formData // Send the exact payload from frontend
    );

    // Update with ODeX reference
    const odexRefNo = odexResponse.odexRefNo || odexResponse.data?.odexRefNo;

    if (odexRefNo) {
      form13.odexRefNo = odexRefNo;
      form13.status = "SUBMITTED";
      await form13.save();
    } else {
      // If no ref no but API succeeded, maybe it's held or needs review
      form13.status = "SUBMITTED_LOCAL";
      await form13.save();
    }

    res.json({
      success: true,
      data: odexResponse,
      internalRef: form13._id,
    });
  } catch (error) {
    console.error("Form 13 Submission Error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// Get Form 13 Status - Calls actual ODeX API
router.post("/status", async (req, res) => {
  try {
    const { pyrCode, odexRefNo, bookNo } = req.body;
    let cntrList = req.body.cntrList;

    if (!pyrCode || !odexRefNo) {
      return res.status(400).json({
        success: false,
        error: "pyrCode and odexRefNo are required",
      });
    }

    // If cntrList is missing, retrieve container numbers from existing Form 13 document
    if (!cntrList || !Array.isArray(cntrList) || cntrList.length === 0) {
      const existingDoc = await Form13.findOne({ odexRefNo }).lean();
      if (existingDoc) {
        const sourceContainers = existingDoc.cntrList || existingDoc.containers || [];
        cntrList = sourceContainers.map(c => ({ cntnrNo: c.cntnrNo })).filter(c => !!c.cntnrNo);
      }
    }

    if (!cntrList || !Array.isArray(cntrList) || cntrList.length === 0) {
      return res.status(400).json({
        success: false,
        error: "cntrList with at least one container (cntnrNo) is required for status check",
      });
    }

    // Build v6 compliant status request (Section 17) - cntrList is mandatory, hashKey is NOT sent in status request
    const statusRequest = {
      pyrCode: pyrCode.trim(),
      odexRefNo: odexRefNo.trim(),
      cntrList: cntrList.map(c => ({ cntnrNo: (c.cntnrNo || "").trim() }))
    };

    if (bookNo && typeof bookNo === "string" && bookNo.trim()) {
      statusRequest.bookNo = bookNo.trim();
    }

    // Call actual ODeX Status API
    const odexResponse = await callOdexAPI(
      ODEX_CONFIG.endpoints.getStatus,
      statusRequest
    );

    // Update the local record with the new status information if available
    try {
      const statusObj = Array.isArray(odexResponse) ? odexResponse[0] : odexResponse;

      // Extract status from container list if available, otherwise from root
      const firstCntrStatus = (statusObj?.cntrList && statusObj.cntrList.length > 0)
        ? statusObj.cntrList[0].status
        : null;

      const newStatus = firstCntrStatus || statusObj?.status || statusObj?.currentStatus || "SUBMITTED";

      const queryFilter = { odexRefNo: odexRefNo };
      if (bookNo) queryFilter.bookNo = bookNo;

      const updatedDoc = await Form13.findOneAndUpdate(
        queryFilter,
        {
          $set: {
            statusApiResponse: odexResponse,
            status: newStatus
          }
        },
        { new: true }
      );

      // Return the updated status in the response so frontend can use it immediately
      return res.json({
        success: true,
        data: odexResponse,
        updatedStatus: newStatus
      });
    } catch (dbErr) {
      console.error("Failed to update local status after ODeX check:", dbErr);
      // Fallback response if DB update fails but API succeeded
      return res.json({
        success: true,
        data: odexResponse,
      });
    }
  } catch (error) {
    console.error("Form 13 Status Error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// Cancel Form 13 - Calls actual ODeX API
router.post("/cancel", auditMiddleware("ODEX_Form13"), async (req, res) => {
  try {
    const { odexRefNo, form13ReqCntnrVoList } = req.body;

    if (!odexRefNo || !form13ReqCntnrVoList) {
      return res.status(400).json({
        success: false,
        error: "odexRefNo and form13ReqCntnrVoList are required",
      });
    }

    // For cancellation, ODeX expects clientId and secretKey in headers
    // Using pyrCode as clientId and hashKey as secretKey as per pilot config
    const customHeaders = {
      clientId: config.odex.pyrCode,
      secretKey: config.odex.hashKey,
    };

    // Clean payload to match sample provided by user
    const cancelRequest = {
      odexRefNo,
      form13ReqCntnrVoList: form13ReqCntnrVoList.map((item) => ({
        cntnrNo: item.cntnrNo,
        chaRemarks: item.chaRemarks,
      })),
    };

    // Call actual ODeX Cancellation API
    const odexResponse = await callOdexAPI(
      ODEX_CONFIG.endpoints.cancelForm13,
      cancelRequest,
      customHeaders
    );

    // Check if ODeX returned a business error in the data object despite success: true
    if (odexResponse?.data?.error && Array.isArray(odexResponse.data.error) && odexResponse.data.error.length > 0) {
      return res.status(200).json({
        success: false,
        error: odexResponse.data.error[0],
        data: odexResponse
      });
    }

    res.json({
      success: true,
      data: odexResponse,
    });
  } catch (error) {
    console.error("Form 13 Cancellation Error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// Search for previous Form 13 entry to copy data
router.post("/search-previous", async (req, res) => {
  try {
    const { bnfCode, bookNo } = req.body;
    if (!bnfCode || !bookNo) {
      return res.status(400).json({
        success: false,
        error: "bnfCode and bookNo are required",
      });
    }

    const previous = await Form13.findOne({ bnfCode, bookNo }).sort({
      createdAt: -1,
    });

    res.json({
      success: true,
      data: previous,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// Get all Form 13 requests with filtering and pagination
router.get("/requests", async (req, res) => {
  try {
    const {
      status,
      containerNo,
      bookNo,
      dateFrom,
      dateTo,
      page = 1,
      limit = 10,
    } = req.query;

    // Prevent caching for requests list
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    const filterQuery = {};

    if (status) {
      filterQuery.status = { $regex: status, $options: "i" };
    }

    if (containerNo) {
      filterQuery["containers.cntnrNo"] = { $regex: containerNo, $options: "i" };
    }

    if (bookNo) {
      filterQuery.bookNo = { $regex: bookNo, $options: "i" };
    }

    if (dateFrom || dateTo) {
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
      if (Object.keys(dateQuery).length > 0) {
        filterQuery.createdAt = dateQuery;
      }
    }

    const skip = (page - 1) * parseInt(limit);

    // Fetch paginated results (exclude the large base64 attachments field for list performance)
    const requests = await Form13.find(filterQuery, {
      attList: 0,
      attachments: 0
    })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .lean();

    const total = await Form13.countDocuments(filterQuery);

    res.json({
      success: true,
      data: {
        requests,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    console.error("Get Form 13 requests error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// Get Form 13 request by ID
router.get("/requests/:f13Id", async (req, res) => {
  try {
    const { f13Id } = req.params;
    const request = await Form13.findById(f13Id).lean();

    if (!request) {
      return res.status(404).json({
        success: false,
        error: "Form 13 request not found",
      });
    }

    res.json({
      success: true,
      data: request,
    });
  } catch (error) {
    console.error("Get Form 13 request by ID error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// Update Form 13 request and retrigger API
router.put("/requests/:f13Id", auditMiddleware("ODEX_Form13"), async (req, res) => {
  try {
    const { f13Id } = req.params;
    const updateData = req.body;

    const originalRequest = await Form13.findById(f13Id);
    if (!originalRequest) {
      return res.status(404).json({
        success: false,
        error: "Form 13 request not found",
      });
    }

    // Ensure odexRefNo from original request is retained for re-request / correction (v6.0 Section 11)
    if (!updateData.odexRefNo && originalRequest.odexRefNo) {
      updateData.odexRefNo = originalRequest.odexRefNo;
    }
    if (updateData.odexRefNo && typeof updateData.odexRefNo === "string") {
      updateData.odexRefNo = updateData.odexRefNo.trim();
    } else {
      delete updateData.odexRefNo;
    }

    // Normalize legacy keys and strip empty integer/draft fields before sending to ODeX
    if (updateData.FFCode !== undefined) {
      updateData.ffCode = updateData.ffCode || updateData.FFCode;
      delete updateData.FFCode;
    }
    if (updateData.IECode !== undefined) {
      updateData.ieCode = updateData.ieCode || updateData.IECode;
      delete updateData.IECode;
    }
    if (updateData.CHACode !== undefined) {
      updateData.chaCode = updateData.chaCode || updateData.CHACode;
      delete updateData.CHACode;
    }
    if (updateData.Notify_TO !== undefined) {
      updateData.notifyTo = updateData.notifyTo || updateData.Notify_TO;
      delete updateData.Notify_TO;
    }
    if (updateData.IsEarlyGateIn !== undefined) {
      updateData.isEarlyGateIn = updateData.isEarlyGateIn || updateData.IsEarlyGateIn;
      delete updateData.IsEarlyGateIn;
    }
    if (updateData.ShipperCity !== undefined) {
      updateData.shipperCity = updateData.shipperCity || updateData.ShipperCity;
      delete updateData.ShipperCity;
    }
    if (updateData.bookLinId === "" || updateData.bookLinId === null || updateData.bookLinId === undefined) {
      delete updateData.bookLinId;
    } else if (typeof updateData.bookLinId === "string" && /^\d+$/.test(updateData.bookLinId.trim())) {
      updateData.bookLinId = Number(updateData.bookLinId.trim());
    }
    if (updateData.reqId === "" || updateData.reqId === null || updateData.reqId === undefined) {
      delete updateData.reqId;
    }
    delete updateData.skipOdex;
    delete updateData.outsideWindowIssue;
    delete updateData.form13ApiResponse;
    delete updateData.containers;
    delete updateData.attachments;

    // Inject correct hashKey from server configuration
    updateData.hashKey = getHashKey();

    // Call ODeX API with updated data
    const odexResponse = await callOdexAPI(
      ODEX_CONFIG.endpoints.submitForm13,
      updateData
    );

    // Update the record in database
    const updatedStatus = odexResponse.odexRefNo ? "SUBMITTED" : "FAILED";
    const updatedRequest = await Form13.findByIdAndUpdate(
      f13Id,
      {
        ...updateData,
        status: updatedStatus,
        form13ApiResponse: odexResponse,
        odexRefNo: odexResponse.odexRefNo || originalRequest.odexRefNo,
      },
      { new: true }
    );

    res.json({
      success: true,
      data: odexResponse,
      internalRef: updatedRequest._id,
    });
  } catch (error) {
    console.error("Update Form 13 request error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

export default router;
