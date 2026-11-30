/**
 * SafeSteps Server-Side Image Binary Verification & Rate Limiting
 *
 * Enforces hard security boundaries:
 * 1. Byte-level verification: Checks magic numbers to verify actual image format (JPEG, PNG, WebP)
 *    and prevents extension/MIME spoofing.
 * 2. Strict ephemeral handling: In-memory processing only; never saved to disk or persistent storage.
 * 3. Dual-tier rate limiting: 10 images/hour for registered users, 3 images/hour for guests.
 */

export {
  sanitizeAndValidateImage,
  scanPdfStructure,
  MAX_PIXEL_DIMENSION,
  type ImageScanResult,
  type PdfScanResult,
} from "./uploadScanner";

export interface MagicByteVerificationResult {
  isValid: boolean;
  mimeType?: "image/jpeg" | "image/png" | "image/webp";
  error?: string;
}

/**
 * Validates the true file type from its binary magic numbers (header bytes).
 * Supports:
 * - JPEG: FF D8 FF
 * - PNG: 89 50 4E 47 0D 0A 1A 0A
 * - WebP: 52 49 46 46 (RIFF) ... offset 8: 57 45 42 50 (WEBP)
 */
export function verifyImageMagicBytes(buffer: Buffer | Uint8Array): MagicByteVerificationResult {
  if (!buffer || buffer.length < 12) {
    return {
      isValid: false,
      error: "File is too small or empty to be a valid image.",
    };
  }

  // 1. JPEG check: Starts with FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { isValid: true, mimeType: "image/jpeg" };
  }

  // 2. PNG check: Starts with 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { isValid: true, mimeType: "image/png" };
  }

  // 3. WebP check: Starts with RIFF (52 49 46 46) and offset 8 has WEBP (57 45 42 50)
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { isValid: true, mimeType: "image/webp" };
  }

  return {
    isValid: false,
    error: "File content does not match allowed image formats (JPEG, PNG, WebP).",
  };
}

/**
 * Decodes base64 data string (with or without data:image/...;base64, prefix) into a Buffer.
 */
export function decodeBase64Image(dataString: string): { buffer: Buffer; mimeType?: string } {
  let cleanBase64 = dataString;
  let inferredMime: string | undefined;

  const matches = dataString.match(/^data:([a-zA-Z0-9]+\/[a-zA-Z0-9-.+]+);base64,(.+)$/);
  if (matches) {
    inferredMime = matches[1];
    cleanBase64 = matches[2];
  }

  const buffer = Buffer.from(cleanBase64, "base64");
  return { buffer, mimeType: inferredMime };
}

// -----------------------------------------------------------------------------
// Image Rate Limiting
// - 10 images / hour per registered user
// - 3 images / hour per guest (keyed by IP)
// -----------------------------------------------------------------------------

export const REGISTERED_USER_IMAGE_LIMIT_PER_HOUR = 10;
export const GUEST_USER_IMAGE_LIMIT_PER_HOUR = 3;
export const ONE_HOUR_MS = 60 * 60 * 1000;

interface RateLimitBucket {
  timestamps: number[];
}

const imageRateLimitStore = new Map<string, RateLimitBucket>();

export interface ImageRateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetTime: number;
  isGuest: boolean;
  errorMessage?: string;
}

/**
 * Checks and records image rate limit for a user or guest.
 *
 * @param identifier User ID (for signed-in user) or client IP (for guest)
 * @param isGuest Whether the caller is an unauthenticated guest
 * @param now Current timestamp in ms (defaults to Date.now())
 */
export function checkImageRateLimit(
  identifier: string,
  isGuest: boolean,
  now = Date.now()
): ImageRateLimitResult {
  const limit = isGuest ? GUEST_USER_IMAGE_LIMIT_PER_HOUR : REGISTERED_USER_IMAGE_LIMIT_PER_HOUR;
  const keyPrefix = isGuest ? "guest:" : "user:";
  const storeKey = `${keyPrefix}${identifier}`;

  const bucket = imageRateLimitStore.get(storeKey) || { timestamps: [] };

  // Evict timestamps older than 1 hour (sliding window)
  const windowStart = now - ONE_HOUR_MS;
  bucket.timestamps = bucket.timestamps.filter((t) => t > windowStart);

  if (bucket.timestamps.length >= limit) {
    const oldestTimestamp = bucket.timestamps[0];
    const resetTime = oldestTimestamp + ONE_HOUR_MS;

    const friendlyError = isGuest
      ? "Guest upload limit reached: guests can upload up to 3 photos per hour. Please sign in to continue or try again later."
      : "Photo upload limit reached: you can upload up to 10 photos per hour. Please wait a moment before uploading another photo.";

    return {
      allowed: false,
      limit,
      remaining: 0,
      resetTime,
      isGuest,
      errorMessage: friendlyError,
    };
  }

  // Consume 1 token
  bucket.timestamps.push(now);
  imageRateLimitStore.set(storeKey, bucket);

  const remaining = Math.max(0, limit - bucket.timestamps.length);
  const resetTime = bucket.timestamps[0] + ONE_HOUR_MS;

  return {
    allowed: true,
    limit,
    remaining,
    resetTime,
    isGuest,
  };
}

/**
 * Reset helper for unit testing.
 */
export function resetImageRateLimits(): void {
  imageRateLimitStore.clear();
}
