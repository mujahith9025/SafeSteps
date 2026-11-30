-- ==============================================================================
-- Migration: 20261128000002_add_hybrid_search_and_tsvector.sql
-- Description: Upgrades SafeSteps RAG from pure vector search to Hybrid Search
--              (Full-Text Search + Vector Cosine Distance) with Reciprocal Rank Fusion (RRF).
-- 
-- STEPS TO RUN IN SUPABASE SQL EDITOR:
-- 1. Open your Supabase Dashboard: https://supabase.com/dashboard/project/<your-project-id>
-- 2. Navigate to "SQL Editor" in the left sidebar.
-- 3. Click "New query".
-- 4. Paste the entire content of this file into the editor.
-- 5. Click "Run" (Ctrl+Enter / Cmd+Enter).
-- 6. Verify that "Success. No rows returned" appears in the output.
-- ==============================================================================

-- 1. ADD GENERATED FULL-TEXT SEARCH COLUMN ON kb_chunks
-- Automatically computes and stores English tsvector tokens from the content field.
ALTER TABLE public.kb_chunks 
ADD COLUMN IF NOT EXISTS fts tsvector 
GENERATED ALWAYS AS (to_tsvector('english', content)) STORED;

-- 2. CREATE GIN INDEX ON FULL-TEXT SEARCH COLUMN
-- Enables fast index scans for plainto_tsquery / websearch_to_tsquery lookups.
CREATE INDEX IF NOT EXISTS idx_kb_chunks_fts 
ON public.kb_chunks USING gin (fts);

-- 3. CREATE HYBRID SEARCH FUNCTION WITH RECIPROCAL RANK FUSION (RRF)
-- Combines keyword BM25/ts_rank with vector cosine similarity using Reciprocal Rank Fusion (k=60).
-- Parameters:
--   - query_text: Plain text search query for keyword matching.
--   - query_embedding: 768-dimensional vector embedding of the query.
--   - match_count: Maximum number of candidates to return (default: 20).
--   - language_filter: Optional ISO-639 language code (e.g. 'en', 'ta', 'hi').
--   - keyword_weight: Multiplier weight for keyword search rank (default: 1.0).
--   - vector_weight: Multiplier weight for vector similarity rank (default: 1.0).
CREATE OR REPLACE FUNCTION public.hybrid_search (
    query_text text,
    query_embedding vector(768),
    match_count int DEFAULT 20,
    language_filter text DEFAULT NULL,
    keyword_weight float DEFAULT 1.0,
    vector_weight float DEFAULT 1.0
)
RETURNS TABLE (
    id uuid,
    document_id uuid,
    document_title text,
    source_name text,
    source_url text,
    language text,
    content text,
    chunk_index integer,
    metadata jsonb,
    keyword_score float,
    vector_score float,
    fused_score float
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    clean_query text;
    ts_q tsquery;
BEGIN
    clean_query := trim(query_text);

    -- Build tsquery safely; if query is empty or invalid, ts_q will be NULL
    IF length(clean_query) > 0 THEN
        ts_q := plainto_tsquery('english', clean_query);
    ELSE
        ts_q := NULL;
    END IF;

    RETURN QUERY
    WITH keyword_matches AS (
        SELECT 
            c.id AS chunk_id,
            COALESCE(ts_rank(c.fts, ts_q), 0.0)::float AS k_score,
            ROW_NUMBER() OVER (
                ORDER BY ts_rank(c.fts, ts_q) DESC, c.id ASC
            )::int AS k_rank
        FROM public.kb_chunks c
        INNER JOIN public.kb_documents d ON c.document_id = d.id
        WHERE (language_filter IS NULL OR d.language = language_filter)
          AND ts_q IS NOT NULL
          AND c.fts @@ ts_q
        LIMIT match_count * 2
    ),
    vector_matches AS (
        SELECT 
            c.id AS chunk_id,
            (1.0 - (c.embedding <=> query_embedding))::float AS v_score,
            ROW_NUMBER() OVER (
                ORDER BY c.embedding <=> query_embedding ASC, c.id ASC
            )::int AS v_rank
        FROM public.kb_chunks c
        INNER JOIN public.kb_documents d ON c.document_id = d.id
        WHERE (language_filter IS NULL OR d.language = language_filter)
          AND c.embedding IS NOT NULL
        ORDER BY c.embedding <=> query_embedding ASC, c.id ASC
        LIMIT match_count * 2
    ),
    fused AS (
        SELECT
            COALESCE(k.chunk_id, v.chunk_id) AS chunk_id,
            COALESCE(k.k_score, 0.0)::float AS kw_score,
            COALESCE(v.v_score, 0.0)::float AS vec_score,
            (
                COALESCE(keyword_weight / (60.0 + k.k_rank), 0.0) +
                COALESCE(vector_weight / (60.0 + v.v_rank), 0.0)
            )::float AS rrf_score
        FROM keyword_matches k
        FULL OUTER JOIN vector_matches v ON k.chunk_id = v.chunk_id
    )
    SELECT
        c.id,
        c.document_id,
        d.title AS document_title,
        d.source_name,
        d.source_url,
        d.language,
        c.content,
        c.chunk_index,
        c.metadata,
        f.kw_score AS keyword_score,
        f.vec_score AS vector_score,
        f.rrf_score AS fused_score
    FROM fused f
    INNER JOIN public.kb_chunks c ON f.chunk_id = c.id
    INNER JOIN public.kb_documents d ON c.document_id = d.id
    ORDER BY f.rrf_score DESC, f.vec_score DESC
    LIMIT match_count;
END;
$$;

-- 4. GRANT PERMISSIONS TO AUTHENTICATED AND ANON ROLES
GRANT EXECUTE ON FUNCTION public.hybrid_search(text, vector, int, text, float, float) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hybrid_search(text, vector, int, text, float, float) TO anon;
GRANT EXECUTE ON FUNCTION public.hybrid_search(text, vector, int, text, float, float) TO service_role;
