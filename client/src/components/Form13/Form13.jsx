// src/components/Form13/Form13.jsx

import React, { useState, useEffect, useRef } from "react";
import {
  Container,
  Box,
  Paper,
  Typography,
  TextField,
  Button,
  Alert,
  CircularProgress,
  Divider,
  Fab,
  Snackbar,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  DialogContentText,
} from "@mui/material";
import { useNavigate, useLocation, useParams } from "react-router-dom";
import { Save as SaveIcon, Send as SendIcon, Search as SearchIcon } from "@mui/icons-material";
import axios from "axios";
import { useAuth } from "../../context/AuthContext";
import { form13API } from "../../services/form13API";
import { vgmAPI, masterAPI } from "../../services/api";
import Form13HeaderSection from "./Form13HeaderSection";
import Form13ContainerSection from "./Form13ContainerSection";
import Form13ShippingBillSection from "./Form13ShippingBillSection";
import Form13AttachmentSection from "./Form13AttachmentSection";

import AppbarComponent from "../AppbarComponent";
import useFormWorkTracker from "../../hooks/useFormWorkTracker";
import {
  isFieldRequired,
  isFieldVisible,
  isSpecialStowRequired,
  validatePattern,
  validateLength,
  validateEmail,
  alphanumericPattern,
  alphanumericNoSpacePattern,
  lettersOnlyPattern,
  digitsOnlyPattern,
  datePattern,
  getFieldLabel,
  getRequiredAttachments as fetchRequiredAttachments,
  parseValidToDate,
  stripSpecialChars
} from "../../utils/form13Validations";
import {
  collectEximDocumentsForForm13,
  fetchEximDocsForCodes,
  listAllEximDocuments,
} from "../../utils/eximDocumentFetcher";
import "../../styles/Form13.scss";

const Form13 = () => {
  const { userData } = useAuth();
  const { "*": urlJobNo } = useParams();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [missingDocsWarning, setMissingDocsWarning] = useState("");
  const [validationErrors, setValidationErrors] = useState({});
  const [showCopyPopup, setShowCopyPopup] = useState(false);
  const [previousEntry, setPreviousEntry] = useState(null);
  const location = useLocation();
  const navigate = useNavigate();
  const [isEditMode, setIsEditMode] = useState(false);
  const [requestId, setRequestId] = useState(null);
  const [isCheckingPrevious, setIsCheckingPrevious] = useState(false);

  // Job Search State
  const [jobNoSearch, setJobNoSearch] = useState("");
  const [loadingJob, setLoadingJob] = useState(false);
  const [eximJobVersion, setEximJobVersion] = useState(0);
  const [eximDocuments, setEximDocuments] = useState([]);
  const eximDocUrlsRef = useRef({});
  const eximUrlCacheRef = useRef(new Map());

  // Master Data States
  const [vessels, setVessels] = useState([]);
  const [pods, setPods] = useState([]);
  const [shippingLines, setShippingLines] = useState([]);
  const [hauliers, setHauliers] = useState([]);
  const [cfsCodes, setCfsCodes] = useState([]);
  const [masterDataLoaded, setMasterDataLoaded] = useState(false);

  // Form Data State - Complete structure matching API requirements
  // HARDCODE YOUR HASHKEY HERE

  const initialFormData = {
    // Header Section
    odexRefNo: "",
    reqId: "",
    pyrCode: userData?.pyrCode || "",
    bnfCode: "",
    locId: "INMUN1",
    vesselNm: "",
    viaNo: "",
    terminalCode: "",
    service: "",
    pod: "",
    fpod: "",
    cargoTp: "GEN",
    origin: "",
    shpInstructNo: "",
    bookNo: "",
    mobileNo: "9924304250",
    cfsCode: "",
    issueTo: "SHIPPER",
    shipperNm: "",
    consigneeNm: "",
    consigneeAddr: "",
    cargoDesc: "",
    terminalLoginId: "ALL_CHA",
    emailId: "ashok@surajforwarders.com",
    bookCopyBlNo: "",
    cntnrStatus: "Full",
    formType: "F13",
    IsEarlyGateIn: "N",
    ShipperCity: "",
    shipperCity: "",
    shipperCd: "",
    FFCode: "",
    IECode: "",
    CHACode: "",
    Notify_TO: "",
    stuffTp: "",
    icdCode: "",
    icdLoadingPort: "",
    voyageNo: "",
    haulageTp: "",
    railOperator: "",
    bookLinId: "",
    placeOfDel: "",
    contactPerson: "",
    outsideWindowIssue: false,
    outsideDate: "",

    // Container Section (cntrList in API)
    containers: [
      {
        cntnrReqId: "",
        cntnrNo: "",
        cntnrSize: "",
        iso: "",
        agentSealNo: "",
        customSealNo: "",
        vgmWt: "",
        vgmViaODeX: "N",
        doNo: "",
        temp: "0",
        volt: "0",
        imoNo1: "",
        unNo1: "",
        imoNo2: "",
        unNo2: "",
        imoNo3: "",
        unNo3: "",
        imoNo4: "",
        unNo4: "",
        rightDimensions: "0.00",
        topDimensions: "0.00",
        backDimensions: "0.00",
        leftDimensions: "0.00",
        frontDimensions: "0.00",
        odcUnits: "",
        chaRemarks: "",
        vehicleNo: "",
        driverLicNo: "",
        driverNm: "",
        haulier: "",
        spclStow: "",
        spclStowRemark: "",
        status: "REQUESTED",
        shpInstructNo: "",
        cntnrTareWgt: 0,
        cargoVal: 0,
        commodityName: "",
        hsnCode: "",
        // Shipping Bill Details embedded in container
        sbDtlsVo: [
          {
            shipBillInvNo: "",
            shipBillDt: "",
            leoNo: "",
            leoDt: "",
            chaNm: "",
            chaPan: "",
            exporterNm: "",
            exporterIec: "",
            noOfPkg: 0,
          },
        ],
      },
    ],

    // Attachments Section (attList in API)
    attachments: [],
  };

  const [formData, setFormData] = useState(initialFormData);
  const { markSubmitted } = useFormWorkTracker({
    module: "ODEX_Form13",
    referenceNo: formData.odexRefNo || formData.bnNo || urlJobNo || jobNoSearch || "",
  });
  const [isSaved, setIsSaved] = useState(false);

  // --- MERGE & UNMERGE CONTAINERS FOR MULTI-SHIPPING BILL SUPPORT ---
  const getUnmergedIndex = (mergedContainerIndex, sbIndex) => {
    const uniqueNos = [];
    const containerNoToUnmergedIndices = {};

    formData.containers.forEach((c, idx) => {
      const cNo = (c.cntnrNo || "").trim().toUpperCase();
      const key = cNo || `EMPTY_INDEX_${idx}`;

      if (!containerNoToUnmergedIndices[key]) {
        containerNoToUnmergedIndices[key] = [];
        uniqueNos.push(key);
      }
      containerNoToUnmergedIndices[key].push(idx);
    });

    const containerKey = uniqueNos[mergedContainerIndex];
    if (!containerKey) return mergedContainerIndex;

    const unmergedIndices = containerNoToUnmergedIndices[containerKey];
    if (!unmergedIndices || unmergedIndices.length <= sbIndex) {
      return unmergedIndices ? unmergedIndices[unmergedIndices.length - 1] : mergedContainerIndex;
    }

    return unmergedIndices[sbIndex];
  };

  const mergeContainers = (containersList) => {
    const mergedMap = new Map();
    const result = [];

    (containersList || []).forEach((container) => {
      const key = (container.cntnrNo || "").trim().toUpperCase();
      if (!key) {
        result.push({
          ...container,
          sbDtlsVo: container.sbDtlsVo ? [...container.sbDtlsVo] : []
        });
        return;
      }

      if (mergedMap.has(key)) {
        const existingContainer = mergedMap.get(key);
        if (container.sbDtlsVo && container.sbDtlsVo.length > 0) {
          existingContainer.sbDtlsVo = [...existingContainer.sbDtlsVo, ...container.sbDtlsVo];
        }
      } else {
        const copy = {
          ...container,
          sbDtlsVo: container.sbDtlsVo ? [...container.sbDtlsVo] : []
        };
        mergedMap.set(key, copy);
        result.push(copy);
      }
    });

    return result;
  };

  const unmergeContainers = (sourceContainers) => {
    const unmerged = [];
    (sourceContainers || []).forEach((container) => {
      const sbList = container.sbDtlsVo || [];
      if (sbList.length <= 1) {
        unmerged.push({
          ...container,
          sbDtlsVo: sbList.length === 1 ? [{ ...sbList[0] }] : [{
            shipBillInvNo: "",
            shipBillDt: "",
            leoNo: "",
            leoDt: "",
            chaNm: "",
            chaPan: "",
            exporterNm: "",
            exporterIec: "",
            noOfPkg: 0,
          }]
        });
      } else {
        sbList.forEach((sb) => {
          const { sbDtlsVo, ...containerFields } = container;
          unmerged.push({
            ...containerFields,
            sbDtlsVo: [{ ...sb }]
          });
        });
      }
    });
    return unmerged;
  };

  // Pre-fill pyrCode and emailId when userData or localStorage becomes available
  useEffect(() => {
    const getFallbackEmail = () => {
      try {
        const sUser = localStorage.getItem("userData") || localStorage.getItem("exim_user");
        const pUser = sUser ? JSON.parse(sUser) : null;
        return pUser?.email || pUser?.emailId || (pUser?.username && pUser.username.includes("@") ? pUser.username : "") || localStorage.getItem("userEmail") || localStorage.getItem("email") || "";
      } catch (e) {
        return localStorage.getItem("userEmail") || localStorage.getItem("email") || "";
      }
    };
    const email = userData?.email || userData?.emailId || (userData?.username && userData?.username.includes("@") ? userData.username : "") || getFallbackEmail();
    setFormData((prev) => ({
      ...prev,
      pyrCode: prev.pyrCode || userData?.pyrCode || "",
      emailId: prev.emailId || email || "",
    }));
  }, [userData]);

  // Auto-clear cfsCode when origin or formType is Not Applicable
  useEffect(() => {
    const isNotApplicable =
      formData.formType === "CART_IN" ||
      ["F", "W", "R", "E_TANK"].includes(formData.origin);

    if (isNotApplicable && formData.cfsCode) {
      setFormData((prev) => ({
        ...prev,
        cfsCode: "",
      }));
    }
  }, [formData.origin, formData.formType, formData.cfsCode]);

  // Auto-populate CHACode, Shipping Bill chaNm, and chaPan when shipperNm is provided
  useEffect(() => {
    if (formData.shipperNm && formData.shipperNm.trim()) {
      // Check if we actually need to update to avoid infinite loop
      const needsCHACodeUpdate = !formData.CHACode;
      const needsContainersUpdate = formData.containers.some((c) => {
        const sb = c.sbDtlsVo?.[0];
        return !sb || !sb.chaNm || !sb.chaPan;
      });

      if (needsCHACodeUpdate || needsContainersUpdate) {
        setFormData((prev) => {
          let newCHACode = prev.CHACode;

          // Auto-populate CHACode if it's empty
          if (!prev.CHACode) {
            newCHACode = "AAKCS6838D";
          }

          // Auto-populate chaNm and chaPan in all container shipping bills if empty
          const newContainers = prev.containers.map((container) => {
            const currentSb = container.sbDtlsVo?.[0] || {
              shipBillInvNo: "",
              shipBillDt: "",
              leoNo: "",
              leoDt: "",
              exporterNm: "",
              exporterIec: "",
              noOfPkg: 0,
            };

            const updatedSb = {
              ...currentSb,
              chaNm: currentSb.chaNm || "SURAJ FORWARDERS AND SHIPPING AGENCY",
              chaPan: currentSb.chaPan || "AAKCS6838D",
            };

            return {
              ...container,
              sbDtlsVo: [updatedSb, ...(container.sbDtlsVo?.slice(1) || [])],
            };
          });

          return {
            ...prev,
            CHACode: newCHACode,
            containers: newContainers,
          };
        });
      }
    }
  }, [formData]);

  // Load Master Data on component mount
  useEffect(() => {
    loadMasterData();
  }, []);

  const containersVgmSig = (formData.containers || [])
    .map((c) => c.vgmViaODeX || "N")
    .join(",");

  // Keep auto-fetched Form 13 attachments strictly synced to mandatory requirements
  useEffect(() => {
    const mandatoryList = fetchRequiredAttachments(formData).filter((r) => r.required);
    const mandatoryCodes = new Set(mandatoryList.map((r) => r.code));

    const currentAtts = formData.attachments || [];
    const currentNonAutoOrStillMandatory = currentAtts.filter((att) => {
      const code = att.attTitle || att.title;
      return !att.isAutoFetched || mandatoryCodes.has(code);
    });

    const presentCodes = new Set(
      currentNonAutoOrStillMandatory
        .filter((att) => att.attData || att.attNm || att instanceof Blob)
        .map((att) => att.attTitle || att.title)
    );

    const docUrlMap = eximDocUrlsRef.current || {};
    const missingMandatoryCodes = mandatoryList
      .map((r) => r.code)
      .filter((code) => !presentCodes.has(code) && (docUrlMap[code] || []).length > 0);

    const hasRemovedAuto = currentNonAutoOrStillMandatory.length !== currentAtts.length;
    if (!hasRemovedAuto && missingMandatoryCodes.length === 0) return;

    let cancelled = false;
    const syncMandatory = async () => {
      let newlyFetched = [];
      if (missingMandatoryCodes.length > 0) {
        newlyFetched = await fetchEximDocsForCodes({
          codes: missingMandatoryCodes,
          urlMap: docUrlMap,
          fetchDocumentFn: form13API.fetchDocument,
          urlCache: eximUrlCacheRef.current,
        });
      }
      if (cancelled) return;

      setFormData((prev) => {
        const latestMandatory = new Set(
          fetchRequiredAttachments(prev)
            .filter((r) => r.required)
            .map((r) => r.code)
        );
        const retained = (prev.attachments || []).filter((att) => {
          const code = att.attTitle || att.title;
          return !att.isAutoFetched || latestMandatory.has(code);
        });
        const retainedCodes = new Set(retained.map((att) => att.attTitle || att.title));
        const additions = newlyFetched.filter(
          (att) => latestMandatory.has(att.attTitle) && !retainedCodes.has(att.attTitle)
        );
        if (retained.length === (prev.attachments || []).length && additions.length === 0) {
          return prev;
        }
        return {
          ...prev,
          attachments: [...retained, ...additions],
        };
      });
    };

    syncMandatory();
    return () => {
      cancelled = true;
    };
  }, [
    formData.locId,
    formData.origin,
    formData.cargoTp,
    formData.bnfCode,
    formData.cntnrStatus,
    containersVgmSig,
  ]);

  // Show/clear 'Missing in Exim' alert dynamically after job search
  useEffect(() => {
    if (eximJobVersion === 0) {
      setMissingDocsWarning("");
      return;
    }
    const attachedCodes = new Set(
      (formData.attachments || [])
        .filter((att) => att.attData || att instanceof Blob)
        .map((att) => att.attTitle || att.title)
    );
    const missing = fetchRequiredAttachments(formData).filter(
      (req) => req.required && !attachedCodes.has(req.code)
    );
    if (missing.length > 0) {
      const labels = missing.map((m) => `${m.name || m.code} (${m.code})`).join(", ");
      setMissingDocsWarning(
        `Missing in Exim Export: ${labels}. Please upload these mandatory PDF document(s) manually in Attachment Details before submitting to ODeX.`
      );
    } else {
      setMissingDocsWarning("");
    }
  }, [
    formData.locId,
    formData.origin,
    formData.cargoTp,
    formData.bnfCode,
    formData.cntnrStatus,
    formData.attachments,
    containersVgmSig,
    eximJobVersion,
  ]);

  // Handle Job No from URL parameters
  useEffect(() => {
    if (urlJobNo && masterDataLoaded && !loadingJob) {
      const cleanedUrlJobNo = decodeURIComponent(urlJobNo.replace(/^\//, ''));
      setJobNoSearch(cleanedUrlJobNo);
      handleJobSearch(cleanedUrlJobNo);
    }
  }, [urlJobNo, masterDataLoaded]);

  const handleJobSearch = async (forcedJobNo) => {
    const searchVal = typeof forcedJobNo === "string" ? forcedJobNo : jobNoSearch;
    if (!searchVal) {
      setError("Please enter a Job No to search");
      return;
    }

    setLoadingJob(true);
    try {
      const response = await axios.get(
        "https://eximbot.alvision.in/export/api/exports",
        {
          params: {
            status: "All",
            search: searchVal,
            page: 1,
            limit: 20,
          },
        }
      );

      if (
        response.data &&
        response.data.success &&
        response.data.data &&
        response.data.data.jobs &&
        response.data.data.jobs.length > 0
      ) {
        const job = response.data.data.jobs[0];

        const getField = (obj, ...fields) => {
          if (!obj) return "";
          for (const f of fields) {
            if (obj[f] !== undefined && obj[f] !== null) return obj[f];
            const lowerF = f.toLowerCase();
            if (obj[lowerF] !== undefined && obj[lowerF] !== null) return obj[lowerF];
          }
          return "";
        };

        // 1. Shipping Line (bnfCode / bookLinId)
        const rawShippingLine = job.shipping_line_airline || job.shippingLine || (job.operations?.[0]?.statusDetails?.[0]?.shippingLine) || "";
        let foundLineId = "";

        if (rawShippingLine) {
          let nameAfterHyphen = rawShippingLine.trim();
          let codeBeforeHyphen = "";
          if (rawShippingLine.includes("-")) {
            const parts = rawShippingLine.split("-");
            codeBeforeHyphen = parts[0].trim();
            nameAfterHyphen = parts.slice(1).join("-").trim();
          }

          const sNameLower = nameAfterHyphen.toLowerCase();
          const sCodeLower = codeBeforeHyphen.toLowerCase();

          if (Array.isArray(shippingLines) && shippingLines.length > 0) {
            // 1. Exact match by code (e.g. "ONEY")
            let match = sCodeLower
              ? shippingLines.find(sl => (sl.value || sl.code || "").toLowerCase().trim() === sCodeLower)
              : null;

            // 2. Exact match by full name (normalizing extra spaces)
            if (!match) {
              const cleanName = sNameLower.replace(/\s+/g, " ");
              match = shippingLines.find(sl => {
                const lab = (sl.label || sl.name || "").toLowerCase().trim().replace(/\s+/g, " ");
                const val = (sl.value || sl.code || "").toLowerCase().trim();
                return lab === cleanName || val === cleanName;
              });
            }

            // 3. Substring match by distinctive name (min 4 chars) to prevent false positives
            if (!match && sNameLower.length >= 4) {
              const cleanName = sNameLower.replace(/\s+/g, " ");
              match = shippingLines.find(sl => {
                const lab = (sl.label || sl.name || "").toLowerCase().trim().replace(/\s+/g, " ");
                return lab.length >= 4 && (lab.includes(cleanName) || cleanName.includes(lab));
              });
            }

            if (match) {
              foundLineId = match.value || match.code || "";
            }
          }

          if (!foundLineId && Array.isArray(vessels) && vessels.length > 0) {
            // 1. Exact match by vessel bnfCode
            let vMatch = sCodeLower
              ? vessels.find(v => (v.bnfCode || "").toLowerCase().trim() === sCodeLower)
              : null;

            // 2. Exact match by vessel name
            if (!vMatch) {
              const cleanName = sNameLower.replace(/\s+/g, " ");
              vMatch = vessels.find(v => {
                const bCode = (v.bnfCode || "").toLowerCase().trim();
                const bNm = (v.bnfNm || v.shippingLine || "").toLowerCase().trim().replace(/\s+/g, " ");
                return bCode === cleanName || bNm === cleanName;
              });
            }

            // 3. Substring match by vessel name
            if (!vMatch && sNameLower.length >= 4) {
              const cleanName = sNameLower.replace(/\s+/g, " ");
              vMatch = vessels.find(v => {
                const bNm = (v.bnfNm || v.shippingLine || "").toLowerCase().trim().replace(/\s+/g, " ");
                return bNm.length >= 4 && (bNm.includes(cleanName) || cleanName.includes(bNm));
              });
            }

            if (vMatch) {
              foundLineId = vMatch.bnfCode || "";
            }
          }

          if (!foundLineId) {
            foundLineId = codeBeforeHyphen || nameAfterHyphen;
          }
        }

        // 2. Booking No (bookNo) & Shipping Instruction No (shpInstructNo = bookNo)
        const bNo =
          job.booking_no ||
          job.bookingNo ||
          job.operations?.[0]?.bookingDetails?.[0]?.bookingNo ||
          job.operations?.[0]?.bookingDetails?.[0]?.booking_no ||
          "";

        // 3. User email & default mobile
        // 3. User email & default mobile
        const jobEmail = getField(job, "emailId", "email", "email_id", "exporter_email", "exporterEmail", "userEmail", "contact_email", "created_by_email");
        const userEmail = jobEmail || "ashok@surajforwarders.com";
        const defaultMobile = "9924304250";

        // 4. Origin Resolution (from goods_stuffed_at or stuffing_type or origin)
        const rawStuffing = getField(job, "goods_stuffed_at", "stuffing_type", "origin", "stuffed_at", "stuff_type") || "";
        let resolvedOrigin = "F";
        if (rawStuffing) {
          const uStuff = String(rawStuffing).toUpperCase().trim();
          if (uStuff.includes("FACTORY") && uStuff.includes("CFS")) {
            resolvedOrigin = "F_CFS";
          } else if (uStuff.includes("FACTORY") || uStuff.includes("FCL")) {
            resolvedOrigin = "F";
          } else if (uStuff.includes("DOCK") || uStuff.includes("LCL")) {
            resolvedOrigin = "C";
          } else if (uStuff.includes("BUFFER")) {
            resolvedOrigin = "B";
          } else if (uStuff.includes("ROAD") || uStuff.includes("ICD")) {
            resolvedOrigin = "R";
          } else if (uStuff.includes("WHEEL")) {
            resolvedOrigin = "W";
          } else if (uStuff.includes("TANK")) {
            resolvedOrigin = "E_TANK";
          }
        }

        // 5. Shipper Name & Code (Shipper is intentionally selected manually by user)
        const rawExporter = job.exporter || "";

        // 6. Consignee Name & Address
        const consigneeNm = job.consignee_name || (job.consignees?.[0]?.consignee_name) || job.buyerThirdPartyInfo?.buyer?.name || "";

        let resolvedConsigneeAddr = job.consignee_address || (job.consignees?.[0]?.address) || "";
        if (!resolvedConsigneeAddr && job.buyerThirdPartyInfo?.buyer) {
          const buyer = job.buyerThirdPartyInfo.buyer;
          const parts = [
            buyer.addressLine1,
            buyer.addressLine2,
            buyer.city,
            buyer.state,
            buyer.country,
            buyer.pin
          ].filter(Boolean).map(s => String(s).trim()).filter(Boolean);
          if (parts.length > 0) {
            resolvedConsigneeAddr = parts.join(", ");
          }
        }
        if (!resolvedConsigneeAddr && (job.destination_country || job.discharge_country)) {
          const destCountry = job.destination_country || job.discharge_country || "";
          resolvedConsigneeAddr = destCountry.replace(/\([^)]*\)\s*/, "").trim() || destCountry;
        }
        if (!resolvedConsigneeAddr && job.exporter_address) {
          resolvedConsigneeAddr = job.exporter_address;
        }
        if (resolvedConsigneeAddr) {
          resolvedConsigneeAddr = stripSpecialChars(resolvedConsigneeAddr).substring(0, 200);
        }

        // 7. Cargo Description: Take first product description limited strictly to 120 characters
        let resolvedCargoDesc = "";
        const firstInvoice = Array.isArray(job.invoices) && job.invoices.length > 0 ? job.invoices[0] : null;
        const firstProduct = firstInvoice && Array.isArray(firstInvoice.products) && firstInvoice.products.length > 0 ? firstInvoice.products[0] : null;

        if (firstProduct) {
          resolvedCargoDesc = getField(
            firstProduct,
            "product_description",
            "productDescription",
            "description",
            "productName",
            "goods_description",
            "itemDescription"
          );
          if (!resolvedCargoDesc && Array.isArray(firstProduct.drawbackDetails) && firstProduct.drawbackDetails.length > 0) {
            resolvedCargoDesc = firstProduct.drawbackDetails[0].dbkDescription || "";
          }
        }

        if (!resolvedCargoDesc) {
          resolvedCargoDesc = getField(job, "cargo_description", "cargoDesc", "goods_description") || "";
        }

        if (resolvedCargoDesc) {
          resolvedCargoDesc = stripSpecialChars(resolvedCargoDesc).substring(0, 120);
        }

        // 8. POD (Port of Discharge) & FPOD Resolution
        const rawPod = getField(job, "port_of_discharge", "pod", "destination_port", "destination") || "";
        let extractedPodCode = "";
        let extractedPodName = "";

        if (rawPod) {
          const strPod = String(rawPod).trim();
          const matchParen = strPod.match(/\(([^)]+)\)\s*(.*)/) || strPod.match(/([^(]+)\s*\(([^)]+)\)/);
          if (matchParen) {
            extractedPodCode = (matchParen[1].length <= 6 ? matchParen[1] : matchParen[2]).trim();
            extractedPodName = (matchParen[1].length <= 6 ? matchParen[2] : matchParen[1]).trim();
          } else if (strPod.includes(" - ")) {
            const parts = [...new Set(strPod.split(" - ").map(s => s.trim()).filter(Boolean))];
            extractedPodCode = parts[0] || "";
            extractedPodName = parts.slice(1).join(" - ") || "";
          } else {
            extractedPodCode = strPod;
          }
        }

        let resolvedPodCode = extractedPodCode;
        if (Array.isArray(pods) && pods.length > 0 && extractedPodCode) {
          const codeLower = extractedPodCode.toLowerCase();
          const nameLower = extractedPodName.toLowerCase();

          let allMasterPods = [];
          pods.forEach(loc => {
            loc.terminal?.forEach(term => {
              term.service?.forEach(serv => {
                if (Array.isArray(serv.pod)) {
                  allMasterPods.push(...serv.pod);
                }
              });
            });
          });

          const matched = allMasterPods.find(p => {
            const pCd = (p.podCd || "").toLowerCase();
            const pNm = (p.podNm || "").toLowerCase();
            return (
              (codeLower && pCd === codeLower) ||
              (nameLower && pNm === nameLower) ||
              (codeLower && pNm === codeLower) ||
              (nameLower && pNm.includes(nameLower)) ||
              (nameLower && nameLower.includes(pNm))
            );
          });

          if (matched) {
            resolvedPodCode = matched.podCd;
          }
        }
        if (resolvedPodCode && typeof resolvedPodCode === "string" && resolvedPodCode.includes(" - ")) {
          resolvedPodCode = resolvedPodCode.split(" - ")[0].trim();
        }

        // Helper to format dates to YYYY-MM-DD for HTML5 date inputs & ODeX schema
        const formatToYYYYMMDD = (dStr) => {
          if (!dStr) return "";
          const clean = String(dStr).trim();
          if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
          const matchDMY = clean.match(/^(\d{2})[-/.](\d{2})[-/.](\d{4})/);
          if (matchDMY) return `${matchDMY[3]}-${matchDMY[2]}-${matchDMY[1]}`;
          const matchIso = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
          if (matchIso) return `${matchIso[1]}-${matchIso[2]}-${matchIso[3]}`;
          return clean;
        };

        const sbDateFormatted = formatToYYYYMMDD(getField(job, "sb_date", "shipping_bill_date", "shipBillDt"));
        const leoDateFormatted = formatToYYYYMMDD(
          job.operations?.[0]?.statusDetails?.[0]?.leoDate ||
          job.operations?.[0]?.statusDetails?.[0]?.leoDt ||
          getField(job, "leoDate", "leoDt", "leo_date")
        );
        const leoNoVal = getField(job, "leoNo", "leo_no") || (job.operations?.[0]?.statusDetails?.[0]?.leoNo) || "";

        // 9. Containers list
        const rawContainers = Array.isArray(job.containers) ? job.containers : (job.operations?.[0]?.containerdetails || job.operations?.[0]?.containerDetails || []);

        let formattedContainers = [];
        if (rawContainers && rawContainers.length > 0) {
          formattedContainers = rawContainers.map((c) => {
            const cntrNo = getField(c, "containerNo", "cntnrNo", "containerno");
            const rawSize = getField(c, "containerSize", "type", "size", "cntnrSize");
            let cntrSize = "1X20";
            if (rawSize) {
              const str = String(rawSize).toUpperCase();
              if (str.includes("45")) cntrSize = "1X45";
              else if (str.includes("40")) cntrSize = "1X40";
              else if (str.includes("20")) cntrSize = "1X20";
              else {
                const match = str.match(/20|40|45/);
                if (match) cntrSize = `1X${match[0]}`;
              }
            }
            const iso = getField(c, "isoCode", "iso", "iso_code") || (cntrSize === "1X40" ? "4510" : "2210");
            const agentSealNo = getField(c, "sealNo", "sealno", "agentSealNo");
            const customSealNo = getField(
              c,
              "shippingLineSealNo",
              "customSealNo",
              "slSealNo",
              "slSeal",
              "lineSealNo"
            ) || agentSealNo;

            // VGM Weight: Convert KGS to MTS (if weight > 100, it is in KGS so divide by 1000)
            const rawWt = getField(c, "vgmWtInvoice", "vgmwtinvoice", "vgmWt", "totWt", "grossWeight");
            let vgmWt = "";
            if (rawWt !== undefined && rawWt !== null && rawWt !== "") {
              const num = parseFloat(rawWt);
              if (!isNaN(num) && num > 0) {
                vgmWt = num > 100 ? (num / 1000).toFixed(3) : num.toFixed(3);
              }
            }

            const rawHaulier = getField(c, "haulier", "transhipper_code", "transhipperCode", "transporter") ||
              job.transhipper_code ||
              job.transhipperCode ||
              job.haulier ||
              (job.operations?.[0]?.transporterDetails?.[0]?.transporterName) ||
              "";

            let foundHaulier = rawHaulier;
            if (rawHaulier && hauliers && hauliers.length > 0) {
              const hSearch = rawHaulier.toLowerCase().trim();
              const match = hauliers.find(h => {
                const val = (h.value || "").toLowerCase().trim();
                const lab = (h.label || "").toLowerCase().trim();
                return val === hSearch || lab === hSearch || hSearch.includes(val) || hSearch.includes(lab) || lab.includes(hSearch);
              });
              if (match) {
                foundHaulier = match.value || match.label;
              }
            }

            return {
              cntnrReqId: "",
              cntnrNo: cntrNo || "",
              cntnrSize: cntrSize,
              iso: iso || "",
              agentSealNo: agentSealNo || "",
              customSealNo: customSealNo || "",
              vgmWt: vgmWt ? String(vgmWt) : "",
              vgmViaODeX: "N",
              doNo: "",
              temp: "0",
              volt: "0",
              imoNo1: "",
              unNo1: "",
              imoNo2: "",
              unNo2: "",
              imoNo3: "",
              unNo3: "",
              imoNo4: "",
              unNo4: "",
              rightDimensions: "0.00",
              topDimensions: "0.00",
              backDimensions: "0.00",
              leftDimensions: "0.00",
              frontDimensions: "0.00",
              odcUnits: "",
              chaRemarks: "",
              vehicleNo: "",
              driverLicNo: "",
              driverNm: "",
              haulier: foundHaulier || "",
              spclStow: "",
              spclStowRemark: "",
              status: "REQUESTED",
              shpInstructNo: bNo,
              cntnrTareWgt: 0,
              cargoVal: 0,
              commodityName: "",
              hsnCode: "",
              sbDtlsVo: [
                {
                  shipBillInvNo: job.sb_no || "",
                  shipBillDt: sbDateFormatted || "",
                  leoNo: getField(c, "leoNo", "leo_no") || leoNoVal || "",
                  leoDt: leoDateFormatted || "",
                  chaNm: "SURAJ FORWARDERS AND SHIPPING AGENCY",
                  chaPan: "AAKCS6838D",
                  exporterNm: job.exporter || "",
                  exporterIec: job.ieCode || "",
                  // Use this container's own package count. The job-level total is
                  // only a safe fallback when the job has a single container;
                  // otherwise it would be copied onto every container.
                  noOfPkg:
                    getField(c, "pkgsStuffed", "noOfPkg", "no_of_packages") ||
                    (rawContainers.length === 1
                      ? job.total_no_of_pkgs || job.no_of_packages
                      : 0) ||
                    0,
                }
              ]
            };
          });
        } else {
          formattedContainers = initialFormData.containers;
        }

        // Location resolution (defaults to INMUN1 - Mundra)
        let resolvedLocId = "INMUN1";
        const rawLoc = (job.port_of_loading || job.custom_house || "").toUpperCase();
        if (rawLoc.includes("INNSA") || rawLoc.includes("NHAVA") || rawLoc.includes("JNPT")) {
          resolvedLocId = "INNSA1";
        } else if (rawLoc.includes("INHZA") || rawLoc.includes("HAZIRA")) {
          resolvedLocId = "INHZA1";
        } else if (rawLoc.includes("INPAV") || rawLoc.includes("PIPAVAV")) {
          resolvedLocId = "INPAV1";
        } else if (rawLoc.includes("INMAA") || rawLoc.includes("CHENNAI")) {
          resolvedLocId = "INMAA1";
        } else if (rawLoc.includes("INTUT") || rawLoc.includes("TUTICORIN")) {
          resolvedLocId = "INTUT1";
        } else if (rawLoc.includes("INCCU") || rawLoc.includes("KOLKATA")) {
          resolvedLocId = "INCCU1";
        } else if (rawLoc.includes("INKAT") || rawLoc.includes("KATTUPALLI")) {
          resolvedLocId = "INKAT1";
        } else if (rawLoc.includes("INVTZ") || rawLoc.includes("VISAKHAPATNAM")) {
          resolvedLocId = "INVTZ1";
        }

        // 10. Attachments discovery and mandatory-only auto-loading from export job
        const resolvedCargoTp = getField(job, "cargoTp", "cargo_type") || "GEN";
        const targetContext = {
          ...formData,
          bnfCode: foundLineId || formData.bnfCode,
          locId: resolvedLocId,
          cargoTp: resolvedCargoTp,
          origin: resolvedOrigin || formData.origin,
          containers: formattedContainers,
        };
        const mandatoryCodes = fetchRequiredAttachments(targetContext)
          .filter((req) => req.required)
          .map((req) => req.code);

        const eximDocUrls = collectEximDocumentsForForm13(job);
        eximDocUrlsRef.current = eximDocUrls;
        eximUrlCacheRef.current = new Map();
        setEximDocuments(listAllEximDocuments(job));

        const fetchedAttachments = await fetchEximDocsForCodes({
          codes: mandatoryCodes,
          urlMap: eximDocUrls,
          fetchDocumentFn: form13API.fetchDocument,
          urlCache: eximUrlCacheRef.current,
        });

        setFormData(prev => {
          const mandatorySet = new Set(mandatoryCodes);
          const manualOnly = (prev.attachments || []).filter(
            (att) => !att.isAutoFetched && mandatorySet.has(att.attTitle || att.title)
          );
          const fetchedCodeSet = new Set(fetchedAttachments.map((a) => a.attTitle));
          const mergedAttachments = [
            ...manualOnly.filter((att) => !fetchedCodeSet.has(att.attTitle || att.title)),
            ...fetchedAttachments,
          ];
          return {
            ...prev,
            bnfCode: foundLineId || prev.bnfCode,
            locId: resolvedLocId,
            vesselNm: job.vessel_name || job.vessel || prev.vesselNm,
            bookNo: bNo || prev.bookNo,
            shpInstructNo: bNo || prev.shpInstructNo,
            pod: resolvedPodCode || prev.pod,
            fpod: "", // Operator will manually enter FPOD (no auto-fill)
            cargoTp: resolvedCargoTp,
            cargoDesc: resolvedCargoDesc || prev.cargoDesc,
            origin: resolvedOrigin || prev.origin,
            emailId: userEmail,
            mobileNo: defaultMobile,
            shipperNm: prev.shipperNm || "",
            shipperCd: prev.shipperCd || "",
            consigneeNm: consigneeNm || prev.consigneeNm,
            consigneeAddr: resolvedConsigneeAddr || prev.consigneeAddr,
            issueTo: "SHIPPER",
            IECode: job.ieCode || prev.IECode,
            containers: formattedContainers,
            attachments: mergedAttachments,
          };
        });

        setEximJobVersion((v) => v + 1);
        setSuccess(`Form 13 pre-filled with details for Job No: ${searchVal}${fetchedAttachments.length > 0 ? ` (${fetchedAttachments.length} mandatory document(s) attached)` : ""}`);
      } else {
        setError("No job found matching Job No: " + searchVal);
      }
    } catch (err) {
      console.error("Error searching job for Form 13:", err);
      setError("Failed to fetch job details from Exim API: " + err.message);
    } finally {
      setLoadingJob(false);
    }
  };

  const loadMasterData = async () => {
    try {
      setLoading(true);
      setError("");

      const pyrCode = userData?.pyrCode;

      if (!pyrCode) {
        throw new Error("Payor code not found. Please login again.");
      }

      // This sets the timestamp to the exact current time (e.g., "2026-04-16 14:45:30")
      // This sets the timestamp to today at midnight (e.g., "2026-04-16 00:00:00")
      const now = new Date();
      const timestamp = now.toISOString().split('T')[0] + " 00:00:00";



      // Get hashkey
      const hashKeyResponse = await form13API.getHashKey({
        pyrCode: pyrCode,
        timestamp,
      });

      const hashKey = hashKeyResponse.data.hashKey;

      // --- Load Vessel Master Data (1 Month Before Today) ---
      const oneMonthAgo = new Date(now);
      oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
      const vesselTimestamp = oneMonthAgo.toISOString().split('T')[0] + " 00:00:00";

      // Need a hashkey matching the vessel timestamp
      const vHashKeyResponse = await form13API.getHashKey({
        pyrCode: pyrCode,
        timestamp: vesselTimestamp,
      });
      const vHashKey = vHashKeyResponse.data.hashKey;

      const vesselRequest = {
        pyrCode: pyrCode,
        fromTs: vesselTimestamp,
        hashKey: vHashKey,
      };

      const vesselResponse = await form13API.getVesselMaster(vesselRequest);

      const rawVessels = Array.isArray(vesselResponse.data)
        ? vesselResponse.data
        : (Array.isArray(vesselResponse.data?.data) ? vesselResponse.data.data : []);

      // Filter out past vessels (chaValidTo < today midnight)
      const todayStart = new Date(now);
      todayStart.setHours(0, 0, 0, 0);

      const vesselsData = rawVessels.filter(v => {
        if (!v.chaValidTo) return true;
        const vToDate = parseValidToDate(v.chaValidTo);
        if (!vToDate) return true;
        return vToDate >= todayStart;
      });

      setVessels(vesselsData);

      // --- Load POD Master Data from API ---
      try {
        const podResponse = await masterAPI.getPODCodes();
        const data = podResponse.data || [];
        setPods(data);
      } catch (podErr) {
        console.warn("Failed to load POD codes from API:", podErr);
      }

      // Load Shipping Lines from Master Data API
      try {
        const slResponse = await masterAPI.getShippingLines();
        const data = slResponse.data || [];
        setShippingLines(data);
      } catch (slErr) {
        console.warn("Failed to load shipping lines mapping:", slErr);
      }

      // Load Hauliers from Master Data API
      try {
        const hResponse = await masterAPI.getHauliers();
        const data = hResponse.data || [];
        setHauliers(data);
      } catch (hErr) {
        console.warn("Failed to load hauliers mapping:", hErr);
      }

      // Load CFS Codes from Master Data API
      try {
        const cfsResponse = await masterAPI.getCFSCodes();
        const data = cfsResponse.data || [];
        setCfsCodes(data);
      } catch (cfsErr) {
        console.warn("Failed to load CFS codes mapping:", cfsErr);
      }

      setMasterDataLoaded(true);
      setSuccess("Master data loaded successfully");
    } catch (err) {
      console.error("Master data loading error:", err);
      setError(
        `Failed to load master data: ${err.response?.data?.error || err.message
        }`
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVGMAutoFill = async (bookNo) => {
    if (!bookNo || bookNo.length < 3) return;

    try {
      const response = await vgmAPI.getRequests({ bookingNo: bookNo, exactMatch: true });
      const vgmRequests = response.data?.requests || [];

      if (vgmRequests.length > 0) {
        // Map VGM records to Form 13 container structure
        const vgmContainers = vgmRequests.map(vgm => {
          // Convert weight from KGS to MTS (if exists)
          let convertedWt = "";
          if (vgm.totWt) {
            const wtInKgs = parseFloat(vgm.totWt);
            if (!isNaN(wtInKgs)) {
              convertedWt = (wtInKgs / 1000).toFixed(3); // 1000 KGS = 1 MTS
            }
          }

          return {
            ...initialFormData.containers[0],
            cntnrNo: vgm.cntnrNo || "",
            cntnrSize: vgm.cntnrSize || "",
            vgmWt: convertedWt,
            vgmViaODeX: "Y",
            sbDtlsVo: [
              {
                ...initialFormData.containers[0].sbDtlsVo[0],
                exporterNm: vgm.shipperNm || "",
              }
            ]
          };
        });

        // Get uniquely identified containers (by number)
        const uniqueVgmContainers = [];
        const seen = new Set();
        vgmContainers.forEach(c => {
          const upperNo = (c.cntnrNo || "").trim().toUpperCase();
          if (upperNo && !seen.has(upperNo)) {
            uniqueVgmContainers.push(c);
            seen.add(upperNo);
          }
        });

        setFormData(prev => {
          const isFirstEmpty = prev.containers.length === 1 && !prev.containers[0].cntnrNo;
          if (isFirstEmpty) {
            return {
              ...prev,
              shipperNm: prev.shipperNm || vgmRequests[0]?.shipperNm || "",
              containers: uniqueVgmContainers
            };
          }

          // If containers already exist in the form, update matching container weight only if not already filled/edited
          const updatedContainers = prev.containers.map(c => {
            const cNo = (c.cntnrNo || "").trim().toUpperCase();
            if (!cNo) return c;
            const match = uniqueVgmContainers.find(vc => (vc.cntnrNo || "").trim().toUpperCase() === cNo);
            if (match && (!c.vgmWt || c.vgmWt === "")) {
              return {
                ...c,
                vgmWt: match.vgmWt,
                vgmViaODeX: "Y"
              };
            }
            return c;
          });

          // Check which containers from VGM are completely new
          const existingNos = prev.containers.map(c => (c.cntnrNo || "").trim().toUpperCase()).filter(Boolean);
          const newVgmContainers = uniqueVgmContainers.filter(c => !existingNos.includes((c.cntnrNo || "").trim().toUpperCase()));

          // Only append new containers if existing containers were not populated from job (or user had empty initial state)
          const finalContainers = newVgmContainers.length > 0
            ? [...updatedContainers, ...newVgmContainers]
            : updatedContainers;

          return {
            ...prev,
            shipperNm: prev.shipperNm || vgmRequests[0]?.shipperNm || "",
            containers: finalContainers
          };
        });
      }
    } catch (err) {
      console.error("[VGM-AUTOFILL] Error:", err);
    }
  };

  // Trigger VGM Auto-fill when booking number is entered (Debounced)
  useEffect(() => {
    if (formData.bookNo && formData.bookNo.length >= 3 && !isEditMode && !requestId && !location.state?.editMode) {
      const timer = setTimeout(() => {
        handleVGMAutoFill(formData.bookNo);
      }, 800);
      return () => clearTimeout(timer);
    }
  }, [formData.bookNo, isEditMode, requestId]);

  // Initial load
  useEffect(() => {
    const loadInitialData = async () => {
      // Check for reset signal first
      if (location.state?.reset) {
        setIsEditMode(false);
        setRequestId(null);
        setFormData(initialFormData);
        setError("");
        setSuccess("");
        setValidationErrors({});
        setIsSaved(false);
        window.scrollTo(0, 0);
        return;
      }

      if (location.state?.editMode && location.state?.f13Id) {
        setIsEditMode(true);
        setRequestId(location.state.f13Id);
        await fetchRequestDetails(location.state.f13Id);
      } else {
        // Reset form for fresh request
        setIsEditMode(false);
        setRequestId(null);

        // Pre-fill locId if user selected a location from Dashboard (defaults to INMUN1 - Mundra)
        const presetLocId = location.state?.presetLocId || "INMUN1";
        setFormData({
          ...initialFormData,
          locId: presetLocId,
        });

        setError("");
        setSuccess("");
        setValidationErrors({});
        setIsSaved(false);
      }
    };
    loadInitialData();
  }, [location.state]);

  const fetchRequestDetails = async (f13Id) => {
    try {
      setLoading(true);
      const response = await form13API.getRequestById(f13Id);
      if (response.data) {
        prefillForm(response.data);
      }
    } catch (err) {
      console.error("Failed to fetch request details:", err);
      setError("Failed to load request details for editing");
    } finally {
      setLoading(false);
    }
  };

  const prefillForm = (data) => {

    // Basic fields mapping
    const newFormData = { ...formData };

    // Header fields mapping (Case-insensitive to handle DB vs State naming differences)
    const stateKeys = Object.keys(newFormData);
    Object.keys(data).forEach((key) => {
      // Find matching key in state (case-insensitive)
      const matchingKey = stateKeys.find(sk => sk.toLowerCase() === key.toLowerCase());

      if (
        matchingKey &&
        !["containers", "attachments", "cntrlist", "attlist"].includes(matchingKey.toLowerCase())
      ) {
        newFormData[matchingKey] = data[key] !== null && data[key] !== undefined ? data[key] : "";
      }
    });

    // Special handling for Container List (stored as cntrList in DB)
    const sourceContainers = data.cntrList || data.containers || [];
    if (sourceContainers.length > 0) {
      newFormData.containers = unmergeContainers(sourceContainers);
    } else {
    }

    // Special handling for Attachment List (stored as attList in DB)
    const sourceAttachments = data.attList || data.attachments || [];
    if (sourceAttachments.length > 0) {
      newFormData.attachments = sourceAttachments;
    }

    setFormData(newFormData);
    setSuccess("Form pre-filled with existing data");
  };

  // Feature: Copy Data from Previous Entry
  useEffect(() => {
    const checkPreviousEntry = async () => {
      // Don't check for previous entries if we are in edit mode
      if (isEditMode) return;

      // Only check if we have shipping line and booking no
      if (formData.bnfCode && formData.bookNo && formData.bookNo.length >= 3) {
        try {
          setIsCheckingPrevious(true);
          const response = await form13API.getPreviousEntry({
            bnfCode: formData.bnfCode,
            bookNo: formData.bookNo
          });

          if (response.data && response.data._id) {
            // Found a previous entry
            setPreviousEntry(response.data);
            setShowCopyPopup(true);
          }
        } catch (err) {
          console.error("Error checking previous entry:", err);
        } finally {
          setIsCheckingPrevious(false);
        }
      }
    };

    // Only trigger if we aren't currently loading a previous entry
    if (!loading && masterDataLoaded && !isEditMode) {
      const timer = setTimeout(checkPreviousEntry, 1000);
      return () => clearTimeout(timer);
    }
  }, [formData.bnfCode, formData.bookNo, isEditMode]);

  const handleCopyFromPrevious = () => {
    if (previousEntry) {
      // Create a clean copy of the previous data
      const {
        _id, createdAt, updatedAt, __v, odexRefNo, status,
        vesselApiResponse, podApiResponse, form13ApiResponse,
        timestamp, hashKey,
        cntrList, attList, // Destructure new names
        ...cleanData
      } = previousEntry;

      // Determine container source
      const sourceContainers = previousEntry.cntrList || previousEntry.containers || [];

      // Deep copy containers with their sbDtlsVo (shipping bill details)
      let copiedContainers = [];
      if (sourceContainers.length > 0) {
        const unmergedSource = unmergeContainers(sourceContainers);
        copiedContainers = unmergedSource.map(container => {
          // Remove MongoDB-specific fields from container
          const { _id: cId, ...containerData } = container;

          // Deep copy sbDtlsVo if it exists
          let copiedSbDtls = [];
          if (container.sbDtlsVo && container.sbDtlsVo.length > 0) {
            copiedSbDtls = container.sbDtlsVo.map(sb => {
              const { _id: sbId, ...sbData } = sb;
              return { ...sbData };
            });
          } else {
            // Provide default shipping bill structure if missing
            copiedSbDtls = [{
              shipBillInvNo: "",
              shipBillDt: "",
              leoNo: "",
              leoDt: "",
              chaNm: "",
              chaPan: "",
              exporterNm: "",
              exporterIec: "",
              noOfPkg: 0,
            }];
          }

          return {
            ...containerData,
            sbDtlsVo: copiedSbDtls,
            // Reset status for new entry
            status: "REQUESTED",
            cntnrReqId: "",
          };
        });
      }

      // Determine attachment source
      const sourceAttachments = previousEntry.attList || previousEntry.attachments || [];

      // Deep copy attachments (without file data for now, just metadata)
      let copiedAttachments = [];
      if (sourceAttachments.length > 0) {
        copiedAttachments = sourceAttachments.map(att => {
          const { _id: attId, ...attData } = att;
          return { ...attData };
        });
      }

      setFormData(prev => ({
        ...prev,
        ...cleanData,
        // Keep current pyrCode
        pyrCode: prev.pyrCode,
        // Explicitly set containers and attachments
        containers: copiedContainers.length > 0 ? copiedContainers : prev.containers,
        attachments: copiedAttachments,
      }));
      setSuccess("Previous entry data copied successfully (containers, shipping details & attachments included)");
    }
    setShowCopyPopup(false);
    setPreviousEntry(null);
  };


  // Comprehensive Validation Function
  const validateForm = () => {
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

    // Header Validations - Mandatory Fields
    if (!formData.bnfCode) errors.bnfCode = "Shipping Line is required";
    if (!formData.locId) errors.locId = "Location is required";
    if (!formData.vesselNm) errors.vesselNm = "Vessel Name is required";
    if (!formData.terminalCode) errors.terminalCode = "Terminal Code is required";
    if (!formData.service) errors.service = "Service is required";
    if (!formData.pod) errors.pod = "POD is required";
    if (!formData.cargoTp) errors.cargoTp = "Cargo Type is required";
    if (!formData.origin) errors.origin = "Origin is required";
    if (!formData.shipperNm) errors.shipperNm = "Shipper Name is required";
    if (!formData.bookNo) errors.bookNo = "Booking No. is required";
    if (!formData.cntnrStatus) errors.cntnrStatus = "Container Status is required";
    if (!formData.formType) errors.formType = "Form Type is required";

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

    // FPOD Validation (required for certain locations)
    if (
      ["INMAA1", "INPRT1", "INKAT1", "INCCU1", "INENN1", "INTUT1"].includes(formData.locId) &&
      !formData.fpod
    ) {
      errors.fpod = "Final Port of Discharge is required for this location";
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

    // Mobile Number Validation
    checkLength("mobileNo", "Mobile No", formData.mobileNo, 80, 1, true);
    checkPattern("mobileNo", "Mobile No", formData.mobileNo, digitsOnlyPattern, false);

    // CFS code validation
    const isCfsNotReq = formData.formType === "CART_IN" || ["F", "W", "R", "E_TANK"].includes(formData.origin);

    if (isFieldRequired('cfsCode', formData)) {
      if (!formData.cfsCode || !formData.cfsCode.trim()) {
        const reason = formData.terminalCode === "MICT" ? "Terminal is MICT" : `Origin is ${formData.origin}`;
        errors.cfsCode = `CFS Code is mandatory when ${reason}`;
      } else {
        checkLength("cfsCode", "CFS Code", formData.cfsCode, 20, 1, true);
        checkPattern("cfsCode", "CFS Code", formData.cfsCode, alphanumericNoSpacePattern, false);
      }
    } else if (formData.cfsCode && !isCfsNotReq) {
      checkLength("cfsCode", "CFS Code", formData.cfsCode, 20, 0, false);
      checkPattern("cfsCode", "CFS Code", formData.cfsCode, alphanumericNoSpacePattern, true);
    }

    // CFS Location Master Data validation
    if (formData.cfsCode && !isCfsNotReq && cfsCodes && cfsCodes.length > 0) {
      const enteredCode = formData.cfsCode.trim().toUpperCase();
      const isValidCfs = cfsCodes.some(c => {
        const val = (c.value || c.cfsCode || "").trim().toUpperCase();
        return val === enteredCode;
      });
      if (!isValidCfs) {
        errors.cfsCode = "CFS Code is invalid for the selected location. Please select a valid CFS from master data.";
      }
    }

    // Issue To validation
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

    const locationSpecificLocs = ["INMAA1", "INPRT1", "INKAT1", "INCCU1", "INENN1", "INMUN1"];
    if (locationSpecificLocs.includes(formData.locId) && !formData.consigneeNm) {
      errors.consigneeNm = "Consignee Name is required for this location";
    }

    if (isFieldRequired('consigneeAddr', formData)) {
      checkLength("consigneeAddr", "Consignee Address", stripSpecialChars(formData.consigneeAddr), 200, 1, true);
      checkPattern("consigneeAddr", "Consignee Address", stripSpecialChars(formData.consigneeAddr), alphanumericPattern, false);
    } else if (formData.consigneeAddr) {
      checkLength("consigneeAddr", "Consignee Address", stripSpecialChars(formData.consigneeAddr), 200, 0, false);
      checkPattern("consigneeAddr", "Consignee Address", stripSpecialChars(formData.consigneeAddr), alphanumericPattern, true);
    }

    if (locationSpecificLocs.includes(formData.locId) && !stripSpecialChars(formData.consigneeAddr)) {
      errors.consigneeAddr = "Consignee Address is required for this location";
    }

    if (isFieldRequired('cargoDesc', formData)) {
      checkLength("cargoDesc", "Cargo Description", stripSpecialChars(formData.cargoDesc), 250, 1, true);
      checkPattern("cargoDesc", "Cargo Description", stripSpecialChars(formData.cargoDesc), alphanumericPattern, false);
    } else if (formData.cargoDesc) {
      checkLength("cargoDesc", "Cargo Description", stripSpecialChars(formData.cargoDesc), 250, 0, false);
      checkPattern("cargoDesc", "Cargo Description", stripSpecialChars(formData.cargoDesc), alphanumericPattern, true);
    }

    if (locationSpecificLocs.includes(formData.locId) && !stripSpecialChars(formData.cargoDesc)) {
      errors.cargoDesc = "Cargo Description is required for this location";
    }

    if (isFieldRequired('terminalLoginId', formData)) {
      checkLength("terminalLoginId", "Terminal Login ID", formData.terminalLoginId, 200, 1, true);
      checkPattern("terminalLoginId", "Terminal Login ID", formData.terminalLoginId, alphanumericNoSpacePattern, false);
    } else if (formData.terminalLoginId) {
      checkLength("terminalLoginId", "Terminal Login ID", formData.terminalLoginId, 200, 0, false);
      checkPattern("terminalLoginId", "Terminal Login ID", formData.terminalLoginId, alphanumericNoSpacePattern, true);
    }

    if (locationSpecificLocs.includes(formData.locId) && !formData.terminalLoginId) {
      errors.terminalLoginId = "Terminal Login ID is required for this location";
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

    // Hapag Lloyd Specific (HLCU, HAPAG, DEALP)
    const isHapagLine = ["HAPAG LLYOD", "HAPAG LLOYD", "HAPAG", "HLCU", "DEALP"].includes((formData.bnfCode || "").trim().toUpperCase());
    if (
      isHapagLine &&
      formData.cargoTp !== "REF" &&
      !formData.bookCopyBlNo
    ) {
      errors.bookCopyBlNo = "BL Number is required for Hapag Lloyd (non-reefer cargo)";
    }

    checkLength("cntnrStatus", "Container Status", formData.cntnrStatus, 7, 1, true);
    checkPattern("cntnrStatus", "Container Status", formData.cntnrStatus, alphanumericNoSpacePattern, false);

    // CHA Code validation: required if shipperNm is provided or (one of CHA/FF/IE required for Nhava Sheva)
    if (formData.shipperNm && formData.shipperNm.trim()) {
      if (!formData.CHACode) {
        errors.CHACode = "CHA Code is required when Shipper Name is provided";
      }
    } else if (formData.locId === "INNSA1") {
      if (!formData.CHACode && !formData.FFCode && !formData.IECode) {
        errors.CHACode = "One of CHA Code, FF Code, or IE Code is required for Nhavasheva";
      }
    }

    // Tuticorin Specific (INTUT1)
    if (formData.locId === "INTUT1" && formData.terminalCode === "DBGT") {
      if (!formData.ShipperCity) {
        errors.ShipperCity = "Shipper City is required for Tuticorin DBGT terminal";
      }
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
      if (container.vgmViaODeX === "N") {
        if (container.vgmWt === null || container.vgmWt === undefined || container.vgmWt === "") {
          errors[`container_${index}_vgmWt`] = `Container ${index + 1}: VGM Weight is required when not via ODeX`;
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
      const dims = ["topDimensions", "frontDimensions", "backDimensions", "leftDimensions", "rightDimensions"];
      dims.forEach(f => {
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

      // Vehicle No
      const isMundraFactoryOrRoad = formData.locId === "INMUN1" && (formData.origin === "F" || formData.origin === "R");
      if (isMundraFactoryOrRoad) {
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

      // Shipping Bill Section
      if (container.sbDtlsVo?.[0]) {
        const sbDetails = container.sbDtlsVo[0];

        const checkSbPattern = (field, label, value, pattern, allowEmpty = true) => {
          if (!validatePattern(value, pattern, allowEmpty)) {
            errors[`container_${index}_${field}`] = `Container ${index + 1}: ${label} contains invalid characters`;
            return false;
          }
          return true;
        };

        const checkSbLength = (field, label, value, max, min = 0, isRequired = false) => {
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

        // shipBillInvNo
        checkSbLength("shipBillInvNo", "Shipping Bill Invoice No", sbDetails.shipBillInvNo, 22, 1, true);
        checkSbPattern("shipBillInvNo", "Shipping Bill Invoice No", sbDetails.shipBillInvNo, alphanumericNoSpacePattern, false);

        // shipBillDt
        if (!sbDetails.shipBillDt) {
          errors[`container_${index}_shipBillDt`] = `Container ${index + 1}: Shipping Bill Date is required`;
        } else if (!validatePattern(sbDetails.shipBillDt, datePattern, false)) {
          errors[`container_${index}_shipBillDt`] = `Container ${index + 1}: Shipping Bill Date must be in YYYY-MM-DD format (1900-2099)`;
        }

        // chaNm
        checkSbLength("chaNm", "CHA Name", sbDetails.chaNm, 200, 1, true);
        checkSbPattern("chaNm", "CHA Name", sbDetails.chaNm, alphanumericPattern, false);

        // chaPan
        checkSbLength("chaPan", "CHA PAN", sbDetails.chaPan, 10, 1, true);
        checkSbPattern("chaPan", "CHA PAN", sbDetails.chaPan, alphanumericNoSpacePattern, false);

        // exporterNm
        checkSbLength("exporterNm", "Exporter Name", sbDetails.exporterNm, 50, 1, true);
        checkSbPattern("exporterNm", "Exporter Name", sbDetails.exporterNm, alphanumericPattern, false);

        // exporterIec
        checkSbLength("exporterIec", "Exporter IEC", sbDetails.exporterIec, 10, 1, true);
        checkSbPattern("exporterIec", "Exporter IEC", sbDetails.exporterIec, alphanumericNoSpacePattern, false);

        // noOfPkg
        if (sbDetails.noOfPkg === null || sbDetails.noOfPkg === undefined || sbDetails.noOfPkg === "") {
          errors[`container_${index}_noOfPkg`] = `Container ${index + 1}: Number of Packages is required`;
        } else {
          const pkgVal = parseInt(sbDetails.noOfPkg, 10);
          if (isNaN(pkgVal) || pkgVal <= 0 || !/^\d+$/.test(sbDetails.noOfPkg.toString())) {
            errors[`container_${index}_noOfPkg`] = `Container ${index + 1}: Number of Packages must be a positive integer`;
          }
        }

        // LEO No
        if (sbDetails.leoNo) {
          checkSbLength("leoNo", "LEO No", sbDetails.leoNo, 50, 0, false);
        }

        // LEO Date
        if (sbDetails.leoNo && !sbDetails.leoDt) {
          errors[`container_${index}_leoDt`] = `Container ${index + 1}: LEO Date is required when LEO No is provided`;
        } else if (sbDetails.leoDt && !validatePattern(sbDetails.leoDt, datePattern, true)) {
          errors[`container_${index}_leoDt`] = `Container ${index + 1}: LEO Date must be in YYYY-MM-DD format (1900-2099)`;
        }
      }
    });

    // Attachment Validations
    const requiredAttachments = getRequiredAttachments();
    requiredAttachments.forEach((reqAtt) => {
      const hasAttachment = formData.attachments.some(
        (att) => (att.title === reqAtt.code || att.attTitle === reqAtt.code) && (att.attData || att.attNm || att instanceof Blob)
      );
      if (reqAtt.required && !hasAttachment) {
        errors[`attachment_${reqAtt.code}`] = `${reqAtt.name} is required`;
      }
    });

    return errors;
  };


  // Get Required Attachments based on location, cargo type, and origin as per images
  const getRequiredAttachments = () => {
    return fetchRequiredAttachments(formData);
  };

  // Form Data Change Handler
  const handleFormDataChange = (section, field, value, index = null) => {
    setFormData((prev) => {
      let newData = { ...prev };

      if (section === "header") {
        newData[field] = value;

        // --- AUTO-FILL LOGIC FOR VESSEL -> VIA -> TERMINAL -> SERVICE ---
        if (["vesselNm", "viaNo", "terminalCode"].includes(field)) {
          // Find matching vessels based on current (potentially new) selections
          const matches = vessels.filter(v =>
            (!newData.bnfCode || v.bnfCode === newData.bnfCode) &&
            (!newData.locId || v.locId === newData.locId) &&
            (!newData.vesselNm || v.vesselNm === newData.vesselNm) &&
            (!newData.viaNo || v.viaNo === newData.viaNo) &&
            (!newData.terminalCode || v.terminalCode === newData.terminalCode)
          );

          // 1. Auto-fill VIA No.
          if (field === "vesselNm") {
            const uniqueVias = [...new Set(matches.map(m => m.viaNo))].filter(Boolean);
            if (uniqueVias.length === 1) {
              newData.viaNo = uniqueVias[0];
              // Recalculate matches for next steps
              const viaMatches = matches.filter(m => m.viaNo === newData.viaNo);

              const uniqueTerms = [...new Set(viaMatches.map(m => m.terminalCode))].filter(Boolean);
              if (uniqueTerms.length === 1) {
                newData.terminalCode = uniqueTerms[0];
                const termMatches = viaMatches.filter(m => m.terminalCode === newData.terminalCode);

                const uniqueServices = [...new Set(termMatches.map(m => m.service))].filter(Boolean);
                if (uniqueServices.length === 1) {
                  newData.service = uniqueServices[0];
                }
              }
            }
          }
          // 2. Auto-fill Terminal if VIA is selected
          else if (field === "viaNo") {
            const uniqueTerms = [...new Set(matches.map(m => m.terminalCode))].filter(Boolean);
            if (uniqueTerms.length === 1) {
              newData.terminalCode = uniqueTerms[0];
              const termMatches = matches.filter(m => m.terminalCode === newData.terminalCode);

              const uniqueServices = [...new Set(termMatches.map(m => m.service))].filter(Boolean);
              if (uniqueServices.length === 1) {
                newData.service = uniqueServices[0];
              }
            }
          }
          // 3. Auto-fill Service if Terminal is selected
          else if (field === "terminalCode") {
            const uniqueServices = [...new Set(matches.map(m => m.service))].filter(Boolean);
            if (uniqueServices.length === 1) {
              newData.service = uniqueServices[0];
            }
          }
        }
        // --- END AUTO-FILL LOGIC ---

        return newData;
      } else if (section === "containers") {
        const newContainers = [...prev.containers];
        if (index !== null) {
          newContainers[index] = { ...newContainers[index], [field]: value };
        }
        return { ...prev, containers: newContainers };
      } else if (section === "shippingBills") {
        const newShippingBills = [...prev.containers];
        if (index !== null && newShippingBills[index].sbDtlsVo) {
          newShippingBills[index].sbDtlsVo[0] = {
            ...newShippingBills[index].sbDtlsVo[0],
            [field]: value,
          };
        }
        return { ...prev, containers: newShippingBills };
      } else if (section === "attachments") {
        return { ...prev, attachments: value };
      }
      return prev;
    });
  };

  // Add Container
  const handleAddContainer = () => {
    setFormData((prev) => ({
      ...prev,
      containers: [
        ...prev.containers,
        {
          cntnrReqId: "",
          cntnrNo: "",
          cntnrSize: "",
          iso: "",
          agentSealNo: "",
          customSealNo: "",
          vgmWt: "",
          vgmViaODeX: "N",
          doNo: "",
          temp: "0",
          volt: "0",
          imoNo1: "",
          unNo1: "",
          imoNo2: "",
          unNo2: "",
          imoNo3: "",
          unNo3: "",
          imoNo4: "",
          unNo4: "",
          rightDimensions: "0.00",
          topDimensions: "0.00",
          backDimensions: "0.00",
          leftDimensions: "0.00",
          frontDimensions: "0.00",
          odcUnits: "",
          chaRemarks: "",
          vehicleNo: "",
          driverLicNo: "",
          driverNm: "",
          haulier: "",
          spclStow: "",
          spclStowRemark: "",
          status: "REQUESTED",
          shpInstructNo: "",
          cntnrTareWgt: 0,
          cargoVal: 0,
          commodityName: "",
          hsnCode: "",
          sbDtlsVo: [
            {
              shipBillInvNo: "",
              shipBillDt: "",
              leoNo: "",
              leoDt: "",
              chaNm: "",
              chaPan: "",
              exporterNm: "",
              exporterIec: "",
              noOfPkg: 0,
            },
          ],
        },
      ],
    }));
  };

  const fieldToLabel = (fieldName) => {
    const labelMap = {
      vesselNm: "Vessel Name",
      viaNo: "VIA No",
      cntnrStatus: "Container Status",
      pod: "POD",
      issueTo: "Issue To",
      cfsCode: "CFS Code",
      CHACode: "CHA Code",
      // Add more mappings as needed
    };

    return labelMap[fieldName] || fieldName;
  }

  // Remove Container
  const handleRemoveContainer = (index) => {
    if (formData.containers.length > 1) {
      setFormData((prev) => ({
        ...prev,
        containers: prev.containers.filter((_, i) => i !== index),
      }));
    }
  };
  const formatBusinessErrors = (businessErrors) => {
    const errors = {};

    if (!businessErrors) return errors;


    // Split by number pattern like "1 -", "2 -", etc.
    const errorLines = businessErrors.split(/\d+\s*-\s*/).filter(line => line.trim());


    errorLines.forEach((line, index) => {
      const trimmedLine = line.trim();

      // Map specific error messages to form fields
      if (trimmedLine.includes("Vessel Name or Via No. is invalid")) {
        errors.vesselNm = "Vessel Name or Via No. is invalid";
        errors.viaNo = "Vessel Name or Via No. is invalid";
      }

      if (trimmedLine.includes("Container status is invalid")) {
        errors.cntnrStatus = "Container status is invalid for the selected vessel";
      }

      if (trimmedLine.includes("POD is Invalid")) {
        errors.pod = "POD is invalid for the provided Booking No";
      }

      if (trimmedLine.includes("Issue To is required")) {
        errors.issueTo = "Issue To is required";
      }

      if (trimmedLine.includes("CFS is required")) {
        errors.cfsCode = "CFS is required";
      }

      if (trimmedLine.includes("CFS code is invalid")) {
        errors.cfsCode = "CFS code is invalid. Please match with master data.";
      }

      if (trimmedLine.includes("IMO code is invalid") || trimmedLine.includes("IMO No. 1 code is invalid")) {
        errors.imoNo1 = "IMO code is invalid for the selected cargo";
      }

      if (trimmedLine.includes("Attachment title is invalid")) {
        errors.attachments = "One or more attachment titles are invalid";
      }

      if (trimmedLine.includes("Enter valid Email Id")) {
        errors.emailId = "Please enter a valid email address";
      }

      if (trimmedLine.includes("invalid CHA code")) {
        errors.CHACode = "Invalid CHA code";
      }

      // If no specific field mapping found, add as generic error
      if (Object.keys(errors).length === 0 && index === 0) {
        errors.generic = businessErrors;
      }
    });

    // If we still have no errors, add the raw business errors
    if (Object.keys(errors).length === 0) {
      errors.generic = businessErrors;
    }

    return errors;
  };

  // ADD THE MISSING FUNCTION - formatSchemaErrors
  const formatSchemaErrors = (schemaErrors) => {
    const errors = {};

    if (!schemaErrors) return errors;

    const processErrorString = (errStr) => {
      const match = errStr.match(/#\/(.+?):\s*(.+)/);
      if (!match) {
        errors.generic = errStr;
        return;
      }

      const path = match[1];
      const message = match[2];

      if (path.startsWith("cntrList/")) {
        const parts = path.split("/");
        const containerIndex = parseInt(parts[1], 10);

        if (path.includes("/sbDtlsVo/")) {
          const sbIndex = parseInt(parts[3], 10);
          const field = parts[4];
          const unmergedIndex = getUnmergedIndex(containerIndex, sbIndex);
          errors[`container_${unmergedIndex}_${field}`] = message;
        } else {
          const field = parts[2];
          const unmergedIndex = getUnmergedIndex(containerIndex, 0);
          errors[`container_${unmergedIndex}_${field}`] = message;
        }
      } else {
        errors[path] = message;
      }
    };

    try {
      let errorArray = [];
      if (typeof schemaErrors === 'string') {
        try {
          const parsed = JSON.parse(schemaErrors);
          errorArray = Array.isArray(parsed) ? parsed : [schemaErrors];
        } catch (e) {
          errorArray = [schemaErrors];
        }
      } else if (Array.isArray(schemaErrors)) {
        errorArray = schemaErrors;
      } else if (typeof schemaErrors === 'object' && schemaErrors !== null) {
        Object.entries(schemaErrors).forEach(([key, val]) => {
          const errStr = key.startsWith("#/") ? `${key}: ${val}` : `#/${key}: ${val}`;
          processErrorString(errStr);
        });
        return errors;
      }

      errorArray.forEach((err) => {
        if (typeof err === 'string') {
          processErrorString(err);
        }
      });
    } catch (e) {
      console.warn('Could not parse schema errors:', e);
      errors.generic = typeof schemaErrors === 'string' ? schemaErrors : "Schema validation failed";
    }

    return errors;
  };
  // Convert file to Base64
  const fileToBase64 = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        // Remove the data:application/pdf;base64, prefix
        const base64String = reader.result.split(",")[1];
        resolve(base64String);
      };
      reader.onerror = (error) => reject(error);
    });
  };

  // Submit Form
  // src/components/Form13/Form13.jsx

  // Update the handleSubmit function with proper error handling
  // src/components/Form13/Form13.jsx

  // src/components/Form13/Form13.jsx

  const handleSubmit = async () => {
    try {
      setLoading(true);
      setError("");
      setSuccess("");
      setValidationErrors({});

      // Validate form
      const errors = validateForm();
      if (Object.keys(errors).length > 0) {
        setValidationErrors(errors);
        setError(
          `Please fix ${Object.keys(errors).length} validation error(s) before submitting`
        );
        setLoading(false);
        return;
      }

      // --- DUPLICATE CHECK ---
      // Check if any of the containers already exist for this Booking No
      try {
        const bookNo = formData.bookNo;
        const bnfCode = formData.bnfCode;

        // Search for existing requests with same booking and shipping line
        const response = await form13API.getRequests({ bookNo, bnfCode });
        const existingRequests = response.data?.requests || [];

        // Check if any container in the current form matches an existing (non-cancelled) request
        const duplicateContainers = [];
        formData.containers.forEach(currCont => {
          const isDuplicate = existingRequests.some(extReq => {
            // Find container in existing request's cntrList
            const containersInExt = extReq.cntrList || extReq.containers || [];
            const statusUpper = (extReq.status || "").toUpperCase();
            return containersInExt.some(extCont =>
              extCont.cntnrNo === currCont.cntnrNo &&
              statusUpper !== 'CANCELLED' &&
              statusUpper !== 'SAVED' &&
              statusUpper !== 'FAILED' &&
              extReq._id !== requestId // Allow current request if editing
            );
          });
          if (isDuplicate) duplicateContainers.push(currCont.cntnrNo);
        });

        if (duplicateContainers.length > 0) {
          setError(`Duplicate submission detected: Container(s) ${duplicateContainers.join(', ')} already have a request for Booking No ${bookNo}.`);
          setLoading(false);
          return;
        }
      } catch (err) {
        console.warn("Duplicate check failed, proceeding with submission:", err);
      }
      // --- END DUPLICATE CHECK ---

      // Strictly send only mandatory attachments with valid PDF base64 to ODeX API
      const mandatoryAttachmentCodes = new Set(
        getRequiredAttachments()
          .filter((req) => req.required)
          .map((req) => req.code)
      );

      const attList = (
        await Promise.all(
          formData.attachments
            .filter((file) => {
              const code = file.attTitle || file.title;
              return (
                mandatoryAttachmentCodes.has(code) &&
                (file.attData || file.attNm || file instanceof Blob)
              );
            })
            .map(async (file) => {
              const code = file.attTitle || file.title;
              if (file.attData) {
                return {
                  attReqId: file.attReqId || "",
                  attNm: file.attNm || `${code.toLowerCase()}.pdf`,
                  attData: String(file.attData).replace(/^data:[^;]+;base64,/i, "").trim(),
                  attTitle: code,
                };
              }

              const attName = file.name || `${code.toLowerCase()}.pdf`;
              return {
                attReqId: "",
                attNm: attName,
                attData: await fileToBase64(file),
                attTitle: code,
              };
            })
        )
      ).filter((att) => att.attData && att.attData.length > 0);

      let backendHashKey = "";
      try {
        const hashKeyRes = await form13API.getHashKey({});
        if (hashKeyRes?.data?.data?.hashKey) {
          backendHashKey = hashKeyRes.data.data.hashKey;
        } else if (hashKeyRes?.data?.hashKey) {
          backendHashKey = hashKeyRes.data.hashKey;
        }
      } catch (err) {
        console.error("Failed to fetch hashKey from backend:", err);
      }

      // Helper function to process payload: trim strings, map empty fields to empty string, and keep keys
      const cleanPayload = (obj) => {
        const cleaned = {};
        Object.keys(obj).forEach((key) => {
          let value = obj[key];

          // Trim strings
          if (typeof value === "string") {
            value = value.trim();
          }

          if (value === null || value === undefined || value === "") {
            cleaned[key] = "";
          } else if (Array.isArray(value)) {
            cleaned[key] = value.map(item => (typeof item === 'object' && item !== null) ? cleanPayload(item) : (typeof item === "string" ? item.trim() : item));
          } else if (typeof value === "object" && value !== null) {
            cleaned[key] = cleanPayload(value);
          } else {
            cleaned[key] = value;
          }
        });
        return cleaned;
      };

      // Helper to check if a field is visible on the UI
      const isVisible = (field) => isFieldVisible(field, formData);

      // Prepare API payload (Only sending fields that are visible on the UI as per conditional rules)
      const rawPayload = {
        odexRefNo: formData.odexRefNo || "",
        hashKey: backendHashKey,
        formType: "F13",
        bookNo: formData.bookNo,
        bnfCode: formData.bnfCode,
        locId: formData.locId,
        vesselNm: formData.vesselNm,
        viaNo: formData.viaNo,
        terminalCode: formData.terminalCode,
        service: formData.service,
        pod: formData.pod,
        fpod: isVisible("fpod") ? formData.fpod : "",
        cargoTp: formData.cargoTp,
        origin: formData.origin,
        shpInstructNo: isVisible("shpInstructNo") ? formData.shpInstructNo : "",
        cntnrStatus: (formData.cntnrStatus || "").toUpperCase(),
        mobileNo: formData.mobileNo,
        issueTo: isVisible("issueTo") ? formData.issueTo : "",
        shipperNm: formData.shipperNm,
        pyrCode: formData.pyrCode,
        consigneeNm: isVisible("consigneeNm")
          ? String(formData.consigneeNm || "").replace(/[^A-Za-z ]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 35)
          : "",
        consigneeAddr: isVisible("consigneeAddr") ? stripSpecialChars(formData.consigneeAddr) : "",
        cargoDesc: isVisible("cargoDesc") ? stripSpecialChars(formData.cargoDesc) : "",
        terminalLoginId: isVisible("terminalLoginId") ? formData.terminalLoginId : "",
        isEarlyGateIn: formData.isEarlyGateIn || formData.IsEarlyGateIn || "N",
        shipperCd: formData.shipperCd ?? "",
        shipperCity: isVisible("ShipperCity") ? (formData.shipperCity || formData.ShipperCity || "") : "",
        ffCode: isVisible("FFCode") ? (formData.ffCode || formData.FFCode || "") : "",
        ieCode: isVisible("IECode") ? (formData.ieCode || formData.IECode || "") : "",
        notifyTo: formData.notifyTo || formData.Notify_TO || "",
        chaCode: isVisible("CHACode") ? (formData.chaCode || formData.CHACode || "") : "",
        cfsCode: isVisible("cfsCode") ? formData.cfsCode : "",
        ...(formData.origin === "R" || formData.icdCode || formData.icdLoadingPort
          ? { icdCode: formData.icdCode || formData.icdLoadingPort || "" }
          : {}),
        ...(formData.outsideWindowIssue === true
          ? {
              outsideWindowIssue: true,
              ...(formData.outsideDate ? { outsideDate: formData.outsideDate } : {}),
            }
          : {}),
        emailId: formData.emailId || formData.email_Id || "",
        bookCopyBlNo: isVisible("bookCopyBlNo") ? formData.bookCopyBlNo : "",
        cntrList: mergeContainers(formData.containers).map((container) => {
          // vgmWt formatting: if vgmViaODeX is Y, leave blank (""); if N, format to 2 decimals
          let formattedVgmWt = container.vgmWt;
          if (container.vgmViaODeX === "Y") {
            formattedVgmWt = "";
          } else if (formattedVgmWt) {
            const num = parseFloat(formattedVgmWt);
            if (!isNaN(num)) {
              formattedVgmWt = num.toFixed(2);
            }
          }

          return {
            cntnrReqId: container.cntnrReqId,
            cntnrNo: container.cntnrNo,
            cntnrSize: container.cntnrSize,
            iso: container.iso,
            agentSealNo: container.agentSealNo,
            customSealNo: container.customSealNo,
            vgmWt: formattedVgmWt,
            vgmViaODeX: container.vgmViaODeX,
            doNo: container.doNo,
            temp: container.temp,
            volt: container.volt,
            chaRemarks: container.chaRemarks,
            vehicleNo: container.vehicleNo,
            driverLicNo: container.driverLicNo,
            driverNm: container.driverNm,
            haulier: container.haulier,
            imoNo1: container.imoNo1,
            unNo1: container.unNo1,
            imoNo2: container.imoNo2,
            unNo2: container.unNo2,
            imoNo3: container.imoNo3,
            unNo3: container.unNo3,
            imoNo4: container.imoNo4,
            unNo4: container.unNo4,
            rightDimensions: container.rightDimensions,
            topDimensions: container.topDimensions,
            backDimensions: container.backDimensions,
            leftDimensions: container.leftDimensions,
            frontDimensions: container.frontDimensions,
            odcUnits: container.odcUnits,
            status:
              typeof container.status === "string" && container.status.toUpperCase() === "REQUESTED"
                ? "Requested"
                : container.status,
            spclStow: container.spclStow,
            spclStowRemark: container.spclStowRemark,
            cntnrTareWgt: Number(container.cntnrTareWgt || 0),
            cargoVal: Number(container.cargoVal || 0),
            commodityName: container.commodityName,
            shpInstructNo: isVisible("shpInstructNo") ? (container.shpInstructNo || formData.shpInstructNo || "") : "",
            sbDtlsVo: (container.sbDtlsVo || []).map(sb => ({
              ...sb,
              noOfPkg: Number(sb.noOfPkg || 0),
            })),
          };
        }),
        attList: attList,
      };

      const payload = cleanPayload(rawPayload);


      // Call API
      let response;
      // Use update if we have a requestId (either from initial load OR from a 'Save' action)
      if (requestId) {
        response = await form13API.updateRequest(requestId, payload);
      } else {
        response = await form13API.submitForm13(payload);
      }

      const respData = response?.data || {};

      const businessFlag = respData.business_validation || respData["business validation"] || respData.data?.["business validation"] || respData.data?.business_validation;
      const businessErrors = respData.business_validations || respData.data?.business_validations;

      if (businessFlag === "FAIL" && businessErrors) {
        const formattedErrors = formatBusinessErrors(businessErrors);
        setValidationErrors(formattedErrors);
        setError("Business Validation Failed");
        setLoading(false);
        return;
      }

      // Handle Schema Validation Failures
      const schemaFlag = respData.schema_validation || respData["schema validation"] || respData.data?.["schema validation"] || respData.data?.schema_validation;
      const schemaErrors = respData.schema_validations || respData.data?.schema_validations;

      if (schemaFlag === "FAIL" && schemaErrors) {
        const formattedSchemaErrors = formatSchemaErrors(schemaErrors);
        setError("Schema Validation Failed");
        setValidationErrors(formattedSchemaErrors);
        setLoading(false);
        return;
      }

      const odexRefNo = respData.odexRefNo || respData.data?.odexRefNo || response.odexRefNo;

      if (odexRefNo) {
        markSubmitted(odexRefNo || formData?.bnNo || urlJobNo || "");
        setSuccess(
          `Form 13 ${isEditMode ? "updated" : "submitted"} successfully! Reference No: ${odexRefNo}`
        );
        if (isEditMode) {
          setTimeout(() => navigate("/track-f13"), 2000);
        }
      } else {
        setError("Form submission failed. Please check your inputs and try again.");
      }
    } catch (err) {
      console.error("💥 Form submission error:", err);
      console.error("💥 Error response:", err.response);

      let errorMessage = err.response?.data?.error || err.message;

      if (errorMessage.includes("Form type is required")) {
        errorMessage = "Form Type is required. Please contact support.";
      } else if (errorMessage.includes("ODeX Error:")) {
        errorMessage = errorMessage.replace("ODeX Error: ", "");
      } else if (errorMessage.includes("Network Error") || errorMessage.includes("timeout")) {
        errorMessage = "Network connection issue. Please check your internet and try again.";
      } else if (errorMessage.includes("500")) {
        errorMessage = "Server error. Please try again in a few moments.";
      }

      setError(`Failed to submit form: ${errorMessage}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Container
      maxWidth={false}
      sx={{ py: { xs: 2, md: 2.5 }, pt: { xs: 10, md: 11 } }}
    >
      <AppbarComponent />
      <Paper elevation={3} sx={{ p: { xs: 2, md: 3 } }}>
        {/* Header with Job No Search */}
        <Box sx={{ mb: 2.5, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 2 }}>
          <Box>
            <Typography variant="h5" gutterBottom fontWeight="bold">
              FORM 13 - Export Gate Pass
            </Typography>
            <Typography variant="body1" color="text.secondary">
              Submit Form 13 for export container gate-in authorization at Indian ports
            </Typography>
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <TextField
              size="small"
              placeholder="Enter Job No (e.g. AMD/EXP...)"
              value={jobNoSearch}
              onChange={(e) => setJobNoSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleJobSearch();
                }
              }}
              sx={{ minWidth: 260, bgcolor: "#fff" }}
            />
            <Button
              variant="contained"
              color="primary"
              onClick={() => handleJobSearch()}
              disabled={loadingJob}
              startIcon={loadingJob ? <CircularProgress size={16} color="inherit" /> : <SearchIcon />}
            >
              {loadingJob ? "Searching..." : "Search Job"}
            </Button>
          </Box>
        </Box>

        <Divider sx={{ mb: 1.5 }} />

        {error && (
          <Alert severity="error" sx={{ mb: 1.5 }} onClose={() => setError("")}>
            <Typography variant="subtitle1" fontWeight="bold">
              {error}
            </Typography>
            {error.includes("Validation") && (
              <Typography variant="body2" sx={{ mt: 1 }}>
                Please check the highlighted fields below for details.
              </Typography>
            )}
          </Alert>
        )}

        {isSaved && !success && (
          <Alert severity="info" sx={{ mb: 1.5 }}>
            Form data is saved to DB. Don't forget to <strong>Submit to ODeX</strong> once finalized.
          </Alert>
        )}

        {success && (
          <Alert severity="success" sx={{ mb: 1.5 }} onClose={() => setSuccess("")}>
            {success}
          </Alert>
        )}

        {missingDocsWarning && (
          <Alert severity="warning" sx={{ mb: 1.5 }} onClose={() => setMissingDocsWarning("")}>
            {missingDocsWarning}
          </Alert>
        )}

        {/* API Validation Errors Summary */}
        {Object.keys(validationErrors).length > 0 && (
          <Alert severity="warning" sx={{ mb: 1.5 }}>
            <Typography variant="subtitle1" fontWeight="bold">
              API Validation Errors ({Object.keys(validationErrors).length} found)
            </Typography>
            <Box component="ul" sx={{ mt: 1, mb: 0, pl: 2 }}>
              {Object.entries(validationErrors).map(([field, message]) => (
                <li key={field}>
                  <Typography variant="body2">
                    {field !== 'generic' ? (
                      <>
                        <strong>{fieldToLabel(field)}:</strong> {message}
                      </>
                    ) : (
                      message
                    )}
                  </Typography>
                </li>
              ))}
            </Box>
          </Alert>
        )}



        {/* Master Data Loading Status */}
        {!masterDataLoaded && (
          <Box sx={{ display: "flex", alignItems: "center", mb: 1.5 }}>
            <CircularProgress size={20} sx={{ mr: 2 }} />
            <Typography>
              Loading master data (Vessels, PODs, Terminals)...
            </Typography>
          </Box>
        )}

        {/* Continuous Scroll Form */}
        <Box>
          {/* Section 1: Header Information */}
          <Form13HeaderSection
            formData={formData}
            vessels={vessels}
            pods={pods}
            shippingLines={shippingLines}
            hauliers={hauliers}
            cfsCodes={cfsCodes}
            masterDataLoaded={masterDataLoaded}
            loading={loading}
            onFormDataChange={handleFormDataChange}
            onReloadMasterData={loadMasterData}
            validationErrors={validationErrors}
          />

          {/* Container Information */}
          <Form13ContainerSection
            formData={formData}
            hauliers={hauliers}
            onFormDataChange={handleFormDataChange}
            onAddContainer={handleAddContainer}
            onRemoveContainer={handleRemoveContainer}
            validationErrors={validationErrors}
            submitted={loading || Object.keys(validationErrors).length > 0}
          />

          {/* Attachments */}
          <Form13AttachmentSection
            formData={formData}
            onFormDataChange={handleFormDataChange}
            requiredAttachments={getRequiredAttachments()}
            validationErrors={validationErrors}
            eximDocuments={eximDocuments}
            eximUrlCache={eximUrlCacheRef.current}
          />

          {/* Bottom Action Bar */}
          <Box sx={{
            mt: 3,
            py: 2,
            borderTop: "1px solid #e0e0e0",
            display: "flex",
            justifyContent: "center",
            gap: 2,
            flexWrap: "wrap"
          }}>
            <Button
              variant="outlined"
              size="large"
              onClick={() => navigate("/track-f13")}
              disabled={loading}
              sx={{ minWidth: 150 }}
            >
              Cancel
            </Button>

            <Button
              variant="contained"
              color="primary"
              size="large"
              onClick={async () => {
                try {
                  setLoading(true);
                  setError("");
                  // Prepare data with merged containers for backend storage consistency
                  const savedFormData = {
                    ...formData,
                    containers: mergeContainers(formData.containers),
                    status: "SAVED"
                  };

                  let response;
                  if (requestId) {
                    response = await form13API.updateRequest(requestId, savedFormData);
                  } else {
                    // For first save, we might want a simple endpoint or just /submit with a flag
                    // Using current submit logic but marking as saved
                    response = await form13API.submitForm13({ ...savedFormData, skipOdex: true });
                  }

                  if (response.data?._id || response.data?.internalRef) {
                    const newId = response.data?._id || response.data?.internalRef;
                    setRequestId(newId);
                    setIsEditMode(true); // Switch to edit mode so subsequent submits update this record
                    setIsSaved(true);
                    setSuccess("Form saved successfully to database.");
                  }
                } catch (err) {
                  setError("Failed to save draft: " + (err.response?.data?.error || err.message));
                } finally {
                  setLoading(false);
                }
              }}
              disabled={loading || !masterDataLoaded}
              startIcon={<SaveIcon />}
              sx={{ minWidth: 150, bgcolor: "#0d6efd" }}
            >
              {loading ? "Saving..." : "Save"}
            </Button>

            <Button
              variant="contained"
              size="large"
              onClick={handleSubmit}
              disabled={loading || !masterDataLoaded}
              startIcon={loading ? <CircularProgress size={20} color="inherit" /> : <SendIcon />}
              sx={{
                minWidth: 180,
                bgcolor: (loading || !masterDataLoaded) ? "rgba(0,0,0,0.12)" : "#1976d2",
                '&:hover': { bgcolor: "#1565c0" }
              }}
            >
              {loading ? (isEditMode ? "Updating..." : "Submitting...") : (isEditMode ? "Submit to ODeX" : "Submit to ODeX")}
            </Button>
          </Box>
        </Box>

        {/* Removed Fab as requested */}

        {/* Copy From Previous Dialog */}
        <Dialog
          open={showCopyPopup}
          onClose={() => setShowCopyPopup(false)}
          aria-labelledby="copy-dialog-title"
          aria-describedby="copy-dialog-description"
        >
          <DialogTitle id="copy-dialog-title">
            {"Copy from Previous Entry?"}
          </DialogTitle>
          <DialogContent>
            <DialogContentText id="copy-dialog-description">
              A previous Form 13 entry was found for Shipping Line: <strong>{formData.bnfCode}</strong> and Booking No: <strong>{formData.bookNo}</strong>.
              Would you like to copy all details from that entry?
            </DialogContentText>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => { setShowCopyPopup(false); setPreviousEntry(null); }} color="inherit">
              No, Thank you
            </Button>
            <Button onClick={handleCopyFromPrevious} variant="contained" color="primary" autoFocus>
              Yes, Copy Data
            </Button>
          </DialogActions>
        </Dialog>
      </Paper>
    </Container>
  );
};


export default Form13;
