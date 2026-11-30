/**
 * SafeSteps Chat API Route (POST /api/chat)
 *
 * Multi-Agent Clinical Architecture:
 * 1. Rate Limiting Check: 15 req/min per IP.
 * 2. Validate: Parse & validate request payload with Zod.
 * 3. Auth & Persistence: Resolve user profile & conversation context.
 * 4. Safety Pipeline: Executes enforced 8-stage safety order via runSafetyPipeline():
 *    - Hard Pre-Filter: checkEmergency()
 *    - Clinical Knowledge Retrieval (RAG)
 *    - Multi-Agent / Triage reasoning
 *    - Hard Post-Filter: checkOutput() Guardrail
 *    - Verified Source Citation binding
 *    - Caldicott-compliant Telemetry logging
 * 5. Response: Return validated JSON response matching Level 1/2 contracts.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { createClient } from "@/lib/supabase/server";
import { cleanTitle } from "@/lib/conversations";
import { runSafetyPipeline } from "@/safety/pipeline";
import { checkEmergency } from "@/safety/emergency";
import { evaluateAndFlagConversation } from "@/review/flagging";
import {
  verifyImageMagicBytes,
  decodeBase64Image,
  checkImageRateLimit,
  sanitizeAndValidateImage,
} from "@/lib/imageValidation";

// Request schema: Max 20 messages, content 1-1000 chars after trimming
export const chatMessageSchema = z.object({
  role: z.enum(["user", "assistant"], {
    message: "Role must be either 'user' or 'assistant'.",
  }),
  content: z
    .string({ message: "Message content must be text." })
    .trim()
    .min(1, "Message content cannot be empty.")
    .max(1000, "Message content cannot exceed 1000 characters."),
}).strict();

export const chatRequestSchema = z.object({
  messages: z
    .array(chatMessageSchema, {
      message: "Messages must be an array of chat turns.",
    })
    .min(1, "Please provide at least one message.")
    .max(20, "Conversation history cannot exceed 20 messages."),
  conversationId: z.string().uuid().optional().nullable(),
  language: z.enum(["en", "ta", "hi"]).optional().default("en"),
  attachmentType: z.enum(["none", "image", "pdf"]).optional().default("none"),
  sourcePage: z.string().optional(),
  image: z
    .object({
      dataUrl: z.string().min(1, "Image dataUrl cannot be empty."),
      fileName: z.string().optional().default("photo.jpg"),
      fileSize: z.number().optional(),
    })
    .strict()
    .optional()
    .nullable(),
}).strict();

export async function POST(req: NextRequest) {
  try {
    // -----------------------------------------------------------------------
    // Step 0: Body parsing, Input Validation & Emergency Pre-Filter Exemption
    // -----------------------------------------------------------------------
    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON in request body. Please check your submission." },
        { status: 400 }
      );
    }

    const parseResult = chatRequestSchema.safeParse(rawBody);
    if (!parseResult.success) {
      const friendlyMessage =
        parseResult.error.issues[0]?.message ||
        "Invalid message format. Each message must be between 1 and 1000 characters.";
      return NextResponse.json({ error: friendlyMessage }, { status: 400 });
    }

    const { messages, conversationId, language, attachmentType, sourcePage, image } = parseResult.data;
    const activeLanguage = language || "en";
    const latestUserMessage = [...messages].reverse().find((m) => m.role === "user");

    // -----------------------------------------------------------------------
    // Auth & Persistent Conversation Handling (Signed-in users)
    // -----------------------------------------------------------------------
    let user: any = null;
    let supabase: any = null;
    let activeConversationId: string | null = null;
    let userProfile: any = null;

    try {
      supabase = await createClient();
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();
      user = authUser;
    } catch {
      // Guest chat session or session read error
    }

    // -----------------------------------------------------------------------
    // Shared Rate Limiting (15 req/min, keyed on user ID if signed in, IP otherwise)
    // Invariant: Emergency queries NEVER blocked by rate limiting.
    // -----------------------------------------------------------------------
    const clientIp = getClientIp(req.headers);
    const rateLimitKey = user ? user.id : clientIp;
    const isEmergency = latestUserMessage ? checkEmergency(latestUserMessage.content).isEmergency : false;

    if (!isEmergency) {
      const rateLimit = await checkRateLimit(rateLimitKey);
      if (!rateLimit.allowed) {
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((rateLimit.resetTime - Date.now()) / 1000)
        );
        return NextResponse.json(
          {
            error: "You're sending messages very quickly. Please wait a moment.",
            type: "rate_limit",
            retryAfter: retryAfterSeconds,
          },
          {
            status: 429,
            headers: {
              "Retry-After": retryAfterSeconds.toString(),
              "X-RateLimit-Limit": "15",
              "X-RateLimit-Remaining": "0",
              "X-RateLimit-Reset": Math.ceil(rateLimit.resetTime / 1000).toString(),
            },
          }
        );
      }
    }

    // -----------------------------------------------------------------------
    // Multimodal Image Verification & Rate Limiting (In-Memory Only)
    // -----------------------------------------------------------------------
    let imageBuffer: Buffer | undefined;
    let imageMimeType: string | undefined;

    if (image) {
      // 1. Rate Limiting Check: 10 images/hour for users, 3 images/hour for guests
      const isGuest = !user;
      const rateLimitIdentifier = user ? user.id : clientIp;
      const imgRateLimit = checkImageRateLimit(rateLimitIdentifier, isGuest);

      if (!imgRateLimit.allowed) {
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((imgRateLimit.resetTime - Date.now()) / 1000)
        );
        return NextResponse.json(
          {
            error: imgRateLimit.errorMessage,
            type: "rate_limit",
            retryAfter: retryAfterSeconds,
          },
          {
            status: 429,
            headers: {
              "Retry-After": retryAfterSeconds.toString(),
            },
          }
        );
      }

      // 2. Decode in-memory and check 5 MB payload limit
      const { buffer } = decodeBase64Image(image.dataUrl);
      if (buffer.length > 5 * 1024 * 1024) {
        return NextResponse.json(
          {
            error:
              "File is larger than 5 MB. To keep processing fast and safe, individual uploads are limited to 5 MB.",
          },
          { status: 400 }
        );
      }

      // 3. Verify magic bytes & scan image structure (strip metadata, cap pixel dimensions)
      const scanResult = sanitizeAndValidateImage(buffer);
      if (!scanResult.isValid || !scanResult.mimeType) {
        return NextResponse.json(
          {
            error:
              scanResult.error ||
              "This file type isn't supported. Please upload your photo as a JPG, PNG, or WebP document.",
          },
          { status: 400 }
        );
      }

      imageBuffer = scanResult.sanitizedBuffer || buffer;
      imageMimeType = scanResult.mimeType;
    }

    if (user && supabase) {
      try {
        // Fetch health profile to check personalization and review preferences
        const { data: profile } = await supabase
          .from("profiles")
          .select("age, sex, height_cm, weight_kg, pregnant, allergies, conditions, medicines, personalise, share_for_review")
          .eq("id", user.id)
          .single();
        userProfile = profile;

        if (conversationId) {
          // Verify on the server that the conversation belongs to the signed-in user
          const { data: existingConv } = await supabase
            .from("conversations")
            .select("id")
            .eq("id", conversationId)
            .eq("user_id", user.id)
            .single();

          if (existingConv) {
            activeConversationId = existingConv.id;
          }
        }

        if (!activeConversationId) {
          // Auto-title the conversation from the first user message (first 6 words, cleaned)
          const autoTitle = cleanTitle(latestUserMessage?.content);
          const { data: newConv } = await supabase
            .from("conversations")
            .insert({
              user_id: user.id,
              title: autoTitle,
              language: activeLanguage,
            })
            .select("id")
            .single();

          if (newConv) {
            activeConversationId = newConv.id;
          }
        }

        // Persist latest user message to the messages table
        if (activeConversationId && latestUserMessage) {
          await supabase.from("messages").insert({
            conversation_id: activeConversationId,
            user_id: user.id,
            role: "user",
            content: latestUserMessage.content,
          });
        }
      } catch (dbErr) {
        // SafeSteps non-blocking DB resilience: NEVER let DB errors fail triage
        const code = (dbErr as any)?.code || (dbErr as any)?.name || "DatabaseError";
        console.warn(`[SafeSteps DB Warning] Could not persist user message (Code: ${code})`);
      }
    }

    // -----------------------------------------------------------------------
    // Step 2: Enforced Safety Pipeline Turn (8-Stage Execution Order)
    // -----------------------------------------------------------------------
    const turnResult = await runSafetyPipeline({
      messages,
      conversationId: activeConversationId || conversationId,
      language: activeLanguage,
      userId: user?.id || null,
      userProfile,
      supabaseClient: supabase,
      clientIp,
      attachmentType: image ? "image" : attachmentType,
      sourcePage,
      imageBuffer,
      imageMimeType,
      imageFileName: image?.fileName,
    });

    // -----------------------------------------------------------------------
    // Step 3: Human-in-the-Loop Review Flagging Evaluation
    // Only runs for opted-in non-guest users with share_for_review === true
    // -----------------------------------------------------------------------
    try {
      if (user && activeConversationId && userProfile?.share_for_review) {
        const fullTranscript = [...messages];
        const assistantText =
          turnResult && 'message' in turnResult && turnResult.message
            ? (turnResult.message as string)
            : turnResult && 'headline' in turnResult && turnResult.headline
            ? `${turnResult.headline}: ${(turnResult as any).suggests || ''}`
            : '';

        if (assistantText) {
          fullTranscript.push({
            role: 'assistant',
            content: assistantText,
          });
        }

        await evaluateAndFlagConversation({
          userId: user.id,
          isGuest: false,
          shareForReview: Boolean(userProfile.share_for_review),
          conversationId: activeConversationId,
          messages: fullTranscript,
          userProfile: {
            age: userProfile.age,
            sex: userProfile.sex,
            full_name: user.user_metadata?.full_name || null,
            email: user.email,
          },
          turnResult: turnResult as any,
          language: activeLanguage,
          supabaseClient: supabase,
        });
      }
    } catch (flagErr) {
      console.warn('[SafeSteps Review Warning] Post-turn review evaluation notice:', flagErr);
    }

    return NextResponse.json(turnResult, { status: 200 });
  } catch (err: unknown) {
    // -----------------------------------------------------------------------
    // Error Handling: Log error type only, NEVER log user content or API key
    // -----------------------------------------------------------------------
    const errorObj = err instanceof Error ? err : new Error(String(err));
    const errorName = errorObj.name || "UnknownError";
    const errorMessage = errorObj.message || "";

    console.error(`[SafeSteps API Error] Type: ${errorName}`);

    // Rate limit or quota exceeded (HTTP 429)
    const isRateLimit =
      errorName === "RateLimitError" ||
      errorMessage.includes("429") ||
      errorMessage.includes("RESOURCE_EXHAUSTED") ||
      errorMessage.toLowerCase().includes("quota");

    if (isRateLimit) {
      return NextResponse.json(
        { error: "Service is temporarily busy. Please wait a moment and try again." },
        { status: 429 }
      );
    }

    // Request timeout
    const isTimeout =
      errorName === "TimeoutError" ||
      errorName === "AbortError" ||
      errorMessage.toLowerCase().includes("timeout") ||
      errorMessage.toLowerCase().includes("abort");

    if (isTimeout) {
      return NextResponse.json(
        { error: "The request took too long to complete. Please try again." },
        { status: 504 }
      );
    }

    // Default error response
    return NextResponse.json(
      { error: "Sorry, something went wrong. Please try again." },
      { status: 500 }
    );
  }
}
