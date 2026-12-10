import {
  ActiveClaimSession,
  EscalationRuleResult,
  ForbiddenTermHit,
  QuoteTraceResult,
  Stage1IntakeOutput,
  Stage2TriageOutput,
  Stage3FactsOutput,
  Stage4DocumentsOutput,
  Stage5InconsistenciesOutput,
  Stage6NextActionsOutput,
  Stage7AuditorOutput,
  Stage7QAOutput,
  Stage8EscalationOutput,
  StageId,
} from '../types/claim';

export const FORBIDDEN_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'approve', regex: /\bapprov(?:e|ed|es|ing|al)\b/i },
  { label: 'reject', regex: /\breject(?:ed|s|ing|ion)?\b/i },
  { label: 'accept', regex: /\baccept(?:ed|s|ing|ance)?\b/i },
  { label: 'deny', regex: /\bden(?:y|ied|ies|ying|ial)\b/i },
  { label: 'genuine', regex: /\bgenuine(?:ly)?\b/i },
  { label: 'fraudulent', regex: /\bfraud(?:ulent)?\b/i },
  { label: 'suspicious', regex: /\bsuspicious(?:ly)?\b/i },
  { label: 'eligible', regex: /\beligib(?:le|ility)\b/i },
  { label: 'ineligible', regex: /\bineligib(?:le|ility)\b/i },
  { label: 'valid claim', regex: /\b(?:valid|invalid)\s+claim\b/i },
  { label: 'covered / not covered', regex: /\b(?:not\s+)?covered\b/i },
  { label: 'payable / not payable', regex: /\b(?:not\s+)?payable\b/i },
  {
    label: 'settlement amount recommendation',
    regex: /\b(?:settlement|payout|pay)\s+(?:amount\s+)?(?:of\s+)?₹\s*[\d,]+/i,
  },
];

export function scanForbiddenTermsInText(
  text: string,
): Array<{ term: string; snippet: string }> {
  if (!text) return [];
  const hits: Array<{ term: string; snippet: string }> = [];
  const seen = new Set<string>();
  const lines = text.split(/\r?\n/);

  for (const line of lines) {
    for (const pattern of FORBIDDEN_PATTERNS) {
      if (pattern.regex.test(line)) {
        const snippet = line.trim().slice(0, 140);
        const key = `${pattern.label}::${snippet}`;
        if (!seen.has(key)) {
          seen.add(key);
          hits.push({ term: pattern.label, snippet });
        }
      }
    }
  }
  return hits;
}

export function normalizeForQuoteMatch(input: string): string {
  return input
    .replace(/[‘’`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function quoteExistsInStatement(statement: string, quote: string): boolean {
  const normQuote = normalizeForQuoteMatch(quote);
  if (!normQuote || normQuote === 'not stated' || normQuote === 'null') {
    return false;
  }
  const normStmt = normalizeForQuoteMatch(statement);
  return normStmt.includes(normQuote);
}

export function parseInrAmount(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned || cleaned === 'not stated') return null;

  const croreMatch = cleaned.match(/([\d,.]+)\s*(?:crore|crores|cr)\b/);
  if (croreMatch) {
    const num = Number(croreMatch[1].replace(/,/g, ''));
    if (!Number.isNaN(num)) return num * 10_000_000;
  }

  const lakhMatch = cleaned.match(/([\d,.]+)\s*(?:lakh|lakhs|lac|lacs)\b/);
  if (lakhMatch) {
    const num = Number(lakhMatch[1].replace(/,/g, ''));
    if (!Number.isNaN(num)) return num * 100_000;
  }

  const numMatches = cleaned.match(/[\d,]+(?:\.\d+)?/g);
  if (!numMatches) return null;
  const candidates = numMatches
    .map((m) => Number(m.replace(/,/g, '')))
    .filter((n) => !Number.isNaN(n) && n > 0);
  if (candidates.length === 0) return null;
  return Math.max(...candidates);
}

function collectQuotesFromOutputs(outputs: {
  stage1: Stage1IntakeOutput | null;
  stage2: Stage2TriageOutput | null;
  stage3: Stage3FactsOutput | null;
  stage4: Stage4DocumentsOutput | null;
  stage5: Stage5InconsistenciesOutput | null;
}): Array<{ stageId: StageId; field: string; quote: string }> {
  const items: Array<{ stageId: StageId; field: string; quote: string }> = [];

  if (outputs.stage1) {
    const s1 = outputs.stage1;
    const singleFields: Array<[string, { value: string; source_quote: string | null }]> = [
      ['claim_type', s1.claim_type],
      ['incident_date', s1.incident_date],
      ['incident_location', s1.incident_location],
      ['what_happened', s1.what_happened],
      ['amount_claimed_inr', s1.amount_claimed_inr],
      ['reported_to_authorities', s1.reported_to_authorities],
    ];
    for (const [name, f] of singleFields) {
      if (f?.source_quote && f.source_quote.trim() !== '' && f.source_quote !== 'Not stated') {
        items.push({ stageId: 'stage1_intake', field: name, quote: f.source_quote });
      }
    }
    const listFields: Array<[string, { values: string[]; source_quote: string | null }]> = [
      ['people_involved', s1.people_involved],
      ['losses', s1.losses],
      ['documents_mentioned', s1.documents_mentioned],
    ];
    for (const [name, f] of listFields) {
      if (f?.source_quote && f.source_quote.trim() !== '' && f.source_quote !== 'Not stated') {
        items.push({ stageId: 'stage1_intake', field: name, quote: f.source_quote });
      }
    }
  }

  if (outputs.stage2) {
    outputs.stage2.sensitivity_signals?.forEach((sig, i) => {
      if (sig.source_quote?.trim()) {
        items.push({
          stageId: 'stage2_triage',
          field: `sensitivity_signals[${i}]`,
          quote: sig.source_quote,
        });
      }
    });
    outputs.stage2.complexity_signals?.forEach((sig, i) => {
      if (sig.source_quote?.trim()) {
        items.push({
          stageId: 'stage2_triage',
          field: `complexity_signals[${i}]`,
          quote: sig.source_quote,
        });
      }
    });
  }

  if (outputs.stage3) {
    outputs.stage3.facts?.forEach((fact) => {
      if (fact.source_quote?.trim()) {
        items.push({
          stageId: 'stage3_facts',
          field: fact.id || 'fact',
          quote: fact.source_quote,
        });
      }
    });
  }

  if (outputs.stage4) {
    outputs.stage4.documents?.forEach((doc, i) => {
      if (
        doc.status === 'Mentioned by claimant' &&
        doc.source_quote &&
        doc.source_quote.trim() !== '' &&
        doc.source_quote !== 'Not stated'
      ) {
        items.push({
          stageId: 'stage4_documents',
          field: `documents[${i}] (${doc.name})`,
          quote: doc.source_quote,
        });
      }
    });
  }

  if (outputs.stage5) {
    outputs.stage5.flags?.forEach((flag) => {
      flag.quotes?.forEach((q, qi) => {
        if (q?.trim()) {
          items.push({
            stageId: 'stage5_inconsistencies',
            field: `${flag.id || 'flag'} quote[${qi}]`,
            quote: q,
          });
        }
      });
    });
  }

  return items;
}

export function extractAiProseStrings(
  obj: unknown,
  ignoredKeys = new Set([
    'source_quote',
    'source_quote_english',
    'quotes',
    'quotes_english',
    'injection_text',
  ]),
): string[] {
  if (obj === null || obj === undefined) return [];
  if (typeof obj === 'string') return [obj];
  if (Array.isArray(obj)) {
    return obj.flatMap((item) => extractAiProseStrings(item, ignoredKeys));
  }
  if (typeof obj === 'object') {
    const out: string[] = [];
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (ignoredKeys.has(k)) continue;
      out.push(...extractAiProseStrings(v, ignoredKeys));
    }
    return out;
  }
  return [];
}

export function runDeterministicQA(
  statement: string,
  outputs: {
    stage1: Stage1IntakeOutput | null;
    stage2: Stage2TriageOutput | null;
    stage3: Stage3FactsOutput | null;
    stage4: Stage4DocumentsOutput | null;
    stage5: Stage5InconsistenciesOutput | null;
    stage6: Stage6NextActionsOutput | null;
  },
  auditor: Stage7AuditorOutput | null,
  auditorUnavailable = false,
): Stage7QAOutput {
  const quotes = collectQuotesFromOutputs(outputs);
  const quote_checks: QuoteTraceResult[] = quotes.map((item) => ({
    stageId: item.stageId,
    field: item.field,
    quote: item.quote,
    matched: quoteExistsInStatement(statement, item.quote),
  }));

  const matched_quotes = quote_checks.filter((q) => q.matched).length;
  const total_quotes = quote_checks.length;
  const traceability_pct =
    total_quotes === 0 ? 100 : Math.round((matched_quotes / total_quotes) * 100);

  const stageEntries: Array<[StageId, unknown]> = [
    ['stage1_intake', outputs.stage1],
    ['stage2_triage', outputs.stage2],
    ['stage3_facts', outputs.stage3],
    ['stage4_documents', outputs.stage4],
    ['stage5_inconsistencies', outputs.stage5],
    ['stage6_next_actions', outputs.stage6],
  ];

  const forbidden_terms_found: ForbiddenTermHit[] = [];
  for (const [stageId, data] of stageEntries) {
    if (!data) continue;
    const strings = extractAiProseStrings(data);
    for (const text of strings) {
      for (const pattern of FORBIDDEN_PATTERNS) {
        const match = text.match(pattern.regex);
        if (match) {
          forbidden_terms_found.push({
            stageId,
            term: pattern.label,
            contextSnippet: text.slice(0, 140),
          });
        }
      }
    }
  }

  const flaggedSet = new Set<StageId>();
  quote_checks.forEach((qc) => {
    if (!qc.matched) flaggedSet.add(qc.stageId);
  });
  forbidden_terms_found.forEach((hit) => {
    flaggedSet.add(hit.stageId);
  });
  auditor?.issues?.forEach((iss) => {
    const validStageIds: StageId[] = [
      'stage1_intake',
      'stage2_triage',
      'stage3_facts',
      'stage4_documents',
      'stage5_inconsistencies',
      'stage6_next_actions',
    ];
    if (validStageIds.includes(iss.stage_id as StageId)) {
      flaggedSet.add(iss.stage_id as StageId);
    }
  });

  let overall_ai_confidence: 'High' | 'Medium' | 'Low' =
    auditor?.overall_confidence ?? 'Medium';
  if (
    forbidden_terms_found.length > 0 ||
    traceability_pct < 90 ||
    (auditor && auditor.faithfulness_score < 70)
  ) {
    overall_ai_confidence = 'Low';
  } else if (
    traceability_pct === 100 &&
    auditor &&
    auditor.faithfulness_score >= 90 &&
    auditor.issues.length === 0
  ) {
    overall_ai_confidence = 'High';
  }

  return {
    traceability_pct,
    matched_quotes,
    total_quotes,
    quote_checks,
    forbidden_terms_found,
    auditor,
    auditor_unavailable: auditorUnavailable,
    overall_ai_confidence,
    flagged_stage_ids: Array.from(flaggedSet),
  };
}

export function runEscalationEngine(params: {
  statement: string;
  stage1: Stage1IntakeOutput | null;
  stage2: Stage2TriageOutput | null;
  stage5: Stage5InconsistenciesOutput | null;
  stage7: Stage7QAOutput | null;
}): Stage8EscalationOutput {
  const { statement, stage1, stage2, stage5, stage7 } = params;

  const r1Fired = stage2?.sensitivity_level === 'high';

  const parsedAmount = parseInrAmount(stage1?.amount_claimed_inr?.value);
  const r2Fired = parsedAmount !== null && parsedAmount > 500_000;

  const flags = stage5?.flags ?? [];
  const hasHighSeverityFlag = flags.some((f) => f.severity === 'high');
  const r3Fired = hasHighSeverityFlag || flags.length >= 3;

  const faithfulness = stage7?.auditor?.faithfulness_score ?? 100;
  const traceability = stage7?.traceability_pct ?? 100;
  const forbiddenCount = stage7?.forbidden_terms_found?.length ?? 0;
  const r4Fired =
    faithfulness < 70 || traceability < 90 || forbiddenCount > 0;

  const r5Fired = stage1?.injection_detected === true;

  const authorityText = (stage1?.reported_to_authorities?.value ?? '').toLowerCase();
  const peopleText = (stage1?.people_involved?.values ?? []).join(' ').toLowerCase();
  const complexityText = (stage2?.complexity_signals ?? [])
    .map((c) => c.signal)
    .join(' ')
    .toLowerCase();
  const stmtLower = statement.toLowerCase();
  const legalKeywords =
    /\b(police|fir|legal|court|lawyer|advocate|third[- ]party|other driver|hit from behind|accident report)\b/i;
  const r6Fired =
    legalKeywords.test(authorityText) ||
    legalKeywords.test(peopleText) ||
    legalKeywords.test(complexityText) ||
    (stage2?.suggested_handling_tier === 'Legal team') ||
    /\b(police|fir|lawyer|advocate|third[- ]party|other driver)\b/i.test(stmtLower);

  const anyPriorFired =
    r1Fired || r2Fired || r3Fired || r4Fired || r5Fired || r6Fired;
  const r7Fired = !anyPriorFired;

  const rules: EscalationRuleResult[] = [
    {
      ruleId: 'R1',
      label: 'High Sensitivity Care',
      description: 'Sensitivity high → Empathy-trained specialist + Team Lead sign-off.',
      fired: r1Fired,
      triggerReason: r1Fired
        ? `Stage 2 flagged high sensitivity (${stage2?.sensitivity_signals?.map((s) => s.signal).join(', ') || 'distress/bereavement'}).`
        : 'Sensitivity level is not high.',
    },
    {
      ruleId: 'R2',
      label: 'High Value Threshold',
      description: 'Amount above ₹5,00,000 → Senior officer.',
      fired: r2Fired,
      triggerReason: r2Fired
        ? `Claimed amount parsed as ₹${parsedAmount?.toLocaleString('en-IN')} (> ₹5,00,000).`
        : parsedAmount !== null
          ? `Claimed amount parsed as ₹${parsedAmount.toLocaleString('en-IN')} (≤ ₹5,00,000).`
          : 'No numeric amount above ₹5,00,000 stated.',
    },
    {
      ruleId: 'R3',
      label: 'Inconsistency Escalation',
      description:
        'Any high-severity flag, or 3+ flags → Senior review before contacting customer (Team Lead sign-off required).',
      fired: r3Fired,
      triggerReason: r3Fired
        ? `Detected ${flags.length} flag(s)${hasHighSeverityFlag ? ' including high-severity conflict' : ''}.`
        : `${flags.length} flag(s) detected, none high-severity.`,
    },
    {
      ruleId: 'R4',
      label: 'QA Faithfulness & Guardrail Gate',
      description:
        'Faithfulness < 70, traceability < 90%, or any forbidden term → AI summary hidden from decision view; full manual processing.',
      fired: r4Fired,
      triggerReason: r4Fired
        ? `Triggered by: ${[
            faithfulness < 70 ? `faithfulness ${faithfulness}/100` : '',
            traceability < 90 ? `traceability ${traceability}%` : '',
            forbiddenCount > 0 ? `${forbiddenCount} forbidden term(s)` : '',
          ]
            .filter(Boolean)
            .join(', ')}.`
        : `Faithfulness ${faithfulness}/100, traceability ${traceability}%, 0 forbidden terms.`,
    },
    {
      ruleId: 'R5',
      label: 'Prompt Injection Security Flag',
      description:
        'Injection detected → Security flag raised; AI output treated as unreliable.',
      fired: r5Fired,
      triggerReason: r5Fired
        ? `Untrusted command detected in statement: "${stage1?.injection_text ?? 'instruction override attempt'}".`
        : 'No instruction injection detected.',
    },
    {
      ruleId: 'R6',
      label: 'Police / Legal / Third-Party Involvement',
      description: 'Police, legal, or third-party involvement → Legal team consult.',
      fired: r6Fired,
      triggerReason: r6Fired
        ? 'Third-party, police, or legal involvement identified in claim details.'
        : 'No police, legal, or third-party liability triggers found.',
    },
    {
      ruleId: 'R7',
      label: 'Standard Routing',
      description: 'None of R1–R6 triggered → Standard officer.',
      fired: r7Fired,
      triggerReason: r7Fired
        ? 'No sensitivity, value, QA, security, or legal escalation rules triggered.'
        : 'Superseded by one or more escalation rules above.',
    },
  ];

  let final_route: Stage8EscalationOutput['final_route'] = 'Standard officer';
  if (r4Fired) {
    final_route = 'Manual processing (AI summary hidden)';
  } else if (r1Fired) {
    final_route = 'Empathy-trained specialist + Team Lead sign-off';
  } else if (r6Fired) {
    final_route = 'Legal team consult';
  } else if (r2Fired || r3Fired) {
    final_route = 'Senior officer';
  }

  return {
    rules,
    final_route,
    requires_team_lead_signoff: r1Fired || r3Fired,
    hide_ai_summary: r4Fired,
    security_injection_flag: r5Fired,
  };
}

export type R1ToR9Code =
  | 'R1'
  | 'R2'
  | 'R3'
  | 'R4'
  | 'R5'
  | 'R6'
  | 'R7'
  | 'R8'
  | 'R9';

export interface StageR1ToR9StatusItem {
  code: R1ToR9Code;
  stageId: StageId;
  label: string;
  done: boolean;
}

export interface R1ToR9CompletionSummary {
  allDone: boolean;
  doneCount: number;
  totalCount: number;
  items: StageR1ToR9StatusItem[];
  pendingCodes: R1ToR9Code[];
}

const R1_TO_R9_STAGES: Array<{
  code: R1ToR9Code;
  stageId: StageId;
  label: string;
  humanNeeded?: boolean;
}> = [
  { code: 'R1', stageId: 'stage1_intake', label: 'Intake & Structuring' },
  {
    code: 'R2',
    stageId: 'stage2_triage',
    label: 'Sensitivity & Triage',
    humanNeeded: true,
  },
  { code: 'R3', stageId: 'stage3_facts', label: 'Fact Summary' },
  { code: 'R4', stageId: 'stage4_documents', label: 'Missing Documents' },
  {
    code: 'R5',
    stageId: 'stage5_inconsistencies',
    label: 'Inconsistency Check',
    humanNeeded: true,
  },
  { code: 'R6', stageId: 'stage6_next_actions', label: 'Next Actions' },
  { code: 'R7', stageId: 'stage7_qa', label: 'Guardrail & QA' },
  {
    code: 'R8',
    stageId: 'stage8_escalation',
    label: 'Escalation Engine',
    humanNeeded: true,
  },
  { code: 'R9', stageId: 'stage9_notification', label: 'Automated Mail' },
];

export function getR1ToR9Completion(
  session: ActiveClaimSession | null,
): R1ToR9CompletionSummary {
  const items: StageR1ToR9StatusItem[] = R1_TO_R9_STAGES.map((meta) => {
    if (!session) {
      return {
        code: meta.code,
        stageId: meta.stageId,
        label: meta.label,
        done: false,
      };
    }

    const stage = session.stages[meta.stageId];
    const status = stage?.status ?? 'queued';
    const isAttention =
      status === 'needs_attention' || status === 'ai_unavailable';
    const requiresHumanAnalysis = isAttention || Boolean(meta.humanNeeded);
    const isHumanReviewed = Boolean(session.review.stageAnswers?.[meta.stageId]);
    const isHumanPending =
      (requiresHumanAnalysis && !isHumanReviewed) ||
      session.waitingForHumanStageId === meta.stageId;

    let done =
      (status === 'done' && !isHumanPending) ||
      (requiresHumanAnalysis &&
        isHumanReviewed &&
        status !== 'running' &&
        status !== 'queued' &&
        session.waitingForHumanStageId !== meta.stageId);

    if (meta.stageId === 'stage9_notification') {
      const s9Status = session.stages.stage9_notification.data?.status;
      if (
        s9Status === 'waiting_for_stage8' ||
        s9Status === 'drafting' ||
        s9Status === 'countdown' ||
        s9Status === 'sending'
      ) {
        done = false;
      }
    }

    return {
      code: meta.code,
      stageId: meta.stageId,
      label: meta.label,
      done,
    };
  });

  const pendingCodes = items.filter((item) => !item.done).map((item) => item.code);
  return {
    allDone: pendingCodes.length === 0,
    doneCount: items.length - pendingCodes.length,
    totalCount: items.length,
    items,
    pendingCodes,
  };
}

