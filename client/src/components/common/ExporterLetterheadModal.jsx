import React, { useEffect, useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Box,
  Typography,
  IconButton,
  Divider,
  Alert,
  Chip,
  Paper,
  Stack,
  CircularProgress,
} from "@mui/material";
import {
  Close as CloseIcon,
  CloudUpload as UploadIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  Download as DownloadIcon,
  Add as AddIcon,
} from "@mui/icons-material";

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB per image (keeps localStorage healthy)

const readFileAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error(`Failed to read "${file.name}"`));
    reader.readAsDataURL(file);
  });

const makeKey = (name) => {
  const slug = String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return `custom_${slug || "exporter"}_${Date.now().toString(36)}`;
};

const ImageSlot = ({ label, helper, value, onChange, onClear, required = false }) => {
  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      onChange(null, `Please select a PNG, JPG, or WEBP image for ${label}.`);
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      onChange(null, `${label} image is too large (${(file.size / 1024 / 1024).toFixed(2)} MB). Please use an image under 2 MB.`);
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      onChange(dataUrl, "");
    } catch (err) {
      onChange(null, err.message);
    }
  };

  return (
    <Paper
      variant="outlined"
      sx={{
        p: 1.5,
        flex: 1,
        minWidth: 200,
        display: "flex",
        flexDirection: "column",
        gap: 1,
        borderRadius: 1.5,
        bgcolor: value ? "#f8fafc" : "#ffffff",
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {label}
          {required && <span style={{ color: "#d32f2f", marginLeft: 3 }}>*</span>}
        </Typography>
        {value && (
          <IconButton size="small" color="error" onClick={onClear} title={`Remove ${label}`}>
            <DeleteIcon fontSize="small" />
          </IconButton>
        )}
      </Box>

      {value ? (
        <Box
          sx={{
            height: 78,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            border: "1px solid #e2e8f0",
            borderRadius: 1,
            bgcolor: "#ffffff",
            p: 0.5,
            overflow: "hidden",
          }}
        >
          <img
            src={value}
            alt={`${label} preview`}
            style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
          />
        </Box>
      ) : (
        <Button
          component="label"
          variant="outlined"
          size="small"
          startIcon={<UploadIcon fontSize="small" />}
          sx={{
            height: 78,
            borderStyle: "dashed",
            textTransform: "none",
            flexDirection: "column",
            gap: 0.25,
          }}
        >
          <span>Upload {label}</span>
          <Typography variant="caption" color="text.secondary">
            {helper}
          </Typography>
          <input type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={handleFile} />
        </Button>
      )}
    </Paper>
  );
};

const ExporterLetterheadModal = ({
  open,
  onClose,
  customExporters = [],
  onSaveExporters,
  onDownloadWithExporter,
}) => {
  const [editingKey, setEditingKey] = useState(null);
  const [label, setLabel] = useState("");
  const [head, setHead] = useState(null);
  const [foot, setFoot] = useState(null);
  const [sign, setSign] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const resetForm = () => {
    setEditingKey(null);
    setLabel("");
    setHead(null);
    setFoot(null);
    setSign(null);
    setError("");
  };

  useEffect(() => {
    if (!open) resetForm();
  }, [open]);

  const handleEdit = (exp) => {
    setEditingKey(exp.key);
    setLabel(exp.label || "");
    setHead(exp.head || null);
    setFoot(exp.foot || null);
    setSign(exp.sign || null);
    setError("");
  };

  const handleDelete = (key) => {
    setError("");
    try {
      const next = customExporters.filter((e) => e.key !== key);
      onSaveExporters(next);
      if (editingKey === key) resetForm();
    } catch (err) {
      setError(err.message);
    }
  };

  const validateAndBuild = () => {
    const trimmed = label.trim();
    if (!trimmed) {
      setError("Please enter an exporter name.");
      return null;
    }
    if (!head && !foot && !sign) {
      setError("Please attach at least one image (Header, Footer, or Signature).");
      return null;
    }

    const dup = customExporters.find(
      (e) => e.label.trim().toLowerCase() === trimmed.toLowerCase() && e.key !== editingKey
    );
    if (dup) {
      setError(`An exporter named "${trimmed}" already exists.`);
      return null;
    }

    return {
      key: editingKey || makeKey(trimmed),
      label: trimmed,
      head: head || null,
      foot: foot || null,
      sign: sign || null,
      isCustom: true,
    };
  };

  const persistExporter = (record) => {
    const next = editingKey
      ? customExporters.map((e) => (e.key === editingKey ? record : e))
      : [...customExporters, record];
    onSaveExporters(next);
    return record;
  };

  const handleSaveOnly = () => {
    setError("");
    const record = validateAndBuild();
    if (!record) return;
    try {
      persistExporter(record);
      resetForm();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveAndDownload = async () => {
    setError("");
    const record = validateAndBuild();
    if (!record) return;
    setBusy(true);
    try {
      persistExporter(record);
      if (onDownloadWithExporter) {
        await onDownloadWithExporter(record);
      }
      resetForm();
      onClose?.();
    } catch (err) {
      setError(err.message || "Failed to save or download VGM letter.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="md" fullWidth>
      <DialogTitle
        sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", pb: 1 }}
      >
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 600, fontSize: "1.05rem" }}>
            {editingKey ? "Edit Exporter Letterhead" : "Add New Exporter Letterhead"}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Attach Header, Footer, and Signature images once — then download the VGM letter anytime without changing code.
          </Typography>
        </Box>
        <IconButton size="small" onClick={onClose} disabled={busy}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <Divider />

      <DialogContent sx={{ pt: 2 }}>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        <TextField
          fullWidth
          size="small"
          label="Exporter Name"
          placeholder="e.g., Baroda Hi-Tech Alloys Pvt. Ltd."
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          sx={{ mb: 2 }}
        />

        <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", mb: 2 }}>
          <ImageSlot
            label="Header"
            helper="PNG/JPG • max 2 MB"
            value={head}
            onChange={(val, err) => {
              if (err) setError(err);
              else {
                setError("");
                setHead(val);
              }
            }}
            onClear={() => setHead(null)}
          />
          <ImageSlot
            label="Footer"
            helper="PNG/JPG • optional"
            value={foot}
            onChange={(val, err) => {
              if (err) setError(err);
              else {
                setError("");
                setFoot(val);
              }
            }}
            onClear={() => setFoot(null)}
          />
          <ImageSlot
            label="Signature"
            helper="PNG/JPG • max 2 MB"
            value={sign}
            onChange={(val, err) => {
              if (err) setError(err);
              else {
                setError("");
                setSign(val);
              }
            }}
            onClear={() => setSign(null)}
          />
        </Box>

        <Stack direction="row" spacing={1.5} sx={{ mb: 3, flexWrap: "wrap" }}>
          <Button
            variant="outlined"
            startIcon={<AddIcon />}
            onClick={handleSaveOnly}
            disabled={busy}
            sx={{ textTransform: "none" }}
          >
            {editingKey ? "Update Exporter" : "Save Exporter"}
          </Button>
          <Button
            variant="contained"
            startIcon={busy ? <CircularProgress size={16} color="inherit" /> : <DownloadIcon />}
            onClick={handleSaveAndDownload}
            disabled={busy}
            sx={{ textTransform: "none" }}
          >
            {busy ? "Generating..." : "Save & Download VGM Letter"}
          </Button>
          {editingKey && (
            <Button onClick={resetForm} disabled={busy} sx={{ textTransform: "none" }}>
              Cancel Edit
            </Button>
          )}
        </Stack>

        <Divider sx={{ mb: 2 }} />

        <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1 }}>
          Saved Custom Exporters ({customExporters.length})
        </Typography>

        {customExporters.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No custom exporters added yet. Fill in the form above to add one.
          </Typography>
        ) : (
          <Stack spacing={1} sx={{ maxHeight: 220, overflowY: "auto" }}>
            {customExporters.map((exp) => (
              <Paper
                key={exp.key}
                variant="outlined"
                sx={{
                  px: 1.5,
                  py: 1,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 1,
                }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                    {exp.label}
                  </Typography>
                  <Box sx={{ display: "flex", gap: 0.5, mt: 0.5, flexWrap: "wrap" }}>
                    {exp.head && <Chip size="small" label="Header" color="primary" variant="outlined" sx={{ height: 20, fontSize: "0.7rem" }} />}
                    {exp.foot && <Chip size="small" label="Footer" color="success" variant="outlined" sx={{ height: 20, fontSize: "0.7rem" }} />}
                    {exp.sign && <Chip size="small" label="Sign" color="secondary" variant="outlined" sx={{ height: 20, fontSize: "0.7rem" }} />}
                  </Box>
                </Box>

                <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, flexShrink: 0 }}>
                  <Button
                    size="small"
                    variant="contained"
                    startIcon={<DownloadIcon fontSize="small" />}
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      setError("");
                      try {
                        await onDownloadWithExporter?.(exp);
                      } catch (err) {
                        setError(err.message || "Failed to generate PDF.");
                      } finally {
                        setBusy(false);
                      }
                    }}
                    sx={{ textTransform: "none" }}
                  >
                    Download
                  </Button>
                  <IconButton size="small" onClick={() => handleEdit(exp)} title="Edit" disabled={busy}>
                    <EditIcon fontSize="small" />
                  </IconButton>
                  <IconButton size="small" color="error" onClick={() => handleDelete(exp.key)} title="Delete" disabled={busy}>
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                </Box>
              </Paper>
            ))}
          </Stack>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 1.5 }}>
        <Button onClick={onClose} disabled={busy} sx={{ textTransform: "none" }}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default ExporterLetterheadModal;
