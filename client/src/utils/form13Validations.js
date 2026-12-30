// src/utils/form13Validations.js

/**
 * Form 13 Conditional Validation Rules based on API Documentation
 *
 * This file contains all conditional validation rules for Form 13 submission
 * based on the ODeX API documentation version 4.0 (28-06-2025)
 */

// Regex Patterns based on API Spreadsheet Validation
export const alphanumericPattern = /^[A-Za-z0-9+./_ -]*$/;

/**
 * Strip all special characters (keeping only letters, numbers, and single spaces).
 * Used for consigneeAddr and cargoDesc to prevent ODeX API validation errors.
 */
export const stripSpecialChars = (val) =>
  String(val || "")
    .replace(/[^A-Za-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
export const alphanumericNoSpacePattern = /^[A-Za-z0-9+./_-]*$/;
export const lettersOnlyPattern = /^[A-Za-z+./_() -]*$/;
export const digitsOnlyPattern = /^\d*$/;
export const datePattern = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/; // YYYY-MM-DD (1900-2099)

export const validatePattern = (value, pattern, allowEmpty = true) => {
  if (value === null || value === undefined || value === "") {
    return allowEmpty;
  }
  return pattern.test(value.toString());
};

export const validateLength = (value, maxLen, minLen = 0) => {
  if (value === null || value === undefined) {
    return minLen === 0;
  }
  const len = value.toString().length;
  return len >= minLen && len <= maxLen;
};

export const validateEmail = (value) => {
  if (!value) return true;
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  const emails = value.split(/[,;]/).map(e => e.trim()).filter(Boolean);
  if (emails.length === 0) return false;
  return emails.every(email => emailRegex.test(email));
};


// ==============================================
// 1. LOCATION-SPECIFIC VALIDATION RULES
// ==============================================

/**
 * Location-specific field requirements based on Section 5.3 of API doc
 * Each location has different mandatory fields and conditions
 */
export const LOCATION_SPECIFIC_RULES = {
  INMAA1: {
    // Chennai
    name: "Chennai",
    requires: [
      "terminalLoginId",
      "fpod",
      "consigneeNm",
      "consigneeAddr",
      "cargoDesc",
    ],
    optional: [],
    terminalCodes: ["DBGT", "CT1", "CT2", "CT3"],
    specialNotes: "FPOD is mandatory for Chennai location",
    cargoTypeRules: {
      HAZ: [
        "imoNo1",
        "unNo1",
        "fireOfficeCertificate",
        "mmdApproval",
        "msdsSheet",
        "surveyReport",
      ],
      ODC: [
        "rightDimensions",
        "topDimensions",
        "backDimensions",
        "leftDimensions",
        "frontDimensions",
        "odcUnits",
      ],
      REF: ["temp"],
    },
  },

  INPRT1: {
    // Paradip
    name: "Paradip",
    requires: [
      "terminalLoginId",
      "fpod",
      "consigneeNm",
      "consigneeAddr",
      "cargoDesc",
    ],
    optional: [],
    specialNotes: "FPOD is mandatory for Paradip location",
  },

  INKAT1: {
    // Kattupalli
    name: "Kattupalli",
    requires: [
      "terminalLoginId",
      "fpod",
      "consigneeNm",
      "consigneeAddr",
      "cargoDesc",
    ],
    optional: [],
    specialNotes: "FPOD is mandatory for Kattupalli location",
  },

  INCCU1: {
    // Kolkata
    name: "Kolkata",
    requires: [
      "terminalLoginId",
      "fpod",
      "consigneeNm",
      "consigneeAddr",
      "cargoDesc",
    ],
    optional: [],
    specialNotes: "FPOD is mandatory for Kolkata location",
  },

  INENN1: {
    // Ennore
    name: "Ennore",
    requires: [
      "terminalLoginId",
      "fpod",
      "consigneeNm",
      "consigneeAddr",
      "cargoDesc",
    ],
    optional: [],
    specialNotes: "FPOD is mandatory for Ennore location",
  },

  INMUN1: {
    // Mundra
    name: "Mundra",
    requires: [
      "terminalLoginId",
      "consigneeNm",
      "consigneeAddr",
      "cargoDesc",
    ],
    optional: ["fpod"],
    earlyGateIn: {
      enabled: true,
    },
    originRules: {
      F: ["vehicleNo"], // Factory Stuffed requires vehicle number
      R: ["vehicleNo"], // ICD by Road requires vehicle number
    },
    terminalCodes: ["AMCT", "MICT", "GCT", "ACMTPL"],
  },

  INTUT1: {
    // Tuticorin
    name: "Tuticorin",
    requires: ["fpod"],
    optional: ["ShipperCity"],
    terminalSpecific: {
      DBGT: {
        requires: ["ShipperCity"],
        note: "Shipper City is mandatory for DBGT terminal",
      },
    },
    specialNotes: "For DBGT terminal only, Shipper City is mandatory",
  },

  INNSA1: {
    // Nhava Sheva
    name: "Nhava Sheva",
    requiresChaFfIe: true, // One of CHA Code, FF Code or IE Code is required
    optional: [],
    terminalCodes: ["NSICT", "NSIGT", "BMCT", "CCTL", "ICT", "JNPCT", "GTI"],
    terminalRules: {
      NSICT: ["spclStow", "spclStowRemark"],
      NSIGT: ["spclStow", "spclStowRemark"],
      BMCT: ["spclStow", "spclStowRemark"],
      CCTL: ["spclStow", "spclStowRemark"],
      ICT: ["spclStow", "spclStowRemark"],
    },
    specialNotes:
      "For NSICT/NSIGT/BMCT/CCTL/ICT terminals, Special Stow and Remark are required",
  },

  INNML1: {
    // Mangalore
    name: "Mangalore",
    requires: [],
    optional: [],
  },

  INPAV1: {
    // Pipavav
    name: "Pipavav",
    requires: [],
    optional: [],
  },

  INHZA1: {
    // Hazira
    name: "Hazira",
    requires: [],
    optional: [],
  },

  INMRM1: {
    // Marmagoa
    name: "Marmagoa",
    requires: [],
    optional: [],
  },

  INCOK1: {
    // Cochin
    name: "Cochin",
    requires: [],
    optional: [],
  },

  INVTZ1: {
    // Vishakapatnam
    name: "Vishakapatnam",
    requires: [],
    optional: [],
    attachmentRules: {
      origins: ["C", "F", "W"], // Dock, Factory, On Wheel
      requires: ["BOOKING_CONF_COPY", "SHIPPING_INSTRUCTION"],
    },
  },

  INHAL1: {
    // Haldia
    name: "Haldia",
    requires: [],
    optional: [],
  },

  INKRI1: {
    // Krishnapatnam
    name: "Krishnapatnam",
    requires: [],
    optional: [],
  },

  INIXY1: {
    // Kandla
    name: "Kandla",
    requires: [],
    optional: [],
  },

  INKAK1: {
    // Kakinada
    name: "Kakinada",
    requires: [],
    optional: [],
  },
};

// ==============================================
// 2. SHIPPING LINE SPECIFIC RULES
// ==============================================

/**
 * Shipping line specific validation rules
 * Based on Section 7.2 of API documentation
 */
export const SHIPPING_LINE_RULES = {
  // MSC Agency India
  MSCU: {
    name: "MSC",
    requires: ["bookNo", "shpInstructNo"],
    containerRequires: [],
    specialNotes:
      "Booking No and Shipping Instruction No are mandatory for MSC",
    errorCodes: {
      bookNo: "Mandatory for MSC shipping line",
      shpInstructNo: "Shipping Instruction No is mandatory for MSC",
    },
  },
  // MSC Mediterranean Shipping Company S.A
  MSCME: {
    name: "MSC",
    requires: ["bookNo", "shpInstructNo"],
    specialNotes: "Booking No and Shipping Instruction No are mandatory for MSC",
  },

  // Hapag Lloyd India Pvt Ltd
  HLCU: {
    name: "Hapag Lloyd",
    blNumberRule: {
      requires: ["bookCopyBlNo"],
      condition: (cargoTp) => cargoTp !== "REF", // BL No required for non-reefer cargo
      note: 'BL Number is required when cargo type is not "Reefer"',
    },
    siCheck: {
      enabled: true,
      note: 'If SI check is "N", Form13 will remain in not submitted status',
    },
    specialNotes: "For Hapag Lloyd, BL number is required for non-reefer cargo",
  },
  // HAPAG LLOYD AG
  HAPAG: {
    name: "Hapag Lloyd",
    blNumberRule: {
      requires: ["bookCopyBlNo"],
      condition: (cargoTp) => cargoTp !== "REF",
      note: 'BL Number is required when cargo type is not "Reefer"',
    },
    siCheck: {
      enabled: true,
    },
    specialNotes: "For Hapag Lloyd, BL number is required for non-reefer cargo, and SI_COPY attachment is mandatory",
  },
  // DEALP - Demo line for Hapag Lloyd configuration
  DEALP: {
    name: "Hapag Lloyd (Demo)",
    blNumberRule: {
      requires: ["bookCopyBlNo"],
      condition: (cargoTp) => cargoTp !== "REF",
      note: 'BL Number is required when cargo type is not "Reefer"',
    },
    siCheck: {
      enabled: true,
    },
    specialNotes: "For DEALP / Hapag Lloyd, BL number is required for non-reefer cargo, and SI_COPY attachment is mandatory",
  },

  // CMA CGM Agencies
  CMDU: {
    name: "CMA CGM",
    earlyGateIn: {
      enabled: true,
    },
  },
  // CMA CGM LOGISTICS PARK
  CMACG: {
    name: "CMA CGM",
    earlyGateIn: {
      enabled: true,
    },
  },
  // CMA (Legacy/Generic)
  CMA: {
    name: "CMA CGM",
    earlyGateIn: {
      enabled: true,
    },
  },

  // MAERSK LINE INDIA
  MAEU: {
    name: "Maersk",
    requires: [],
    specialNotes: "",
  },
  // Maersk A/S
  MAERS: {
    name: "Maersk",
    requires: [],
    specialNotes: "",
  },
};

// ==============================================
// 3. CARGO TYPE SPECIFIC RULES
// ==============================================

/**
 * Cargo type specific validation rules
 * Based on Section 6 (MASTER DATA) of API documentation
 */
export const CARGO_TYPE_RULES = {
  GEN: {
    name: "General",
    requires: [],
    optional: [],
    specialNotes: "Standard general cargo",
  },

  HAZ: {
    name: "Hazardous",
    requires: ["imoNo1", "unNo1"],
    canHaveMultipleIMO: true,
    maxIMOFields: 4,
    attachmentRequirements: {
      mandatory: [
        "DG_DCLRTION",
        "HAZ_DG_DECLARATION",
        "MSDS",
        "LASHING_CERTIFICATE",
      ],
      conditional: {
        emptyContainer: ["CLN_CRTFCT"],
      },
    },
    specialNotes: "Hazardous cargo requires IMO and UN numbers",
  },

  REF: {
    name: "Reefer",
    requires: ["temp"],
    optional: ["volt"],
    attachmentRequirements: {
      mandatory: [],
      conditional: {},
    },
    specialNotes: "Temperature must be provided for reefer cargo",
  },

  ONION: {
    name: "Onion",
    requires: [],
    optional: [],
    specialNotes: "",
  },

  ODC: {
    name: "Over-Dimensional Cargo",
    requires: [
      "rightDimensions",
      "topDimensions",
      "backDimensions",
      "leftDimensions",
      "frontDimensions",
      "odcUnits",
    ],
    attachmentRequirements: {
      mandatory: ["ODC_SURVEYOR_REPORT_PHOTOS", "LASHING_CERTIFICATE"],
      conditional: {},
    },
    specialNotes: "All dimension fields and ODC units are required",
  },

  "ODC(HAZ)": {
    name: "ODC Hazardous",
    requires: [
      "imoNo1",
      "unNo1",
      "rightDimensions",
      "topDimensions",
      "backDimensions",
      "leftDimensions",
      "frontDimensions",
      "odcUnits",
    ],
    canHaveMultipleIMO: true,
    maxIMOFields: 4,
    specialNotes: "Combination of ODC and Hazardous requirements",
  },

  FLT: {
    name: "Flat",
    requires: [],
    optional: [],
    specialNotes: "",
  },

  "REF(HAZ)": {
    name: "Reefer Hazardous",
    requires: ["temp", "imoNo1", "unNo1"],
    canHaveMultipleIMO: true,
    maxIMOFields: 4,
    specialNotes: "Combination of Reefer and Hazardous requirements",
  },

  "FLT(HAZ)": {
    name: "Flat Hazardous",
    requires: ["imoNo1", "unNo1"],
    canHaveMultipleIMO: true,
    maxIMOFields: 4,
    specialNotes: "Combination of Flat and Hazardous requirements",
  },

  PERISH: {
    name: "Perishable",
    requires: [],
    optional: [],
    specialNotes: "",
  },
};

// ==============================================
// 4. ORIGIN SPECIFIC RULES
// ==============================================

/**
 * Origin specific validation rules
 * Based on Section 6.3 of API documentation
 */
export const ORIGIN_RULES = {
  B: {
    // BUFFER
    name: "Buffer",
    requires: ["cfsCode"],
    optional: [],
    specialNotes: "CFS Code is mandatory for Buffer origin",
  },

  C: {
    // DOCK STUFFED
    name: "Dock Stuffed",
    requires: ["cfsCode"],
    optional: [],
    attachmentRequirements: {
      mandatory: ["CNTNR_LOAD_PLAN", "DLVRY_ORDER", "SHIP_BILL", "VGM_ANXR1"],
      conditional: {},
    },
    specialNotes: "CFS Code is required when origin is Dock Stuffed",
  },

  F: {
    // FACTORY STUFFED
    name: "Factory Stuffed",
    requires: [],
    optional: [],
    attachmentRequirements: {
      mandatory: [
        "DLVRY_ORDER",
        "INVOICE",
        "PACK_LIST",
        "SHIP_BILL",
        "VGM_ANXR1",
      ],
      conditional: {},
    },
    locationSpecific: {
      INMUN1: ["vehicleNo"], // Vehicle No required for Mundra
    },
    specialNotes: "For Mundra location, Vehicle No is required",
  },

  R: {
    // ICD BY ROAD
    name: "ICD by Road",
    requires: [],
    optional: [],
    locationSpecific: {
      INMUN1: ["vehicleNo"], // Vehicle No required for Mundra
    },
    specialNotes: "For Mundra location, Vehicle No is required",
  },

  W: {
    // ON WHEEL CONTAINER
    name: "On Wheel Container",
    requires: [],
    optional: [],
    attachmentRequirements: {
      mandatory: ["CUSTOMS_EXAM_REPORT", "SHIP_BILL", "VGM_ANXR1"],
      conditional: {},
    },
    specialNotes: "",
  },

  F_CFS: {
    // Factory Stuffed Via CFS
    name: "Factory Stuffed Via CFS",
    requires: ["cfsCode"],
    optional: [],
    specialNotes: "CFS Code is required",
  },

  CFS_RAIL: {
    // CFS Rail
    name: "CFS Rail",
    requires: ["cfsCode"],
    optional: [],
    specialNotes: "CFS Code is mandatory for CFS Rail origin",
  },

  E_TANK: {
    // Empty Tank
    name: "Empty Tank",
    requires: [],
    optional: [],
    attachmentRequirements: {
      mandatory: ["DLVRY_ORDER", "INVOICE", "SHIP_BILL", "VGM_ANXR1"],
      conditional: {},
    },
    specialNotes: "",
  },
};

// ==============================================
// 5. ATTACHMENT REQUIREMENTS
// ==============================================

/**
 * Attachment requirements based on location, cargo type, origin, and container status
 * Based on Section 5.3.1 of API documentation
 */
export const ATTACHMENT_REQUIREMENTS = {
  // Always mandatory for all locations
  ALWAYS_REQUIRED: ["BOOKING_COPY"],

  // Attachment titles mapping from images
  ATTACHMENT_TITLES: {
    BOOKING_COPY: "Booking Copy",
    SI_COPY: "Shipping Instruction (SI Copy)",
    PRE_EGM: "Pre-EGM",
    SHIP_BILL: "Shipping Bill",
    SHIPPING_INSTRUCTION: "Shipping instruction (SI)",
    SURVY_RPRT: "Survey Report",
    VGM_ANXR1: "VGM-Annexure 1",
    MSDS: "MSDS",
    MSDS_SHEET: "MSDS Sheet",
    ODC_SURVEYOR_REPORT_PHOTOS: "ODC SURVEYOR REPORT + PHOTOS",
    PACK_LIST: "Packing List",
    HAZ_DG_DECLARATION: "HAZ DG DECLARATION",
    INVOICE: "Invoice",
    LASHING_CERTIFICATE: "LASHING CERTIFICATE",
    MMD_APPRVL: "MMD Approval",
    CUSTOMS_EXAM_REPORT: "Customs Examination Report",
    DG_DCLRTION: "DG Declaration",
    DLVRY_ORDER: "Delivery Order",
    FIRE_OFC_CRTFCT: "Fire Office Certificate",
    BOOK_CNFRM_CPY: "Booking Confirmation Copy",
    BOOKING_CONF_COPY: "Booking confirmation copy",
    CHK_LIST: "Check List",
    CLN_CRTFCT: "Cleaning certificate",
    CLN_CRTFTCT: "Cleaning certificate",
    CNTNR_LOAD_PLAN: "Container Load Plan",
  },
};

// ==============================================
// 6. VALIDATION HELPER FUNCTIONS
// ==============================================

/**
 * Check if a field is required based on all conditions
 * @param {string} fieldName - Field to check
 * @param {Object} formData - Complete form data
 * @param {number} containerIndex - Container index (for container fields)
 * @returns {boolean} - True if field is required
 */
// In your validation utils (form13Validations.js)
export const isFieldRequired = (fieldName, formData, containerIndex = null) => {
  const alwaysRequired = [
    'locId', 'bnfCode', 'vesselNm', 'terminalCode', 'service', 'pod', 'cargoTp', 'origin',
    'cntnrStatus', 'mobileNo', 'shipperNm', 'cntnrNo', 'cntnrSize', 'iso', 'agentSealNo',
    'customSealNo', 'vgmViaODeX', 'formType'
  ];

  if (alwaysRequired.includes(fieldName)) {
    return true;
  }

  // 1. Location-specific checks
  const locRules = LOCATION_SPECIFIC_RULES[formData.locId];
  if (locRules) {
    if (locRules.requires?.includes(fieldName)) return true;
    if (locRules.terminalRules?.[formData.terminalCode]?.includes(fieldName)) return true;
    if (locRules.terminalSpecific?.[formData.terminalCode]?.requires?.includes(fieldName)) return true;
  }

  // 2. Shipping Line checks
  const lineRules = SHIPPING_LINE_RULES[formData.bnfCode];
  if (lineRules) {
    if (lineRules.requires?.includes(fieldName)) return true;
    if (lineRules.containerRequires?.includes(fieldName)) return true;
    if (lineRules.blNumberRule?.requires?.includes(fieldName) && lineRules.blNumberRule.condition(formData.cargoTp)) return true;
  }

  // 3. Cargo Type checks
  const cargoRules = CARGO_TYPE_RULES[formData.cargoTp];
  if (cargoRules) {
    if (cargoRules.requires?.includes(fieldName)) return true;
  }

  // 4. Origin checks
  const originRules = ORIGIN_RULES[formData.origin];
  if (originRules) {
    if (originRules.requires?.includes(fieldName)) return true;
    if (originRules.locationSpecific?.[formData.locId]?.includes(fieldName)) return true;
  }

  // 5. Special manual checks
  switch (fieldName) {
    case 'cfsCode': {
      // Form Type = CART_IN -> Not applicable / Not required
      if (formData.formType === "CART_IN") {
        return false;
      }
      // Origin = F, W, R, E_TANK -> Not required / Not applicable
      if (["F", "W", "R", "E_TANK"].includes(formData.origin)) {
        return false;
      }
      // Mandatory conditions:
      // Origin = C, CFS_RAIL, B, F_CFS or Terminal = MICT
      if (
        ["C", "CFS_RAIL", "B", "F_CFS"].includes(formData.origin) ||
        formData.terminalCode === "MICT"
      ) {
        return true;
      }
      // Any other applicable combination -> Optional
      return false;
    }

    case 'driverNm':
      // v6.0 Section 7.2: Required when origin is F and terminal is NSICT, NSIGT or MICT
      if (formData.origin === "C") return false;
      return formData.origin === "F" && ["NSICT", "NSIGT", "MICT"].includes(formData.terminalCode);

    case 'haulier':
      // v6.0 Section 13: Required when status is Requested, origin is not Dock Stuffed (C)
      if (formData.origin === "C") return false;
      const cStatus = (formData.containers?.[containerIndex]?.status || formData.status || "Requested");
      return cStatus.toUpperCase() === "REQUESTED";

    case 'vehicleNo':
      // v6.0 Section 7.2: Required when origin is F or R and terminal is NSICT, NSIGT, MICT, AICTPL, ACMTPL, or AMCT
      return ["F", "R"].includes(formData.origin) &&
        ["NSICT", "NSIGT", "MICT", "AICTPL", "ACMTPL", "AMCT"].includes(formData.terminalCode);

    case 'vgmWt':
      return formData.vgmViaODeX === 'N';

    case 'viaNo':
      return false;

    case 'IsEarlyGateIn':
      return false; // Always visible but not mandatory by default

    case 'FFCode':
    case 'IECode':
      // At least one of FF Code, IE code, or CHA code is required for Nhava Sheva
      if (formData.locId === "INNSA1") {
        const hasAny = !!formData.FFCode || !!formData.IECode || !!formData.CHACode;
        return !hasAny;
      }
      return false;

    case 'CHACode':
      return true; // Required since shipper name is always required

    case 'shipBillInvNo':
    case 'shipBillDt':
    case 'chaPan':
    case 'exporterNm':
    case 'exporterIec':
    case 'noOfPkg':
      return true; // Usually mandatory for all exports

    case 'chaNm': {
      const hiddenChaTerminals = ["NSICT", "NSIGT", "CCTL", "ICT"];
      return !hiddenChaTerminals.includes(formData.terminalCode);
    }

    case 'issueTo': {
      // v6.0 Section 14: Mandatory except NSIGT, NSICT, MICT, IGT and CCTL (where it must be left blank)
      const hiddenTerminals = ["NSIGT", "NSICT", "MICT", "IGT", "CCTL"];
      return !hiddenTerminals.includes(formData.terminalCode);
    }

    case 'leoDt':
      return !!formData.containers?.[containerIndex]?.sbDtlsVo?.[0]?.leoNo;

    default:
      return false;
  }
};

/**
 * Get all required attachments for current form data
 * @param {Object} formData - Complete form data
 * @returns {Array} - Array of required attachment objects
 */

export const getRequiredAttachments = (formData) => {
  const { locId, cargoTp, origin, cntnrStatus } = formData;
  const required = [];

  const normLocId = (locId || "").trim().toUpperCase();
  const normCargoTp = (cargoTp || "").trim().toUpperCase();
  const normOrigin = (origin || "").trim().toUpperCase();
  const normCntnrStatus = (cntnrStatus || "").trim().toUpperCase();

  // Port Lists from Excel / ODeX Documentation
  const ListA = ["INNSA1", "INMUN1", "INNML1", "INTUT1", "INCCU1", "INPAV1", "INHZA1", "INMRM1", "INCOK1", "INVTZ1", "INHAL1", "INKRI1", "INIXY1"];
  const ListChennaiGroup = ["INMAA1", "INKAT1", "INENN1"];
  const ListExtended = [...ListA, ...ListChennaiGroup, "INPRT1", "INKAK1"];

  // 18 ports where VGM_ANXR1 is mandatory:
  // Nhava Sheva (INNSA1), Mundra (INMUN1), Mangalore (INNML1/INIXE1), Tuticorin (INTUT1),
  // Kolkata (INCCU1), Pipavav (INPAV1), Hazira (INHZA1), Marmagoa (INMRM1), Cochin (INCOK1),
  // Chennai (INMAA1), Vishakapatnam (INVTZ1), Haldia (INHAL1), Krishnapatnam (INKRI1),
  // Kattupalli (INKAT1), Paradip (INPRT1), Kandla (INIXY1), Kakinada (INKAK1), Ennore (INENN1/INENR1)
  const VgmAnxr1Ports = [
    ...ListExtended,
    "INIXE1",
    "INENR1",
    "NHAVA SHEVA", "MUNDRA", "MANGALORE", "TUTICORIN", "KOLKATA", "PIPAVAV",
    "HAZIRA", "MARMAGOA", "MORMUGAO", "COCHIN", "CHENNAI", "VISHAKAPATNAM",
    "VISAKHAPATNAM", "HALDIA", "KRISHNAPATNAM", "KATTUPALLI", "PARADIP",
    "KANDLA", "KAKINADA", "ENNORE",
  ];

  // Origins where VGM_ANXR1 is mandatory: Dock Stuff, Factory stuff, On wheel, Empty tank
  const VgmAnxr1Origins = [
    "C", "DOCK STUFF", "DOCK STUFFED",
    "F", "FACTORY STUFF", "FACTORY STUFFED",
    "W", "ON WHEEL", "ON WHEEL CONTAINER",
    "E_TANK", "EMPTY TANK",
  ];

  // Helper to check cargo types
  const isHazCargo = normCargoTp.includes("HAZ");
  const isOdcCargo = normCargoTp.includes("ODC");
  // ODC Hazardous specifically matches the dropdown value ODC(HAZ) or if both HAZ and ODC are present
  const isOdcHazCargo = normCargoTp === "ODC(HAZ)" || normCargoTp === "ODC HAZARDOUS" || (isHazCargo && isOdcCargo);
  const isHazOrOdc = isHazCargo || isOdcCargo || isOdcHazCargo;

  const addReq = (code) => {
    if (!required.some((r) => r.code === code)) {
      required.push({
        code,
        name: ATTACHMENT_REQUIREMENTS.ATTACHMENT_TITLES[code] || code,
        required: true,
      });
    }
  };

  // 1. Always mandatory
  addReq("BOOKING_COPY");

  // 2. PRE_EGM - Optional for Chennai
  if (normLocId === "INMAA1") {
    required.push({
      code: "PRE_EGM",
      name: ATTACHMENT_REQUIREMENTS.ATTACHMENT_TITLES["PRE_EGM"],
      required: false
    });
  }

  // 3. BOOK_CNFRM_CPY - Chennai Group, Cargo: HAZ, ODC, GEN, ONION, REF
  if (ListChennaiGroup.includes(normLocId) && ["HAZ", "ODC", "GEN", "ONION", "REF", "ODC(HAZ)"].some(tp => normCargoTp.includes(tp))) {
    addReq("BOOK_CNFRM_CPY");
  }

  // 4. BOOKING_CONF_COPY - VTZ, Origin: C, F, W, E_TANK
  if (normLocId === "INVTZ1" && ["C", "F", "W", "E_TANK"].includes(normOrigin)) {
    addReq("BOOKING_CONF_COPY");
  }

  // 5. CHK_LIST - Chennai Group, Cargo: HAZ, ODC, GEN, ONION, REF
  if (ListChennaiGroup.includes(normLocId) && ["HAZ", "ODC", "GEN", "ONION", "REF", "ODC(HAZ)"].some(tp => normCargoTp.includes(tp))) {
    addReq("CHK_LIST");
  }

  // 6. CLN_CRTFCT - ListA, Cargo: HAZ, Status: Empty
  if (ListA.includes(normLocId) && isHazCargo && normCntnrStatus === "EMPTY") {
    addReq("CLN_CRTFCT");
  }

  // 7. CNTNR_LOAD_PLAN - ListA, Origin: C
  if (ListA.includes(normLocId) && normOrigin === "C") {
    addReq("CNTNR_LOAD_PLAN");
  }

  // 8. CUSTOMS_EXAM_REPORT - ListA, Origin: W
  if (ListA.includes(normLocId) && normOrigin === "W") {
    addReq("CUSTOMS_EXAM_REPORT");
  }

  // 9. DG_DCLRTION - ListA + Chennai + Kattupalli, Cargo: HAZ, ODC
  if ((ListA.includes(normLocId) || normLocId === "INMAA1" || normLocId === "INKAT1") && isHazOrOdc) {
    addReq("DG_DCLRTION");
  }

  // 10. DLVRY_ORDER - ListA + Chennai + Kattupalli, Origin: F, C, E_TANK
  if ((ListA.includes(normLocId) || normLocId === "INMAA1" || normLocId === "INKAT1") && ["F", "C", "E_TANK"].includes(normOrigin)) {
    addReq("DLVRY_ORDER");
  }

  // 11. FIRE_OFC_CRTFCT - ListChennaiGroup, Cargo: HAZ, ODC
  if (ListChennaiGroup.includes(normLocId) && isHazOrOdc) {
    addReq("FIRE_OFC_CRTFCT");
  }

  // 12. HAZ_DG_DECLARATION - ListExtended, Cargo: ODC / HAZ
  if (ListExtended.includes(normLocId) && isHazOrOdc) {
    addReq("HAZ_DG_DECLARATION");
  }

  // 13. INVOICE - ListExtended, Origin: F, E_TANK
  if (ListExtended.includes(normLocId) && ["F", "E_TANK"].includes(normOrigin)) {
    addReq("INVOICE");
  }

  // 14. LASHING_CERTIFICATE - ListExtended, Cargo: ODC & HAZ
  if (ListExtended.includes(normLocId) && isHazOrOdc) {
    addReq("LASHING_CERTIFICATE");
  }

  // 15. MMD_APPRVL - ListChennaiGroup, Cargo: HAZ, ODC
  if (ListChennaiGroup.includes(normLocId) && isHazOrOdc) {
    addReq("MMD_APPRVL");
  }

  // 16. MSDS - ListExtended, Cargo: ODC / HAZ
  if (ListExtended.includes(normLocId) && isHazOrOdc) {
    addReq("MSDS");
  }

  // 17. MSDS_SHEET - ListChennaiGroup, Cargo: HAZ, ODC
  if (ListChennaiGroup.includes(normLocId) && isHazOrOdc) {
    addReq("MSDS_SHEET");
  }

  // 18. ODC_SURVEYOR_REPORT_PHOTOS - ListExtended, Cargo: ODC / HAZ
  if (ListExtended.includes(normLocId) && isHazOrOdc) {
    addReq("ODC_SURVEYOR_REPORT_PHOTOS");
  }

  // 19. PACK_LIST - ListA, Origin: F
  if (ListA.includes(normLocId) && normOrigin === "F") {
    addReq("PACK_LIST");
  }

  // 20. SHIP_BILL - ListA, Origin: C, F, W, E_TANK (Exclude Mundra)
  if (normLocId !== "INMUN1" && ListA.includes(normLocId) && ["C", "F", "W", "E_TANK"].includes(normOrigin)) {
    addReq("SHIP_BILL");
  }

  // 21. SHIPPING_INSTRUCTION - VTZ, Origin: C, F, W, E_TANK
  if (normLocId === "INVTZ1" && ["C", "F", "W", "E_TANK"].includes(normOrigin)) {
    addReq("SHIPPING_INSTRUCTION");
  }

  // 22. SURVY_RPRT - ListChennaiGroup, Cargo: HAZ, ODC
  if (ListChennaiGroup.includes(normLocId) && isHazOrOdc) {
    addReq("SURVY_RPRT");
  }

  // 23. VGM_ANXR1 - Mandatory for 18 ports:
  // Nhava Sheva, Mundra, Mangalore, Tuticorin, Kolkata, Pipavav, Hazira, Marmagoa, Cochin,
  // Chennai, Vishakapatnam, Haldia, Krishnapatnam, Kattupalli, Paradip, Kandla, Kakinada, Ennore.
  // Origin: Dock Stuff, Factory stuff, On wheel, Empty tank.
  // v6.0 Section 7.4 & 10: Required when vgmViaODeX is N (or omitted/default). Not required when vgmViaODeX is Y.
  const hasVgmN = Array.isArray(formData.containers) && formData.containers.length > 0
    ? formData.containers.some(c => (c.vgmViaODeX || "N") === "N")
    : (formData.vgmViaODeX || "N") === "N";

  if (hasVgmN && VgmAnxr1Ports.includes(normLocId) && VgmAnxr1Origins.includes(normOrigin)) {
    addReq("VGM_ANXR1");
  }

  // 24. SI_COPY - Mandatory for Hapag-Lloyd (HLCU, HAPAG) and Demo line DEALP
  const normBnfCode = (formData.bnfCode || "").trim().toUpperCase();
  const isHapagLine = ["HLCU", "HAPAG", "HAPAG LLOYD", "HAPAG LLYOD", "DEALP"].includes(normBnfCode);
  if (isHapagLine) {
    addReq("SI_COPY");
  }

  return required;
};

/**
 * Validate form data comprehensively
 * @param {Object} formData - Complete form data
 * @returns {Object} - Validation errors object
 */
export const validateFormData = (formData) => {
  const errors = {};

  // Helper validation functions
  const checkPattern = (field, label, value, pattern, allowEmpty = true) => {
    if (!validatePattern(value, pattern, allowEmpty)) {
      errors[field] = `${label} contains invalid characters`;
      return false;
    }
    return true;
  };

  const checkLength = (field, label, value, max, min = 0, isRequired = false) => {
    if (isRequired && (value === null || value === undefined || value.toString().trim() === "")) {
      errors[field] = `${label} is required`;
      return false;
    }
    if (value !== null && value !== undefined && value.toString().trim() !== "") {
      if (!validateLength(value, max, min)) {
        errors[field] = `${label} length must be between ${min} and ${max} characters`;
        return false;
      }
    }
    return true;
  };

  // Basic required fields (always required)
  if (!formData.locId?.trim()) errors.locId = "Location is required";
  if (!formData.bnfCode?.trim()) errors.bnfCode = "Shipping Line is required";
  if (!formData.vesselNm?.trim()) errors.vesselNm = "Vessel Name is required";
  if (!formData.pod?.trim()) errors.pod = "POD is required";
  if (!formData.cargoTp?.trim()) errors.cargoTp = "Cargo Type is required";
  if (!formData.origin?.trim()) errors.origin = "Origin is required";
  if (!formData.cntnrStatus?.trim()) errors.cntnrStatus = "Container Status is required";
  if (!formData.mobileNo?.trim()) errors.mobileNo = "Mobile No is required";
  if (!formData.bookNo?.trim()) errors.bookNo = "Booking No. is required";
  if (!formData.formType?.trim()) errors.formType = "Form Type is required";

  // Validate lengths & formats for Header fields
  checkLength("odexRefNo", "ODeX Reference No", formData.odexRefNo, 50, 0, false);
  checkPattern("odexRefNo", "ODeX Reference No", formData.odexRefNo, alphanumericPattern, true);

  checkLength("bnfCode", "Shipping Line", formData.bnfCode, 8, 1, true);
  checkPattern("bnfCode", "Shipping Line", formData.bnfCode, alphanumericNoSpacePattern, false);

  checkLength("locId", "Location ID", formData.locId, 8, 1, true);
  checkPattern("locId", "Location ID", formData.locId, alphanumericNoSpacePattern, false);

  checkLength("vesselNm", "Vessel Name", formData.vesselNm, 50, 1, true);
  checkPattern("vesselNm", "Vessel Name", formData.vesselNm, alphanumericPattern, false);

  checkPattern("viaNo", "Voyage / Via No", formData.viaNo, alphanumericNoSpacePattern, !formData.viaNo);

  checkLength("terminalCode", "Terminal Code", formData.terminalCode, 50, 1, true);
  checkPattern("terminalCode", "Terminal Code", formData.terminalCode, alphanumericNoSpacePattern, false);

  checkLength("service", "Service", formData.service, 100, 1, true);
  checkPattern("service", "Service", formData.service, alphanumericPattern, false);

  checkLength("pod", "Port of Discharge", formData.pod, 50, 1, true);
  checkPattern("pod", "Port of Discharge", formData.pod, alphanumericNoSpacePattern, false);

  if (formData.fpod) {
    checkLength("fpod", "Final Port of Discharge", formData.fpod, 50, 0, false);
    checkPattern("fpod", "Final Port of Discharge", formData.fpod, alphanumericNoSpacePattern, true);
  }

  checkLength("cargoTp", "Cargo Type", formData.cargoTp, 50, 1, true);
  checkPattern("cargoTp", "Cargo Type", formData.cargoTp, lettersOnlyPattern, false);

  checkLength("origin", "Origin", formData.origin, 50, 1, true);
  checkPattern("origin", "Origin", formData.origin, alphanumericNoSpacePattern, false);

  if (formData.shpInstructNo) {
    checkPattern("shpInstructNo", "Shipping Instruction No", formData.shpInstructNo, alphanumericNoSpacePattern, true);
  }

  checkLength("bookNo", "Booking No", formData.bookNo, 20, 1, true);
  checkPattern("bookNo", "Booking No", formData.bookNo, alphanumericNoSpacePattern, false);

  checkLength("mobileNo", "Mobile No", formData.mobileNo, 80, 1, true);
  checkPattern("mobileNo", "Mobile No", formData.mobileNo, digitsOnlyPattern, false);

  if (isFieldRequired('cfsCode', formData)) {
    checkLength("cfsCode", "CFS Code", formData.cfsCode, 20, 1, true);
    checkPattern("cfsCode", "CFS Code", formData.cfsCode, alphanumericNoSpacePattern, false);
  } else if (formData.cfsCode) {
    checkLength("cfsCode", "CFS Code", formData.cfsCode, 20, 0, false);
    checkPattern("cfsCode", "CFS Code", formData.cfsCode, alphanumericNoSpacePattern, true);
  }

  if (isFieldRequired('issueTo', formData)) {
    checkLength("issueTo", "Issue To", formData.issueTo, 50, 1, true);
    checkPattern("issueTo", "Issue To", formData.issueTo, lettersOnlyPattern, false);
  } else if (formData.issueTo) {
    checkLength("issueTo", "Issue To", formData.issueTo, 50, 0, false);
    checkPattern("issueTo", "Issue To", formData.issueTo, lettersOnlyPattern, true);
  }

  checkLength("shipperNm", "Shipper Name", formData.shipperNm, 100, 1, true);
  checkPattern("shipperNm", "Shipper Name", formData.shipperNm, alphanumericPattern, false);

  if (isFieldRequired('consigneeNm', formData)) {
    checkLength("consigneeNm", "Consignee Name", formData.consigneeNm, 35, 1, true);
    checkPattern("consigneeNm", "Consignee Name", formData.consigneeNm, lettersOnlyPattern, false);
  } else if (formData.consigneeNm) {
    checkLength("consigneeNm", "Consignee Name", formData.consigneeNm, 35, 0, false);
    checkPattern("consigneeNm", "Consignee Name", formData.consigneeNm, lettersOnlyPattern, true);
  }

  if (isFieldRequired('consigneeAddr', formData)) {
    checkLength("consigneeAddr", "Consignee Address", formData.consigneeAddr, 200, 1, true);
    checkPattern("consigneeAddr", "Consignee Address", formData.consigneeAddr, alphanumericPattern, false);
  } else if (formData.consigneeAddr) {
    checkLength("consigneeAddr", "Consignee Address", formData.consigneeAddr, 200, 0, false);
    checkPattern("consigneeAddr", "Consignee Address", formData.consigneeAddr, alphanumericPattern, true);
  }

  if (isFieldRequired('cargoDesc', formData)) {
    checkLength("cargoDesc", "Cargo Description", formData.cargoDesc, 250, 1, true);
    checkPattern("cargoDesc", "Cargo Description", formData.cargoDesc, alphanumericPattern, false);
  } else if (formData.cargoDesc) {
    checkLength("cargoDesc", "Cargo Description", formData.cargoDesc, 250, 0, false);
    checkPattern("cargoDesc", "Cargo Description", formData.cargoDesc, alphanumericPattern, true);
  }

  if (isFieldRequired('terminalLoginId', formData)) {
    checkLength("terminalLoginId", "Terminal Login ID", formData.terminalLoginId, 200, 1, true);
    checkPattern("terminalLoginId", "Terminal Login ID", formData.terminalLoginId, alphanumericNoSpacePattern, false);
  } else if (formData.terminalLoginId) {
    checkLength("terminalLoginId", "Terminal Login ID", formData.terminalLoginId, 200, 0, false);
    checkPattern("terminalLoginId", "Terminal Login ID", formData.terminalLoginId, alphanumericNoSpacePattern, true);
  }

  if (formData.emailId) {
    checkLength("emailId", "Email ID", formData.emailId, 50, 0, false);
    if (!validateEmail(formData.emailId)) {
      errors.emailId = "Email ID contains an invalid email address";
    }
  }

  if (formData.bookCopyBlNo) {
    checkLength("bookCopyBlNo", "Booking Copy / BL No", formData.bookCopyBlNo, 20, 0, false);
    checkPattern("bookCopyBlNo", "Booking Copy / BL No", formData.bookCopyBlNo, alphanumericNoSpacePattern, true);
  }

  checkLength("cntnrStatus", "Container Status", formData.cntnrStatus, 7, 1, true);
  checkPattern("cntnrStatus", "Container Status", formData.cntnrStatus, alphanumericNoSpacePattern, false);

  if (formData.exportCutOffDt) {
    if (!validatePattern(formData.exportCutOffDt, datePattern, true)) {
      errors.exportCutOffDt = "Export Cut-Off Date must be in YYYY-MM-DD format (1900-2099)";
    }
  }

  if (formData.outsideDate) {
    if (!validatePattern(formData.outsideDate, datePattern, true)) {
      errors.outsideDate = "Outside Date must be in YYYY-MM-DD format (1900-2099)";
    }
  }

  if (isFieldRequired('CHACode', formData)) {
    if (!formData.CHACode?.trim()) {
      errors.CHACode = formData.shipperNm?.trim()
        ? "CHA Code is required when Shipper Name is provided"
        : "One of CHA Code, FF Code, or IE Code is required for Nhavasheva";
    } else {
      checkLength("CHACode", "CHA Code", formData.CHACode, 50, 1, true);
      checkPattern("CHACode", "CHA Code", formData.CHACode, alphanumericNoSpacePattern, false);
    }
  } else if (formData.CHACode) {
    checkLength("CHACode", "CHA Code", formData.CHACode, 50, 0, false);
    checkPattern("CHACode", "CHA Code", formData.CHACode, alphanumericNoSpacePattern, true);
  }

  if (isFieldRequired('ShipperCity', formData)) {
    checkLength("ShipperCity", "Shipper City", formData.ShipperCity, 100, 1, true);
  }

  // Validate each container
  formData.containers.forEach((container, index) => {
    const checkContPattern = (field, label, value, pattern, allowEmpty = true) => {
      if (!validatePattern(value, pattern, allowEmpty)) {
        errors[`container_${index}_${field}`] = `Container ${index + 1}: ${label} contains invalid characters`;
        return false;
      }
      return true;
    };

    const checkContLength = (field, label, value, max, min = 0, isRequired = false) => {
      if (isRequired && (value === null || value === undefined || value.toString().trim() === "")) {
        errors[`container_${index}_${field}`] = `Container ${index + 1}: ${label} is required`;
        return false;
      }
      if (value !== null && value !== undefined && value.toString().trim() !== "") {
        if (!validateLength(value, max, min)) {
          errors[`container_${index}_${field}`] = `Container ${index + 1}: ${label} length must be between ${min} and ${max} characters`;
          return false;
        }
      }
      return true;
    };

    // Container No
    checkContLength("cntnrNo", "Container No", container.cntnrNo, 20, 1, true);
    checkContPattern("cntnrNo", "Container No", container.cntnrNo, alphanumericNoSpacePattern, false);

    // Container Size
    checkContLength("cntnrSize", "Container Size", container.cntnrSize, 20, 1, true);
    checkContPattern("cntnrSize", "Container Size", container.cntnrSize, alphanumericNoSpacePattern, false);

    // ISO
    checkContLength("iso", "ISO Code", container.iso, 50, 1, true);
    checkContPattern("iso", "ISO Code", container.iso, alphanumericNoSpacePattern, false);

    // Agent Seal No
    checkContLength("agentSealNo", "Agent Seal No", container.agentSealNo, 20, 1, true);
    checkContPattern("agentSealNo", "Agent Seal No", container.agentSealNo, alphanumericNoSpacePattern, false);

    // Custom Seal No
    checkContLength("customSealNo", "Custom Seal No", container.customSealNo, 20, 1, true);
    checkContPattern("customSealNo", "Custom Seal No", container.customSealNo, alphanumericNoSpacePattern, false);

    // VGM Weight
    if (container.vgmViaODeX === 'N') {
      if (container.vgmWt === null || container.vgmWt === undefined || container.vgmWt === "") {
        errors[`container_${index}_vgmWt`] = `Container ${index + 1}: VGM Weight is required`;
      } else {
        const wtStr = container.vgmWt.toString();
        if (!/^\d{1,3}(\.\d{1,3})?$/.test(wtStr)) {
          errors[`container_${index}_vgmWt`] = `Container ${index + 1}: VGM Weight must be a valid number up to 3 digits and optional 3 decimals (e.g. 25.500)`;
        }
      }
    }

    // DO No
    if (container.doNo) {
      checkContLength("doNo", "DO Number", container.doNo, 50, 0, false);
      checkContPattern("doNo", "DO Number", container.doNo, alphanumericNoSpacePattern, true);
    }

    // Temperature
    const isRef = formData.cargoTp?.includes("REF") || formData.cargoTp === "REF";
    if (isRef) {
      if (container.temp === null || container.temp === undefined || container.temp === "") {
        errors[`container_${index}_temp`] = `Container ${index + 1}: Temperature is required for reefer cargo`;
      } else {
        const tempStr = container.temp.toString();
        if (!/^-?\d{1,3}(\.\d{1,2})?$/.test(tempStr)) {
          errors[`container_${index}_temp`] = `Container ${index + 1}: Temperature must be numeric (optional minus, up to 3 digits and optional 2 decimals)`;
        }
      }
    }

    // Voltage
    if (container.volt !== null && container.volt !== undefined && container.volt !== "") {
      const voltStr = container.volt.toString();
      if (!/^\d{1,7}(\.\d{1,2})?$/.test(voltStr)) {
        errors[`container_${index}_volt`] = `Container ${index + 1}: Voltage must be numeric up to 7 digits and optional 2 decimals`;
      }
    }

    // Remarks
    if (container.chaRemarks) {
      checkContLength("chaRemarks", "Remarks", container.chaRemarks, 50, 0, false);
      checkContPattern("chaRemarks", "Remarks", container.chaRemarks, alphanumericPattern, true);
    }

    // Driver Licence
    if (container.driverLicNo) {
      checkContLength("driverLicNo", "Driver Licence No", container.driverLicNo, 100, 0, false);
      checkContPattern("driverLicNo", "Driver Licence No", container.driverLicNo, alphanumericNoSpacePattern, true);
    }

    // Driver Name
    if (isFieldRequired('driverNm', formData, index)) {
      checkContLength("driverNm", "Driver Name", container.driverNm, 100, 1, true);
      checkContPattern("driverNm", "Driver Name", container.driverNm, lettersOnlyPattern, false);
    } else if (container.driverNm) {
      checkContLength("driverNm", "Driver Name", container.driverNm, 100, 0, false);
      checkContPattern("driverNm", "Driver Name", container.driverNm, lettersOnlyPattern, true);
    }

    // Haulier
    if (isFieldRequired('haulier', formData, index)) {
      checkContLength("haulier", "Haulier", container.haulier, 100, 1, true);
      checkContPattern("haulier", "Haulier", container.haulier, alphanumericPattern, false);
    } else if (container.haulier) {
      checkContLength("haulier", "Haulier", container.haulier, 100, 0, false);
      checkContPattern("haulier", "Haulier", container.haulier, alphanumericPattern, true);
    }

    // IMO & UN No 1-4
    const isHaz = formData.cargoTp?.includes("HAZ") || formData.cargoTp === "HAZ";
    for (let i = 1; i <= 4; i++) {
      const imoKey = `imoNo${i}`;
      const unKey = `unNo${i}`;
      const isReq = isHaz && i === 1;

      if (isReq) {
        checkContLength(imoKey, `IMO No ${i}`, container[imoKey], 50, 1, true);
        checkContPattern(imoKey, `IMO No ${i}`, container[imoKey], alphanumericNoSpacePattern, false);
        checkContLength(unKey, `UN No ${i}`, container[unKey], 50, 1, true);
        checkContPattern(unKey, `UN No ${i}`, container[unKey], alphanumericNoSpacePattern, false);
      } else {
        if (container[imoKey]) {
          checkContLength(imoKey, `IMO No ${i}`, container[imoKey], 50, 0, false);
          checkContPattern(imoKey, `IMO No ${i}`, container[imoKey], alphanumericNoSpacePattern, true);
        }
        if (container[unKey]) {
          checkContLength(unKey, `UN No ${i}`, container[unKey], 50, 0, false);
          checkContPattern(unKey, `UN No ${i}`, container[unKey], alphanumericNoSpacePattern, true);
        }
      }
    }

    // ODC dimensions
    const isOdc = formData.cargoTp?.includes("ODC") || formData.cargoTp === "ODC";
    const dimFields = ["topDimensions", "frontDimensions", "backDimensions", "leftDimensions", "rightDimensions"];
    dimFields.forEach(f => {
      if (isOdc) {
        if (container[f] === null || container[f] === undefined || container[f] === "") {
          errors[`container_${index}_${f}`] = `Container ${index + 1}: ${getFieldLabel(f)} is required for ODC cargo`;
        } else {
          const dimStr = container[f].toString();
          if (!/^\d{1,3}(\.\d{1,2})?$/.test(dimStr)) {
            errors[`container_${index}_${f}`] = `Container ${index + 1}: ${getFieldLabel(f)} must be numeric up to 3 digits and optional 2 decimals`;
          }
        }
      }
    });

    if (isOdc) {
      checkContLength("odcUnits", "ODC Units", container.odcUnits, 50, 1, true);
      checkContPattern("odcUnits", "ODC Units", container.odcUnits, alphanumericNoSpacePattern, false);
    }

    // Vehicle No - v6.0 Section 7.2
    const isVehicleNoRequired = ["F", "R"].includes(formData.origin) &&
      ["NSICT", "NSIGT", "MICT", "AICTPL", "ACMTPL", "AMCT"].includes(formData.terminalCode);

    if (isVehicleNoRequired) {
      checkContLength("vehicleNo", "Vehicle No", container.vehicleNo, 50, 1, true);
      checkContPattern("vehicleNo", "Vehicle No", container.vehicleNo, alphanumericPattern, false);
    } else if (container.vehicleNo) {
      checkContLength("vehicleNo", "Vehicle No", container.vehicleNo, 50, 0, false);
      checkContPattern("vehicleNo", "Vehicle No", container.vehicleNo, alphanumericPattern, true);
    }

    // Status
    if (container.status) {
      checkContLength("status", "Status", container.status, 50, 0, false);
      checkContPattern("status", "Status", container.status, alphanumericNoSpacePattern, true);
    }

    // Special Stow
    if (isSpecialStowRequired(formData.locId, formData.terminalCode)) {
      if (!container.spclStow?.trim()) {
        errors[`container_${index}_spclStow`] = `Container ${index + 1}: Special Stow is required`;
      }
      checkContLength("spclStowRemark", "Special Stow Remark", container.spclStowRemark, 100, 1, true);
      checkContPattern("spclStowRemark", "Special Stow Remark", container.spclStowRemark, alphanumericPattern, false);
    }

    // Double numbers
    if (container.cntnrTareWgt !== null && container.cntnrTareWgt !== undefined && container.cntnrTareWgt !== "") {
      const wt = parseFloat(container.cntnrTareWgt);
      if (isNaN(wt) || wt < 0 || wt > 999.999) {
        errors[`container_${index}_cntnrTareWgt`] = `Container ${index + 1}: Container Tare Weight must be a number between 0 and 999.999`;
      }
    }

    if (container.cargoVal !== null && container.cargoVal !== undefined && container.cargoVal !== "") {
      const val = parseFloat(container.cargoVal);
      if (isNaN(val) || val < 0 || val > 999.999) {
        errors[`container_${index}_cargoVal`] = `Container ${index + 1}: Cargo Value must be a number between 0 and 999.999`;
      }
    }

    if (container.commodityName) {
      checkContPattern("commodityName", "Commodity Name", container.commodityName, alphanumericPattern, true);
    }

    if (container.shpInstructNo) {
      checkContPattern("shpInstructNo", "Shipping Instruction No", container.shpInstructNo, alphanumericNoSpacePattern, true);
    }

    // Shipping Bill Section - v6.0 Section 7.3
    if (Array.isArray(container.sbDtlsVo) && container.sbDtlsVo.length > 0) {
      container.sbDtlsVo.forEach((sbDetails, sbIdx) => {
        const sbPrefix = container.sbDtlsVo.length > 1 ? ` (SB ${sbIdx + 1})` : "";
        const errKey = (f) => (sbIdx === 0 ? `container_${index}_${f}` : `container_${index}_${f}_${sbIdx}`);

        const checkSbPattern = (field, label, value, pattern, allowEmpty = true) => {
          if (!validatePattern(value, pattern, allowEmpty)) {
            errors[errKey(field)] = `Container ${index + 1}${sbPrefix}: ${label} contains invalid characters`;
            return false;
          }
          return true;
        };

        const checkSbLength = (field, label, value, max, min = 0, isRequired = false) => {
          if (isRequired && (value === null || value === undefined || value.toString().trim() === "")) {
            errors[errKey(field)] = `Container ${index + 1}${sbPrefix}: ${label} is required`;
            return false;
          }
          if (value !== null && value !== undefined && value.toString().trim() !== "") {
            if (!validateLength(value, max, min)) {
              errors[errKey(field)] = `Container ${index + 1}${sbPrefix}: ${label} length must be between ${min} and ${max} characters`;
              return false;
            }
          }
          return true;
        };

        // shipBillInvNo: business 7 chars, schema permits up to 22
        checkSbLength("shipBillInvNo", "Shipping Bill Invoice No", sbDetails.shipBillInvNo, 22, 1, true);
        checkSbPattern("shipBillInvNo", "Shipping Bill Invoice No", sbDetails.shipBillInvNo, alphanumericNoSpacePattern, false);

        // shipBillDt
        if (!sbDetails.shipBillDt) {
          errors[errKey("shipBillDt")] = `Container ${index + 1}${sbPrefix}: Shipping Bill Date is required`;
        } else if (!validatePattern(sbDetails.shipBillDt, datePattern, false)) {
          errors[errKey("shipBillDt")] = `Container ${index + 1}${sbPrefix}: Shipping Bill Date must be in YYYY-MM-DD format (1900-2099)`;
        }

        // chaNm: max 50 as per v6.0 Section 7.3
        checkSbLength("chaNm", "CHA Name", sbDetails.chaNm, 50, 1, true);
        checkSbPattern("chaNm", "CHA Name", sbDetails.chaNm, alphanumericPattern, false);

        // chaPan: 10 chars
        checkSbLength("chaPan", "CHA PAN", sbDetails.chaPan, 10, 1, true);
        checkSbPattern("chaPan", "CHA PAN", sbDetails.chaPan, alphanumericNoSpacePattern, false);

        // exporterNm: max 50
        checkSbLength("exporterNm", "Exporter Name", sbDetails.exporterNm, 50, 1, true);
        checkSbPattern("exporterNm", "Exporter Name", sbDetails.exporterNm, alphanumericPattern, false);

        // exporterIec: max 10
        checkSbLength("exporterIec", "Exporter IEC", sbDetails.exporterIec, 10, 1, true);
        checkSbPattern("exporterIec", "Exporter IEC", sbDetails.exporterIec, alphanumericNoSpacePattern, false);

        // noOfPkg: positive integer
        if (sbDetails.noOfPkg === null || sbDetails.noOfPkg === undefined || sbDetails.noOfPkg === "") {
          errors[errKey("noOfPkg")] = `Container ${index + 1}${sbPrefix}: Number of Packages is required`;
        } else {
          const pkgVal = parseInt(sbDetails.noOfPkg, 10);
          if (isNaN(pkgVal) || pkgVal <= 0 || !/^\d+$/.test(sbDetails.noOfPkg.toString())) {
            errors[errKey("noOfPkg")] = `Container ${index + 1}${sbPrefix}: Number of Packages must be a positive integer`;
          }
        }

        // LEO No: max 15 as per v6.0 Section 7.3
        if (sbDetails.leoNo) {
          checkSbLength("leoNo", "LEO No", sbDetails.leoNo, 15, 0, false);
        }

        // LEO Date
        if (sbDetails.leoNo && !sbDetails.leoDt) {
          errors[errKey("leoDt")] = `Container ${index + 1}${sbPrefix}: LEO Date is required when LEO No is provided`;
        } else if (sbDetails.leoDt && !validatePattern(sbDetails.leoDt, datePattern, true)) {
          errors[errKey("leoDt")] = `Container ${index + 1}${sbPrefix}: LEO Date must be in YYYY-MM-DD format (1900-2099)`;
        }
      });
    }
  });

  return errors;
};

/**
 * Get field display label
 * @param {string} fieldName - API field name
 * @returns {string} - Display label
 */
export const getFieldLabel = (fieldName) => {
  const labelMap = {
    // Header fields
    bnfCode: "Shipping Line",
    locId: "Location",
    vesselNm: "Vessel Name",
    viaNo: "VIA No",
    terminalCode: "Terminal",
    service: "Service",
    pod: "POD",
    fpod: "Final POD",
    cargoTp: "Cargo Type",
    origin: "Origin",
    shpInstructNo: "Shipping Instruction No",
    bookNo: "Booking No",
    mobileNo: "Mobile No",
    cfsCode: "CFS Code",
    issueTo: "Issue To",
    shipperNm: "Shipper Name",
    consigneeNm: "Consignee Name",
    consigneeAddr: "Consignee Address",
    cargoDesc: "Cargo Description",
    terminalLoginId: "Terminal Login ID",
    emailId: "Email ID",
    bookCopyBlNo: "BL Number",
    cntnrStatus: "Container Status",
    formType: "Form Type",
    IsEarlyGateIn: "Early Gate In",
    ShipperCity: "Shipper City",
    shipperCd: "Shipper Code",
    FFCode: "FF Code",
    IECode: "IE Code",
    CHACode: "CHA Code",
    Notify_TO: "Notify To",

    // Container fields
    cntnrNo: "Container No",
    cntnrSize: "Container Size",
    iso: "ISO Code",
    agentSealNo: "Agent Seal No",
    customSealNo: "Custom Seal No",
    vgmWt: "VGM Weight (MT)",
    vgmViaODeX: "VGM via ODeX",
    doNo: "DO No",
    temp: "Temperature (°C)",
    volt: "Voltage",
    imoNo1: "IMO No 1",
    unNo1: "UN No 1",
    imoNo2: "IMO No 2",
    unNo2: "UN No 2",
    imoNo3: "IMO No 3",
    unNo3: "UN No 3",
    imoNo4: "IMO No 4",
    unNo4: "UN No 4",
    rightDimensions: "Right Dimensions",
    topDimensions: "Top Dimensions",
    backDimensions: "Back Dimensions",
    leftDimensions: "Left Dimensions",
    frontDimensions: "Front Dimensions",
    odcUnits: "ODC Units",
    chaRemarks: "Remarks",
    vehicleNo: "Vehicle No",
    driverLicNo: "Driver Licence No",
    driverNm: "Driver Name",
    haulier: "Haulier",
    spclStow: "Special Stow",
    spclStowRemark: "Special Stow Remarks",
    status: "Status",
    hsnCode: "HSN Code",
    commodityName: "Commodity Name",

    // Shipping Bill fields
    shipBillInvNo: "Shipping Bill No",
    shipBillDt: "Shipping Bill Date",
    leoNo: "LEO No",
    leoDt: "LEO Date",
    chaNm: "CHA Name",
    chaPan: "CHA PAN",
    exporterNm: "Exporter Name",
    exporterIec: "Exporter IEC",
    noOfPkg: "No of Packages",
  };

  return (
    labelMap[fieldName] ||
    fieldName
      .replace(/([A-Z])/g, " $1")
      .replace(/^./, (str) => str.toUpperCase())
      .replace(/Id$/, "ID")
      .replace(/No$/, "No.")
      .replace(/Mt$/i, "MT")
  );
};

/**
 * Get field description/help text
 * @param {string} fieldName - API field name
 * @returns {string} - Field description
 */
export const getFieldDescription = (fieldName) => {
  const descriptions = {
    viaNo: "Unique voyage reference associated with the vessel",
    terminalCode: "Terminal at the port (e.g., NSICT, CCTL)",
    fpod: "Final Port of Discharge - end destination in case of transshipment",
    cfsCode: 'Mandatory for Origin C, CFS_RAIL, B, F_CFS, or Terminal MICT. Not applicable for Cart In, or Origin F, W, R, E_TANK.',
    issueTo: "Options: Shipper or CHA Name",
    cntnrStatus: "Indicates if container is Full or Empty",
    vgmViaODeX: "If Yes, ODeX will fetch VGM details internally",
    spclStow: "Required only for NSICT/NSIGT/BMCT terminals",
    chaPan: "Format: 5 letters + 4 digits + 1 letter (e.g., AAECP7212C)",
    exporterIec: "10-digit numeric Import Export Code",
  };

  return descriptions[fieldName] || "";
};

/**
 * Check if field should be visible based on conditions
 * @param {string} fieldName - Field to check
 * @param {Object} formData - Complete form data
 * @returns {boolean} - True if field should be visible
 */
export const isFieldVisible = (fieldName, formData) => {
  const { locId, bnfCode, cargoTp, origin, terminalCode } = formData;

  // Fields that are always visible
  const ALWAYS_VISIBLE = [
    "bnfCode",
    "locId",
    "vesselNm",
    "viaNo",
    "terminalCode",
    "service",
    "pod",
    "cargoTp",
    "origin",
    "bookNo",
    "shipperNm",
    "cntnrStatus",
    "mobileNo",
    "formType",
    "terminalLoginId",
    "IsEarlyGateIn"
  ];

  if (ALWAYS_VISIBLE.includes(fieldName)) {
    return true;
  }

  // Hide consignee details and cargo description if not mandatory
  if (["consigneeNm", "consigneeAddr", "cargoDesc"].includes(fieldName)) {
    return isFieldRequired(fieldName, formData);
  }

  // Conditional visibility rules

  // FPOD - Always visible
  if (fieldName === "fpod") {
    return true;
  }

  // CFS Code - Visible for header section
  if (fieldName === "cfsCode") {
    return true;
  }

  // Shipping Instruction No - Conditional based on Shipping Line / Location rules
  if (fieldName === "shpInstructNo") {
    const lineRules = SHIPPING_LINE_RULES[bnfCode];
    if (lineRules && lineRules.requires?.includes("shpInstructNo")) {
      return true;
    }
    const locRules = LOCATION_SPECIFIC_RULES[locId];
    if (locRules && locRules.requires?.includes("shpInstructNo")) {
      return true;
    }
    return isFieldRequired("shpInstructNo", formData);
  }

  // Booking No - Broadly visible
  if (fieldName === "bookNo") {
    return true;
  }

  // BL Number - Hapag Lloyd for non-reefer
  if (fieldName === "bookCopyBlNo") {
    const hapagCodes = ["HAPAG", "HLCU", "DEALP", "HAPAG LLOYD", "HAPAG LLYOD"];
    return hapagCodes.includes(bnfCode?.toUpperCase()) && cargoTp !== "REF";
  }

  // Shipper City - Tuticorin DBGT terminal
  if (fieldName === "ShipperCity") {
    return locId === "INTUT1" && terminalCode === "DBGT";
  }

  // CHA/FF/IE Code - Nhavasheva or if CHACode is necessary because shipperNm is required
  if (["CHACode", "FFCode", "IECode"].includes(fieldName)) {
    if (fieldName === "CHACode") {
      return true;
    }
    return locId === "INNSA1";
  }

  // Issue To - Hidden/Blank for NSIGT, NSICT, MICT, IGT, CCTL terminals (v6.0 Section 14)
  if (fieldName === "issueTo") {
    const hiddenTerminals = ["NSIGT", "NSICT", "MICT", "IGT", "CCTL"];
    return !hiddenTerminals.includes(terminalCode);
  }

  // Stakeholder details - Always visible to ensure mandatory fields are not hidden
  return true;
};

/**
 * Get validation error message for a field
 * @param {string} fieldName - Field name
 * @returns {string} - Error message
 */
export const getValidationMessage = (fieldName) => {
  const messages = {
    cntnrNo: "Container No must be in format: 4 letters + 7 numbers",
    mobileNo: "Mobile No must be 10-12 digits",
    chaPan: "PAN must be in format: 5 letters + 4 digits + 1 letter",
    exporterIec: "IEC must be 10 digits",
    vgmWt: "VGM Weight is required when VGM via ODeX is No",
    imoNo1: "IMO No is required for hazardous cargo",
    unNo1: "UN No is required for hazardous cargo",
    temp: "Temperature is required for reefer cargo",
    rightDimensions: "Dimensions are required for ODC cargo",
    spclStow: "Special Stow is required for NSICT/NSIGT/BMCT terminals",
    vehicleNo:
      "Vehicle No is required for Factory Stuffed/ICD by Road at Mundra",
  };

  return messages[fieldName] || "";
};

/**
 * Check if NHava Sheva requires CHA/FF/IE code validation
 * @param {Object} formData - Form data
 * @returns {boolean} - True if validation is needed
 */
export const needsNhavashevaCodeValidation = (formData) => {
  const { locId, CHACode, FFCode, IECode } = formData;
  return locId === "INNSA1" && !CHACode && !FFCode && !IECode;
};

/**
 * Check if Early Gate In is applicable
 * @returns {boolean} - True if early gate in is applicable
 */
export const isEarlyGateInApplicable = () => {
  return true; // Always applicable as per request
};

/**
 * Get terminal codes for a specific location
 * @param {string} locId - Location ID
 * @returns {Array} - Array of terminal codes
 */
export const getTerminalCodesForLocation = (locId) => {
  const locationRules = LOCATION_SPECIFIC_RULES[locId];
  return locationRules?.terminalCodes || [];
};

/**
 * Check if special stow is required
 * @param {string} locId - Location ID
 * @param {string} terminalCode - Terminal code
 * @returns {boolean} - True if special stow is required
 */
export const isSpecialStowRequired = (locId, terminalCode) => {
  return (
    locId === "INNSA1" &&
    ["NSICT", "NSIGT", "BMCT", "CCTL", "ICT"].includes(terminalCode)
  );
};

export const parseValidToDate = (dateStr) => {
  if (!dateStr) return null;
  const clean = String(dateStr).trim();
  if (!clean) return null;

  // 1. DD-MM-YYYY or DD/MM/YYYY with optional time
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

  // 2. YYYY-MM-DD or YYYY/MM/DD with optional time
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

export default {
  LOCATION_SPECIFIC_RULES,
  SHIPPING_LINE_RULES,
  CARGO_TYPE_RULES,
  ORIGIN_RULES,
  ATTACHMENT_REQUIREMENTS,
  isFieldRequired,
  getRequiredAttachments,
  validateFormData,
  getFieldLabel,
  getFieldDescription,
  isFieldVisible,
  getValidationMessage,
  needsNhavashevaCodeValidation,
  isEarlyGateInApplicable,
  getTerminalCodesForLocation,
  isSpecialStowRequired,
};
