export interface ProcessStageRow {
  step: number;
  stage: string;
  aiTask: string;
  humanCheck: string;
  decisionOwner: string;
  aiSuitability: 'High' | 'Medium-High' | 'Medium' | 'Low' | 'None';
  why: string;
  humanJudgementMandatory: boolean;
  mandatoryScopeLabel?: string;
}

export const PROCESS_MAP_ROWS: ProcessStageRow[] = [
  {
    step: 1,
    stage: 'Intake',
    aiTask: 'AI extracts and structures',
    humanCheck: 'Officer confirms claim type and key fields',
    decisionOwner: 'Claim Officer',
    aiSuitability: 'High',
    why: 'Extracting explicit entities and quotes from free text is deterministic-friendly and easily verifiable against the original statement.',
    humanJudgementMandatory: false,
  },
  {
    step: 2,
    stage: 'Triage & routing',
    aiTask: 'AI detects signals',
    humanCheck: 'Team Lead confirms routing',
    decisionOwner: 'Team Lead',
    aiSuitability: 'Medium',
    why: 'Models catch lexical distress or value signals quickly, but human Team Leads must judge cultural nuance and bereavement care.',
    humanJudgementMandatory: true,
    mandatoryScopeLabel: 'Sensitive-claim triage',
  },
  {
    step: 3,
    stage: 'Document checklist',
    aiTask: 'AI drafts checklist',
    humanCheck: 'Officer confirms list before customer request',
    decisionOwner: 'Claim Officer',
    aiSuitability: 'High',
    why: 'Mapping claim category to standard Indian insurance documents is rule-aligned and low-risk when officer-approved.',
    humanJudgementMandatory: false,
  },
  {
    step: 4,
    stage: 'Fact summary',
    aiTask: 'AI drafts atomic facts',
    humanCheck: 'Officer verifies every fact against source text',
    decisionOwner: 'Claim Officer',
    aiSuitability: 'Medium-High',
    why: 'Summarisation saves reading time, provided every fact carries a verbatim source quote and undergoes line-by-line check.',
    humanJudgementMandatory: false,
  },
  {
    step: 5,
    stage: 'Inconsistency review',
    aiTask: 'AI flags neutral conflicts',
    humanCheck: 'Officer judges Valid vs Not an issue',
    decisionOwner: 'Claim Officer / SIU',
    aiSuitability: 'Medium',
    why: 'LLMs spot date/amount mismatches well, but distinguishing honest typographical errors from genuine investigation referrals requires human judgement.',
    humanJudgementMandatory: true,
    mandatoryScopeLabel: 'Fraud referral',
  },
  {
    step: 6,
    stage: 'Investigation / survey',
    aiTask: 'AI only schedules',
    humanCheck: 'Surveyor inspects physically or digitally',
    decisionOwner: 'Surveyor',
    aiSuitability: 'Low',
    why: 'Physical loss verification, repair validation, and medical review require licensed human professionals under IRDAI norms.',
    humanJudgementMandatory: false,
  },
  {
    step: 7,
    stage: 'Coverage & liability decision',
    aiTask: 'No AI',
    humanCheck: 'Officer applies policy wordings and decides',
    decisionOwner: 'Officer / Senior',
    aiSuitability: 'None',
    why: 'Policy interpretation, exclusions, and claim rejection carry severe legal and policyholder-fairness consequences.',
    humanJudgementMandatory: true,
    mandatoryScopeLabel: 'Coverage decision & rejection',
  },
  {
    step: 8,
    stage: 'Settlement amount',
    aiTask: 'No AI',
    humanCheck: 'Officer calculates deductible, IDV/sum insured, payout',
    decisionOwner: 'Officer',
    aiSuitability: 'None',
    why: 'Financial indemnity calculations require auditable policy math and human accountability, never probabilistic generation.',
    humanJudgementMandatory: true,
    mandatoryScopeLabel: 'Settlement',
  },
  {
    step: 9,
    stage: 'Customer communication',
    aiTask: 'AI drafts plain-language note',
    humanCheck: 'Officer edits and approves before sending',
    decisionOwner: 'Claim Officer',
    aiSuitability: 'Medium',
    why: 'AI improves clarity and empathy framing, while human approval guarantees accuracy and required IRDAI grievance disclosures.',
    humanJudgementMandatory: false,
  },
  {
    step: 10,
    stage: 'Appeal / grievance',
    aiTask: 'AI organises history only',
    humanCheck: 'Grievance Officer reviews and decides independently',
    decisionOwner: 'Grievance Officer',
    aiSuitability: 'Low',
    why: 'Disputes, Bima Bharosa escalations, and Ombudsman responses require fresh, independent human review.',
    humanJudgementMandatory: true,
    mandatoryScopeLabel: 'Appeals',
  },
];
