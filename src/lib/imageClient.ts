/**
 * SafeSteps Client-Side Image Sanitizer & EXIF Stripper
 *
 * Implements client-side privacy-by-design for multimodal chat:
 * 1. Validates format: Accepts JPG, PNG, and WebP only.
 * 2. Validates size: Hard 5 MB limit.
 * 3. Strips EXIF metadata: Renders image to an in-memory HTML5 Canvas and re-encodes,
 *    stripping all location, GPS, camera, and device identifiers before upload.
 * 4. Downscales: Resizes longest side to a maximum of 1600 px (preserving aspect ratio).
 */

export const MAX_IMAGE_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMAGE_DIMENSION_PX = 1600; // 1600 px longest side
export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export type ImageClientErrorCode = "WRONG_TYPE" | "TOO_LARGE" | "UNREADABLE";

export interface ImageClientError {
  code: ImageClientErrorCode;
  headline: string;
  message: string;
  badge: string;
}

export interface ProcessedClientImage {
  dataUrl: string;
  base64Data: string;
  mimeType: string;
  fileName: string;
  originalSizeBytes: number;
  processedSizeBytes: number;
  width: number;
  height: number;
}

/**
 * Validates file type and size against SafeSteps constraints.
 */
export function validateImageFile(file: File): ImageClientError | null {
  // Check MIME type
  const isAllowedMime = ALLOWED_IMAGE_MIME_TYPES.includes(
    file.type.toLowerCase() as AllowedImageMimeType
  );
  const hasAllowedExt = /\.(jpe?g|png|webp)$/i.test(file.name);

  if (!isAllowedMime && !hasAllowedExt) {
    return {
      code: "WRONG_TYPE",
      badge: "Unrecognized format",
      headline: "This file type isn't supported",
      message:
        "Please upload your photo as a JPG, PNG, or WebP document (up to 5 MB). If you have a different format, you can safely copy and paste the clinical text instead.",
    };
  }

  // Check file size
  if (file.size > MAX_IMAGE_FILE_SIZE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      code: "TOO_LARGE",
      badge: `${sizeMb} MB (Exceeds 5 MB limit)`,
      headline: "File is larger than 5 MB",
      message:
        "To keep processing fast and safe, individual uploads are limited to 5 MB per document. Try uploading a compressed or smaller photo.",
    };
  }

  return null;
}

/**
 * Strips EXIF metadata and resizes image to max 1600px longest dimension using Canvas.
 */
export async function sanitizeAndResizeImage(
  file: File
): Promise<{ image: ProcessedClientImage | null; error: ImageClientError | null }> {
  const validationError = validateImageFile(file);
  if (validationError) {
    return { image: null, error: validationError };
  }

  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve({
        image: null,
        error: {
          code: "UNREADABLE",
          badge: "Browser Required",
          headline: "We couldn't read this clearly",
          message: "Image sanitization must run in a browser environment.",
        },
      });
      return;
    }

    const reader = new FileReader();

    reader.onerror = () => {
      resolve({
        image: null,
        error: {
          code: "UNREADABLE",
          badge: "Unclear image",
          headline: "We couldn't read this clearly",
          message:
            "Lighting or camera angle made details difficult to analyze reliably. Please upload a clearer photo taken in bright light flat from above.",
        },
      });
    };

    reader.onload = (e) => {
      const rawDataUrl = e.target?.result as string;
      if (!rawDataUrl) {
        resolve({
          image: null,
          error: {
            code: "UNREADABLE",
            badge: "Unclear image",
            headline: "We couldn't read this clearly",
            message: "Unable to read image file data.",
          },
        });
        return;
      }

      const img = new Image();

      img.onerror = () => {
        resolve({
          image: null,
          error: {
            code: "UNREADABLE",
            badge: "Corrupted file",
            headline: "We couldn't read this clearly",
            message:
              "The image file appears corrupted or unreadable. Please try a different photo.",
          },
        });
      };

      img.onload = () => {
        try {
          let { width, height } = img;

          // Compute scaled dimensions preserving aspect ratio
          if (width > MAX_IMAGE_DIMENSION_PX || height > MAX_IMAGE_DIMENSION_PX) {
            if (width > height) {
              height = Math.round((height * MAX_IMAGE_DIMENSION_PX) / width);
              width = MAX_IMAGE_DIMENSION_PX;
            } else {
              width = Math.round((width * MAX_IMAGE_DIMENSION_PX) / height);
              height = MAX_IMAGE_DIMENSION_PX;
            }
          }

          // Create off-screen canvas to redraw raster pixels (strips all EXIF)
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;

          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve({
              image: null,
              error: {
                code: "UNREADABLE",
                badge: "Rendering Error",
                headline: "We couldn't read this clearly",
                message: "Canvas 2D context is not available for image processing.",
              },
            });
            return;
          }

          // Clean background fill
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);

          // Determine target MIME type (preserve PNG if transparency, else JPEG)
          const targetMime = file.type === "image/png" ? "image/png" : "image/jpeg";
          const quality = targetMime === "image/jpeg" ? 0.88 : undefined;
          const sanitizedDataUrl = canvas.toDataURL(targetMime, quality);
          const base64Data = sanitizedDataUrl.split(",")[1] || "";
          const approxBytes = Math.round((base64Data.length * 3) / 4);

          resolve({
            image: {
              dataUrl: sanitizedDataUrl,
              base64Data,
              mimeType: targetMime,
              fileName: file.name,
              originalSizeBytes: file.size,
              processedSizeBytes: approxBytes,
              width,
              height,
            },
            error: null,
          });
        } catch (err: any) {
          resolve({
            image: null,
            error: {
              code: "UNREADABLE",
              badge: "Processing Error",
              headline: "We couldn't read this clearly",
              message:
                err?.message ||
                "Failed to process and sanitize image. Please try another photo.",
            },
          });
        }
      };

      img.src = rawDataUrl;
    };

    reader.readAsDataURL(file);
  });
}

/**
 * Formats file size in readable KB or MB.
 */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
