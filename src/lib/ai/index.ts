import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

import { AnthropicProvider, anthropicModel, isAnthropicConfigured } from "./anthropic";
import { AIError, AI_CONFIG_MISSING_MESSAGE, logStatusFor } from "./errors";
import { MockProvider } from "./mock";
import type { AIProvider, AIProviderId, AIResult } from "./types";

export { AIError, isAIError, AI_CONFIG_MISSING_MESSAGE } from "./errors";
export type { AIProvider, AIResult } from "./types";

type Client = SupabaseClient<Database>;
type Feature = "sk_extraction" | "article_analysis" | "journal_matching" | "connection_test";

function requestedProvider(): AIProviderId {
  return process.env.AI_PROVIDER?.trim().toLowerCase() === "mock" ? "mock" : "anthropic";
}

/** The mock provider exists for automated tests and local demos only. */
export function isMockAllowed(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.PAMONGSCOPE_ALLOW_DEMO_AI === "true";
}

export interface AIStatus {
  provider: AIProviderId;
  configured: boolean;
  model: string | null;
  isDemo: boolean;
  message: string | null;
}

/** Safe to show to administrators: never returns the key itself. */
export function getAIStatus(): AIStatus {
  if (requestedProvider() === "mock") {
    if (!isMockAllowed()) {
      return {
        provider: "mock",
        configured: false,
        model: null,
        isDemo: true,
        message: "AI_PROVIDER=mock tidak diizinkan di production. Gunakan AI_PROVIDER=anthropic.",
      };
    }
    return {
      provider: "mock",
      configured: true,
      model: "mock-demo",
      isDemo: true,
      message: "Mode DEMO: hasil AI berasal dari heuristik lokal, bukan Claude API. Jangan gunakan untuk data resmi.",
    };
  }
  const configured = isAnthropicConfigured();
  return {
    provider: "anthropic",
    configured,
    model: configured ? anthropicModel() : null,
    isDemo: false,
    message: configured ? null : AI_CONFIG_MISSING_MESSAGE,
  };
}

export function getAIProvider(): AIProvider {
  if (requestedProvider() === "mock") {
    if (!isMockAllowed()) {
      throw new AIError("config_missing", "AI_PROVIDER=mock tidak diizinkan di production.");
    }
    return new MockProvider();
  }
  return new AnthropicProvider();
}

export async function assertAIRateLimit(supabase: Client): Promise<void> {
  const { data, error } = await supabase.rpc("check_ai_rate_limit");
  if (error) throw error;
  const info = data as { allowed: boolean; used: number; limit: number } | null;
  if (!info?.allowed) {
    throw new AIError(
      "rate_limited",
      `Batas penggunaan AI tercapai (${info?.used ?? 0}/${info?.limit ?? 0} permintaan per jam). Coba lagi nanti.`,
    );
  }
}

interface RunOptions<T> {
  supabase: Client;
  userId: string;
  feature: Feature;
  referenceId?: string | null;
  /** Skip the hourly limit check (used for follow-up calls in one user action). */
  skipRateLimit?: boolean;
  run: (provider: AIProvider) => Promise<AIResult<T>>;
}

/**
 * Single entry point for every AI call: checks the rate limit, resolves the
 * provider, runs the call and writes one ai_processing_logs row either way.
 */
export async function runAI<T>(opts: RunOptions<T>): Promise<AIResult<T> & { provider: AIProviderId }> {
  const started = Date.now();
  let provider: AIProvider | null = null;
  try {
    if (!opts.skipRateLimit) await assertAIRateLimit(opts.supabase);
    provider = getAIProvider();
    const res = await opts.run(provider);
    await writeLog(opts, {
      provider: provider.id,
      model: res.model,
      status: "success",
      input_tokens: res.usage.inputTokens,
      output_tokens: res.usage.outputTokens,
      duration_ms: res.durationMs,
      error_message: null,
    });
    return { ...res, provider: provider.id };
  } catch (error) {
    await writeLog(opts, {
      provider: provider?.id ?? requestedProvider(),
      model: provider?.model ?? null,
      status: logStatusFor(error),
      input_tokens: 0,
      output_tokens: 0,
      duration_ms: Date.now() - started,
      error_message: logMessage(error),
    });
    if (!(error instanceof AIError)) console.error("[ai]", error);
    else if (error.detail) console.error(`[ai] ${opts.feature} ${error.code}: ${error.detail}`);
    throw error instanceof AIError ? error : new AIError("provider_error", "Terjadi kesalahan pada layanan AI.", { cause: error });
  }
}

function logMessage(error: unknown): string {
  if (!(error instanceof Error)) return "unknown error";
  const detail = error instanceof AIError && error.detail ? ` [${error.detail}]` : "";
  return `${error.message}${detail}`.slice(0, 500);
}

async function writeLog(
  opts: Pick<RunOptions<unknown>, "supabase" | "userId" | "feature" | "referenceId">,
  row: {
    provider: string;
    model: string | null;
    status: "success" | "error" | "refused" | "config_missing" | "rate_limited" | "invalid_output";
    input_tokens: number;
    output_tokens: number;
    duration_ms: number;
    error_message: string | null;
  },
) {
  const { error } = await opts.supabase.from("ai_processing_logs").insert({
    user_id: opts.userId,
    feature: opts.feature,
    reference_id: opts.referenceId ?? null,
    ...row,
  });
  if (error) console.error("[ai-log]", error.message);
}
