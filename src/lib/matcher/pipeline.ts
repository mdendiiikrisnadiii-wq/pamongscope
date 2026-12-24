import "server-only";

import { AIError, AI_CONFIG_MISSING_MESSAGE, getAIStatus, runAI } from "@/lib/ai";
import type { ArticleAnalysis, JournalScore } from "@/lib/ai/schemas";
import type { ScoringCandidate } from "@/lib/ai/types";
import type { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import { type MatcherPreferences, EMPTY_PREFERENCES, preferencesSchema } from "@/lib/validation/matcher";

import { evaluatePreferences, keywordScore, matchCategory, normalizeWeights, totalScore, tokens } from "./scoring";

type Client = Awaited<ReturnType<typeof createClient>>;

/** How much uploaded text the analysis prompt receives; the title, abstract and introduction are what matter. */
const MAX_TEXT_FOR_AI = 30_000;

export type StageResult =
  | { state: "analyzing" | "matching" }
  | { state: "completed"; recommendations: number }
  | { state: "needs_more_info"; missing: string[] }
  | { state: "failed"; message: string; retryable: boolean };

async function setting<T>(supabase: Client, key: string, fallback: T): Promise<T> {
  const { data } = await supabase.from("application_settings").select("value").eq("key", key).maybeSingle();
  return (data?.value as T) ?? fallback;
}

async function fail(supabase: Client, id: string, message: string, retryable: boolean): Promise<StageResult> {
  await supabase.from("article_analyses").update({ status: "failed", error_message: message }).eq("id", id);
  return { state: "failed", message, retryable };
}

export async function advanceAnalysis(supabase: Client, userId: string, analysisId: string): Promise<StageResult> {
  const { data: a, error } = await supabase
    .from("article_analyses")
    .select("*")
    .eq("id", analysisId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!a) return { state: "failed", message: "Analisis tidak ditemukan.", retryable: false };

  if (a.status === "completed") {
    const { count } = await supabase.from("journal_recommendations").select("id", { count: "exact", head: true }).eq("analysis_id", a.id);
    return { state: "completed", recommendations: count ?? 0 };
  }
  if (a.status === "needs_more_info") return { state: "needs_more_info", missing: a.missing_information };
  if (a.status === "failed") return { state: "failed", message: a.error_message ?? "Analisis gagal.", retryable: true };

  const status = getAIStatus();
  if (!status.configured) return { state: "failed", message: status.message ?? AI_CONFIG_MISSING_MESSAGE, retryable: false };

  try {
    if (a.status === "analyzing" || a.status === "draft") return await analyzeStage(supabase, userId, a);
    if (a.status === "matching") return await matchStage(supabase, userId, a);
    return { state: "failed", message: "Status analisis tidak dikenal.", retryable: false };
  } catch (err) {
    if (err instanceof AIError) {
      if (err.code === "rate_limited" || err.code === "config_missing") {
        // Keep the current stage so the user can continue later.
        return { state: "failed", message: err.message, retryable: err.code === "rate_limited" };
      }
      return fail(supabase, a.id, err.message, err.retryable);
    }
    console.error("[matcher]", err);
    return fail(supabase, a.id, "Terjadi kesalahan saat memproses analisis. Silakan coba lagi.", true);
  }
}

type AnalysisRow = NonNullable<Awaited<ReturnType<typeof loadRow>>>;
async function loadRow(supabase: Client, id: string) {
  const { data } = await supabase.from("article_analyses").select("*").eq("id", id).maybeSingle();
  return data;
}

async function analyzeStage(supabase: Client, userId: string, a: AnalysisRow): Promise<StageResult> {
  const res = await runAI({
    supabase,
    userId,
    feature: "article_analysis",
    referenceId: a.id,
    run: (p) =>
      p.analyzeArticle({
        title: a.title,
        abstract: a.abstract ?? null,
        keywords: a.keywords,
        fieldOfStudy: a.field_of_study,
        extractedText: a.extracted_text ? a.extracted_text.slice(0, MAX_TEXT_FOR_AI) : null,
      }),
  });
  const analysis = res.data;
  // The model must not replace the user's title.
  analysis.title = a.title;
  const insufficient = analysis.completeness === "insufficient";
  const { error } = await supabase
    .from("article_analyses")
    .update({
      status: insufficient ? "needs_more_info" : "matching",
      analysis: analysis as unknown as Json,
      completeness: analysis.completeness,
      missing_information: analysis.missing_information.slice(0, 12),
      ai_provider: res.provider,
      ai_model: res.model,
      is_demo: res.isDemo,
      input_tokens: a.input_tokens + res.usage.inputTokens,
      output_tokens: a.output_tokens + res.usage.outputTokens,
      error_message: null,
    })
    .eq("id", a.id);
  if (error) throw error;
  if (insufficient) return { state: "needs_more_info", missing: analysis.missing_information };
  return { state: "matching" };
}

type CandidateDetail = {
  id: string;
  name: string;
  description: string | null;
  publisher: string | null;
  print_issn: string | null;
  online_issn: string | null;
  meta: {
    website_url: string | null;
    submission_url: string | null;
    author_guidelines_url: string | null;
    logo_url: string | null;
    apc_status: string;
    apc_amount: number | null;
    apc_currency: string;
    publication_frequency: string | null;
    issues_per_year: number | null;
    languages: string[];
    indexing: string[];
    article_types: string[];
    subject_areas: string[];
    keywords: string[];
    metadata_verified_at: string | null;
  } | null;
  scope: string | null;
  categories: { id: string; name: string }[];
  accreditation: {
    state: string;
    rank: number | null;
    decree_number: string | null;
    decree_date: string | null;
    effective_start: string | null;
    effective_end: string | null;
    verified_at: string | null;
  };
};

async function loadCandidates(supabase: Client, ids: string[]): Promise<CandidateDetail[]> {
  const [{ data: journals }, { data: scopes }, { data: rels }, { data: acc }] = await Promise.all([
    supabase
      .from("journals")
      .select("id, name, description, publisher, print_issn, online_issn, journal_metadata(website_url, submission_url, author_guidelines_url, logo_url, apc_status, apc_amount, apc_currency, publication_frequency, issues_per_year, languages, indexing, article_types, subject_areas, keywords, metadata_verified_at)")
      .in("id", ids)
      .eq("status", "active"),
    supabase.from("journal_scopes").select("journal_id, focus_scope").in("journal_id", ids).eq("is_current", true),
    supabase.from("journal_category_relations").select("journal_id, journal_categories(id, name)").in("journal_id", ids),
    supabase.from("journal_current_accreditation").select("journal_id, state, rank, decree_number, decree_date, effective_start, effective_end, verified_at").in("journal_id", ids),
  ]);
  const scopeBy = new Map((scopes ?? []).map((s) => [s.journal_id, s.focus_scope]));
  const accBy = new Map((acc ?? []).map((x) => [x.journal_id, x]));
  const catBy = new Map<string, { id: string; name: string }[]>();
  for (const r of rels ?? []) {
    const c = Array.isArray(r.journal_categories) ? r.journal_categories[0] : r.journal_categories;
    if (!c) continue;
    catBy.set(r.journal_id, [...(catBy.get(r.journal_id) ?? []), c]);
  }
  return (journals ?? []).map((j) => {
    const meta = (Array.isArray(j.journal_metadata) ? j.journal_metadata[0] : j.journal_metadata) as CandidateDetail["meta"];
    const a = accBy.get(j.id);
    return {
      id: j.id,
      name: j.name,
      description: j.description,
      publisher: j.publisher,
      print_issn: j.print_issn,
      online_issn: j.online_issn,
      meta: meta ?? null,
      scope: scopeBy.get(j.id) ?? null,
      categories: catBy.get(j.id) ?? [],
      accreditation: {
        state: a?.state ?? "none",
        rank: a?.state === "conflict" ? null : (a?.rank ?? null),
        decree_number: a?.decree_number ?? null,
        decree_date: a?.decree_date ?? null,
        effective_start: a?.effective_start ?? null,
        effective_end: a?.effective_end ?? null,
        verified_at: a?.verified_at ?? null,
      },
    };
  });
}

/** Map the analysis' discipline to categories by name/keyword overlap. */
async function inferCategories(supabase: Client, analysis: ArticleAnalysis, explicit: string[]): Promise<string[]> {
  const { data: cats } = await supabase.from("journal_categories").select("id, name, keywords").eq("is_active", true);
  const terms = new Set(tokens([analysis.field_of_study, ...analysis.sub_fields].join(" ")));
  const inferred = (cats ?? [])
    .filter((c) => tokens([c.name, ...(c.keywords ?? [])].join(" ")).some((t) => terms.has(t)))
    .map((c) => c.id);
  return [...new Set([...explicit, ...inferred])];
}

async function matchStage(supabase: Client, userId: string, a: AnalysisRow): Promise<StageResult> {
  const analysis = a.analysis as unknown as ArticleAnalysis | null;
  if (!analysis) {
    await supabase.from("article_analyses").update({ status: "analyzing" }).eq("id", a.id);
    return { state: "analyzing" };
  }
  const prefs: MatcherPreferences = preferencesSchema.safeParse(a.preferences).data ?? EMPTY_PREFERENCES;
  const [weightsRaw, limitRaw] = await Promise.all([
    setting<unknown>(supabase, "matching_weights", null),
    setting<number>(supabase, "matcher_candidate_limit", 25),
  ]);
  const weights = normalizeWeights(weightsRaw);
  const limit = Math.min(40, Math.max(5, Number(limitRaw) || 25));

  const terms = [...new Set([...analysis.search_terms, ...analysis.keywords, ...a.keywords, analysis.main_topic, ...analysis.key_concepts])]
    .map((t) => t.trim())
    .filter((t) => t.length >= 3)
    .slice(0, 30);
  const categoryIds = await inferCategories(supabase, analysis, a.category_ids);
  const { data: matches, error: matchErr } = await supabase.rpc("match_journal_candidates", {
    p_terms: terms,
    p_category_ids: categoryIds.length ? categoryIds : undefined,
    p_limit: limit,
  });
  if (matchErr) throw matchErr;
  const candidateIds = (matches ?? []).map((m) => m.journal_id);

  // Replace any previous result for this analysis (re-runs).
  await supabase.from("journal_recommendations").delete().eq("analysis_id", a.id);

  if (candidateIds.length === 0) {
    await supabase
      .from("article_analyses")
      .update({ status: "completed", candidate_count: 0, scored_count: 0, completed_at: new Date().toISOString(), error_message: null })
      .eq("id", a.id);
    return { state: "completed", recommendations: 0 };
  }

  const candidates = await loadCandidates(supabase, candidateIds);
  const scoringInput: ScoringCandidate[] = candidates.map((c) => ({
    journal_id: c.id,
    name: c.name,
    description: c.description,
    focus_scope: c.scope,
    subject_areas: c.meta?.subject_areas ?? [],
    article_types: c.meta?.article_types ?? [],
    keywords: c.meta?.keywords ?? [],
    categories: c.categories.map((x) => x.name),
  }));

  const res = await runAI({
    supabase,
    userId,
    feature: "journal_matching",
    referenceId: a.id,
    run: (p) => p.scoreJournals({ analysis, candidates: scoringInput }),
  });

  const byId = new Map(candidates.map((c) => [c.id, c]));
  const seen = new Set<string>();
  const scores: JournalScore[] = [];
  for (const s of res.data.scores) {
    // Only journals we sent may be recommended; anything else is discarded.
    if (!byId.has(s.journal_id) || seen.has(s.journal_id)) continue;
    seen.add(s.journal_id);
    scores.push(s);
  }

  const catName = prefs.categoryId ? (await supabase.from("journal_categories").select("name").eq("id", prefs.categoryId).maybeSingle()).data?.name : undefined;
  const articleKeywords = [...new Set([...a.keywords, ...analysis.keywords])];

  const rows = scores.map((s) => {
    const c = byId.get(s.journal_id)!;
    const scopeAvailable = Boolean(c.scope);
    const kw = keywordScore(articleKeywords, [...(c.meta?.keywords ?? []), ...(c.meta?.subject_areas ?? []), c.name, c.description ?? ""], c.scope);
    const components = {
      scope: scopeAvailable ? s.scope_score : null,
      topic: s.topic_score,
      methodology: s.methodology_score,
      keyword: kw,
      subject: s.subject_score,
    };
    const total = totalScore(components, weights);
    const pref = evaluatePreferences(
      prefs,
      {
        rank: c.accreditation.rank,
        accreditationState: c.accreditation.state,
        indexing: c.meta?.indexing ?? [],
        apcStatus: c.meta?.apc_status ?? "unknown",
        apcAmount: c.meta?.apc_amount ?? null,
        apcCurrency: c.meta?.apc_currency ?? "IDR",
        languages: c.meta?.languages ?? [],
        categoryIds: c.categories.map((x) => x.id),
        issuesPerYear: c.meta?.issues_per_year ?? null,
      },
      catName ?? undefined,
    );
    const missing = [...s.missing_information];
    if (!scopeAvailable && !missing.some((m) => /scope/i.test(m))) missing.unshift("Focus & Scope jurnal belum tersedia di database.");
    return {
      analysis_id: a.id,
      journal_id: c.id,
      total,
      scopeAvailable,
      row: {
        total_score: total,
        match_category: matchCategory(total, scopeAvailable),
        scope_score: components.scope,
        topic_score: components.topic,
        methodology_score: components.methodology,
        keyword_score: components.keyword,
        subject_score: components.subject,
        weights: weights as unknown as NonNullable<Json>,
        explanation: s.explanation,
        matching_factors: s.matching_factors.slice(0, 8),
        mismatch_factors: s.mismatch_factors.slice(0, 8),
        missing_information: missing.slice(0, 8),
        scope_available: scopeAvailable,
        meets_preferences: pref.meets,
        preference_notes: pref.notes,
        journal_snapshot: {
          name: c.name,
          publisher: c.publisher,
          print_issn: c.print_issn,
          online_issn: c.online_issn,
          logo_url: c.meta?.logo_url ?? null,
          website_url: c.meta?.website_url ?? null,
          submission_url: c.meta?.submission_url ?? null,
          author_guidelines_url: c.meta?.author_guidelines_url ?? null,
          apc_status: c.meta?.apc_status ?? "unknown",
          apc_amount: c.meta?.apc_amount ?? null,
          apc_currency: c.meta?.apc_currency ?? "IDR",
          publication_frequency: c.meta?.publication_frequency ?? null,
          languages: c.meta?.languages ?? [],
          categories: c.categories.map((x) => x.name),
          accreditation: c.accreditation,
          metadata_verified_at: c.meta?.metadata_verified_at ?? null,
        } as unknown as Json,
      },
    };
  });

  rows.sort((x, y) => Number(y.scopeAvailable) - Number(x.scopeAvailable) || y.total - x.total);
  if (rows.length) {
    const { error } = await supabase
      .from("journal_recommendations")
      .insert(rows.map((r, i) => ({ analysis_id: r.analysis_id, journal_id: r.journal_id, position: i + 1, ...r.row })));
    if (error) throw error;
  }

  const fresh = await loadRow(supabase, a.id);
  const { error } = await supabase
    .from("article_analyses")
    .update({
      status: "completed",
      candidate_count: candidates.length,
      scored_count: rows.length,
      completed_at: new Date().toISOString(),
      is_demo: (fresh?.is_demo ?? false) || res.isDemo,
      input_tokens: (fresh?.input_tokens ?? 0) + res.usage.inputTokens,
      output_tokens: (fresh?.output_tokens ?? 0) + res.usage.outputTokens,
      error_message: null,
    })
    .eq("id", a.id);
  if (error) throw error;
  return { state: "completed", recommendations: rows.length };
}
