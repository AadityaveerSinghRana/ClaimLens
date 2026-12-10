import { PROMPT_AGENTS } from '../data/agents';
import {
  ActiveClaimSession,
  AuditLogEntry,
  ClaimQualityRecord,
  DecisionType,
  PromptAgentId,
  PromptLibraryState,
  PromptVersionEntry,
  RecipientSettings,
} from '../types/claim';

const AUDIT_STORAGE_KEY = 'claimlens_audit_log_v1';
const QUALITY_STORAGE_KEY = 'claimlens_quality_records_v1';
const PROMPTS_STORAGE_KEY = 'claimlens_prompt_library_v1';
const RECIPIENT_SETTINGS_KEY = 'claimlens_recipient_settings_v1';
const TAB_SESSION_PREFIX = 'claimlens_tab_session_v1_';
const TAB_LATEST_KEY = 'claimlens_tab_latest_v1';

export const DEFAULT_RECIPIENT_SETTINGS: RecipientSettings = {
  defaultEmail: '',
  routeEmails: {
    standardOfficer: '',
    seniorOfficer: '',
    specialist: '',
    legalTeam: '',
    teamLead: '',
  },
};

export function loadRecipientSettings(): RecipientSettings {
  try {
    const raw = localStorage.getItem(RECIPIENT_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_RECIPIENT_SETTINGS, routeEmails: { ...DEFAULT_RECIPIENT_SETTINGS.routeEmails } };
    const parsed = JSON.parse(raw) as Partial<RecipientSettings>;
    return {
      defaultEmail: typeof parsed.defaultEmail === 'string' ? parsed.defaultEmail : '',
      routeEmails: {
        standardOfficer: parsed.routeEmails?.standardOfficer ?? '',
        seniorOfficer: parsed.routeEmails?.seniorOfficer ?? '',
        specialist: parsed.routeEmails?.specialist ?? '',
        legalTeam: parsed.routeEmails?.legalTeam ?? '',
        teamLead: parsed.routeEmails?.teamLead ?? '',
      },
    };
  } catch {
    return { ...DEFAULT_RECIPIENT_SETTINGS, routeEmails: { ...DEFAULT_RECIPIENT_SETTINGS.routeEmails } };
  }
}

export function saveRecipientSettings(settings: RecipientSettings): void {
  try {
    localStorage.setItem(RECIPIENT_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function saveTabSessionSnapshot(session: ActiveClaimSession): void {
  try {
    const payload = JSON.stringify(session);
    localStorage.setItem(`${TAB_SESSION_PREFIX}${session.claimId}`, payload);
    localStorage.setItem(TAB_LATEST_KEY, payload);
  } catch {
    // Fallback when attached full-resolution photo dataUrls exceed localStorage quota
    try {
      const compactSession: ActiveClaimSession = {
        ...session,
        attachedPhotos: session.attachedPhotos?.map((photo) => ({
          ...photo,
          dataUrl: '',
        })),
      };
      const compactPayload = JSON.stringify(compactSession);
      localStorage.setItem(
        `${TAB_SESSION_PREFIX}${session.claimId}`,
        compactPayload,
      );
      localStorage.setItem(TAB_LATEST_KEY, compactPayload);
    } catch {
      // ignore storage quota errors
    }
  }
}

export function loadTabSessionSnapshot(
  claimId?: string | null,
): ActiveClaimSession | null {
  try {
    const key = claimId ? `${TAB_SESSION_PREFIX}${claimId}` : TAB_LATEST_KEY;
    const raw = localStorage.getItem(key) ?? localStorage.getItem(TAB_LATEST_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ActiveClaimSession;
  } catch {
    return null;
  }
}

export function loadAuditLog(): AuditLogEntry[] {
  try {
    const raw = localStorage.getItem(AUDIT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAuditLog(entries: AuditLogEntry[]): void {
  try {
    localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // ignore storage quota errors
  }
}

export function loadQualityRecords(): ClaimQualityRecord[] {
  try {
    const raw = localStorage.getItem(QUALITY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveQualityRecords(records: ClaimQualityRecord[]): void {
  try {
    localStorage.setItem(QUALITY_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // ignore
  }
}

export function buildDefaultPromptLibrary(): PromptLibraryState {
  const state: PromptLibraryState = {};
  for (const agent of PROMPT_AGENTS) {
    if (agent.v2Preset) {
      state[agent.id] = {
        currentVersion: agent.v2Preset.version,
        currentPrompt: agent.v2Preset.systemInstruction,
        history: [
          {
            version: agent.v2Preset.version,
            promptText: agent.v2Preset.systemInstruction,
            issueObserved: agent.v2Preset.issueObserved,
            changeMade: agent.v2Preset.changeMade,
            result: agent.v2Preset.result,
            savedAt: '2026-12-10T06:18:20.000Z',
          },
        ],
      };
    } else {
      state[agent.id] = {
        currentVersion: 1,
        currentPrompt: agent.defaultSystemInstruction,
        history: [],
      };
    }
  }
  return state;
}

export function loadPromptLibrary(): PromptLibraryState {
  const defaults = buildDefaultPromptLibrary();
  try {
    const raw = localStorage.getItem(PROMPTS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as PromptLibraryState;
    for (const agent of PROMPT_AGENTS) {
      const existing = parsed[agent.id];
      if (
        !existing ||
        (agent.v2Preset &&
          existing.currentVersion === 1 &&
          existing.history.length === 0)
      ) {
        parsed[agent.id] = defaults[agent.id];
      }
    }
    return parsed;
  } catch {
    return defaults;
  }
}

export function savePromptLibrary(state: PromptLibraryState): void {
  try {
    localStorage.setItem(PROMPTS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function addPromptVersion(
  state: PromptLibraryState,
  agentId: PromptAgentId,
  newPrompt: string,
  issueObserved: string,
  changeMade: string,
  result: string,
): PromptLibraryState {
  const existing = state[agentId] ?? {
    currentVersion: 1,
    currentPrompt: newPrompt,
    history: [],
  };
  const nextVersion = existing.currentVersion + 1;
  const entry: PromptVersionEntry = {
    version: nextVersion,
    promptText: newPrompt,
    issueObserved: issueObserved.trim() || 'Not specified',
    changeMade: changeMade.trim() || 'Prompt refinement',
    result: result.trim() || 'Pending verification',
    savedAt: new Date().toISOString(),
  };
  const updated: PromptLibraryState = {
    ...state,
    [agentId]: {
      currentVersion: nextVersion,
      currentPrompt: newPrompt,
      history: [entry, ...existing.history],
    },
  };
  savePromptLibrary(updated);
  return updated;
}

export function computeQualityRecord(
  session: ActiveClaimSession,
  decisionType: DecisionType,
): ClaimQualityRecord {
  const facts = session.stages.stage3_facts.data?.facts ?? [];
  const totalFacts = facts.length;
  let correctFacts = 0;
  let wrongFacts = 0;
  let editedFacts = 0;

  for (const f of facts) {
    const status = session.review.factReviews[f.id]?.status;
    if (status === 'correct') correctFacts++;
    else if (status === 'wrong') wrongFacts++;
    else if (status === 'edited') editedFacts++;
  }

  const qa = session.stages.stage7_qa.data;
  const untraceableQuotes = qa
    ? qa.quote_checks.filter((q) => !q.matched).length
    : 0;
  const missedFactsCount = session.review.missedFacts.length;

  const flags = session.stages.stage5_inconsistencies.data?.flags ?? [];
  const totalFlags = flags.length;
  let validFlags = 0;
  let falseFlags = 0;
  for (const fl of flags) {
    const st = session.review.flagReviews[fl.id];
    if (st === 'valid') validFlags++;
    else if (st === 'not_an_issue') falseFlags++;
  }

  const missedInconsistenciesCount = session.review.missedIssues.filter(
    (m) => m.kind === 'inconsistency',
  ).length;
  const missedSensitivityCount = session.review.missedIssues.filter(
    (m) => m.kind === 'sensitivity_signal',
  ).length;

  const forbiddenLanguageIncidents = qa?.forbidden_terms_found?.length ?? 0;
  const traceabilityPct = qa?.traceability_pct ?? 100;

  // Hallucinated facts = facts marked wrong + untraceable quotes (capped logically or counted directly)
  const hallucinatedCount = wrongFacts + untraceableQuotes;
  const weightedErrorCost =
    hallucinatedCount * 5 +
    missedSensitivityCount * 5 +
    missedInconsistenciesCount * 3 +
    falseFlags * 2 +
    editedFacts * 1;

  const humanReviewMs = session.review.reviewStartedAt
    ? Math.max(1000, Date.now() - session.review.reviewStartedAt)
    : 5000;

  const claimTypeVal = session.stages.stage1_intake.data?.claim_type?.value;
  const claimLabel =
    claimTypeVal && claimTypeVal !== 'Not stated'
      ? `${session.claimId} (${claimTypeVal})`
      : session.claimId;

  return {
    claimId: session.claimId,
    claimLabel,
    completedAt: new Date().toISOString(),
    totalFacts,
    correctFacts,
    wrongFacts,
    editedFacts,
    untraceableQuotes,
    missedFactsCount,
    totalFlags,
    validFlags,
    falseFlags,
    missedInconsistenciesCount,
    missedSensitivityCount,
    forbiddenLanguageIncidents,
    traceabilityPct,
    aiProcessingMs: session.totalAiDurationMs,
    humanReviewMs,
    weightedErrorCost,
    decisionType,
  };
}
