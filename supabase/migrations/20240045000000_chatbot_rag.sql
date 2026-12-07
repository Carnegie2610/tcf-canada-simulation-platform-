-- Chatbot (RAG): a small knowledge base the public/student chatbot answers from,
-- plus a log of every question so admins can see what is missing.
--
-- Retrieval runs server-side with the service-role key (src/app/api/chatbot);
-- neither table is readable by anonymous visitors or students.
-- Embeddings: OpenAI text-embedding-3-small → 1536 dimensions. Keep in sync
-- with CHATBOT_CONFIG.embeddingDimensions in src/lib/chatbot/config.ts.

-- Supabase installs extensions in the `extensions` schema. Types/operators are
-- referenced unqualified below and resolved through this search_path, so the
-- migration also works on a project where pgvector was already enabled in
-- `public` from the dashboard.
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;
SET search_path = public, extensions;

-- ---------------------------------------------------------------------------
-- Knowledge base
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.chatbot_documents (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Stable key for documents generated from the code ("plan:PLAN_5000",
  -- "faq:3", ...). NULL for documents written by an admin.
  seed_key      TEXT NULL UNIQUE,
  title         TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  content       TEXT NOT NULL CHECK (char_length(content) BETWEEN 1 AND 4000),
  source        TEXT NOT NULL
                CHECK (source IN ('faq', 'pricing', 'coaching', 'exam', 'platform', 'custom')),
  embedding     vector(1536) NULL,
  -- sha256 of source + title + content: re-embed only when this changes.
  content_hash  TEXT NOT NULL,
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by    UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Admin-written documents are always 'custom'; generated ones never are.
  CONSTRAINT chatbot_documents_seed_source_chk
    CHECK ((seed_key IS NULL) = (source = 'custom'))
);

-- Cosine-distance ANN index (pgvector >= 0.5). Partial: only rows that can match.
CREATE INDEX IF NOT EXISTS chatbot_documents_embedding_hnsw_idx
  ON public.chatbot_documents
  USING hnsw (embedding vector_cosine_ops)
  WHERE is_active AND embedding IS NOT NULL;

CREATE INDEX IF NOT EXISTS chatbot_documents_source_idx
  ON public.chatbot_documents (source, is_active);

CREATE OR REPLACE FUNCTION public.chatbot_documents_touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS chatbot_documents_touch_updated_at ON public.chatbot_documents;
CREATE TRIGGER chatbot_documents_touch_updated_at
  BEFORE UPDATE ON public.chatbot_documents
  FOR EACH ROW EXECUTE FUNCTION public.chatbot_documents_touch_updated_at();

-- ---------------------------------------------------------------------------
-- Question log
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.chatbot_questions (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question              TEXT NOT NULL CHECK (char_length(question) <= 500),
  answer                TEXT NOT NULL CHECK (char_length(answer) <= 4000),
  -- answered: the model answered from the knowledge base
  -- off_topic: the model judged the question out of scope
  -- no_match: nothing relevant in the knowledge base (model not called)
  -- error: OpenAI failure / invalid output → fixed fallback shown
  outcome               TEXT NOT NULL
                        CHECK (outcome IN ('answered', 'off_topic', 'no_match', 'error')),
  in_scope              BOOLEAN NOT NULL,
  matched_document_ids  UUID[] NOT NULL DEFAULT '{}',
  top_similarity        REAL NULL,
  user_id               UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  feedback              SMALLINT NULL CHECK (feedback IN (-1, 1)),
  -- sha256 of a random token handed to the asker only: proves ownership when
  -- rating the answer without needing an account or a cookie.
  feedback_token_hash   TEXT NOT NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS chatbot_questions_created_idx
  ON public.chatbot_questions (created_at DESC);
CREATE INDEX IF NOT EXISTS chatbot_questions_outcome_created_idx
  ON public.chatbot_questions (outcome, created_at DESC);
CREATE INDEX IF NOT EXISTS chatbot_questions_feedback_created_idx
  ON public.chatbot_questions (feedback, created_at DESC)
  WHERE feedback IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Retrieval
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.match_chatbot_documents(
  query_embedding vector(1536),
  match_count     INT DEFAULT 5,
  min_similarity  FLOAT DEFAULT 0.3
)
RETURNS TABLE (
  id         UUID,
  title      TEXT,
  content    TEXT,
  source     TEXT,
  similarity FLOAT
)
LANGUAGE sql
STABLE
SET search_path = public, extensions
AS $$
  SELECT d.id, d.title, d.content, d.source,
         1 - (d.embedding <=> query_embedding) AS similarity
  FROM public.chatbot_documents d
  WHERE d.is_active
    AND d.embedding IS NOT NULL
    AND 1 - (d.embedding <=> query_embedding) >= min_similarity
  ORDER BY d.embedding <=> query_embedding
  LIMIT LEAST(GREATEST(match_count, 1), 20);
$$;

-- Only the server (service role) retrieves.
REVOKE ALL ON FUNCTION public.match_chatbot_documents(vector, INT, FLOAT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.match_chatbot_documents(vector, INT, FLOAT) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.match_chatbot_documents(vector, INT, FLOAT) TO service_role;

-- ---------------------------------------------------------------------------
-- Row Level Security — no public access; admins manage / read.
-- (The service role bypasses RLS for retrieval and logging.)
-- ---------------------------------------------------------------------------

ALTER TABLE public.chatbot_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chatbot_questions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins read chatbot documents"
  ON public.chatbot_documents FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role IN ('admin', 'super_admin')
    )
  );

CREATE POLICY "Admins insert chatbot documents"
  ON public.chatbot_documents FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role IN ('admin', 'super_admin')
    )
  );

CREATE POLICY "Admins update chatbot documents"
  ON public.chatbot_documents FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role IN ('admin', 'super_admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role IN ('admin', 'super_admin')
    )
  );

CREATE POLICY "Admins delete chatbot documents"
  ON public.chatbot_documents FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role IN ('admin', 'super_admin')
    )
  );

CREATE POLICY "Admins read chatbot questions"
  ON public.chatbot_questions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role IN ('admin', 'super_admin')
    )
  );

-- Belt and braces: table privileges too, so a missing policy can't open them up.
REVOKE ALL ON public.chatbot_documents FROM anon;
REVOKE ALL ON public.chatbot_questions FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.chatbot_questions FROM authenticated;
