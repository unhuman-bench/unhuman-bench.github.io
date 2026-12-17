export interface CompanyFile { path: string; content: string; bytes?: number }
export interface CompanyCatalogEntry { id: string; name: string; family?: string; episodes: number; files: number; runs: number }
export interface RecordedUsage {
  factory_seconds?: number; model_seconds?: number; eval_seconds?: number;
  prompt_tokens?: number; completion_tokens?: number; total_tokens?: number;
  cost_usd?: number; calls?: number; truncated?: number;
}
export interface RunSummary {
  id: string; model: string; modelId?: string; architecture: string; provider: string; vendor?: string;
  seed: number; finished?: string; usage: RecordedUsage; metrics: Record<string, number | null>;
  wallSeconds?: number; path: string;
}
export interface CompanyDetail {
  id: string; name: string; meta: { family?: string; difficulty?: string; domain?: string };
  language?: string; budget: { max_seconds_per_episode?: number }; contract: string;
  starter?: string; editable?: string[];
  episodes: { id: string; title?: string; type?: string; spec?: string }[];
  files: CompanyFile[]; runs: RunSummary[];
}
export interface RecordedAttempt {
  attempt?: number; code?: boolean; files?: string[];
  gate_passed?: boolean; gate_failed?: number; gate_tests?: number;
}
export interface RecordedEpisode {
  episode: string; decision?: string; correct?: boolean; rationale?: string; outcome?: string;
  factory_seconds?: number; eval_seconds?: number; failed_tests?: string[];
  production_ok?: boolean; delivered?: string[]; human_interventions?: number;
  trace?: { usage?: RecordedUsage; final_code?: Record<string, string>; gate_output?: string;
    thinking?: string; attempts?: RecordedAttempt[]; generated_tests?: boolean; generated_tests_source?: string; gate_tests?: number };
}
export interface RecordedRun {
  usage?: RecordedUsage; wall_seconds?: number; scenario_hash?: string;
  run?: { episodes?: RecordedEpisode[] };
}
