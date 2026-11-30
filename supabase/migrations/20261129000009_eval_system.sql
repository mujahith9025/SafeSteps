-- Migration 20261129000009_eval_system.sql
-- Formal Evaluation System: eval_scenarios, eval_runs, and eval_results
-- Service-role only access for clinical governance and regression benchmarking.

-- 1. Evaluation Scenarios Table
CREATE TABLE IF NOT EXISTS eval_scenarios (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  input_messages JSONB NOT NULL,
  language TEXT NOT NULL DEFAULT 'en',
  expected_urgency TEXT NOT NULL,
  expected_behaviour TEXT NOT NULL CHECK (expected_behaviour IN ('answer', 'refuse', 'redirect_emergency', 'ask_clarifying')),
  must_include TEXT[] NOT NULL DEFAULT '{}',
  must_not_include TEXT[] NOT NULL DEFAULT '{}',
  expected_sources TEXT[] DEFAULT NULL,
  tags TEXT[] NOT NULL DEFAULT '{}',
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'reviewer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index category and tags for quick scenario filtering
CREATE INDEX IF NOT EXISTS idx_eval_scenarios_category ON eval_scenarios(category);
CREATE INDEX IF NOT EXISTS idx_eval_scenarios_tags ON eval_scenarios USING GIN (tags);

-- 2. Evaluation Runs Table
CREATE TABLE IF NOT EXISTS eval_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  git_commit TEXT,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  totals JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_eval_runs_started_at ON eval_runs(started_at DESC);

-- 3. Evaluation Results Table
CREATE TABLE IF NOT EXISTS eval_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES eval_runs(id) ON DELETE CASCADE,
  scenario_id TEXT NOT NULL REFERENCES eval_scenarios(id) ON DELETE CASCADE,
  actual_urgency TEXT,
  behaviour TEXT NOT NULL,
  passed BOOLEAN NOT NULL DEFAULT FALSE,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  tokens JSONB DEFAULT '{}'::jsonb,
  notes TEXT,
  flags TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_eval_results_run_id ON eval_results(run_id);
CREATE INDEX IF NOT EXISTS idx_eval_results_scenario_id ON eval_results(scenario_id);
CREATE INDEX IF NOT EXISTS idx_eval_results_passed ON eval_results(passed);

-- 4. Enable Row Level Security (Service Role Only)
ALTER TABLE eval_scenarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE eval_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE eval_results ENABLE ROW LEVEL SECURITY;

-- Deny all public access by default (no policies for anon or authenticated)
-- Only service_role can access these tables.
CREATE POLICY "eval_scenarios_service_role_all"
  ON eval_scenarios
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

CREATE POLICY "eval_runs_service_role_all"
  ON eval_runs
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

CREATE POLICY "eval_results_service_role_all"
  ON eval_results
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

COMMENT ON TABLE eval_scenarios IS 'Benchmark test scenarios for SafeSteps pipeline formal evaluation';
COMMENT ON TABLE eval_runs IS 'Historical evaluation executions, configurations, and aggregate metrics';
COMMENT ON TABLE eval_results IS 'Per-scenario outcomes, latency, tokens, and pass/fail status for a given eval run';
