import React, { useMemo, useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Box,
  Typography,
  Chip,
  List,
  ListItem,
  ListItemText,
  IconButton,
  CircularProgress,
  Alert,
  InputAdornment,
  Divider,
} from "@mui/material";
import {
  Search as SearchIcon,
  Close as CloseIcon,
  OpenInNew as OpenInNewIcon,
  AttachFile as AttachFileIcon,
  CloudUpload as CloudUploadIcon,
  PictureAsPdf as PdfIcon,
  Image as ImageIcon,
} from "@mui/icons-material";

const SOURCE_COLORS = {
  eSanchit: { bgcolor: "#e3f2fd", color: "#1565c0" },
  Operation: { bgcolor: "#e8f5e9", color: "#2e7d32" },
  Job: { bgcolor: "#f3e5f5", color: "#6a1b9a" },
  "Job Doc": { bgcolor: "#fff3e0", color: "#e65100" },
  Custom: { bgcolor: "#eceff1", color: "#37474f" },
};

const EximDocumentPicker = ({
  open,
  onClose,
  slotLabel = "Attachment",
  documents = [],
  onSelectDocument,
  onUploadLocal,
  busyUrl = null,
  error = "",
}) => {
  const [search, setSearch] = useState("");

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter((doc) => {
      const hay = `${doc.displayName || ""} ${doc.name || ""} ${doc.source || ""} ${doc.docType || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [documents, search]);

  const handleClose = () => {
    if (busyUrl) return;
    setSearch("");
    onClose?.();
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="md"
      fullWidth
      PaperProps={{ sx: { borderRadius: 2 } }}
    >
      <DialogTitle
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          pb: 1.5,
        }}
      >
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 600, fontSize: "1.05rem" }}>
            Select Document from Exim Export
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Target slot: <strong>{slotLabel}</strong>
          </Typography>
        </Box>
        <IconButton size="small" onClick={handleClose} disabled={Boolean(busyUrl)}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <Divider />

      <DialogContent sx={{ pt: 2, pb: 1 }}>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        <TextField
          fullWidth
          size="small"
          placeholder="Search by document name, type, or source..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ mb: 1.5 }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" color="action" />
              </InputAdornment>
            ),
          }}
        />

        {documents.length === 0 ? (
          <Box sx={{ py: 5, textAlign: "center" }}>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              No documents found from Exim Export for this job.
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Search a Job No first or upload a PDF directly from your local device.
            </Typography>
          </Box>
        ) : filteredDocs.length === 0 ? (
          <Box sx={{ py: 4, textAlign: "center" }}>
            <Typography variant="body2" color="text.secondary">
              No documents match &ldquo;{search}&rdquo;.
            </Typography>
          </Box>
        ) : (
          <List
            dense
            sx={{
              maxHeight: 360,
              overflowY: "auto",
              border: "1px solid #e0e0e0",
              borderRadius: 1,
              p: 0,
            }}
          >
            {filteredDocs.map((doc, idx) => {
              const isBusy = busyUrl === doc.url;
              const badgeStyle = SOURCE_COLORS[doc.source] || SOURCE_COLORS.Custom;

              return (
                <ListItem
                  key={doc.id || doc.url}
                  divider={idx < filteredDocs.length - 1}
                  sx={{
                    py: 1.25,
                    px: 2,
                    display: "flex",
                    alignItems: "center",
                    gap: 1.5,
                    "&:hover": { bgcolor: "#f8fafc" },
                  }}
                >
                  <Box sx={{ display: "flex", alignItems: "center", color: doc.isPdf ? "#d32f2f" : "#1976d2" }}>
                    {doc.isPdf ? <PdfIcon fontSize="small" /> : <ImageIcon fontSize="small" />}
                  </Box>

                  <ListItemText
                    primary={
                      <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {doc.displayName}
                        </Typography>
                        <Chip
                          size="small"
                          label={doc.source}
                          sx={{
                            height: 20,
                            fontSize: "0.7rem",
                            fontWeight: 600,
                            ...badgeStyle,
                          }}
                        />
                        {doc.docType && (
                          <Chip
                            size="small"
                            variant="outlined"
                            label={doc.docType}
                            sx={{ height: 20, fontSize: "0.68rem" }}
                          />
                        )}
                      </Box>
                    }
                    secondary={
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{
                          display: "block",
                          maxWidth: 440,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                        title={doc.name}
                      >
                        {doc.name}
                      </Typography>
                    }
                    sx={{ my: 0, flex: 1, minWidth: 0 }}
                  />

                  <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexShrink: 0 }}>
                    <IconButton
                      size="small"
                      component="a"
                      href={doc.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open document in new tab"
                    >
                      <OpenInNewIcon fontSize="small" />
                    </IconButton>

                    <Button
                      variant="contained"
                      size="small"
                      disabled={Boolean(busyUrl)}
                      startIcon={isBusy ? <CircularProgress size={14} color="inherit" /> : <AttachFileIcon />}
                      onClick={() => onSelectDocument?.(doc)}
                      sx={{ textTransform: "none", minWidth: 88 }}
                    >
                      {isBusy ? "Fetching..." : "Attach"}
                    </Button>
                  </Box>
                </ListItem>
              );
            })}
          </List>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 1.5, justifyContent: "space-between" }}>
        {onUploadLocal ? (
          <Button
            variant="outlined"
            size="small"
            startIcon={<CloudUploadIcon />}
            disabled={Boolean(busyUrl)}
            onClick={() => {
              const cb = onUploadLocal;
              handleClose();
              cb();
            }}
            sx={{ textTransform: "none" }}
          >
            Upload from Local Device
          </Button>
        ) : (
          <span />
        )}

        <Button onClick={handleClose} disabled={Boolean(busyUrl)} sx={{ textTransform: "none" }}>
          Cancel
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default EximDocumentPicker;
