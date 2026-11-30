/**
 * SafeSteps Lab Report File Validation & Byte (Magic Number) Verification
 *
 * Verifies file authenticity by directly inspecting the file's binary header
 * (magic numbers) to prevent file extension spoofing or malicious MIME headers.
 * Permitted formats: PDF, JPEG, PNG. Max size: 5 MB.
 */

import {
  sanitizeAndValidateImage,
  scanPdfStructure,
  MAX_PIXEL_DIMENSION,
} from "@/lib/uploadScanner";

export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export type SupportedFileType = "application/pdf" | "image/jpeg" | "image/png";

export interface FileValidationResult {
  valid: boolean;
  mimeType: SupportedFileType | null;
  error?: string;
  sanitizedBuffer?: Buffer;
}

/**
 * Validates a file buffer using binary magic numbers, size checks,
 * image metadata stripping/dimension capping, and PDF security screening.
 */
export function validateReportFileBytes(
  buffer: Buffer | Uint8Array,
  reportedName?: string
): FileValidationResult {
  if (!buffer || buffer.length === 0) {
    return {
      valid: false,
      mimeType: null,
      error: "The uploaded file is empty. Please select a valid document.",
    };
  }

  // 1. File size check (max 5 MB)
  if (buffer.length > MAX_FILE_SIZE_BYTES) {
    const sizeMb = (buffer.length / (1024 * 1024)).toFixed(1);
    return {
      valid: false,
      mimeType: null,
      error: `File is larger than 5 MB (${sizeMb} MB). To keep processing fast and safe, individual uploads are limited to 5 MB per document.`,
    };
  }

  // 2. Binary Magic Number Inspection
  if (buffer.length < 4) {
    return {
      valid: false,
      mimeType: null,
      error: "The file appears damaged or incomplete. Please upload a clear photo or PDF.",
    };
  }

  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);

  // ---------------------------------------------------------------------------
  // PNG Inspection & Sanitization
  // ---------------------------------------------------------------------------
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    const imgScan = sanitizeAndValidateImage(buf);
    if (!imgScan.isValid) {
      return {
        valid: false,
        mimeType: null,
        error: imgScan.error || "Corrupted or invalid PNG image.",
      };
    }
    return {
      valid: true,
      mimeType: "image/png",
      sanitizedBuffer: imgScan.sanitizedBuffer,
    };
  }

  // ---------------------------------------------------------------------------
  // JPEG / JPG Inspection & Sanitization
  // ---------------------------------------------------------------------------
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    const imgScan = sanitizeAndValidateImage(buf);
    if (!imgScan.isValid) {
      return {
        valid: false,
        mimeType: null,
        error: imgScan.error || "Corrupted or invalid JPEG image.",
      };
    }
    return {
      valid: true,
      mimeType: "image/jpeg",
      sanitizedBuffer: imgScan.sanitizedBuffer,
    };
  }

  // ---------------------------------------------------------------------------
  // PDF Inspection & Structural Security Scanning
  // ---------------------------------------------------------------------------
  if (
    buf[0] === 0x25 &&
    buf[1] === 0x50 &&
    buf[2] === 0x44 &&
    buf[3] === 0x46
  ) {
    const pdfScan = scanPdfStructure(buf);
    if (!pdfScan.isValid) {
      return {
        valid: false,
        mimeType: null,
        error: pdfScan.error || "PDF security check failed.",
      };
    }
    return { valid: true, mimeType: "application/pdf", sanitizedBuffer: buf };
  }

  // Rejected - Not a supported type
  const filename = reportedName ? ` "${reportedName}"` : "";
  return {
    valid: false,
    mimeType: null,
    error: `This file type isn't supported. Please upload your report${filename} as a PDF, JPG, or PNG document, or paste the text instead.`,
  };
}
