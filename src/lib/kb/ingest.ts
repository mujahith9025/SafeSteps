/**
 * SafeSteps Knowledge Base Ingestion Pipeline (Shared Module)
 * src/lib/kb/ingest.ts
 *
 * Shared by both the CLI ingestion script (scripts/ingest-kb.ts)
 * and the Admin Web Console (/admin/knowledge and /api/admin/knowledge).
 *
 * Enforces:
 * - Maximum file size 200 KB (.md or .txt only).
 * - Mandatory licence note field validation before indexing.
 * - 500-800 character chunking with ~100 characters overlap.
 * - Vector embeddings generation via Gemini embedding model.
 * - Per-document status tracking ('indexed', 'processing', 'failed').
 */

import { GoogleGenAI } from '@google/genai';

export const EXPECTED_DIMENSION = 768;
export const DEFAULT_EMBEDDING_MODEL = 'gemini-embedding-001';
export const MAX_KB_FILE_SIZE = 200 * 1024; // 200 KB limit per prompt requirement

export interface KbFrontMatter {
  title: string;
  source_name: string;
  source_url: string;
  language: 'en' | 'ta' | 'hi';
  licence_note?: string | null; // Mandatory for governance before indexing
}

export interface TextChunk {
  content: string;
  chunk_index: number;
  metadata: {
    heading: string;
    char_count: number;
    title: string;
    source_name: string;
    source_url: string;
  };
}

export interface IngestValidationResult {
  valid: boolean;
  error?: string;
  frontMatter?: KbFrontMatter;
  body?: string;
}

/**
 * Validates document metadata, file size, and mandatory licence notice.
 */
export function validateKbDocument(params: {
  fileName: string;
  fileSize: number;
  content: string;
  metadata: {
    title?: string;
    source_name?: string;
    source_url?: string;
    language?: string;
    licence_note?: string;
  };
}): IngestValidationResult {
  const { fileName, fileSize, content, metadata } = params;

  // 1. File extension validation
  const lowerName = fileName.toLowerCase();
  if (!lowerName.endsWith('.md') && !lowerName.endsWith('.txt')) {
    return {
      valid: false,
      error: 'Invalid file format. Only Markdown (.md) and plain text (.txt) files are accepted.',
    };
  }

  // 2. File size validation (Max 200 KB)
  if (fileSize > MAX_KB_FILE_SIZE) {
    return {
      valid: false,
      error: `File size exceeds the 200 KB limit (current size: ${(fileSize / 1024).toFixed(1)} KB). Please provide a smaller document.`,
    };
  }

  // 3. Content emptiness check
  if (!content || content.trim().length === 0) {
    return {
      valid: false,
      error: 'The uploaded file content is empty.',
    };
  }

  // 4. Metadata validation
  const title = (metadata.title || '').trim();
  const source_name = (metadata.source_name || '').trim();
  const source_url = (metadata.source_url || '').trim();
  const licence_note = (metadata.licence_note || '').trim();
  const language = metadata.language === 'ta' || metadata.language === 'hi' ? metadata.language : 'en';

  if (!title) {
    return { valid: false, error: 'Document Title is required.' };
  }
  if (!source_name) {
    return { valid: false, error: 'Source Organization / Publisher is required.' };
  }
  if (!source_url) {
    return { valid: false, error: 'Canonical Source URL is required.' };
  }

  // Requirement: Validate that the licence note field is filled in before indexing
  if (!licence_note || licence_note.length < 5) {
    return {
      valid: false,
      error: 'A valid Licence / Copyright governance note is required before indexing (e.g. "Crown Copyright / Open Government Licence v3.0" or "NICE Clinical Knowledge Summary Attribution").',
    };
  }

  return {
    valid: true,
    frontMatter: {
      title,
      source_name,
      source_url,
      language,
      licence_note,
    },
    body: content.trim(),
  };
}

/**
 * Parses YAML front matter from a Markdown or Text document.
 */
export function parseFrontMatter(fileContent: string): {
  frontMatter: KbFrontMatter | null;
  body: string;
} {
  const match = fileContent.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { frontMatter: null, body: fileContent };
  }

  const rawYaml = match[1];
  const body = match[2].trim();
  const data: Record<string, string> = {};

  for (const line of rawYaml.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx > 0) {
      const key = trimmed.substring(0, colonIdx).trim();
      let val = trimmed.substring(colonIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      data[key] = val;
    }
  }

  if (!data.title || !data.source_name || !data.source_url) {
    return { frontMatter: null, body };
  }

  const lang = data.language === 'ta' || data.language === 'hi' ? data.language : 'en';

  return {
    frontMatter: {
      title: data.title.trim(),
      source_name: data.source_name.trim(),
      source_url: data.source_url.trim(),
      language: lang,
      licence_note: data.licence_note?.trim() || '',
    },
    body,
  };
}

/**
 * Splits document body into 500-800 character chunks with ~100 characters overlap.
 * Preserves section headings in each chunk's metadata.
 */
export function chunkMarkdown(
  text: string,
  frontMatter: KbFrontMatter,
  minChunkSize = 500,
  maxChunkSize = 800,
  targetOverlap = 100
): TextChunk[] {
  const chunks: TextChunk[] = [];
  const lines = text.split(/\r?\n/);

  type Block = { heading: string; text: string };
  const blocks: Block[] = [];
  let currentHeading = frontMatter.title;
  let currentParagraphLines: string[] = [];

  const flushParagraph = () => {
    if (currentParagraphLines.length > 0) {
      const p = currentParagraphLines.join('\n').trim();
      if (p.length > 0) {
        blocks.push({ heading: currentHeading, text: p });
      }
      currentParagraphLines = [];
    }
  };

  for (const line of lines) {
    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      currentHeading = headingMatch[1].trim();
      blocks.push({ heading: currentHeading, text: `## ${currentHeading}` });
      continue;
    }

    if (line.trim().length === 0) {
      flushParagraph();
    } else {
      currentParagraphLines.push(line);
    }
  }
  flushParagraph();

  let currentBuffer = '';
  let activeHeading = frontMatter.title;
  let chunkIndex = 0;

  for (const block of blocks) {
    if (block.text.startsWith('## ')) {
      if (currentBuffer.trim().length > 0) {
        const content = currentBuffer.trim();
        chunks.push({
          content,
          chunk_index: chunkIndex++,
          metadata: {
            heading: activeHeading,
            char_count: content.length,
            title: frontMatter.title,
            source_name: frontMatter.source_name,
            source_url: frontMatter.source_url,
          },
        });
        currentBuffer = '';
      }
      activeHeading = block.heading;
      continue;
    }

    let blockFragments: string[] = [block.text];
    if (block.text.length > maxChunkSize) {
      blockFragments = block.text.match(/[^.!?]+[.!?]+(\s+|$)/g) || [block.text];
    }

    for (const fragment of blockFragments) {
      if (
        currentBuffer.length > 0 &&
        currentBuffer.length + fragment.length > maxChunkSize
      ) {
        const content = currentBuffer.trim();
        if (content.length > 0) {
          chunks.push({
            content,
            chunk_index: chunkIndex++,
            metadata: {
              heading: activeHeading,
              char_count: content.length,
              title: frontMatter.title,
              source_name: frontMatter.source_name,
              source_url: frontMatter.source_url,
            },
          });
          const overlapSlice =
            content.length > targetOverlap ? content.slice(-targetOverlap) : '';
          const spaceIdx = overlapSlice.indexOf(' ');
          currentBuffer =
            spaceIdx > 0
              ? overlapSlice.slice(spaceIdx).trim() + '\n\n'
              : '';
        }
      }
      currentBuffer += (currentBuffer ? '\n\n' : '') + fragment;
    }
  }

  if (currentBuffer.trim().length > 0) {
    const content = currentBuffer.trim();
    chunks.push({
      content,
      chunk_index: chunkIndex++,
      metadata: {
        heading: activeHeading,
        char_count: content.length,
        title: frontMatter.title,
        source_name: frontMatter.source_name,
        source_url: frontMatter.source_url,
      },
    });
  }

  return chunks;
}

/**
 * Generates an embedding for a chunk of text with exponential backoff on rate limits.
 */
export async function embedWithBackoff(
  client: GoogleGenAI,
  model: string,
  text: string,
  expectedDim = EXPECTED_DIMENSION,
  maxRetries = 5,
  baseDelayMs = 1000
): Promise<number[]> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const response = await client.models.embedContent({
        model,
        contents: text,
        config: {
          outputDimensionality: expectedDim,
        },
      });

      const values =
        (response as any).embeddings?.[0]?.values ||
        (response as any).embedding?.values;

      if (!values || !Array.isArray(values) || values.length === 0) {
        throw new Error('API returned an empty or invalid embedding vector');
      }

      if (values.length !== expectedDim) {
        throw new Error(
          `Vector dimension mismatch: Gemini model '${model}' produced ${values.length} dimensions, ` +
            `but the database schema 'kb_chunks.embedding' requires exactly ${expectedDim} dimensions.`
        );
      }

      return values;
    } catch (err: any) {
      const msg = String(err?.message || err);
      if (msg.includes('Vector dimension mismatch') || msg.includes('Dimension mismatch')) {
        throw err;
      }
      const isRateLimit =
        err?.status === 429 ||
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('quota');

      if (isRateLimit && attempt < maxRetries) {
        const delay = baseDelayMs * Math.pow(2, attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      if (attempt === maxRetries) {
        throw err;
      }
    }
  }
  throw new Error(`Failed to generate embedding after ${maxRetries} attempts`);
}
