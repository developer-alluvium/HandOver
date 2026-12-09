import axios from "axios";

/**
 * Download an external S3/HTTP document and return base64 + metadata for ODeX attachments.
 * Rejects non-HTTP URLs and HTML/XML error responses so invalid payloads never reach ODeX.
 */
export async function fetchDocumentBase64(url) {
  if (!url || typeof url !== "string" || !/^https?:\/\//i.test(url.trim())) {
    const err = new Error("A valid http/https URL is required");
    err.statusCode = 400;
    throw err;
  }

  const response = await axios.get(url.trim(), {
    responseType: "arraybuffer",
    timeout: 25000,
    maxContentLength: 10 * 1024 * 1024,
  });

  const buffer = Buffer.from(response.data);
  const rawContentType = String(response.headers["content-type"] || "")
    .split(";")[0]
    .trim()
    .toLowerCase();

  const isPdfMagic = buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  const isImageMime = rawContentType.startsWith("image/");
  const isPdfMime = rawContentType === "application/pdf";

  if (!isPdfMagic && !isPdfMime && !isImageMime) {
    const err = new Error(`Unsupported document content-type: ${rawContentType || "unknown"}`);
    err.statusCode = 422;
    throw err;
  }

  const base64 = buffer.toString("base64");
  return {
    base64,
    contentType: isPdfMagic ? "application/pdf" : rawContentType || "application/pdf",
    size: buffer.length,
    isPdf: isPdfMagic || base64.startsWith("JVBERi"),
  };
}
