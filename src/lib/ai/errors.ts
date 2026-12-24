/**
 * Typed AI errors. Every AI entry point maps provider failures to one of these
 * so the UI can show a precise, honest message (never fake output).
 */

export type AIErrorCode =
  | "config_missing"
  | "rate_limited"
  | "refused"
  | "invalid_output"
  | "truncated"
  | "provider_error"
  | "input_invalid";

export class AIError extends Error {
  readonly code: AIErrorCode;
  readonly retryable: boolean;

  constructor(code: AIErrorCode, message: string, options?: { retryable?: boolean; cause?: unknown }) {
    super(message, { cause: options?.cause });
    this.name = "AIError";
    this.code = code;
    this.retryable = options?.retryable ?? false;
  }
}

export const AI_CONFIG_MISSING_MESSAGE =
  "Integrasi AI belum dikonfigurasi. Administrator perlu mengisi ANTHROPIC_API_KEY pada environment server (lihat ENVIRONMENT_SETUP.md). Tidak ada hasil AI yang ditampilkan sampai konfigurasi selesai.";

export function isAIError(error: unknown): error is AIError {
  return error instanceof AIError;
}

/** Map an AIError code to the ai_processing_logs.status vocabulary. */
export function logStatusFor(error: unknown):
  | "config_missing"
  | "rate_limited"
  | "refused"
  | "invalid_output"
  | "error" {
  if (!isAIError(error)) return "error";
  switch (error.code) {
    case "config_missing":
      return "config_missing";
    case "rate_limited":
      return "rate_limited";
    case "refused":
      return "refused";
    case "invalid_output":
    case "truncated":
      return "invalid_output";
    default:
      return "error";
  }
}
