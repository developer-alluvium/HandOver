// client/src/components/ESB/ESB.jsx
import React, { useState, useEffect, useRef } from "react";
import { useNavigate, useLocation, useParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { esbAPI } from "../../services/esbAPI";
import ESBHeaderSection from "./ESBHeaderSection";
import ESBContainerSection from "./ESBContainerSection";
import ESBAttachmentSection from "./ESBAttachmentSection";
import AppbarComponent from "../AppbarComponent";
import useFormWorkTracker from "../../hooks/useFormWorkTracker";
import {
  validateESBHeader,
  validateESBContainer,
  SHIPPING_LINE_LOV,
  ESB_ATTACHMENT_CONFIG,
  parseValidToDate,
} from "../../utils/esbValidations";
import {
  collectEximDocumentsForESB,
  fetchEximDocsForCodes,
  listAllEximDocuments,
} from "../../utils/eximDocumentFetcher";
import "../../styles/ESB.scss";
import axios from "axios";
import { masterAPI } from "../../services/api";

const ESB = () => {
  const { userData } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { "*": urlJobNo } = useParams();

  const [loading, setLoading] = useState(false);
  const [loadingJob, setLoadingJob] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [missingDocsWarning, setMissingDocsWarning] = useState("");
  const [isSaved, setIsSaved] = useState(false);
  const [headerErrors, setHeaderErrors] = useState({});
  const [containerErrors, setContainerErrors] = useState({});
  const [attachmentErrors, setAttachmentErrors] = useState({});
  const [declarationChecked, setDeclarationChecked] = useState(true);
  const [docConfigs, setDocConfigs] = useState(ESB_ATTACHMENT_CONFIG);

  // Master Data
  const [vessels, setVessels] = useState([]);
  const [shippingLines, setShippingLines] = useState([]);

  // Job Search State
  const [jobNoSearch, setJobNoSearch] = useState("");
  const [eximJobVersion, setEximJobVersion] = useState(0);
  const [eximDocuments, setEximDocuments] = useState([]);
  const eximDocUrlsRef = useRef({});
  const eximUrlCacheRef = useRef(new Map());

  const initialFormData = {
    pyrCode: userData?.pyrCode || "ODeX/MH/SHP/2503/00019",
    locCode: location.state?.presetLocId || "INNSA1",
    bnfCode: "",
    bookNo: "",
    blNo: "",
    isHBLInvolved: "N",
    icdLocCode: location.state?.presetLocId || "INNSA1",
    portOfSBFiled: location.state?.presetLocId || "INNSA1",
    gatewayLocCode: "4",
    vesselNm: "",
    viaNo: "",
    cntStatus: "FCL",
    natureOfCargo: "C",
    pod: "",
    cargoTp: "GEN",
    bookLine: "",
    declarationFlg: true,

    containers: [
      {
        cntNo: "",
        shipBillNo: "",
        shipBillDt: "",
        leoDt: "",
        pcinNo: "SEZ",
        pol: location.state?.presetLocId || "INNSA1",
        pod: "",
        grossWt: "",
        cargoWt: "",
        noOfPkg: "",
        typOfPackages: "BDL",
        cargoTp: "GEN",
        shipBillTp: "DFS",
        exporterNm: "",
        iec: "",
        consigneeNm: "",
        markNum: "",
        cargoDesc: "",
        hsnCode: "",
        socFlag: "N",
        cntnrAgentCode: "",
      },
    ],

    attachments: [],
  };

  const [formData, setFormData] = useState(initialFormData);
  const { markSubmitted } = useFormWorkTracker({
    module: "ODEX_ESB",
    referenceNo: formData.bookNo || formData.blNo || urlJobNo || jobNoSearch || "",
  });

  // Prefill formData when navigating from TrackESB for edit or amendment
  useEffect(() => {
    if (location.state?.editData) {
      const edit = location.state.editData;
      setFormData({
        _id: edit._id,
        odexRefNo: edit.odexRefNo || "",
        pyrCode: edit.pyrCode || userData?.pyrCode || "ODeX/MH/SHP/2503/00019",
        locCode: edit.locCode || "INNSA1",
        bnfCode: edit.bnfCode || "",
        bookNo: edit.bookNo || "",
        blNo: edit.blNo || "",
        isHBLInvolved: edit.isHBLInvolved || "N",
        icdLocCode: edit.icdLocCode || edit.locCode || "INNSA1",
        portOfSBFiled: edit.portOfSBFiled || edit.locCode || "INNSA1",
        gatewayLocCode: /^\d+$/.test(String(edit.gatewayLocCode || ""))
          ? String(edit.gatewayLocCode)
          : "4",
        vesselNm: edit.vesselNm || "",
        viaNo: edit.viaNo || "",
        cntStatus: edit.cntStatus || "FCL",
        natureOfCargo: edit.natureOfCargo || "C",
        pod: edit.pod || "",
        cargoTp: edit.cargoTp || "GEN",
        bookLine: edit.bookLine || edit.bnfCode || "",
        declarationFlg: edit.declarationFlg ?? true,
        containers: edit.egmRequestcntnrVoList || edit.containers || [],
        attachments: edit.egmReqAttVoList || edit.attachments || [],
      });
    }
  }, [location.state?.editData, userData]);

  // Fetch vessel & shipping lines master data (Same master data as Form 13)
  useEffect(() => {
    const fetchMasters = async () => {
      // 1. Fetch Shipping Lines Master Data
      try {
        const slResponse = await masterAPI.getShippingLines();
        const data = slResponse.data || [];
        setShippingLines(data);
      } catch (slErr) {
        console.warn("Failed to load shipping lines master data:", slErr);
      }

      // 2. Fetch Vessel Master
      try {
        const now = new Date();
        const pad = (n) => String(n).padStart(2, "0");
        const todayFromTs = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} 00:00:00`;

        const vRes = await esbAPI.getVesselMaster({
          pyrCode: formData.pyrCode || userData?.pyrCode || "ODeX/MH/SHP/2503/00019",
          fromTs: todayFromTs,
        });

        const list = vRes.data?.data || vRes.data;
        const rawList = Array.isArray(list) ? list : (Array.isArray(vRes.data) ? vRes.data : []);

        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);

        const validVessels = rawList.filter((v) => {
          if (!v.chaValidTo) return true;
          const vToDate = parseValidToDate(v.chaValidTo);
          if (!vToDate) return true;
          return vToDate >= todayStart;
        });

        if (validVessels.length > 0) {
          setVessels(validVessels);
        } else if (rawList.length > 0) {
          setVessels(rawList);
        } else {
          setVessels([
            { bnfCode: "ARKU", locId: "INMUN1", vesselNm: "DUMMY VSL MUNDRA", viaNo: "001" },
            { bnfCode: "MSCU", locId: "INMUN1", vesselNm: "DUMMY VSL MUNDRA", viaNo: "001" },
            { bnfCode: "MSCU", locId: "INNSA1", vesselNm: "DUMMY VSL NHAVA SHEVA", viaNo: "001" },
            { bnfCode: "MSCU", locId: "INNSA1", vesselNm: "HYUNDAI OAKLAND", viaNo: "F777" },
            { bnfCode: "HLCU", locId: "INNSA1", vesselNm: "APIVESSEL555", viaNo: "VIA555" },
            { bnfCode: "OOLU", locId: "INMUN1", vesselNm: "DUMMY VSL MUNDRA", viaNo: "001" },
            { bnfCode: "CMDU", locId: "INMUN1", vesselNm: "DUMMY VSL MUNDRA", viaNo: "001" },
          ]);
        }
      } catch (err) {
        console.warn("Vessel Master load info:", err.message);
      }
    };
    fetchMasters();
  }, [formData.pyrCode, userData?.pyrCode]);

  // Search job details by jobNo
  const handleJobSearch = async (forcedJobNo) => {
    const searchVal = typeof forcedJobNo === "string" ? forcedJobNo : jobNoSearch;
    if (!searchVal || !searchVal.trim()) {
      setError("Please enter a Job No to search");
      return;
    }

    const cleanSearchVal = searchVal.trim();
    setLoadingJob(true);
    setError("");
    setSuccess("");

    try {
      const response = await axios.get(
        "https://eximbot.alvision.in/export/api/exports",
        {
          params: {
            status: "All",
            search: cleanSearchVal,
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

        // 1. Port / Location and Custom House resolution helper
        const resolveLocationCode = (inputVal, defaultFallback = "") => {
          if (!inputVal) return defaultFallback;
          const str = String(inputVal).trim();
          const u = str.toUpperCase();

          // Direct 6-character port/ICD code check (e.g. INMUN1, INSAU6, INSND6, INJKA6)
          const matchCode = u.match(/\b(IN[A-Z0-9]{4})\b/);
          if (matchCode) return matchCode[1];

          // Known ICDs / Custom Houses
          if (u.includes("THAR") || (u.includes("SANAND") && u.includes("THAR"))) return "INSAU6";
          if (u.includes("SANAND")) return "INSND6";
          if (u.includes("SACHANA")) return "INJKA6";
          if (u.includes("VIROCHAN")) return "INVCN6";
          if (u.includes("SABARMATI") || u.includes("KHODIYAR")) return "INSBI6";
          if (u.includes("VIRAMGAM")) return "INVGR6";
          if (u.includes("ANKLESHWAR")) return "INAKV6";
          if (u.includes("VARNAMA")) return "INVRM6";
          if (u.includes("BARODA") || u.includes("DASRATH") || u.includes("VADODARA")) return "INBRC6";
          if (u.includes("TUMB") || u.includes("VALSAD")) return "INSAJ6";
          if (u.includes("DAHEJ")) return "INDAH6";
          if (u.includes("MORBI")) return "INWDH6";
          if (u.includes("TUGHLAKABAD") || u.includes("TKD")) return "INTKD6";
          if (u.includes("DADRI")) return "INDER6";
          if (u.includes("PATPARGANJ")) return "INPPG6";
          if (u.includes("MORADABAD")) return "INMBD6";
          if (u.includes("JAIPUR")) return "INJAI6";
          if (u.includes("AHMEDABAD AIR") || u.includes("AMD AIR")) return "INAMD4";

          // Sea Ports
          if (u.includes("INMUN") || u.includes("MUNDRA")) return "INMUN1";
          if (u.includes("INNSA") || u.includes("NHAVA") || u.includes("JNPT")) return "INNSA1";
          if (u.includes("INHZA") || u.includes("HAZIRA")) return "INHZA1";
          if (u.includes("INPAV") || u.includes("PIPAVAV")) return "INPAV1";
          if (u.includes("INMAA") || u.includes("CHENNAI")) return "INMAA1";
          if (u.includes("INTUT") || u.includes("TUTICORIN")) return "INTUT1";
          if (u.includes("INCCU") || u.includes("KOLKATA")) return "INCCU1";
          if (u.includes("INKAT") || u.includes("KATTUPALLI")) return "INKAT1";
          if (u.includes("INVTZ") || u.includes("VISAKHAPATNAM")) return "INVTZ1";
          if (u.includes("INIXY") || u.includes("KANDLA")) return "INIXY1";
          if (u.includes("INCOK") || u.includes("COCHIN")) return "INCOK1";

          return defaultFallback || (str.length >= 5 && str.length <= 6 ? u : "INNSA1");
        };

        const rawLoadingPort = getField(job, "port_of_loading", "portOfLoading") || "";
        const rawCustomHouse = getField(job, "custom_house", "customHouse") || "";

        // Sea / Gateway Port: derived from port_of_loading
        const resolvedGatewayPort = resolveLocationCode(rawLoadingPort, "INMUN1");

        // Custom House / ICD Origin: derived primarily from custom_house (e.g. ICD SANAND -> INSND6)
        const resolvedIcdOrigin = resolveLocationCode(rawCustomHouse, resolvedGatewayPort);

        const resolvedLoc = resolvedGatewayPort;

        // 2. Shipping Line (bnfCode)
        const lineOptions =
          Array.isArray(shippingLines) && shippingLines.length > 0
            ? shippingLines
            : SHIPPING_LINE_LOV;

        const rawLine = getField(job, "shipping_line_airline", "shippingLine", "shipping_line") ||
          (job.operations?.[0]?.bookingDetails?.[0]?.shippingLineName) ||
          (job.operations?.[0]?.statusDetails?.[0]?.shippingLine) || "";
        let matchedBnf = "";
        if (rawLine) {
          let nameAfterHyphen = String(rawLine).trim();
          let codeBeforeHyphen = "";
          if (String(rawLine).includes("-")) {
            const parts = String(rawLine).split("-");
            codeBeforeHyphen = parts[0].trim();
            nameAfterHyphen = parts.slice(1).join("-").trim();
          }

          const sNameUpper = nameAfterHyphen.toUpperCase();
          const sCodeUpper = codeBeforeHyphen.toUpperCase();

          const found = lineOptions.find((opt) => {
            const val = String(opt.value || opt.code || "").toUpperCase().trim();
            const lab = String(opt.label || opt.name || "").toUpperCase().trim();
            if (sCodeUpper && (val === sCodeUpper || lab.startsWith(sCodeUpper))) return true;
            if (sNameUpper && (lab === sNameUpper || lab.includes(sNameUpper) || val === sNameUpper)) return true;
            return false;
          });

          if (found) {
            matchedBnf = found.value || found.code || sCodeUpper;
          } else {
            matchedBnf = sCodeUpper || nameAfterHyphen;
          }
        }

        // 3. Booking No & BL No
        const bNo =
          job.booking_no ||
          job.bookingNo ||
          getField(job, "booking_no", "bookingNo", "shpInstructNo") ||
          job.operations?.[0]?.bookingDetails?.[0]?.bookingNo ||
          job.operations?.[0]?.bookingDetails?.[0]?.booking_no ||
          job.operations?.[0]?.statusDetails?.[0]?.booking_no ||
          "";

        // BL No should always pick Booking No
        const blNo =
          bNo ||
          job.booking_no ||
          job.bookingNo ||
          getField(job, "booking_no", "bookingNo", "shpInstructNo") ||
          job.bl_no ||
          job.blNo ||
          "";

        // 4. Vessel Name & Via No
        const vNm = getField(job, "vessel_name", "vessel", "vesselName") || "";
        const vVia = getField(job, "voyage", "via_no", "viaNo") || "001";

        // 5. FPOD / Destination
        const rawFpod = getField(job, "destination", "port_of_discharge", "pod", "destination_port") || "";
        let fpod = "";
        if (rawFpod) {
          const strFpod = String(rawFpod).trim();
          const matchParen = strFpod.match(/\(([A-Za-z0-9]+)\)/);
          if (matchParen) {
            fpod = matchParen[1].toUpperCase();
          } else if (strFpod.includes(" - ")) {
            fpod = strFpod.split(" - ")[0].trim().toUpperCase();
          } else {
            fpod = strFpod.toUpperCase();
          }
        }

        // 6. Format Date helper
        const formatToDDMMYYYY = (dStr) => {
          if (!dStr) return "";
          const clean = String(dStr).trim();
          if (/^\d{2}-\d{2}-\d{4}$/.test(clean)) return clean;
          const matchIso = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
          if (matchIso) return `${matchIso[3]}-${matchIso[2]}-${matchIso[1]}`;
          const matchDot = clean.match(/^(\d{2})[./](\d{2})[./](\d{4})/);
          if (matchDot) return `${matchDot[1]}-${matchDot[2]}-${matchDot[3]}`;
          return clean;
        };

        const sbDateFormatted = formatToDDMMYYYY(getField(job, "sb_date", "shipping_bill_date", "shipBillDt"));
        const sbNoVal = getField(job, "sb_no", "shipping_bill_no", "shipBillNo");
        const expNmVal = getField(job, "exporter", "exporter_name", "exporterNm");
        const iecVal = getField(job, "ieCode", "iec", "exporter_iec");
        const consigneeVal =
          getField(job, "consignee_name") ||
          (job.consignees?.[0]?.consignee_name) ||
          job.buyerThirdPartyInfo?.buyer?.name ||
          "";
        // 6b. First Product Details (RITC for HSN, Exim Code for SB Type, etc.)
        const firstProduct = (job.invoices?.[0]?.products?.[0]) || (job.products?.[0]) || {};
        const ritcVal = firstProduct.ritc || firstProduct.ritcNo || firstProduct.hsn_code || firstProduct.hsnCode || "";
        const hsnVal = String(ritcVal || getField(job, "hsn_code", "hsnCode") || "").trim();

        // Marks & Nos from job / first product
        const marksVal = getField(job, "marks_nos", "marks_numbers", "marksAndNumbers") ||
          firstProduct.marks_nos ||
          firstProduct.marks ||
          "N/M";

        // Net Weight (KG) from export job or container netWeight
        const exportNetWt = getField(job, "net_weight_kg", "net_weight", "netWeight") || "";

        // Shipping Bill Type resolution from eximCode:
        // - "00" => "DFS" (Duty Free)
        // - "03" or "50" (Advance licence) => "LIC" (Licensed)
        // - Any other code => "DS" (Drawback)
        let resolvedSbType = "DFS";
        const rawEximCode = String(firstProduct.eximCode || getField(job, "exim_scheme", "eximCode", "exim_code") || "").trim();
        if (rawEximCode) {
          const eximClean = rawEximCode.padStart(2, "0");
          if (eximClean === "00" || rawEximCode === "0" || rawEximCode === "00") {
            resolvedSbType = "DFS";
          } else if (rawEximCode === "03" || rawEximCode === "3" || rawEximCode === "50" || rawEximCode.includes("03") || rawEximCode.includes("50")) {
            resolvedSbType = "LIC";
          } else {
            resolvedSbType = "DS";
          }
        }

        // PCIN Number from statusDetails
        const pcinVal = (job.operations?.[0]?.statusDetails?.[0]?.pcinNo) ||
          (job.operations?.[0]?.statusDetails?.[0]?.cinNo) ||
          getField(job, "pcinNo", "pcin", "cinNo") ||
          "SEZ";

        const cargoDescVal = getField(job, "cargo_description", "cargoDesc", "goods_description") || firstProduct.description || "GENERAL CARGO";
        const pkgTypeVal = getField(job, "package_unit", "pkg_type") || firstProduct.qtyUnit || "BOX";
        const totalPkgsVal = getField(job, "total_no_of_pkgs", "no_of_packages", "noOfPkg") || "";

        // 7. Containers mapping
        const rawContainers = Array.isArray(job.containers) && job.containers.length > 0
          ? job.containers
          : (job.operations?.[0]?.containerdetails || job.operations?.[0]?.containerDetails || []);

        let mappedContainers = [];
        if (rawContainers && rawContainers.length > 0) {
          mappedContainers = rawContainers.map((c) => {
            const cNetWt = getField(c, "netWeight", "net_weight", "cargoWt") || exportNetWt || getField(c, "grossWeight", "vgmWtInvoice") || "";
            return {
              cntNo: (getField(c, "containerNo", "cntnrNo", "cntNo") || "").toUpperCase(),
              shipBillNo: sbNoVal || getField(c, "shipBillNo", "shippingBillNo") || "",
              shipBillDt: sbDateFormatted || getField(c, "shipBillDt", "shippingBillDt") || "",
              leoDt: formatToDDMMYYYY(getField(c, "leoDt", "leoDate")),
              pcinNo: pcinVal,
              pol: resolvedIcdOrigin || resolvedLoc,
              pod: fpod,
              grossWt: String(getField(c, "grossWeight", "vgmWtInvoice", "totWt") || ""),
              cargoWt: String(cNetWt),
              noOfPkg: String(totalPkgsVal || getField(c, "pkgsStuffed", "noOfPkg") || ""),
              typOfPackages: pkgTypeVal,
              cargoTp: "GEN",
              shipBillTp: resolvedSbType,
              exporterNm: expNmVal,
              iec: iecVal,
              consigneeNm: consigneeVal,
              markNum: marksVal,
              cargoDesc: cargoDescVal,
              hsnCode: hsnVal,
              socFlag: "N",
              cntnrAgentCode: getField(c, "cntnrAgentCode", "agentCode") || "AABCH7319B",
            };
          });
        } else {
          mappedContainers = [
            {
              cntNo: "",
              shipBillNo: sbNoVal || "",
              shipBillDt: sbDateFormatted || "",
              leoDt: "",
              pcinNo: pcinVal,
              pol: resolvedIcdOrigin || resolvedLoc,
              pod: fpod,
              grossWt: "",
              cargoWt: String(exportNetWt || ""),
              noOfPkg: String(totalPkgsVal || ""),
              typOfPackages: pkgTypeVal,
              cargoTp: "GEN",
              shipBillTp: resolvedSbType,
              exporterNm: expNmVal,
              iec: iecVal,
              consigneeNm: consigneeVal,
              markNum: marksVal,
              cargoDesc: cargoDescVal,
              hsnCode: hsnVal,
              socFlag: "N",
              cntnrAgentCode: "AABCH7319B",
            },
          ];
        }

        // 8. Discover Exim Export copies & resolve mandatory e-SB attachments
        const eximDocUrls = collectEximDocumentsForESB(job);
        eximDocUrlsRef.current = eximDocUrls;
        eximUrlCacheRef.current = new Map();
        setEximDocuments(listAllEximDocuments(job));

        let activeDocConfigs = docConfigs;
        const cleanAttBnf = (matchedBnf || formData.bnfCode || "").trim().split(/[\s-]+/)[0].toUpperCase();
        const cleanAttLoc = (resolvedIcdOrigin || resolvedLoc || "").trim().split(/[\s-]+/)[0].toUpperCase();
        if (cleanAttBnf && cleanAttLoc) {
          try {
            const attRes = await esbAPI.getAttachmentMaster({
              pyrCode: formData.pyrCode || undefined,
              bnfId: cleanAttBnf,
              locId: cleanAttLoc,
              cntStatus: formData.cntStatus || "FCL",
            });
            if (Array.isArray(attRes?.data?.data) && attRes.data.data.length > 0) {
              const mappedConfigs = attRes.data.data.map((item) => {
                const code = (item.codeId || "").toUpperCase().trim();
                const isReq = Boolean(item.isReq);
                const known = ESB_ATTACHMENT_CONFIG.find((c) => c.code === code) || {};
                return {
                  code,
                  title: item.codeDesc || known.title || code,
                  subtitle: known.subtitle || `${item.codeDesc || code} document`,
                  required: isReq,
                  category: isReq ? "mandatory" : "optional",
                  defaultDesc: known.defaultDesc || item.codeDesc || `${code} Document`,
                  hint: known.hint || `${item.codeDesc || code} document`,
                };
              });
              if (!mappedConfigs.some((c) => c.code === "O")) {
                const otherCfg = ESB_ATTACHMENT_CONFIG.find((c) => c.code === "O");
                if (otherCfg) mappedConfigs.push(otherCfg);
              }
              activeDocConfigs = mappedConfigs;
              setDocConfigs(mappedConfigs);
            }
          } catch (attErr) {
            console.warn("Could not fetch e-SB attachment master during job search:", attErr.message);
          }
        }

        const mandatoryConfigs = (activeDocConfigs || ESB_ATTACHMENT_CONFIG).filter((cfg) => cfg.required);
        const mandatoryCodes = mandatoryConfigs.map((cfg) => cfg.code);
        const descByCode = mandatoryConfigs.reduce((acc, cfg) => {
          acc[cfg.code] = cfg.defaultDesc || cfg.title || `${cfg.code} Document`;
          return acc;
        }, {});

        const fetchedAttachments = await fetchEximDocsForCodes({
          codes: mandatoryCodes,
          urlMap: eximDocUrls,
          fetchDocumentFn: esbAPI.fetchDocument,
          urlCache: eximUrlCacheRef.current,
          descriptions: descByCode,
        });

        setFormData((prev) => {
          const mandatorySet = new Set(mandatoryCodes);
          const manualOnly = (prev.attachments || []).filter(
            (att) => !att.isAutoFetched && mandatorySet.has(att.attTitle)
          );
          const fetchedCodeSet = new Set(fetchedAttachments.map((a) => a.attTitle));
          const mergedAttachments = [
            ...manualOnly.filter((att) => !fetchedCodeSet.has(att.attTitle)),
            ...fetchedAttachments,
          ];
          return {
            ...prev,
            locCode: resolvedLoc,
            icdLocCode: resolvedIcdOrigin || resolvedLoc,
            portOfSBFiled: resolvedIcdOrigin || resolvedLoc,
            bnfCode: matchedBnf || prev.bnfCode,
            bookLine: matchedBnf || prev.bookLine || prev.bnfCode,
            bookNo: bNo,
            blNo: blNo,
            vesselNm: vNm || prev.vesselNm,
            viaNo: vVia || prev.viaNo,
            pod: fpod || prev.pod,
            containers: mappedContainers,
            attachments: mergedAttachments,
          };
        });
        setEximJobVersion((v) => v + 1);

        setSuccess(
          `Job details pre-filled successfully for: ${cleanSearchVal}${
            fetchedAttachments.length > 0
              ? ` (${fetchedAttachments.length} mandatory document(s) attached)`
              : ""
          }`
        );
      } else {
        setError(`No job details found for Job No: ${cleanSearchVal}`);
      }
    } catch (err) {
      console.error("Search job error:", err);
      setError(`Failed to fetch job details: ${err.message || "Network error"}`);
    } finally {
      setLoadingJob(false);
    }
  };

  // Trigger search if URL parameter jobNo is present
  useEffect(() => {
    if (urlJobNo && !loadingJob) {
      const cleaned = decodeURIComponent(urlJobNo.replace(/^\//, ""));
      if (cleaned) {
        setJobNoSearch(cleaned);
        handleJobSearch(cleaned);
      }
    }
  }, [urlJobNo]);

  // Keep auto-fetched e-SB attachments synced if ODeX mandatory requirements change
  useEffect(() => {
    if (eximJobVersion === 0) return;
    const mandatoryConfigs = (docConfigs || []).filter((cfg) => cfg.required);
    const mandatorySet = new Set(mandatoryConfigs.map((cfg) => cfg.code));
    const docUrlMap = eximDocUrlsRef.current || {};

    const currentAtts = formData.attachments || [];
    const retained = currentAtts.filter((att) => !att.isAutoFetched || mandatorySet.has(att.attTitle));
    const presentCodes = new Set(retained.filter((att) => att.attData).map((att) => att.attTitle));

    const missingCodes = mandatoryConfigs
      .map((c) => c.code)
      .filter((code) => !presentCodes.has(code) && (docUrlMap[code] || []).length > 0);

    const hasRemovedAuto = retained.length !== currentAtts.length;
    if (!hasRemovedAuto && missingCodes.length === 0) return;

    let cancelled = false;
    const syncMandatory = async () => {
      const descByCode = mandatoryConfigs.reduce((acc, cfg) => {
        acc[cfg.code] = cfg.defaultDesc || cfg.title || `${cfg.code} Document`;
        return acc;
      }, {});

      let newlyFetched = [];
      if (missingCodes.length > 0) {
        newlyFetched = await fetchEximDocsForCodes({
          codes: missingCodes,
          urlMap: docUrlMap,
          fetchDocumentFn: esbAPI.fetchDocument,
          urlCache: eximUrlCacheRef.current,
          descriptions: descByCode,
        });
      }
      if (cancelled) return;

      setFormData((prev) => {
        const latestSet = new Set((docConfigs || []).filter((c) => c.required).map((c) => c.code));
        const kept = (prev.attachments || []).filter((att) => !att.isAutoFetched || latestSet.has(att.attTitle));
        const keptCodes = new Set(kept.filter((att) => att.attData).map((att) => att.attTitle));
        const additions = newlyFetched.filter((att) => latestSet.has(att.attTitle) && !keptCodes.has(att.attTitle));
        if (kept.length === (prev.attachments || []).length && additions.length === 0) {
          return prev;
        }
        return { ...prev, attachments: [...kept, ...additions] };
      });
    };

    syncMandatory();
    return () => {
      cancelled = true;
    };
  }, [docConfigs, eximJobVersion]);

  // Show/clear 'Missing in Exim' alert dynamically based on mandatory slots vs attached PDFs
  useEffect(() => {
    if (eximJobVersion === 0) {
      setMissingDocsWarning("");
      return;
    }
    const attachedCodes = new Set(
      (formData.attachments || []).filter((a) => a.attData).map((a) => a.attTitle)
    );
    const missing = (docConfigs || []).filter(
      (cfg) => cfg.required && !attachedCodes.has(cfg.code)
    );
    if (missing.length > 0) {
      const labels = missing.map((c) => `${c.title || c.code} (${c.code})`).join(", ");
      setMissingDocsWarning(
        `Missing in Exim Export: ${labels}. Please upload these mandatory PDF document(s) manually below before submitting to ODeX.`
      );
    } else {
      setMissingDocsWarning("");
    }
  }, [docConfigs, formData.attachments, eximJobVersion]);

  // Handle Header field changes
  const handleHeaderChange = (name, value) => {
    setFormData((prev) => {
      const updated = { ...prev, [name]: value };
      if (name === "portOfSBFiled" || name === "icdLocCode" || name === "locCode") {
        updated.containers = prev.containers.map((c) => ({
          ...c,
          pol: value,
        }));
      }
      if (name === "pod") {
        updated.containers = prev.containers.map((c) => ({
          ...c,
          pod: c.pod || value,
        }));
      }
      return updated;
    });

    if (headerErrors[name]) {
      setHeaderErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  // Handle Container field changes
  const handleContainerChange = (index, field, value) => {
    setFormData((prev) => {
      const newContainers = [...prev.containers];
      newContainers[index] = { ...newContainers[index], [field]: value };
      return { ...prev, containers: newContainers };
    });

    if (containerErrors[index] && containerErrors[index][field]) {
      setContainerErrors((prev) => {
        const newErrs = { ...prev };
        delete newErrs[index][field];
        return newErrs;
      });
    }
  };

  // Add Container
  const handleAddContainer = () => {
    setFormData((prev) => ({
      ...prev,
      containers: [
        ...prev.containers,
        {
          cntNo: "",
          shipBillNo: "",
          shipBillDt: "",
          leoDt: "",
          pcinNo: "SEZ",
          pol: prev.portOfSBFiled || prev.locCode || "INNSA1",
          pod: prev.pod || "",
          grossWt: "",
          cargoWt: "",
          noOfPkg: "",
          typOfPackages: "BDL",
          cargoTp: prev.cargoTp || "GEN",
          shipBillTp: "DFS",
          exporterNm: prev.containers[0]?.exporterNm || "",
          iec: prev.containers[0]?.iec || "",
          consigneeNm: prev.containers[0]?.consigneeNm || "",
          markNum: prev.containers[0]?.markNum || "",
          cargoDesc: prev.containers[0]?.cargoDesc || "",
          hsnCode: prev.containers[0]?.hsnCode || "",
          socFlag: "N",
          cntnrAgentCode: prev.containers[0]?.cntnrAgentCode || "",
        },
      ],
    }));
  };

  // Remove Container
  const handleRemoveContainer = (index) => {
    if (formData.containers.length <= 1) return;
    setFormData((prev) => ({
      ...prev,
      containers: prev.containers.filter((_, i) => i !== index),
    }));
  };

  // Copy Container
  const handleCopyContainer = (index) => {
    const source = formData.containers[index];
    setFormData((prev) => ({
      ...prev,
      containers: [
        ...prev.containers,
        {
          ...source,
          cntNo: "",
          shipBillNo: "",
        },
      ],
    }));
  };

  // Attachment management
  const handleAddAttachment = (attachmentOrList, isUpdateList = false) => {
    if (isUpdateList) {
      setFormData((prev) => ({ ...prev, attachments: attachmentOrList }));
    } else {
      setFormData((prev) => ({
        ...prev,
        attachments: [...prev.attachments, attachmentOrList],
      }));
    }
  };

  const handleRemoveAttachment = (index) => {
    setFormData((prev) => ({
      ...prev,
      attachments: prev.attachments.filter((_, i) => i !== index),
    }));
  };

  // Validate entire form
  const validateForm = () => {
    const hErrs = validateESBHeader(formData);
    setHeaderErrors(hErrs);

    const cErrs = {};
    let hasContainerError = false;
    formData.containers.forEach((cnt, idx) => {
      const errs = validateESBContainer(cnt, idx);
      if (Object.keys(errs).length > 0) {
        cErrs[idx] = errs;
        hasContainerError = true;
      }
    });
    setContainerErrors(cErrs);

    // Validate Mandatory Attachments dynamically according to ODeX attachment-master
    const mandatoryConfigs = docConfigs.filter((cfg) => cfg.required);
    const aErrs = {};
    let hasAttachmentError = false;

    mandatoryConfigs.forEach((cfg) => {
      const code = cfg.code;
      const hasUploaded = (formData.attachments || []).some(
        (a) => a.attTitle === code && a.attData
      );
      if (!hasUploaded) {
        aErrs[code] = `${cfg.title || code} is required before submission.`;
        hasAttachmentError = true;
      }
    });
    setAttachmentErrors(aErrs);

    if (Object.keys(hErrs).length > 0 || hasContainerError || hasAttachmentError) {
      if (hasAttachmentError) {
        const missingList = Object.keys(aErrs).join(", ");
        setError(`Please upload all mandatory attachments (${missingList}) before submitting to ODeX.`);
      } else {
        setError("Please resolve the highlighted validation errors before submitting.");
      }
      return false;
    }
    setError("");
    return true;
  };

  // Clean port code helper for UN/LOCODE AN-6 pattern
  const cleanPortCode = (raw, fallback = "INNSA1") => {
    if (!raw) return fallback;
    const str = String(raw).trim();
    const matchParen = str.match(/\(([A-Za-z0-9]{3,6})\)/);
    if (matchParen) return matchParen[1].toUpperCase();
    const cleaned = str.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    if (cleaned.length >= 3) {
      return cleaned.substring(0, 6);
    }
    return fallback;
  };

  // Clean BL No to max 20 alphanumeric chars
  const cleanBlNo = (raw) => {
    if (!raw) return "";
    return String(raw).trim().replace(/[^A-Za-z0-9]/g, "").substring(0, 20);
  };

  // Prepare Payload
  const preparePayload = (skipOdex = false) => {
    const headerPol = cleanPortCode(formData.locCode || formData.portOfSBFiled, "INNSA1");
    const headerPod = cleanPortCode(formData.pod, "AOBDD");

    const samplePdfData =
      "JVBERi0xLjEKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCAyMDAgMjAwXSA+PgplbmRvYmoKeHJlZgowIDQKMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAxMCAwMDAwMCBuIAowMDAwMDAwNjIgMDAwMDAgbiAKMDAwMDAwMTE3IDAwMDAwIG4gCnRyYWlsZXIKPDwgL1Jvb3QgMSAwIFIgL1NpemUgNCA+PgpzdGFydHhyZWYKMTc4CiUlRU9G";

    const mandatoryCodes = new Set(
      (docConfigs || []).filter((cfg) => cfg.required).map((cfg) => cfg.code)
    );
    const rawAtts = formData.attachments && formData.attachments.length > 0 ? formData.attachments : [];
    const userAtts = skipOdex
      ? rawAtts
      : rawAtts.filter((att) => att.attData && (!mandatoryCodes.size || mandatoryCodes.has(att.attTitle)));

    const attList = userAtts.map((att) => ({
      attTitle: att.attTitle || "LOC",
      attDesc: att.attDesc || "Shipping Bill Document",
      attNm: att.attNm || "Shipping_Bill.pdf",
      attData: String(att.attData || "").replace(/^data:[^;]+;base64,/i, "").trim(),
    }));

    // Ensure mandatory document types exist if in draft mode
    if (skipOdex) {
      const hasType = (t) => attList.some((a) => a.attTitle === t);
      if (!hasType("LOC")) {
        attList.push({ attTitle: "LOC", attDesc: "Shipping Bill / LEO Copy", attNm: "LOC.pdf", attData: samplePdfData });
      }
      if (!hasType("EIR")) {
        attList.push({ attTitle: "EIR", attDesc: "Equipment Interchange Report", attNm: "EIR.pdf", attData: samplePdfData });
      }
      if (!hasType("TSR")) {
        attList.push({ attTitle: "TSR", attDesc: "Tally Sheet / Stuffing Report", attNm: "TSR.pdf", attData: samplePdfData });
      }
    }

    const sbProcessedLoc = cleanPortCode(formData.portOfSBFiled || formData.locCode, headerPol);
    const bookingOriginLoc = cleanPortCode(formData.icdLocCode || formData.portOfSBFiled || formData.locCode, headerPol);
    const bookingOfficeLoc = formData.gatewayLocCode || "4";

    const egmRequestVo = {
      locCode: headerPol,
      portCode: headerPol,
      icdLocCode: bookingOriginLoc,
      odexRefNo: "",
      hashKey: "",
      pyrCode: formData.pyrCode || "",
      gatewayLocCode: bookingOfficeLoc,
      bnfCode: (formData.bnfCode || "HLCU").toUpperCase().trim(),
      vesselNm: formData.vesselNm || "HYUNDAI OAKLAND",
      viaNo: formData.viaNo || "F777",
      cntStatus: formData.cntStatus || "FCL",
      natureOfCargo: formData.natureOfCargo || "C",
      portOfSBFiled: sbProcessedLoc,
      pod: headerPod,
      blNo: cleanBlNo(formData.blNo),
      bookNo: (formData.bookNo || "").trim(),
      bookOfcLoc: cleanPortCode(formData.bookOfcLoc, ""),
      declarationFlg: true,
      isHBLInvolved: formData.isHBLInvolved || "N",
      bookLine: (formData.bookLine || formData.bnfCode || "HLCU").toUpperCase().trim(),

      egmRequestcntnrVoList: formData.containers.map((c) => {
        const cPol = cleanPortCode(c.pol, headerPol);
        const cPod = cleanPortCode(c.pod, headerPod);
        const cFpod = cleanPortCode(c.fpod || c.pod, headerPod);

        return {
          cntNo: (c.cntNo || "").toUpperCase().trim(),
          leoDt: c.leoDt || c.shipBillDt || null,
          gstinno: c.gstinno || "",
          grossWt: Number(c.grossWt) || 0,
          shipBillNo: (c.shipBillNo || "").trim(),
          shipBillDt: c.shipBillDt || "",
          shipBillTp: c.shipBillTp || "DFS",
          exporterNm: c.exporterNm || "",
          consigneeNm: c.consigneeNm || "",
          markNum: c.markNum || "TEST",
          cargoDesc: c.cargoDesc || "TEST",
          fpod: cFpod,
          portOfDischarge: cPod,
          noOfPkg: Number(c.noOfPkg) || 0,
          hsnCode: c.hsnCode || "",
          pol: cPol,
          pod: cPod,
          cargoWt: Number(c.cargoWt) || 0,
          pcinNo: c.pcinNo || "SEZ",
          iec: c.iec || "",
          socFlag: c.socFlag || "N",
          cntnrAgentCode: (c.cntnrAgentCode || "AABCH7319B").toUpperCase().trim(),
          typOfPackages: c.typOfPackages || "BDL",
          cargoTp: c.cargoTp || "GEN",
          ischeck: true,
        };
      }),

      egmReqAttVoList: attList,
    };

    return {
      skipOdex,
      egmRequestVo,
    };
  };

  // Save Draft
  const handleSaveDraft = async () => {
    setLoading(true);
    setError("");
    try {
      const payload = preparePayload(true);
      await esbAPI.submitESB(payload);
      markSubmitted(payload.bookNo || payload.blNo || "");
      setIsSaved(true);
      setSuccess("Form data saved to database successfully as draft.");
    } catch (err) {
      setError(err.message || "Failed to save draft.");
    } finally {
      setLoading(false);
    }
  };

  // Submit to ODeX
  const handleSubmit = async () => {
    if (!validateForm()) return;

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const payload = preparePayload(false);
      const res = await esbAPI.submitESB(payload);

      const innerData = res.data || {};
      const refNo = res.odexRefNo || innerData.odexRefNo;

      if (innerData.business_validation === "FAIL" || innerData.schema_validation === "FAIL" || (innerData.responseMessage && innerData.responseMessage.toUpperCase() === "FAILED")) {
        const failReason =
          innerData.business_validations ||
          (Array.isArray(innerData.schema_validations) ? innerData.schema_validations.join("; ") : innerData.schema_validations) ||
          innerData.responseMessage ||
          "Business validation failed at ODeX.";
        setError(`ODeX Validation Error: ${failReason}`);
        return;
      }

      if (refNo) {
        markSubmitted(refNo);
        setSuccess(`Shipping Bill submitted successfully! ODeX Reference No: ${refNo}`);
      } else {
        markSubmitted(payload.bookNo || payload.blNo || "");
        setSuccess("Shipping Bill submitted successfully to ODeX!");
      }

      setTimeout(() => {
        navigate("/track-esb");
      }, 2500);
    } catch (err) {
      console.error("Submit e-SB Error:", err);
      setError(err.message || "Failed to submit Shipping Bill to ODeX.");
    } finally {
      setLoading(false);
    }
  };

  // Calculate summary totals for Header bar
  const totalGrossWt = formData.containers.reduce(
    (acc, curr) => acc + (parseFloat(curr.grossWt) || 0),
    0
  );
  const totalPkgs = formData.containers.reduce(
    (acc, curr) => acc + (parseInt(curr.noOfPkg, 10) || 0),
    0
  );

  return (
    <div className="esb-page">
      <AppbarComponent />

      {/* Top Header Banner */}
      <div className="esb-header-banner">
        <div className="banner-title">
          <h1>e-SB: Export Shipping Bill Integration</h1>
          <p>Submit Shipping Bill declarations for export container gate-in authorization</p>
        </div>

        <div className="banner-actions">
          <div className="job-search-box">
            <input
              type="text"
              placeholder="Search Job No (e.g. AMD/EXP...)"
              value={jobNoSearch}
              onChange={(e) => setJobNoSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleJobSearch();
                }
              }}
            />
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => handleJobSearch()}
              disabled={loadingJob}
            >
              {loadingJob ? "Searching..." : "Search Job"}
            </button>
          </div>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => navigate("/track-esb")}
          >
            Track e-SB Requests
          </button>
        </div>
      </div>

      {/* Alert Messages */}
      {error && (
        <div className="alert alert-error">
          <span>{error}</span>
          <button type="button" className="btn btn-sm btn-outline" onClick={() => setError("")}>
            &times;
          </button>
        </div>
      )}

      {isSaved && !success && (
        <div className="alert alert-info">
          <span>Form data saved to database. Click <b>Submit Shipping Bill</b> when ready.</span>
        </div>
      )}

      {success && (
        <div className="alert alert-success">
          <span>{success}</span>
          <button type="button" className="btn btn-sm btn-outline" onClick={() => setSuccess("")}>
            &times;
          </button>
        </div>
      )}

      {missingDocsWarning && (
        <div className="alert alert-warning">
          <span>⚠️ {missingDocsWarning}</span>
          <button type="button" className="btn btn-sm btn-outline" onClick={() => setMissingDocsWarning("")}>
            &times;
          </button>
        </div>
      )}

      {/* Single Continuous Page Form */}
      <div>
        {/* Section 1: Header Information */}
        <ESBHeaderSection
          formData={formData}
          onChange={handleHeaderChange}
          errors={headerErrors}
          vessels={vessels}
          shippingLines={shippingLines}
          totalGrossWt={totalGrossWt}
          totalPkgs={totalPkgs}
        />

        {/* Section 2: Container Information */}
        <ESBContainerSection
          containers={formData.containers}
          onChange={handleContainerChange}
          onAddContainer={handleAddContainer}
          onRemoveContainer={handleRemoveContainer}
          onCopyContainer={handleCopyContainer}
          errors={containerErrors}
          headerPol={formData.portOfSBFiled || formData.locCode}
          headerPod={formData.pod}
        />

        {/* Section 3: Attachments */}
        <ESBAttachmentSection
          attachments={formData.attachments}
          onAttachmentsChange={(newAtts) =>
            setFormData((prev) => ({ ...prev, attachments: newAtts }))
          }
          onAddAttachment={handleAddAttachment}
          onRemoveAttachment={handleRemoveAttachment}
          bnfCode={formData.bnfCode}
          locCode={formData.portOfSBFiled || formData.locCode}
          cntStatus={formData.cntStatus}
          pyrCode={formData.pyrCode}
          errors={attachmentErrors}
          setAttachmentErrors={setAttachmentErrors}
          docConfigs={docConfigs}
          onDocConfigsChange={setDocConfigs}
          eximDocuments={eximDocuments}
          eximUrlCache={eximUrlCacheRef.current}
        />
      </div>

      {/* Bottom Declaration & Actions */}
      <div className="odex-bottom-declaration">
        <label className="declaration-label">
          <input
            type="checkbox"
            checked={declarationChecked}
            onChange={(e) => setDeclarationChecked(e.target.checked)}
          />
          I hereby declare that the number of shipping bills / containers mentioned in the request are correct along with the documents attached. There would be no changes applicable further
        </label>

        <div className="odex-action-buttons">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={loading}
            onClick={handleSaveDraft}
          >
            Save Draft
          </button>

          <button
            type="button"
            className="btn btn-success btn-lg"
            disabled={loading || !declarationChecked}
            onClick={handleSubmit}
          >
            {loading ? "Submitting to ODeX..." : "Submit Shipping Bill to ODeX"}
          </button>

          <button
            type="button"
            className="btn btn-outline"
            onClick={() => navigate("/track-esb")}
          >
            Track Requests
          </button>
        </div>

        <div className="odex-footer-support">
          For immediate assistance and quick query resolution, please email <a href="mailto:platinumsupport@odexglobal.com">platinumsupport@odexglobal.com</a> or call +91 8828 822 244
        </div>
      </div>
    </div>
  );
};

export default ESB;
