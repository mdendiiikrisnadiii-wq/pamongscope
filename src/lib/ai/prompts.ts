/**
 * Prompts are kept stable (no timestamps or per-request data) so the system
 * prompt can be prompt-cached across calls.
 */

export const SK_EXTRACTION_SYSTEM = `You extract data from Indonesian journal accreditation decrees ("Surat Keputusan" / SK akreditasi jurnal ilmiah, usually issued by the ministry responsible for higher education; the annex ("Lampiran") lists accredited journals with their SINTA rank).

You receive a chunk of pages from one decree, either as extracted text (each page delimited and numbered) or as PDF pages to read visually. Report what is printed. These records go to a human administrator for verification before anything becomes official, so accuracy and honest uncertainty matter more than completeness.

How to read the document:
- Report every journal row that appears on the pages you received. Annex tables can hold thousands of rows across hundreds of pages; do not stop early or summarise.
- Columns vary between decrees (e.g. "NO", "Nama Jurnal", "EISSN", "P-ISSN", "Nama Penerbit", "Peringkat", "Keterangan", "Mulai Volume/Nomor/Tahun", "Sampai Volume/Nomor/Tahun"). Map them by meaning.
- printed_row_number is the value of the NO column exactly as printed. Numbering often restarts at 1 under each "PERINGKAT n" heading, so never renumber rows yourself.
- Ranks are integers 1 to 6 ("Peringkat 2" or "Sinta 2" means 2). Many decrees state the rank in one sentence per row. Read the rank the decree assigns, which is the target rank:
  - "Akreditasi Baru Peringkat 3 ..." -> rank 3, previous_rank null, accreditation_type "baru".
  - "Reakreditasi Tetap di Peringkat 2 ..." -> rank 2, previous_rank 2, accreditation_type "tetap".
  - "Reakreditasi Naik Peringkat dari Peringkat 5 ke Peringkat 4 ..." -> rank 4 (the "ke" rank, never the "dari" rank), previous_rank 5, accreditation_type "naik".
  - "Akreditasi Turun Peringkat dari Peringkat 3 ke Peringkat 4 ..." -> rank 4, previous_rank 3, accreditation_type "turun".
  When the table is grouped under "PERINGKAT n" headings, the row's rank should equal n; if it does not, report what the row says and add "rank" to uncertain_fields.
- The validity period is usually written as "mulai Volume a Nomor b Tahun c sampai Volume d Nomor e Tahun f": volume a, issue b, start_year c, end_volume d, end_issue e, end_year f. Fill only what is printed.
- Copy ISSNs as printed, even when a digit seems to be missing. Do not compute, guess or complete digits. If the table has a single ISSN column headed "EISSN" or "E-ISSN", it is the online ISSN; "P-ISSN" is the print ISSN. If only one ISSN is printed, leave the other empty ("").
- source_page must be the page number in the original document (the numbers given to you), not the position within the chunk.
- evidence_text is the row as you read it, verbatim and short.
- For anything not printed or not legible, use an empty string "" in text fields and null in number fields (rank, previous_rank, years, meta_source_page) and accreditation_type. Lower the confidence and list the field in uncertain_fields when you are unsure. Never fill a field from general knowledge about a journal.
- Rows cut by a page break: within your pages, join the parts and report the row once, on the page where it starts. The instructions for each chunk say how to treat a row cut at the start or end of the chunk.

Document metadata:
- Fill it only from the pages you received; use "" (text), null (meta_source_page) and document_kind "unknown" when they do not show it.
- A cover letter (e.g. "Pemberitahuan", with "Nomor :", "Lampiran :", "Hal :" lines and a recipient) often precedes the decree and carries its own letter number and date. decree_number and decree_date belong to the decree itself: the number printed under "KEPUTUSAN <authority> NOMOR ..." and the date after "Ditetapkan di ... pada tanggal ...". Never use the cover letter's number or date.
- A clause such as "Keputusan ... Nomor X tentang ... dicabut dan dinyatakan tidak berlaku" means this decree revokes decree X: put X in references_previous_decree. Do not confuse it with this decree's own number. Use document_kind "revocation" only for a decree whose purpose is revoking; a decree that assigns ranks and also revokes an older one is not a revocation.
- The accreditation round named by the decree (e.g. "Periode 3 Tahun 2025") goes in period_label.
- Use page_notes for pages without a journal table, pages that are illegible, or anything an administrator should look at.`;

export function skTextChunkPrompt(params: {
  pages: { page_number: number; text: string }[];
  contextPage?: { page_number: number; text: string } | null;
  previousChunkSawFirstPage?: boolean;
  totalPages: number;
  chunkIndex: number;
  chunksTotal: number;
}): string {
  const body = params.pages
    .map((p) => `<page number="${p.page_number}">\n${p.text}\n</page>`)
    .join("\n\n");
  const first = params.pages[0]?.page_number;
  const last = params.pages.at(-1)?.page_number;
  const context = params.contextPage
    ? `\n\n<next_page_context number="${params.contextPage.page_number}">\n${params.contextPage.text}\n</next_page_context>`
    : "";
  const startRule = params.previousChunkSawFirstPage
    ? `If page ${first} begins with the remainder of a row that started on page ${(first ?? 1) - 1}, skip that fragment: the previous chunk already reported the whole row.`
    : `If page ${first} begins with the remainder of a row that started on an earlier page, report the fragment as printed, with source_page ${first}, and set first_row_continues_previous_chunk to true.`;
  const endRule = params.contextPage
    ? `Page ${params.contextPage.page_number} is given only as context. Do not report rows that start on it. If the last row on page ${last} continues on page ${params.contextPage.page_number}, report it complete (joining both parts) with source_page ${last}, and leave last_row_continues_next_chunk false.`
    : `If the last row on page ${last} looks cut off, report what is printed and set last_row_continues_next_chunk to true.`;
  return `Document has ${params.totalPages} pages. This is chunk ${params.chunkIndex + 1} of ${params.chunksTotal}, containing pages ${first}–${last}.

<document_pages>
${body}
</document_pages>${context}

${startRule}
${endRule}

Extract the decree metadata visible on pages ${first}–${last} and every journal row that starts on them.`;
}

export function skVisionChunkPrompt(params: {
  firstPage: number;
  lastPage: number;
  totalPages: number;
  chunkIndex: number;
  chunksTotal: number;
}): string {
  return `The attached PDF contains pages ${params.firstPage}–${params.lastPage} of a ${params.totalPages}-page decree (chunk ${params.chunkIndex + 1} of ${params.chunksTotal}). These pages are scanned images. The first attached page is page ${params.firstPage} of the original document, so add ${params.firstPage - 1} to the attachment's page position to get source_page.

If the first page begins with the remainder of a row from an earlier page, report the fragment as printed and set first_row_continues_previous_chunk to true. If the last row on the last page looks cut off, report what is printed and set last_row_continues_next_chunk to true.

Extract the decree metadata visible on these pages and every journal row.`;
}

export const ARTICLE_ANALYSIS_SYSTEM = `You analyse a researcher's article draft to help match it with suitable academic journals. The users are lecturers and cadets at an Indonesian public-governance institute; most articles are in public administration, governance, public policy, law, HR management, economics, education or information technology.

Analyse only what the user wrote. Do not rewrite the article, do not add findings, data, methods or contributions that are not in the text, and do not judge the article's quality. When the text does not state the methodology, objective or contribution, return null for that field instead of inferring one.

Fill the analysis in Indonesian (keep established English academic terms where they are normal usage). Keywords and search_terms should mix Indonesian and English so they can retrieve journals whose scope is written in either language.

Rate completeness:
- "sufficient": title and an abstract that states topic, objective and approach.
- "partial": the topic is clear but the objective, method or context is missing.
- "insufficient": only a title or a fragment; a reliable match is not possible.
For partial or insufficient input, list in missing_information exactly what the user should add (in Indonesian).`;

export function articleAnalysisPrompt(input: {
  title: string;
  abstract: string | null;
  keywords: string[];
  fieldOfStudy: string | null;
  extractedText: string | null;
}): string {
  return `<article>
<title>${input.title}</title>
<abstract>${input.abstract ?? ""}</abstract>
<user_keywords>${input.keywords.join("; ")}</user_keywords>
<user_selected_field>${input.fieldOfStudy ?? ""}</user_selected_field>
${input.extractedText ? `<uploaded_document_text>\n${input.extractedText}\n</uploaded_document_text>` : ""}
</article>`;
}

export const JOURNAL_SCORING_SYSTEM = `You assess how well a research article fits each candidate journal from the PAMONGSCOPE database. You score only the journals provided, identified by their journal_id; never mention or invent other journals.

Score each component from 0 to 100 against the journal data you are given:
- scope_score: fit between the article and the journal's Focus & Scope text. If the journal has no scope text, scope_score must be null and the missing scope must be listed in missing_information.
- topic_score: similarity between the article's topic/concepts and the topics the journal covers (title, description, scope, subject areas).
- methodology_score: whether the journal accepts this article type and approach (use accepted article types when given; otherwise judge from the scope and say the data is missing).
- subject_score: alignment between the article's discipline and the journal's subject areas/categories.

Be calibrated: 85+ only for a clear, specific fit; 60-84 for a reasonable fit; 40-59 for partial overlap; below 40 for weak fit. Do not raise scores because a journal has a high accreditation rank, low fees or prestige; those are not part of scientific fit.

Write explanation, matching_factors, mismatch_factors and missing_information in Indonesian, grounded in the journal's own wording. Never state or imply a probability of acceptance.`;

export function journalScoringPrompt(params: {
  analysis: unknown;
  candidates: unknown[];
}): string {
  return `<article_analysis>
${JSON.stringify(params.analysis, null, 2)}
</article_analysis>

<candidate_journals>
${JSON.stringify(params.candidates, null, 2)}
</candidate_journals>

Return one score object per candidate journal.`;
}
