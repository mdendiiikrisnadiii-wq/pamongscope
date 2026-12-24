import type { ArticleAnalysis, JournalScoring, SkChunkOutput } from "./schemas";

export type AIProviderId = "anthropic" | "mock";

export interface AIUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface AIResult<T> {
  data: T;
  usage: AIUsage;
  model: string;
  durationMs: number;
  /** True only for the mock provider; such results must be labelled DEMO in the UI. */
  isDemo: boolean;
}

export type SkChunkInput =
  | {
      mode: "text";
      pages: { page_number: number; text: string }[];
      /** The page after the chunk, read-only, so a row cut at the chunk's end can be reported whole. */
      contextPage?: { page_number: number; text: string } | null;
      /** True when the previous chunk received this chunk's first page as context. */
      previousChunkSawFirstPage?: boolean;
      totalPages: number;
      chunkIndex: number;
      chunksTotal: number;
    }
  | {
      mode: "vision";
      /** A standalone PDF holding only the chunk's pages. */
      pdfBase64: string;
      firstPage: number;
      lastPage: number;
      totalPages: number;
      chunkIndex: number;
      chunksTotal: number;
    };

export interface ArticleInput {
  title: string;
  abstract: string | null;
  keywords: string[];
  fieldOfStudy: string | null;
  extractedText: string | null;
}

export interface ScoringCandidate {
  journal_id: string;
  name: string;
  description: string | null;
  focus_scope: string | null;
  subject_areas: string[];
  article_types: string[];
  keywords: string[];
  categories: string[];
}

export interface ScoringInput {
  analysis: ArticleAnalysis;
  candidates: ScoringCandidate[];
}

export interface AIProvider {
  readonly id: AIProviderId;
  readonly model: string;
  readonly isDemo: boolean;
  extractSkChunk(input: SkChunkInput): Promise<AIResult<SkChunkOutput>>;
  analyzeArticle(input: ArticleInput): Promise<AIResult<ArticleAnalysis>>;
  scoreJournals(input: ScoringInput): Promise<AIResult<JournalScoring>>;
  testConnection(): Promise<AIResult<{ reply: string }>>;
}
