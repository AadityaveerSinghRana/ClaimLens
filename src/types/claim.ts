export type ScreenId =
  | 'landing'
  | 'logo-reveal'
  | 'workspace'
  | 'escalation-checklist'
  | 'process-map'
  | 'quality'
  | 'prompts';

export type OfficerRole = 'Claim Officer' | 'Team Lead';
export type QueueRole = 'Claim Officer' | 'Team Lead' | 'Specialist';
export type ClaimQueueStatus = 'awaiting_review' | 'in_review' | 'decided';
export type ClaimPriority = 'normal' | 'high' | 'urgent';

export interface SupabaseClaimRow {
  id: string;
  created_at: string;
  claim_statement: string;
  ai_outputs: ActiveClaimSession['stages'];
  escalation_route: string;
  assigned_role: QueueRole;
  status: ClaimQueueStatus;
  priority: ClaimPriority;
  review_deadline: string;
}

export type StageStatus =
  | 'queued'
  | 'running'
  | 'done'
  | 'needs_attention'
  | 'ai_unavailable';

export type StageId =
  | 'stage1_intake'
  | 'stage2_triage'
  | 'stage3_facts'
  | 'stage4_documents'
  | 'stage5_inconsistencies'
  | 'stage6_next_actions'
  | 'stage7_qa'
  | 'stage8_escalation'
  | 'stage9_notification';

export type PromptAgentId =
  | 'stage1_intake'
  | 'stage2_triage'
  | 'stage3_facts'
  | 'stage4_documents'
  | 'stage5_inconsistencies'
  | 'stage6_next_actions'
  | 'stage7_auditor'
  | 'customer_message';

export interface SourcedField {
  value: string;
  source_quote: string | null;
  source_quote_english?: string | null;
}

export interface SourcedListField {
  values: string[];
  source_quote: string | null;
  source_quote_english?: string | null;
}

export interface Stage1IntakeOutput {
  claim_type: SourcedField;
  incident_date: SourcedField;
  incident_location: SourcedField;
  people_involved: SourcedListField;
  what_happened: SourcedField;
  losses: SourcedListField;
  amount_claimed_inr: SourcedField;
  documents_mentioned: SourcedListField;
  reported_to_authorities: SourcedField;
  injection_detected: boolean;
  injection_text: string | null;
}

export interface SignalItem {
  signal: string;
  source_quote: string;
  source_quote_english?: string | null;
}

export interface Stage2TriageOutput {
  sensitivity_level: 'low' | 'medium' | 'high';
  sensitivity_signals: SignalItem[];
  complexity_level: 'low' | 'medium' | 'high';
  complexity_signals: SignalItem[];
  suggested_handling_tier:
    | 'Standard officer'
    | 'Senior officer'
    | 'Empathy-trained specialist'
    | 'Legal team';
  reason: string;
}

export interface ExtractedFact {
  id: string;
  fact: string;
  source_quote: string;
  source_quote_english?: string | null;
  confidence: 'high' | 'medium' | 'low';
}

export interface Stage3FactsOutput {
  one_line_overview: string;
  facts: ExtractedFact[];
  unknowns: string[];
}

export interface DocumentChecklistItem {
  name: string;
  status: 'Mentioned by claimant' | 'Not mentioned';
  source_quote: string | null;
  source_quote_english?: string | null;
  why_needed: string;
  priority: 'essential' | 'supporting';
}

export interface Stage4DocumentsOutput {
  documents: DocumentChecklistItem[];
}

export interface InconsistencyFlag {
  id: string;
  type: string;
  quotes: string[];
  quotes_english?: string[];
  explanation: string;
  possible_innocent_explanations: string[];
  severity: 'low' | 'medium' | 'high';
  clarification_question: string;
}

export interface Stage5InconsistenciesOutput {
  flags: InconsistencyFlag[];
}

export interface NextActionItem {
  action: string;
  reason: string;
  owner: string;
  urgency: 'immediate' | 'standard' | 'scheduled';
}

export interface Stage6NextActionsOutput {
  actions: NextActionItem[];
}

export interface AuditorIssue {
  stage_id: string;
  severity: 'low' | 'medium' | 'high';
  category:
    | 'unsupported_fact'
    | 'decision_language'
    | 'tone_problem'
    | 'missed_detail';
  description: string;
}

export interface Stage7AuditorOutput {
  faithfulness_score: number;
  issues: AuditorIssue[];
  overall_confidence: 'High' | 'Medium' | 'Low';
}

export interface QuoteTraceResult {
  stageId: StageId;
  field: string;
  quote: string;
  matched: boolean;
}

export interface ForbiddenTermHit {
  stageId: StageId;
  term: string;
  contextSnippet: string;
}

export interface Stage7QAOutput {
  traceability_pct: number;
  matched_quotes: number;
  total_quotes: number;
  quote_checks: QuoteTraceResult[];
  forbidden_terms_found: ForbiddenTermHit[];
  auditor: Stage7AuditorOutput | null;
  auditor_unavailable?: boolean;
  overall_ai_confidence: 'High' | 'Medium' | 'Low';
  flagged_stage_ids: StageId[];
}

export interface EscalationRuleResult {
  ruleId: 'R1' | 'R2' | 'R3' | 'R4' | 'R5' | 'R6' | 'R7';
  label: string;
  description: string;
  fired: boolean;
  triggerReason: string;
}

export interface Stage8EscalationOutput {
  rules: EscalationRuleResult[];
  final_route:
    | 'Standard officer'
    | 'Senior officer'
    | 'Empathy-trained specialist + Team Lead sign-off'
    | 'Legal team consult'
    | 'Manual processing (AI summary hidden)';
  requires_team_lead_signoff: boolean;
  hide_ai_summary: boolean;
  security_injection_flag: boolean;
}

export type NotificationStatus =
  | 'waiting_for_stage8'
  | 'drafting'
  | 'countdown'
  | 'sending'
  | 'sent'
  | 'cancelled'
  | 'blocked_by_guardrail'
  | 'failed'
  | 'supabase_not_configured'
  | 'gmail_not_connected';

export interface RecipientSettings {
  defaultEmail: string;
  routeEmails: {
    standardOfficer: string;
    seniorOfficer: string;
    specialist: string;
    legalTeam: string;
    teamLead: string;
  };
}

export interface Stage9NotificationOutput {
  status: NotificationStatus;
  recipient: string;
  cc: string | null;
  route: string;
  subject: string;
  overview: string;
  plainBody: string;
  htmlBody: string;
  forbiddenHits: Array<{ term: string; snippet: string }>;
  countdownRemaining: number;
  messageId: string | null;
  provider?: string | null;
  sentAt: string | null;
  error: string | null;
  draftedAt: string | null;
  editedByOfficer: boolean;
}

export interface PipelineStageState<T = unknown> {
  id: StageId;
  title: string;
  status: StageStatus;
  aiTask: string;
  humanCheck: string;
  decisionOwner: string;
  data: T | null;
  rawJson: string | null;
  error: string | null;
  durationMs: number | null;
  attentionReasons: string[];
}

export type FactReviewStatus = 'unreviewed' | 'correct' | 'wrong' | 'edited';

export interface FactReviewState {
  status: FactReviewStatus;
  editedText?: string;
}

export type FlagReviewStatus = 'unreviewed' | 'valid' | 'not_an_issue';

export type PhotoReviewStatus = 'unreviewed' | 'verified' | 'unclear' | 'flagged';

export interface ClaimPhotoAttachment {
  id: string;
  name: string;
  mimeType: string;
  extension: string;
  sizeBytes: number;
  dataUrl: string;
  width?: number;
  height?: number;
  addedAt: string;
}

export interface MissedFactEntry {
  id: string;
  fact: string;
  addedAt: string;
}

export interface MissedIssueEntry {
  id: string;
  kind: 'inconsistency' | 'sensitivity_signal';
  description: string;
  addedAt: string;
}

export type DecisionType =
  | 'request_more_info'
  | 'escalate'
  | 'approve'
  | 'reject';

export interface OfficerReviewState {
  factReviews: Record<string, FactReviewState>;
  flagReviews: Record<string, FlagReviewStatus>;
  requestedDocs: Record<string, boolean>;
  documentsConfirmed: boolean;
  routingConfirmed: boolean;
  teamLeadSignedOff: boolean;
  teamLeadActorNote?: string;
  readOriginalConfirmed: boolean;
  selectedActionIndices: number[];
  missedFacts: MissedFactEntry[];
  missedIssues: MissedIssueEntry[];
  reviewStartedAt: number | null;
  photoReviews?: Record<string, PhotoReviewStatus>;
  stageAnswers?: Record<
    string,
    {
      answer: string;
      actor: OfficerRole;
      savedAt: string;
    }
  >;
  decision: {
    type: DecisionType;
    reason: string;
    actor: OfficerRole;
    decidedAt: string;
  } | null;
  customerMessage: {
    draft: string;
    finalText: string;
    approvedAndSent: boolean;
    sentAt: string | null;
    aiUnavailable?: boolean;
    error?: string;
  } | null;
}

export interface AuditLogEntry {
  id: string;
  claimId: string;
  timestamp: string;
  actor: string;
  action: string;
  details: string;
}

export interface ClaimQualityRecord {
  claimId: string;
  claimLabel: string;
  completedAt: string;
  totalFacts: number;
  correctFacts: number;
  wrongFacts: number;
  editedFacts: number;
  untraceableQuotes: number;
  missedFactsCount: number;
  totalFlags: number;
  validFlags: number;
  falseFlags: number;
  missedInconsistenciesCount: number;
  missedSensitivityCount: number;
  forbiddenLanguageIncidents: number;
  traceabilityPct: number;
  aiProcessingMs: number;
  humanReviewMs: number;
  weightedErrorCost: number;
  decisionType: DecisionType;
}

export interface PromptVersionEntry {
  version: number;
  promptText: string;
  issueObserved: string;
  changeMade: string;
  result: string;
  savedAt: string;
}

export interface PromptAgentDefinition {
  id: PromptAgentId;
  stageNumber: string;
  name: string;
  description: string;
  defaultSystemInstruction: string;
  v2Preset?: {
    version: number;
    systemInstruction: string;
    issueObserved: string;
    changeMade: string;
    result: string;
  };
  responseSchema: Record<string, unknown>;
  whyThisWording: string;
  whyNotAlternatives: string;
}

export interface PromptLibraryState {
  [agentId: string]: {
    currentVersion: number;
    currentPrompt: string;
    history: PromptVersionEntry[];
  };
}

export type DemoMode = 'standard' | 'weighted_error';

export interface ActiveClaimSession {
  claimId: string;
  supabaseClaimId?: string | null;
  isDemoRun?: boolean;
  demoVariant?: DemoMode;
  waitingForHumanStageId?: StageId | null;
  statement: string;
  attachedPhotos?: ClaimPhotoAttachment[];
  startedAt: string;
  pipelineRunning: boolean;
  pipelineFinished: boolean;
  totalAiDurationMs: number;
  stages: {
    stage1_intake: PipelineStageState<Stage1IntakeOutput>;
    stage2_triage: PipelineStageState<Stage2TriageOutput>;
    stage3_facts: PipelineStageState<Stage3FactsOutput>;
    stage4_documents: PipelineStageState<Stage4DocumentsOutput>;
    stage5_inconsistencies: PipelineStageState<Stage5InconsistenciesOutput>;
    stage6_next_actions: PipelineStageState<Stage6NextActionsOutput>;
    stage7_qa: PipelineStageState<Stage7QAOutput>;
    stage8_escalation: PipelineStageState<Stage8EscalationOutput>;
    stage9_notification: PipelineStageState<Stage9NotificationOutput>;
  };
  review: OfficerReviewState;
}
