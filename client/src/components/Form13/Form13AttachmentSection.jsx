// src/components/Form13/Form13AttachmentSection.jsx

import React from 'react';
import {
  Typography,
  Box,
  Button,
  IconButton,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  FormControl,
  Select,
  MenuItem,
} from '@mui/material';
import {
  Delete as DeleteIcon,
  CheckCircle as CheckCircleIcon,
  CloudUpload as UploadIcon,
  FolderOpen as FolderOpenIcon,
} from '@mui/icons-material';
import { form13API } from '../../services/form13API';
import EximDocumentPicker from '../common/EximDocumentPicker';
import { fetchSingleEximDocumentPdf } from '../../utils/eximDocumentFetcher';

const ALL_DOC_TYPES = {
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
};

const Form13AttachmentSection = ({
  formData,
  onFormDataChange,
  requiredAttachments = [],
  eximDocuments = [],
  eximUrlCache = null,
}) => {
  const [selectedNewType, setSelectedNewType] = React.useState('');
  const [eximPickerSlot, setEximPickerSlot] = React.useState(null);
  const [eximPickerBusyUrl, setEximPickerBusyUrl] = React.useState(null);
  const [eximPickerError, setEximPickerError] = React.useState('');
  const fileInputRefs = React.useRef({});

  React.useEffect(() => {
    // Find the booking copy attachment (with valid content)
    const bookingCopy = formData.attachments.find(att => {
      const title = att.title || att.attTitle;
      return title === 'BOOKING_COPY' && (att.attData || att.name || att.attNm || att instanceof Blob);
    });

    const isDOMandatory = requiredAttachments.some(req => req.code === 'DLVRY_ORDER' && req.required);

    // Find the delivery order attachment (with valid content)
    const deliveryOrder = formData.attachments.find(att => {
      const title = att.title || att.attTitle;
      return title === 'DLVRY_ORDER' && (att.attData || att.name || att.attNm || att instanceof Blob);
    });

    if (isDOMandatory) {
      if (bookingCopy) {
        // If booking copy exists, check if delivery order is missing or different
        let needsUpdate = false;
        
        if (!deliveryOrder) {
          needsUpdate = true;
        } else {
          // Check if they are different files
          const isBCFile = bookingCopy instanceof File;
          const isDOFile = deliveryOrder instanceof File;
          
          if (isBCFile && isDOFile) {
            if (bookingCopy.name !== deliveryOrder.name || bookingCopy.size !== deliveryOrder.size) {
              needsUpdate = true;
            }
          } else if (!isBCFile && !isDOFile) {
            // DB/JSON objects
            if (bookingCopy.attNm !== deliveryOrder.attNm || bookingCopy.attData !== deliveryOrder.attData) {
              needsUpdate = true;
            }
          } else {
            // Mixed types (one file, other database object)
            needsUpdate = true;
          }
        }

        if (needsUpdate) {
          let copiedFile;
          if (bookingCopy instanceof File) {
            copiedFile = new File([bookingCopy], bookingCopy.name, { type: bookingCopy.type });
            copiedFile.title = 'DLVRY_ORDER';
          } else if (bookingCopy instanceof Blob) {
            copiedFile = new Blob([bookingCopy], { type: bookingCopy.type });
            copiedFile.title = 'DLVRY_ORDER';
          } else {
            copiedFile = {
              ...bookingCopy,
              attReqId: deliveryOrder ? (deliveryOrder.attReqId || "") : "",
              attTitle: 'DLVRY_ORDER',
              title: 'DLVRY_ORDER',
              attNm: bookingCopy.attNm ? bookingCopy.attNm.replace(/^booking_copy/i, 'delivery_order') : 'delivery_order.pdf',
            };
          }

          // Replace or add delivery order
          const updatedAttachments = formData.attachments.filter(att => {
            const title = att.title || att.attTitle;
            return title !== 'DLVRY_ORDER';
          });
          onFormDataChange('attachments', '', [...updatedAttachments, copiedFile]);
        }
      } else {
        // If booking copy does not exist but delivery order does, remove it to keep them in sync
        if (deliveryOrder) {
          const updatedAttachments = formData.attachments.filter(att => {
            const title = att.title || att.attTitle;
            return title !== 'DLVRY_ORDER';
          });
          onFormDataChange('attachments', '', updatedAttachments);
        }
      }
    } else {
      // If delivery order is NOT mandatory, check if an auto-copied delivery order exists and remove it
      if (deliveryOrder) {
        const isBCFile = bookingCopy instanceof File;
        const isDOFile = deliveryOrder instanceof File;
        let isSame = false;
        if (bookingCopy) {
          if (isBCFile && isDOFile) {
            isSame = bookingCopy.name === deliveryOrder.name && bookingCopy.size === deliveryOrder.size;
          } else if (!isBCFile && !isDOFile) {
            isSame = bookingCopy.attNm === deliveryOrder.attNm && bookingCopy.attData === deliveryOrder.attData;
          }
        }
        if (isSame || !bookingCopy) {
          const updatedAttachments = formData.attachments.filter(att => {
            const title = att.title || att.attTitle;
            return title !== 'DLVRY_ORDER';
          });
          onFormDataChange('attachments', '', updatedAttachments);
        }
      }
    }
  }, [formData.attachments, requiredAttachments, onFormDataChange]);

  // Only show what is mandatory from the requiredAttachments passed from parent
  const mandatoryCodes = requiredAttachments.filter(req => req.required).map(r => r.code);
  const displayDocs = requiredAttachments.filter(req => req.required);

  // Combine mandatory slots and custom uploaded files
  // mandatoryDocs are the base slots
  // customFiles are entries for each file that is NOT a mandatory slot
  const customFiles = formData.attachments.filter(att => {
    const attTitle = att.title || att.attTitle;
    const hasContent = att.attData || att.attNm || (att instanceof Blob);
    return hasContent && !mandatoryCodes.includes(attTitle);
  }).map((att, idx) => {
    const attTitle = att.title || att.attTitle;
    return {
      code: attTitle,
      name: ALL_DOC_TYPES[attTitle] || attTitle,
      required: false,
      isCustom: true,
      file: att,
      uniqueKey: `custom_${attTitle}_${idx}_${att.name || att.attNm}`
    };
  });

  const allDisplayRows = [
    ...displayDocs.map(d => ({ ...d, uniqueKey: `mandatory_${d.code}` })),
    ...customFiles
  ];

  const isPackingList = (code) => ['PACK_LIST', 'PACKING_LIST', 'PL', 'PACKING_LIST_COPY'].includes(code);
  const isCNTRLoadPlan = (code) => ['CNTR_LOAD_PLAN', 'CNTNR_LOAD_PLAN'].includes(code);

  const handleFileSelect = (event, docCode) => {
    const file = event.target.files[0];
    if (!file) return;

    if (file.type !== 'application/pdf') {
      alert(`Only PDF files are allowed.`);
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      alert(`File exceeds the maximum size of 5MB`);
      return;
    }

    const fileWithTitle = new File([file], file.name, { type: file.type });
    fileWithTitle.title = docCode;

    // Check if it's a mandatory slot
    const isMandatory = mandatoryCodes.includes(docCode);

    let otherAttachments;
    if (isMandatory) {
      // For mandatory slots, replace the existing file of that type
      otherAttachments = formData.attachments.filter(att => {
        const attTitle = att.title || att.attTitle;
        if (isPackingList(docCode) && isPackingList(attTitle)) return false;
        if (isCNTRLoadPlan(docCode) && isCNTRLoadPlan(attTitle)) return false;
        return attTitle !== docCode;
      });
    } else {
      // For custom uploads, check if the exact same file (name and type) is already there to avoid duplicates
      const alreadyExists = formData.attachments.some(att =>
        (att.title || att.attTitle) === docCode && (att.name || att.attNm) === file.name
      );
      if (alreadyExists) {
        alert("This file is already attached for this document type.");
        return;
      }
      otherAttachments = formData.attachments;
    }

    onFormDataChange('attachments', '', [...otherAttachments, fileWithTitle]);
    if (event.target) event.target.value = '';
    setSelectedNewType('');
  };

  const handleRemoveFile = (docCode, fileName) => {
    const isMandatory = mandatoryCodes.includes(docCode);

    const newFiles = formData.attachments.filter(att => {
      const attTitle = att.title || att.attTitle;
      const attNm = att.name || att.attNm;

      if (isMandatory) {
        if (isPackingList(docCode) && isPackingList(attTitle)) return false;
        if (isCNTRLoadPlan(docCode) && isCNTRLoadPlan(attTitle)) return false;
        return attTitle !== docCode;
      } else {
        // Specific removal for custom files
        return !(attTitle === docCode && attNm === fileName);
      }
    });
    onFormDataChange('attachments', '', newFiles);
  };

  const handleSelectEximDoc = async (doc) => {
    if (!eximPickerSlot?.code || !doc?.url) return;
    setEximPickerError('');
    setEximPickerBusyUrl(doc.url);
    try {
      const { base64, sizeBytes } = await fetchSingleEximDocumentPdf(
        doc.url,
        form13API.fetchDocument,
        eximUrlCache
      );
      const docCode = eximPickerSlot.code;
      const isMandatory = mandatoryCodes.includes(docCode);
      const newAtt = {
        title: docCode,
        attTitle: docCode,
        name: doc.name || 'document.pdf',
        attNm: doc.name || 'document.pdf',
        attDesc: `${ALL_DOC_TYPES[docCode] || docCode} Document`,
        attData: base64,
        sizeBytes,
        fileUrl: doc.url,
        attReqId: '',
      };
      let otherAttachments;
      if (isMandatory) {
        otherAttachments = formData.attachments.filter((att) => {
          const attTitle = att.title || att.attTitle;
          if (isPackingList(docCode) && isPackingList(attTitle)) return false;
          if (isCNTRLoadPlan(docCode) && isCNTRLoadPlan(attTitle)) return false;
          return attTitle !== docCode;
        });
      } else {
        const alreadyExists = formData.attachments.some(
          (att) =>
            (att.title || att.attTitle) === docCode &&
            (att.name || att.attNm) === newAtt.attNm
        );
        if (alreadyExists) {
          setEximPickerError('This file is already attached for this document type.');
          return;
        }
        otherAttachments = formData.attachments;
      }
      onFormDataChange('attachments', '', [...otherAttachments, newAtt]);
      setSelectedNewType('');
      setEximPickerSlot(null);
    } catch (err) {
      setEximPickerError(err?.message || 'Failed to fetch document from Exim Export');
    } finally {
      setEximPickerBusyUrl(null);
    }
  };

  const getUploadedFileForType = (docCode) => {
    return formData.attachments.find(att => {
      const attTitle = att.title || att.attTitle;
      const hasContent = att.attData || att.attNm || (att instanceof Blob);
      if (!hasContent) return false;

      if (isPackingList(docCode) && isPackingList(attTitle)) return true;
      if (isCNTRLoadPlan(docCode) && isCNTRLoadPlan(attTitle)) return true;
      return attTitle === docCode;
    });
  };

  const SectionHeader = ({ title, showRedBar }) => (
    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2, mt: 4 }}>
      {showRedBar && <Box sx={{ width: 4, height: 24, bgcolor: '#0097a7', mr: 1.5, borderRadius: '2px' }} />}
      <Typography variant="subtitle1" sx={{ fontWeight: 600, color: '#1a237e', textTransform: 'uppercase' }}>
        {title}
      </Typography>
    </Box>
  );

  return (
    <Box>
      <SectionHeader title="Attachment Details" showRedBar />
      <Typography variant="caption" sx={{ color: 'text.secondary', mb: 2, display: 'block' }}>
        Total Attachment size should not exceed 4 MB. Uploading documents depends on internet connectivity.
      </Typography>

      <TableContainer component={Paper} elevation={0} sx={{ borderTop: '2px solid #1a237e', borderRadius: 0, mb: 3 }}>
        <Table size="small">
          <TableHead>
            <TableRow sx={{ bgcolor: '#fafafa' }}>
              <TableCell sx={{ fontWeight: 'bold', borderBottom: '1px solid #e0e0e0' }}>File Name</TableCell>
              <TableCell sx={{ fontWeight: 'bold', borderBottom: '1px solid #e0e0e0' }}>Upload</TableCell>
              <TableCell sx={{ fontWeight: 'bold', borderBottom: '1px solid #e0e0e0', textAlign: 'center' }}>Delete</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {allDisplayRows.map((row) => {
              const docCode = row.code;
              const isMandatory = !row.isCustom;
              const uploadedFile = isMandatory ? getUploadedFileForType(docCode) : row.file;

              const isRequired = row.required;
              const fileName = uploadedFile ? (uploadedFile.name || uploadedFile.attNm || "File Attached") : "";

              return (
                <TableRow key={row.uniqueKey} hover>
                  <TableCell sx={{ minWidth: 200 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        {row.name}
                      </Typography>
                      {isRequired && <Typography sx={{ color: '#d32f2f', ml: 0.5 }}>*</Typography>}
                    </Box>
                  </TableCell>

                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                      {uploadedFile ? (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, bgcolor: '#e8f5e9', py: 0.5, px: 2, borderRadius: '4px', border: '1px solid #c8e6c9' }}>
                          <CheckCircleIcon sx={{ color: '#4caf50', fontSize: 20 }} />
                          <Typography variant="body2" sx={{ color: '#2e7d32', maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {fileName}
                          </Typography>
                        </Box>
                      ) : (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Button
                            variant="outlined"
                            component="label"
                            size="small"
                            sx={{
                              textTransform: 'none',
                              borderRadius: '4px',
                              borderColor: '#bdbdbd',
                              color: '#616161',
                              fontSize: '0.75rem',
                              bgcolor: '#f5f5f5',
                              '&:hover': { borderColor: '#9e9e9e', bgcolor: '#eeeeee' }
                            }}
                          >
                            Choose File
                            <input
                              ref={(el) => (fileInputRefs.current[docCode] = el)}
                              type="file"
                              hidden
                              accept=".pdf"
                              onChange={(e) => handleFileSelect(e, docCode)}
                            />
                          </Button>
                          <Button
                            variant="outlined"
                            size="small"
                            startIcon={<FolderOpenIcon fontSize="small" />}
                            onClick={() => {
                              setEximPickerError('');
                              setEximPickerSlot({ code: docCode, name: row.name || ALL_DOC_TYPES[docCode] || docCode });
                            }}
                            title={
                              eximDocuments.length > 0
                                ? `Select from ${eximDocuments.length} Exim Export document(s)`
                                : 'Search a Job No first to load Exim Export documents'
                            }
                            sx={{ textTransform: 'none', borderRadius: '4px', fontSize: '0.75rem' }}
                          >
                            From Exim{eximDocuments.length > 0 ? ` (${eximDocuments.length})` : ''}
                          </Button>
                          <Typography variant="caption" sx={{ color: '#9e9e9e' }}>
                            No file chosen
                          </Typography>
                        </Box>
                      )}
                    </Box>
                  </TableCell>

                  <TableCell sx={{ textAlign: 'center' }}>
                    <IconButton
                      size="small"
                      color="error"
                      disabled={!uploadedFile}
                      onClick={() => handleRemoveFile(docCode, fileName)}
                    >
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </TableCell>
                </TableRow>
              );
            })}

            {/* Row for adding new custom document */}
            <TableRow sx={{ bgcolor: '#fcfcfc' }}>
              <TableCell>
                <FormControl fullWidth size="small" variant="standard">
                  <Select
                    displayEmpty
                    value={selectedNewType}
                    onChange={(e) => setSelectedNewType(e.target.value)}
                    sx={{ fontSize: '0.875rem' }}
                  >
                    <MenuItem value="" disabled>Select Document Type</MenuItem>
                    {Object.entries(ALL_DOC_TYPES)
                      .filter(([code]) => !mandatoryCodes.includes(code))
                      .map(([code, name]) => (
                        <MenuItem key={code} value={code}>{name}</MenuItem>
                      ))
                    }
                  </Select>
                </FormControl>
              </TableCell>
              <TableCell>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                  <Button
                    variant="contained"
                    component="label"
                    size="small"
                    disabled={!selectedNewType}
                    startIcon={<UploadIcon />}
                    sx={{
                      textTransform: 'none',
                      bgcolor: selectedNewType ? '#1a237e' : '#bdbdbd',
                      '&:hover': { bgcolor: '#121858' }
                    }}
                  >
                    Upload
                    <input
                      ref={(el) => (fileInputRefs.current.__custom__ = el)}
                      type="file"
                      hidden
                      accept=".pdf"
                      onChange={(e) => handleFileSelect(e, selectedNewType)}
                    />
                  </Button>
                  <Button
                    variant="outlined"
                    size="small"
                    disabled={!selectedNewType}
                    startIcon={<FolderOpenIcon fontSize="small" />}
                    onClick={() => {
                      setEximPickerError('');
                      setEximPickerSlot({ code: selectedNewType, name: ALL_DOC_TYPES[selectedNewType] || selectedNewType });
                    }}
                    sx={{ textTransform: 'none' }}
                  >
                    From Exim{eximDocuments.length > 0 ? ` (${eximDocuments.length})` : ''}
                  </Button>
                </Box>
              </TableCell>
              <TableCell />
            </TableRow>
          </TableBody>
        </Table>
      </TableContainer>

      <EximDocumentPicker
        open={Boolean(eximPickerSlot)}
        onClose={() => {
          setEximPickerSlot(null);
          setEximPickerError('');
        }}
        slotLabel={eximPickerSlot?.name || ''}
        documents={eximDocuments}
        busyUrl={eximPickerBusyUrl}
        error={eximPickerError}
        onSelectDocument={handleSelectEximDoc}
        onUploadLocal={
          eximPickerSlot
            ? () => {
                const isCustom = !mandatoryCodes.includes(eximPickerSlot.code);
                const inputEl = fileInputRefs.current[isCustom ? '__custom__' : eximPickerSlot.code];
                if (inputEl) inputEl.click();
              }
            : undefined
        }
      />
    </Box>
  );
};

export default Form13AttachmentSection;
