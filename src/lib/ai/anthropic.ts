import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";

import { AIError, AI_CONFIG_MISSING_MESSAGE } from "./errors";
import {
  ARTICLE_ANALYSIS_SYSTEM,
  JOURNAL_SCORING_SYSTEM,
  SK_EXTRACTION_SYSTEM,
  articleAnalysisPrompt,
  journalScoringPrompt,
  skTextChunkPrompt,
  skVisionChunkPrompt,
} from "./prompts";
import { articleAnalysisSchema, fromSkChunkWire, journalScoringSchema, skChunkWireSchema } from "./schemas";
import type { AIProvider, AIResult, ArticleInput, ScoringInput, SkChunkInput } from "./types";

type Effort = "low" | "medium" | "high" | "xhigh" | "max";

/**
 * Default model. Claude Opus 5.6 requires the Anthropic organisation to use
 * 30-day data retention; organisations on zero data retention should set
 * ANTHROPIC_MODEL=claude-opus-5-5.
 */
export const DEFAULT_ANTHROPIC_MODEL = "claude-opus-5-6";

/**
 * Server-side fallback: if the requested model declines a request for policy
 * reasons, the API retries on a server-chosen substitute model in the same
 * call. The served model is recorded in ai_processing_logs.
 */
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

export const FEATURE_EFFORT: Record<"sk" | "analysis" | "scoring" | "test", Effort> = {
  sk: "high", // careful table reading; errors here cost reviewer time
  analysis: "medium",
  scoring: "medium",
  test: "low",
};

const EFFORTS: readonly Effort[] = ["low", "medium", "high", "xhigh", "max"];

function resolveEffort(feature: keyof typeof FEATURE_EFFORT): Effort {
  const override = process.env.ANTHROPIC_EFFORT as Effort | undefined;
  return override && EFFORTS.includes(override) ? override : FEATURE_EFFORT[feature];
}

export function anthropicModel(): string {
  return process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_ANTHROPIC_MODEL;
}

export function isAnthropicConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

type MessageContent = Anthropic.Beta.Messages.BetaContentBlockParam[] | string;

interface CallOptions<S extends z.ZodType> {
  feature: keyof typeof FEATURE_EFFORT;
  system: string;
  content: MessageContent;
  schema: S;
  maxTokens: number;
  timeoutMs: number;
}

export class AnthropicProvider implements AIProvider {
  readonly id = "anthropic" as const;
  readonly isDemo = false;
  readonly model: string;
  private client: Anthropic;

  constructor() {
    if (!isAnthropicConfigured()) throw new AIError("config_missing", AI_CONFIG_MISSING_MESSAGE);
    this.model = anthropicModel();
    // One retry keeps a chunk inside the serverless time budget; the client
    // driver can always re-run a failed step.
    this.client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 1 });
  }

  private async call<S extends z.ZodType>(opts: CallOptions<S>): Promise<AIResult<z.infer<S>>> {
    const started = Date.now();
    // Use the SDK to convert the zod schema to a structured-output JSON schema,
    // but parse manually so stop_reason is checked before the output is trusted.
    const { type, schema } = betaZodOutputFormat(opts.schema);

    let message: Anthropic.Beta.Messages.BetaMessage;
    try {
      const stream = this.client.beta.messages.stream(
        {
          model: this.model,
          max_tokens: opts.maxTokens,
          betas: [FALLBACK_BETA],
          fallbacks: "default",
          output_config: { effort: resolveEffort(opts.feature), format: { type, schema } },
          system: [{ type: "text", text: opts.system, cache_control: { type: "ephemeral" } }],
          messages: [{ role: "user", content: opts.content }],
        },
        { timeout: opts.timeoutMs },
      );
      message = await stream.finalMessage();
    } catch (error) {
      throw mapSdkError(error);
    }

    switch (message.stop_reason) {
      case "refusal":
        throw new AIError("refused", "Model AI menolak memproses permintaan ini. Periksa isi dokumen atau hubungi administrator.");
      case "max_tokens":
      case "model_context_window_exceeded":
        throw new AIError(
          "truncated",
          "Keluaran AI terpotong karena terlalu panjang. Coba proses ulang dengan bagian halaman yang lebih kecil.",
          { retryable: true },
        );
      case "schema_enforcement_failed":
        throw new AIError("invalid_output", "Keluaran AI tidak sesuai skema. Silakan coba proses ulang.", { retryable: true });
      default:
        break;
    }

    const text = message.content
      .filter((block): block is Anthropic.Beta.Messages.BetaTextBlock => block.type === "text")
      .map((block) => block.text)
      .join("");

    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch (cause) {
      throw new AIError("invalid_output", "Keluaran AI bukan JSON yang valid. Silakan coba proses ulang.", {
        retryable: true,
        cause,
      });
    }
    const parsed = opts.schema.safeParse(json);
    if (!parsed.success) {
      throw new AIError("invalid_output", "Keluaran AI tidak lolos validasi skema. Silakan coba proses ulang.", {
        retryable: true,
        cause: parsed.error,
      });
    }

    const usage = message.usage;
    return {
      data: parsed.data,
      usage: {
        inputTokens:
          (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0),
        outputTokens: usage.output_tokens ?? 0,
      },
      model: message.model,
      durationMs: Date.now() - started,
      isDemo: false,
    };
  }

  async extractSkChunk(input: SkChunkInput) {
    const content: MessageContent =
      input.mode === "text"
        ? skTextChunkPrompt(input)
        : [
            {
              type: "document",
              source: { type: "base64", media_type: "application/pdf", data: input.pdfBase64 },
            },
            { type: "text", text: skVisionChunkPrompt(input) },
          ];
    const res = await this.call({
      feature: "sk",
      system: SK_EXTRACTION_SYSTEM,
      content,
      schema: skChunkWireSchema,
      maxTokens: 64000,
      timeoutMs: 270_000,
    });
    return { ...res, data: fromSkChunkWire(res.data) };
  }

  analyzeArticle(input: ArticleInput) {
    return this.call({
      feature: "analysis",
      system: ARTICLE_ANALYSIS_SYSTEM,
      content: articleAnalysisPrompt(input),
      schema: articleAnalysisSchema,
      maxTokens: 16000,
      timeoutMs: 120_000,
    });
  }

  scoreJournals(input: ScoringInput) {
    return this.call({
      feature: "scoring",
      system: JOURNAL_SCORING_SYSTEM,
      content: journalScoringPrompt(input),
      schema: journalScoringSchema,
      maxTokens: 32000,
      timeoutMs: 180_000,
    });
  }

  async testConnection() {
    const { z } = await import("zod");
    return this.call({
      feature: "test",
      system: "You are a connectivity check for the PAMONGSCOPE server.",
      content: 'Reply with {"reply":"ok"}.',
      schema: z.object({ reply: z.string() }),
      maxTokens: 2000,
      timeoutMs: 60_000,
    });
  }
}

/** The API's own message plus request id, for logs; the SDK's message already carries the status. */
function apiDetail(error: unknown): string | null {
  if (!(error instanceof Anthropic.APIError)) return null;
  const body = error.error as { error?: { message?: unknown } } | undefined;
  const message = typeof body?.error?.message === "string" ? body.error.message : error.message;
  return [error.status ? `HTTP ${error.status}` : null, message, error.requestID ? `request_id ${error.requestID}` : null]
    .filter(Boolean)
    .join(" · ");
}

export const AI_NO_CREDIT_MESSAGE =
  "Saldo kredit Claude API tidak cukup. Administrator perlu mengisi saldo di platform.claude.com (Settings → Billing), lalu menjalankan ulang. Kunci API-nya sendiri tidak bermasalah.";

export function mapSdkError(error: unknown): AIError {
  if (error instanceof AIError) return error;
  const detail = apiDetail(error);
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new AIError(
      "config_missing",
      "Kunci API Anthropic ditolak (tidak valid atau tidak memiliki izin). Periksa ANTHROPIC_API_KEY.",
      { cause: error, detail },
    );
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new AIError("rate_limited", "Batas laju API Anthropic tercapai. Coba lagi beberapa saat lagi.", {
      retryable: true,
      cause: error,
      detail,
    });
  }
  if (error instanceof Anthropic.OverloadedError || error instanceof Anthropic.InternalServerError) {
    return new AIError("provider_error", "Layanan AI sedang sibuk atau mengalami gangguan. Coba lagi beberapa saat lagi.", {
      retryable: true,
      cause: error,
      detail,
    });
  }
  if (error instanceof Anthropic.APIConnectionTimeoutError || error instanceof Anthropic.APIConnectionError) {
    return new AIError("provider_error", "Koneksi ke layanan AI gagal atau melewati batas waktu. Coba lagi.", {
      retryable: true,
      cause: error,
      detail,
    });
  }
  if (error instanceof Anthropic.BadRequestError) {
    // The API answers an empty prepaid balance with a 400, not a 402: name it.
    if ((error.message?.toLowerCase() ?? "").includes("credit balance")) {
      return new AIError("config_missing", AI_NO_CREDIT_MESSAGE, { cause: error, detail });
    }
    if ((error.message?.toLowerCase() ?? "").includes("retention")) {
      return new AIError(
        "config_missing",
        "Model yang dipilih memerlukan kebijakan retensi data 30 hari. Atur ANTHROPIC_MODEL=claude-opus-5-5 bila organisasi menggunakan zero data retention.",
        { cause: error, detail },
      );
    }
    return new AIError("input_invalid", "Permintaan ke layanan AI ditolak karena format masukan tidak valid.", {
      cause: error,
      detail,
    });
  }
  return new AIError("provider_error", "Terjadi kesalahan pada layanan AI.", { retryable: true, cause: error, detail });
}
