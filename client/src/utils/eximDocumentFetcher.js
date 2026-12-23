// client/src/utils/eximDocumentFetcher.js
import { jsPDF } from "jspdf";

const MAX_ODEX_PDF_BYTES = 5 * 1024 * 1024; // 5 MB (ODeX spec: 5,242,880 bytes)

const getStatusDetailsList = (job) => {
  if (!job || !Array.isArray(job.operations)) return [];
  const list = [];
  job.operations.forEach((op) => {
    if (Array.isArray(op?.statusDetails)) {
      op.statusDetails.forEach((sd) => {
        if (sd && typeof sd === "object") list.push(sd);
      });
    }
  });
  return list;
};

const extractUrls = (val) => {
  if (!val) return [];
  const rawList = Array.isArray(val) ? val : [val];
  const urls = [];
  rawList.forEach((item) => {
    const u = typeof item === "string" ? item : item?.url || item?.fileUrl || "";
    if (typeof u === "string" && /^https?:\/\//i.test(u.trim())) {
      urls.push(u.trim());
    }
  });
  return urls;
};

const dedupeCandidates = (candidates) => {
  const seen = new Set();
  const pdfFirst = [];
  const others = [];
  candidates.forEach((c) => {
    if (!c?.url || seen.has(c.url)) return;
    seen.add(c.url);
    const cleanUrlNoQuery = c.url.split("?")[0].toLowerCase();
    if (cleanUrlNoQuery.endsWith(".pdf")) {
      pdfFirst.push(c);
    } else {
      others.push(c);
    }
  });
  return [...pdfFirst, ...others];
};

export const cleanPdfFileName = (rawName, fallback = "document.pdf") => {
  if (!rawName) return fallback;
  let name = String(rawName).trim();
  try {
    name = decodeURIComponent(name);
  } catch {
    // ignore malformed URI sequences
  }
  name = name.split("/").pop().split("?")[0];
  name = name.replace(/^\d{10,14}[-_]/, "").replace(/[-_]\d{10,14}/, "");
  name = name.replace(/\.(png|jpe?g|webp|gif|bmp)$/i, ".pdf");
  name = name.replace(/[^A-Za-z0-9._-]/g, "_").replace(/_+/g, "_");
  if (!name || name === ".pdf") return fallback;
  return name.toLowerCase().endsWith(".pdf") ? name : `${name}.pdf`;
};

const makeCandidate = (url, preferredName, fallbackName) => ({
  url,
  name: cleanPdfFileName(preferredName || url, fallbackName),
});

const gatherStatusFieldCandidates = (job, fieldNames, fallbackName) => {
  const results = [];
  const statusList = getStatusDetailsList(job);
  fieldNames.forEach((field) => {
    extractUrls(job?.[field]).forEach((u) => results.push(makeCandidate(u, u, fallbackName)));
    statusList.forEach((sd) => {
      extractUrls(sd?.[field]).forEach((u) => results.push(makeCandidate(u, u, fallbackName)));
    });
  });
  return results;
};

const gatherCustomAndEsanchitMatches = (job, keywordRegex, fallbackName, docTypes = []) => {
  const results = [];
  const typeSet = new Set(docTypes.map((t) => String(t).toUpperCase()));

  if (Array.isArray(job?.eSanchitDocuments)) {
    job.eSanchitDocuments.forEach((doc) => {
      if (!doc?.fileUrl || !/^https?:\/\//i.test(String(doc.fileUrl).trim())) return;
      const docType = String(doc.documentType || "").toUpperCase().trim();
      const docLabel = `${doc.icegateFilename || ""} ${doc.icegateFileName || ""} ${doc.documentName || ""} ${docType}`;
      if ((typeSet.size > 0 && typeSet.has(docType)) || (keywordRegex && keywordRegex.test(docLabel))) {
        results.push(
          makeCandidate(
            doc.fileUrl.trim(),
            doc.icegateFilename || doc.icegateFileName || doc.documentName || doc.fileUrl,
            fallbackName
          )
        );
      }
    });
  }

  getStatusDetailsList(job).forEach((sd) => {
    if (Array.isArray(sd.otherDocsCustom)) {
      sd.otherDocsCustom.forEach((item) => {
        if (!item?.url || !/^https?:\/\//i.test(String(item.url).trim())) return;
        const label = `${item.name || ""} ${item.url}`;
        if (keywordRegex && keywordRegex.test(label)) {
          results.push(makeCandidate(item.url.trim(), item.name || item.url, fallbackName));
        }
      });
    }
    extractUrls(sd.otherDocUpload).forEach((u) => {
      if (keywordRegex && keywordRegex.test(u)) {
        results.push(makeCandidate(u, u, fallbackName));
      }
    });
  });

  return results;
};

/**
 * Discover all uploaded Exim Export document URLs mapped to Form 13 ODeX attachment codes.
 */
export const collectEximDocumentsForForm13 = (job) => {
  if (!job) return {};

  const bookingCandidates = dedupeCandidates([
    ...gatherStatusFieldCandidates(job, ["booking_copy", "bookingUpload"], "booking_copy.pdf"),
    ...gatherCustomAndEsanchitMatches(job, /booking|\bbkg\b/i, "booking_copy.pdf"),
  ]);

  const deliveryOrderCandidates = dedupeCandidates([
    ...gatherCustomAndEsanchitMatches(job, /delivery\s*order|\bdo_?copy|\bdo\.pdf/i, "delivery_order.pdf"),
    ...bookingCandidates.map((c) => ({
      url: c.url,
      name: c.name.replace(/^booking_copy/i, "delivery_order"),
    })),
  ]);

  const invoiceCandidates = dedupeCandidates([
    ...gatherCustomAndEsanchitMatches(job, /invoice|\binv\b/i, "invoice.pdf", ["380000", "331000"]),
    ...gatherStatusFieldCandidates(job, ["invoiceUpload"], "invoice.pdf"),
    ...extractUrls(job.documents?.invoice).map((u) => makeCandidate(u, u, "invoice.pdf")),
  ]);

  const packingListCandidates = dedupeCandidates([
    ...gatherCustomAndEsanchitMatches(job, /pack|packing\s*list/i, "packing_list.pdf", ["271000"]),
    ...gatherStatusFieldCandidates(job, ["packingListUpload"], "packing_list.pdf"),
    ...extractUrls(job.documents?.packing_list).map((u) => makeCandidate(u, u, "packing_list.pdf")),
    // 331000 in ICEGATE eSanchit is "Commercial invoice which includes a packing list"
    ...gatherCustomAndEsanchitMatches(job, null, "packing_list.pdf", ["331000"]),
  ]);

  const vgmCandidates = dedupeCandidates([
    ...gatherStatusFieldCandidates(job, ["manualVgmUpload", "odexVgmUpload"], "vgm_annexure1.pdf"),
    ...gatherCustomAndEsanchitMatches(job, /\bvgm\b|annexure/i, "vgm_annexure1.pdf"),
  ]);

  const sbCandidates = dedupeCandidates([
    ...gatherStatusFieldCandidates(job, ["leoUpload", "odexEsbUpload", "assessmentCopy"], "shipping_bill.pdf"),
    ...extractUrls(job.documents?.leo_copy).map((u) => makeCandidate(u, u, "shipping_bill.pdf")),
    ...gatherCustomAndEsanchitMatches(job, /shipping.?bill|\bleo\b|\bsb\b/i, "shipping_bill.pdf", ["830RV1"]),
  ]);

  const clpCandidates = dedupeCandidates([
    ...gatherStatusFieldCandidates(job, ["clpUpload", "stuffingSheetUpload"], "container_load_plan.pdf"),
    ...gatherCustomAndEsanchitMatches(job, /clp|load\s*plan/i, "container_load_plan.pdf"),
  ]);

  const siCandidates = dedupeCandidates([
    ...gatherStatusFieldCandidates(job, ["shippingInstructionsUpload"], "shipping_instruction.pdf"),
    ...gatherCustomAndEsanchitMatches(job, /shipping\s*inst|\bsi_?copy/i, "shipping_instruction.pdf"),
  ]);

  return {
    BOOKING_COPY: bookingCandidates,
    DLVRY_ORDER: deliveryOrderCandidates,
    BOOK_CNFRM_CPY: bookingCandidates,
    BOOKING_CONF_COPY: bookingCandidates,
    INVOICE: invoiceCandidates,
    PACK_LIST: packingListCandidates,
    VGM_ANXR1: vgmCandidates,
    SHIP_BILL: sbCandidates,
    CNTNR_LOAD_PLAN: clpCandidates,
    SI_COPY: siCandidates,
    SHIPPING_INSTRUCTION: siCandidates,
    CHK_LIST: dedupeCandidates(gatherCustomAndEsanchitMatches(job, /check\s*list|chk_?list/i, "checklist.pdf")),
    CUSTOMS_EXAM_REPORT: dedupeCandidates(
      gatherCustomAndEsanchitMatches(job, /exam|examination/i, "customs_exam_report.pdf", ["858EX2"])
    ),
    DG_DCLRTION: dedupeCandidates(gatherCustomAndEsanchitMatches(job, /\bdg\b|dangerous/i, "dg_declaration.pdf")),
    HAZ_DG_DECLARATION: dedupeCandidates(gatherCustomAndEsanchitMatches(job, /\bhaz\b|\bdg\b|dangerous/i, "haz_dg_declaration.pdf")),
    MSDS: dedupeCandidates(gatherCustomAndEsanchitMatches(job, /msds/i, "msds.pdf")),
    MSDS_SHEET: dedupeCandidates(gatherCustomAndEsanchitMatches(job, /msds/i, "msds_sheet.pdf")),
    LASHING_CERTIFICATE: dedupeCandidates(gatherCustomAndEsanchitMatches(job, /lashing/i, "lashing_certificate.pdf")),
    SURVY_RPRT: dedupeCandidates(gatherCustomAndEsanchitMatches(job, /survey/i, "survey_report.pdf")),
    ODC_SURVEYOR_REPORT_PHOTOS: dedupeCandidates(gatherCustomAndEsanchitMatches(job, /odc|survey/i, "odc_surveyor_report.pdf")),
    CLN_CRTFCT: dedupeCandidates(gatherCustomAndEsanchitMatches(job, /clean/i, "cleaning_certificate.pdf")),
    CLN_CRTFTCT: dedupeCandidates(gatherCustomAndEsanchitMatches(job, /clean/i, "cleaning_certificate.pdf")),
    FIRE_OFC_CRTFCT: dedupeCandidates(gatherCustomAndEsanchitMatches(job, /fire/i, "fire_office_certificate.pdf")),
    MMD_APPRVL: dedupeCandidates(gatherCustomAndEsanchitMatches(job, /\bmmd\b/i, "mmd_approval.pdf")),
    PRE_EGM: dedupeCandidates(gatherCustomAndEsanchitMatches(job, /pre.?egm/i, "pre_egm.pdf")),
  };
};

/**
 * Discover all uploaded Exim Export document URLs mapped to e-SB (ODeX iEGM) attachment codes.
 */
export const collectEximDocumentsForESB = (job) => {
  if (!job) return {};

  const locCandidates = dedupeCandidates([
    ...gatherStatusFieldCandidates(job, ["leoUpload", "assessmentCopy", "odexEsbUpload"], "LEO_Shipping_Bill.pdf"),
    ...extractUrls(job.documents?.leo_copy).map((u) => makeCandidate(u, u, "LEO_Shipping_Bill.pdf")),
    ...gatherCustomAndEsanchitMatches(job, /\bleo\b|shipping.?bill/i, "LEO_Shipping_Bill.pdf", ["830RV1"]),
  ]);

  const bkgCandidates = dedupeCandidates([
    ...gatherStatusFieldCandidates(job, ["booking_copy", "bookingUpload"], "Booking_Copy.pdf"),
    ...gatherCustomAndEsanchitMatches(job, /booking|\bbkg\b/i, "Booking_Copy.pdf"),
  ]);

  const gpCandidates = dedupeCandidates([
    ...gatherStatusFieldCandidates(job, ["eGatePassUpload"], "Gate_Pass.pdf"),
    ...gatherCustomAndEsanchitMatches(job, /gate\s*pass|\bgp\b/i, "Gate_Pass.pdf"),
  ]);

  const clpCandidates = dedupeCandidates([
    ...gatherStatusFieldCandidates(job, ["clpUpload", "stuffingSheetUpload"], "Container_Load_Plan.pdf"),
    ...gatherCustomAndEsanchitMatches(job, /clp|load\s*plan/i, "Container_Load_Plan.pdf"),
  ]);

  const tsrCandidates = dedupeCandidates([
    ...gatherStatusFieldCandidates(job, ["stuffingSheetUpload", "completionCopyUpload"], "Tally_Stuffing_Report.pdf"),
    ...gatherCustomAndEsanchitMatches(job, /\btsr\b|tally|stuffing/i, "Tally_Stuffing_Report.pdf"),
  ]);

  const eirCandidates = dedupeCandidates(
    gatherCustomAndEsanchitMatches(job, /\beir\b|interchange|equipment/i, "EIR.pdf")
  );

  const sbChecklistCandidates = dedupeCandidates(
    gatherCustomAndEsanchitMatches(job, /check\s*list|\.sb|checklist/i, "SB_Checklist.pdf")
  );

  const invCandidates = dedupeCandidates([
    ...gatherCustomAndEsanchitMatches(job, /invoice|\binv\b/i, "Invoice.pdf", ["380000", "331000"]),
    ...gatherStatusFieldCandidates(job, ["invoiceUpload"], "Invoice.pdf"),
    ...extractUrls(job.documents?.invoice).map((u) => makeCandidate(u, u, "Invoice.pdf")),
  ]);

  const plCandidates = dedupeCandidates([
    ...gatherCustomAndEsanchitMatches(job, /pack|packing\s*list/i, "Packing_List.pdf", ["271000", "331000"]),
    ...gatherStatusFieldCandidates(job, ["packingListUpload"], "Packing_List.pdf"),
    ...extractUrls(job.documents?.packing_list).map((u) => makeCandidate(u, u, "Packing_List.pdf")),
  ]);

  const vgmCandidates = dedupeCandidates([
    ...gatherStatusFieldCandidates(job, ["manualVgmUpload", "odexVgmUpload"], "VGM.pdf"),
    ...gatherCustomAndEsanchitMatches(job, /\bvgm\b|annexure/i, "VGM.pdf"),
  ]);

  const siCandidates = dedupeCandidates([
    ...gatherStatusFieldCandidates(job, ["shippingInstructionsUpload"], "Shipping_Instruction.pdf"),
    ...gatherCustomAndEsanchitMatches(job, /shipping\s*inst|\bsi\b/i, "Shipping_Instruction.pdf"),
  ]);

  const otherCandidates = dedupeCandidates([
    ...gatherStatusFieldCandidates(job, ["otherDocUpload", "forwardingNoteDocUpload", "handoverImageUpload"], "Other_Document.pdf"),
  ]);

  return {
    LOC: locCandidates,
    BKG: bkgCandidates,
    GP: gpCandidates,
    CLP: clpCandidates,
    TSR: tsrCandidates,
    EIR: eirCandidates,
    SB: sbChecklistCandidates,
    INV: invCandidates,
    INVOICE: invCandidates,
    PL: plCandidates,
    PACK_LIST: plCandidates,
    VGM: vgmCandidates,
    VGM_ANXR1: vgmCandidates,
    SI: siCandidates,
    SI_COPY: siCandidates,
    O: otherCandidates,
  };
};

const convertImageBase64ToPdfBase64 = (imageBase64, contentType) =>
  new Promise((resolve) => {
    const mime = contentType || "image/jpeg";
    const img = new Image();
    img.onload = () => {
      try {
        const format = mime.includes("png") ? "PNG" : mime.includes("webp") ? "WEBP" : "JPEG";
        const isLandscape = img.width > img.height;
        const pdf = new jsPDF({
          orientation: isLandscape ? "landscape" : "portrait",
          unit: "mm",
          format: "a4",
        });
        const pageW = pdf.internal.pageSize.getWidth();
        const pageH = pdf.internal.pageSize.getHeight();
        const margin = 8;
        const maxW = pageW - margin * 2;
        const maxH = pageH - margin * 2;
        const ratio = Math.min(maxW / img.width, maxH / img.height);
        const renderW = img.width * ratio;
        const renderH = img.height * ratio;
        const x = (pageW - renderW) / 2;
        const y = (pageH - renderH) / 2;
        pdf.addImage(`data:${mime};base64,${imageBase64}`, format, x, y, renderW, renderH);
        const dataUri = pdf.output("datauristring");
        const pdfBase64 = dataUri.split(",")[1] || "";
        resolve(pdfBase64);
      } catch {
        resolve("");
      }
    };
    img.onerror = () => resolve("");
    img.src = `data:${mime};base64,${imageBase64}`;
  });

const ensurePdfBase64Payload = async (docData) => {
  if (!docData?.base64) return null;
  const rawBase64 = String(docData.base64).replace(/^data:[^;]+;base64,/i, "").trim();
  const contentType = String(docData.contentType || "").toLowerCase();

  let pdfBase64 = "";
  if (docData.isPdf || rawBase64.startsWith("JVBERi")) {
    pdfBase64 = rawBase64;
  } else if (contentType.startsWith("image/")) {
    pdfBase64 = await convertImageBase64ToPdfBase64(rawBase64, contentType);
  }

  if (!pdfBase64 || !pdfBase64.startsWith("JVBERi")) {
    return null;
  }

  const decodedBytes = Math.floor((pdfBase64.length * 3) / 4);
  if (decodedBytes > MAX_ODEX_PDF_BYTES) {
    return null;
  }

  return { base64: pdfBase64, sizeBytes: decodedBytes };
};

/**
 * Fetch and convert to PDF base64 ONLY for the requested mandatory codes.
 * Shares cached downloads per URL across codes in the same job lookup/cache.
 */
export const fetchEximDocsForCodes = async ({
  codes = [],
  urlMap = {},
  fetchDocumentFn,
  urlCache = new Map(),
  descriptions = {},
}) => {
  const uniqueCodes = Array.from(new Set(codes.filter(Boolean)));
  const inFlight = new Map();

  const resolveCandidateUrl = async (url) => {
    if (urlCache.has(url)) return urlCache.get(url);
    if (!inFlight.has(url)) {
      const promise = (async () => {
        try {
          const res = await fetchDocumentFn(url);
          const converted = await ensurePdfBase64Payload(res?.data?.data);
          const value = converted || null;
          urlCache.set(url, value);
          return value;
        } catch {
          urlCache.set(url, null);
          return null;
        }
      })();
      inFlight.set(url, promise);
    }
    return inFlight.get(url);
  };

  const settled = await Promise.all(
    uniqueCodes.map(async (code) => {
      const candidates = urlMap[code] || [];
      for (const candidate of candidates) {
        const cached = await resolveCandidateUrl(candidate.url);
        if (cached?.base64) {
          return {
            code,
            title: code,
            attTitle: code,
            name: candidate.name,
            attNm: candidate.name,
            attDesc: descriptions[code] || `${code} Document`,
            attData: cached.base64,
            sizeBytes: cached.sizeBytes,
            fileUrl: candidate.url,
            attReqId: "",
            isAutoFetched: true,
          };
        }
      }
      return null;
    })
  );

  return settled.filter(Boolean);
};

const KNOWN_EXIM_DOC_FIELDS = [
  { field: "booking_copy", label: "Booking Copy" },
  { field: "bookingUpload", label: "Booking Copy" },
  { field: "invoiceUpload", label: "Invoice" },
  { field: "packingListUpload", label: "Packing List" },
  { field: "manualVgmUpload", label: "VGM (Manual)" },
  { field: "odexVgmUpload", label: "VGM (ODeX)" },
  { field: "leoUpload", label: "LEO / Shipping Bill" },
  { field: "odexEsbUpload", label: "e-SB Copy" },
  { field: "assessmentCopy", label: "Assessment Copy" },
  { field: "clpUpload", label: "Container Load Plan (CLP)" },
  { field: "stuffingSheetUpload", label: "Stuffing Sheet" },
  { field: "shippingInstructionsUpload", label: "Shipping Instructions (SI)" },
  { field: "eGatePassUpload", label: "e-Gate Pass" },
  { field: "completionCopyUpload", label: "Completion Copy" },
  { field: "forwardingNoteDocUpload", label: "Forwarding Note" },
  { field: "handoverImageUpload", label: "Handover Document" },
  { field: "otherDocUpload", label: "Other Document" },
];

const JOB_DOCUMENT_KEYS = [
  { key: "invoice", label: "Invoice" },
  { key: "packing_list", label: "Packing List" },
  { key: "leo_copy", label: "LEO Copy" },
];

const guessIsPdfUrl = (url = "") => {
  const clean = String(url).split("?")[0].toLowerCase();
  return clean.endsWith(".pdf");
};

/**
 * List ALL unique uploaded HTTP/HTTPS documents available on an Exim Export job
 * so users can manually pick any document for any VGM / e-SB / Form 13 slot.
 */
export const listAllEximDocuments = (job) => {
  if (!job || typeof job !== "object") return [];

  const seen = new Set();
  const docs = [];

  const pushDoc = ({ url, name, rawName, source, label, docType = "" }) => {
    const cleanUrl = typeof url === "string" ? url.trim() : "";
    if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl) || seen.has(cleanUrl)) return;
    seen.add(cleanUrl);

    const fileName = cleanPdfFileName(rawName || name || cleanUrl, "document.pdf");
    docs.push({
      id: `${source}_${docs.length}`,
      url: cleanUrl,
      name: fileName,
      displayName: label || rawName || fileName,
      rawName: rawName || fileName,
      source,
      docType: docType ? String(docType).toUpperCase().trim() : "",
      isPdf: guessIsPdfUrl(cleanUrl),
    });
  };

  // 1. eSanchit Documents
  if (Array.isArray(job.eSanchitDocuments)) {
    job.eSanchitDocuments.forEach((doc) => {
      if (!doc?.fileUrl) return;
      const rawName = doc.icegateFilename || doc.icegateFileName || doc.documentName || "";
      const docType = doc.documentType || "";
      pushDoc({
        url: doc.fileUrl,
        rawName,
        label: doc.documentName || rawName || docType || "eSanchit Document",
        source: "eSanchit",
        docType,
      });
    });
  }

  // 2. Top-level & Operation Status Detail known fields
  const statusList = getStatusDetailsList(job);
  KNOWN_EXIM_DOC_FIELDS.forEach(({ field, label }) => {
    extractUrls(job[field]).forEach((u) => {
      pushDoc({ url: u, rawName: u, label, source: "Job" });
    });
    statusList.forEach((sd) => {
      extractUrls(sd[field]).forEach((u) => {
        pushDoc({ url: u, rawName: u, label, source: "Operation" });
      });
    });
  });

  // 3. Status Detail custom documents
  statusList.forEach((sd) => {
    if (Array.isArray(sd.otherDocsCustom)) {
      sd.otherDocsCustom.forEach((item) => {
        if (!item?.url) return;
        pushDoc({
          url: item.url,
          rawName: item.name || item.url,
          label: item.name || "Custom Document",
          source: "Custom",
        });
      });
    }
  });

  // 4. job.documents map (invoice, packing_list, leo_copy, plus any other URL fields)
  if (job.documents && typeof job.documents === "object") {
    const knownKeys = new Set(JOB_DOCUMENT_KEYS.map((k) => k.key));
    JOB_DOCUMENT_KEYS.forEach(({ key, label }) => {
      extractUrls(job.documents[key]).forEach((u) => {
        pushDoc({ url: u, rawName: u, label, source: "Job Doc" });
      });
    });
    Object.entries(job.documents).forEach(([key, val]) => {
      if (knownKeys.has(key)) return;
      extractUrls(val).forEach((u) => {
        pushDoc({
          url: u,
          rawName: u,
          label: key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
          source: "Job Doc",
        });
      });
    });
  }

  return docs;
};

/**
 * Fetch a single Exim Export document URL via backend proxy, convert image -> PDF if needed,
 * validate ODeX 5 MB limit, and return { base64, sizeBytes }.
 */
export const fetchSingleEximDocumentPdf = async (url, fetchDocumentFn, urlCache = null) => {
  if (!url) {
    throw new Error("Invalid document URL");
  }
  if (urlCache && urlCache.has(url)) {
    const cached = urlCache.get(url);
    if (cached?.base64) return cached;
  }

  const res = await fetchDocumentFn(url);
  const docData = res?.data?.data || res?.data;
  const converted = await ensurePdfBase64Payload(docData);
  if (!converted?.base64) {
    throw new Error("Document could not be converted to a valid PDF under 5 MB.");
  }

  if (urlCache) {
    urlCache.set(url, converted);
  }
  return converted;
};
