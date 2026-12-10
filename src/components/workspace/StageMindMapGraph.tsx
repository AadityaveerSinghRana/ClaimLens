import React, { useMemo, useState } from 'react';
import { Maximize2, Minimize2, X } from 'lucide-react';
import {
  ActiveClaimSession,
  PipelineStageState,
  Stage1IntakeOutput,
  Stage2TriageOutput,
  Stage3FactsOutput,
  Stage4DocumentsOutput,
  Stage5InconsistenciesOutput,
  Stage6NextActionsOutput,
  Stage7QAOutput,
} from '../../types/claim';

interface GraphLeaf {
  label: string;
  sourceQuote?: string | null;
}

interface GraphBranch {
  label: string;
  stroke: string;
  fill: string;
  textColor: string;
  leaves: GraphLeaf[];
}

interface StageGraphSpec {
  title: string;
  rootLabel: string;
  branches: GraphBranch[];
}

function truncateText(text: string | null | undefined, max = 38): string {
  if (!text) return 'Not stated';
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

function capitalize(val: string | null | undefined): string {
  if (!val) return 'Unknown';
  return val.charAt(0).toUpperCase() + val.slice(1);
}

function wrapLines(text: string, maxChars = 29, maxLines = 2): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return [clean];

  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        lines.push(word.slice(0, maxChars - 1) + '…');
        current = '';
      }
      if (lines.length === maxLines - 1) {
        break;
      }
    }
  }

  const usedWordsCount = lines.join(' ').split(/\s+/).filter(Boolean).length;
  const remaining = words.slice(usedWordsCount).join(' ');
  if (remaining) {
    lines.push(truncateText(remaining, maxChars));
  } else if (current && lines.length < maxLines) {
    lines.push(truncateText(current, maxChars));
  }

  return lines.slice(0, maxLines);
}

function getSafetyLeaves(
  stage: PipelineStageState<unknown>,
  humanReviewed: boolean,
): GraphLeaf[] {
  const statusLabel =
    humanReviewed &&
    (stage.status === 'needs_attention' || stage.status === 'ai_unavailable')
      ? 'Human reviewed'
      : stage.status === 'done'
        ? 'Done'
        : stage.status === 'needs_attention'
          ? 'Needs attention'
          : stage.status === 'ai_unavailable'
            ? 'AI unavailable'
            : stage.status === 'running'
              ? 'Underway'
              : 'Queued';

  const durationLabel =
    stage.durationMs !== null && stage.status !== 'queued'
      ? `${stage.durationMs} ms`
      : 'Pending timing';

  return [
    { label: 'AI-generated · verify before use' },
    { label: durationLabel },
    { label: statusLabel },
  ];
}

function buildStageGraphSpec(
  stage: PipelineStageState<unknown>,
  session: ActiveClaimSession | null,
  humanReviewed: boolean,
): StageGraphSpec {
  const s1 = session?.stages.stage1_intake.data as Stage1IntakeOutput | null;
  const s2 = session?.stages.stage2_triage.data as Stage2TriageOutput | null;
  const safetyLeaves = getSafetyLeaves(stage, humanReviewed);
  const statementExcerpt = session?.statement
    ? truncateText(session.statement, 36)
    : 'Awaiting claimant text';

  switch (stage.id) {
    case 'stage1_intake': {
      const d = stage.data as Stage1IntakeOutput | null;
      const findingLeaves: GraphLeaf[] = d
        ? [
            {
              label: `Type: ${truncateText(d.claim_type?.value, 24)}`,
              sourceQuote: d.claim_type?.source_quote,
            },
            {
              label: `Date: ${truncateText(d.incident_date?.value, 24)}`,
              sourceQuote: d.incident_date?.source_quote,
            },
            {
              label: `Amount: ${truncateText(d.amount_claimed_inr?.value, 22)}`,
              sourceQuote: d.amount_claimed_inr?.source_quote,
            },
            {
              label: `Losses: ${truncateText(
                d.losses?.values?.slice(0, 2).join(', ') || 'Not stated',
                24,
              )}`,
              sourceQuote: d.losses?.source_quote,
            },
            {
              label: d.injection_detected
                ? 'Prompt injection flagged'
                : 'No injection detected',
            },
          ]
        : [
            {
              label:
                stage.status === 'running'
                  ? 'Extracting explicit fields…'
                  : stage.status === 'ai_unavailable'
                    ? 'Manual intake required'
                    : 'Awaiting stage execution',
            },
          ];

      return {
        title: 'Stage 1: Intake & Structuring',
        rootLabel: 'Intake',
        branches: [
          {
            label: 'Stage purpose',
            stroke: '#D9885B',
            fill: 'rgba(217, 136, 91, 0.16)',
            textColor: '#F6D2BA',
            leaves: [
              { label: 'Structure raw testimony' },
              { label: 'Verbatim source quotes' },
              { label: 'Guard against injection' },
              { label: 'No coverage decision' },
            ],
          },
          {
            label: 'Fields checked',
            stroke: '#D9885B',
            fill: 'rgba(217, 136, 91, 0.14)',
            textColor: '#F6D2BA',
            leaves: [
              { label: 'Claim type & date' },
              { label: 'Location & people' },
              { label: 'Losses & ₹ amount' },
              { label: 'Documents & authorities' },
              { label: 'Instruction injection' },
            ],
          },
          {
            label: 'Claim input',
            stroke: '#D4D4D4',
            fill: 'rgba(212, 212, 212, 0.14)',
            textColor: '#FFFFFF',
            leaves: [
              { label: statementExcerpt },
              {
                label: session
                  ? `${session.statement.length} characters received`
                  : 'No statement loaded',
              },
              {
                label: d?.documents_mentioned?.values?.length
                  ? `${d.documents_mentioned.values.length} doc(s) cited`
                  : 'Untrusted source text',
              },
            ],
          },
          {
            label: 'AI findings',
            stroke: '#EDA97E',
            fill: 'rgba(237, 169, 126, 0.16)',
            textColor: '#F7D5BE',
            leaves: findingLeaves,
          },
          {
            label: 'Who does what',
            stroke: '#8CC4A3',
            fill: 'rgba(140, 196, 163, 0.14)',
            textColor: '#BCE0CB',
            leaves: [
              { label: 'AI extracts explicit fields' },
              { label: 'Officer confirms key fields' },
              { label: 'Human owns decision' },
            ],
          },
          {
            label: 'Safety labels',
            stroke: '#A3A3A3',
            fill: 'rgba(156, 139, 116, 0.16)',
            textColor: '#FFFFFF',
            leaves: safetyLeaves,
          },
        ],
      };
    }

    case 'stage2_triage': {
      const d = stage.data as Stage2TriageOutput | null;
      const contextLeaves: GraphLeaf[] = [
        {
          label: s1?.what_happened?.value
            ? truncateText(s1.what_happened.value, 30)
            : statementExcerpt,
          sourceQuote: s1?.what_happened?.source_quote,
        },
        {
          label: s1?.amount_claimed_inr?.value
            ? `${truncateText(s1.amount_claimed_inr.value, 18)} estimate`
            : 'Amount not specified',
          sourceQuote: s1?.amount_claimed_inr?.source_quote,
        },
        {
          label: s1?.documents_mentioned?.values?.length
            ? truncateText(s1.documents_mentioned.values.join(', '), 28)
            : 'No docs cited yet',
          sourceQuote: s1?.documents_mentioned?.source_quote,
        },
      ];

      const findingLeaves: GraphLeaf[] = d
        ? [
            { label: `Sensitivity: ${capitalize(d.sensitivity_level)}` },
            d.sensitivity_signals?.[0]
              ? {
                  label: truncateText(d.sensitivity_signals[0].signal, 34),
                  sourceQuote: d.sensitivity_signals[0].source_quote,
                }
              : { label: 'No injury, death or distress' },
            { label: `Complexity: ${capitalize(d.complexity_level)}` },
            d.complexity_signals?.[0]
              ? {
                  label: truncateText(d.complexity_signals[0].signal, 34),
                  sourceQuote: d.complexity_signals[0].source_quote,
                }
              : { label: 'Standard complexity profile' },
            { label: d.suggested_handling_tier },
          ]
        : [
            {
              label:
                stage.status === 'running'
                  ? 'Evaluating sensitivity signals…'
                  : stage.status === 'ai_unavailable'
                    ? 'Manual triage required'
                    : 'Awaiting stage execution',
            },
          ];

      return {
        title: 'Stage 2: Sensitivity & Complexity Triage',
        rootLabel: 'Triage',
        branches: [
          {
            label: 'Stage purpose',
            stroke: '#D9885B',
            fill: 'rgba(217, 136, 91, 0.16)',
            textColor: '#F6D2BA',
            leaves: [
              { label: 'Extra care' },
              { label: 'Special expertise' },
              { label: 'Routing suggestion' },
              { label: 'No approval decision' },
            ],
          },
          {
            label: 'Signals checked',
            stroke: '#D9885B',
            fill: 'rgba(217, 136, 91, 0.14)',
            textColor: '#F6D2BA',
            leaves: [
              { label: 'Death or injury' },
              { label: 'Emotional distress' },
              { label: 'Above ₹5,00,000' },
              { label: 'Police or legal' },
              { label: 'Third-party involvement' },
            ],
          },
          {
            label: 'Claim context',
            stroke: '#D4D4D4',
            fill: 'rgba(212, 212, 212, 0.14)',
            textColor: '#FFFFFF',
            leaves: contextLeaves,
          },
          {
            label: 'AI findings',
            stroke: '#EDA97E',
            fill: 'rgba(237, 169, 126, 0.16)',
            textColor: '#F7D5BE',
            leaves: findingLeaves,
          },
          {
            label: 'Who does what',
            stroke: '#8CC4A3',
            fill: 'rgba(140, 196, 163, 0.14)',
            textColor: '#BCE0CB',
            leaves: [
              { label: 'AI detects signals' },
              { label: 'Lead confirms or changes routing' },
              { label: 'Human owns decision' },
            ],
          },
          {
            label: 'Safety labels',
            stroke: '#A3A3A3',
            fill: 'rgba(156, 139, 116, 0.16)',
            textColor: '#FFFFFF',
            leaves: safetyLeaves,
          },
        ],
      };
    }

    case 'stage3_facts': {
      const d = stage.data as Stage3FactsOutput | null;
      const findingLeaves: GraphLeaf[] = d
        ? [
            ...(d.facts?.slice(0, 4).map((f) => ({
              label: `${truncateText(f.fact, 30)} (${f.confidence})`,
              sourceQuote: f.source_quote,
            })) ?? []),
            {
              label:
                d.unknowns?.length > 0
                  ? `Open Q: ${truncateText(d.unknowns[0], 26)}`
                  : 'No open unknowns listed',
            },
          ]
        : [
            {
              label:
                stage.status === 'running'
                  ? 'Summarizing atomic facts…'
                  : 'Awaiting stage execution',
            },
          ];

      return {
        title: 'Stage 3: Atomic Fact Summary',
        rootLabel: 'Fact Summary',
        branches: [
          {
            label: 'Stage purpose',
            stroke: '#D9885B',
            fill: 'rgba(217, 136, 91, 0.16)',
            textColor: '#F6D2BA',
            leaves: [
              { label: 'Distill 5–8 atomic facts' },
              { label: 'Anchor every fact to quote' },
              { label: 'Surface open unknowns' },
              { label: 'No speculation added' },
            ],
          },
          {
            label: 'Fact rules',
            stroke: '#D9885B',
            fill: 'rgba(217, 136, 91, 0.14)',
            textColor: '#F6D2BA',
            leaves: [
              { label: 'Single verifiable claims' },
              { label: 'Verbatim source citations' },
              { label: 'Confidence level per fact' },
              { label: 'Neutral descriptive phrasing' },
            ],
          },
          {
            label: 'Claim context',
            stroke: '#D4D4D4',
            fill: 'rgba(212, 212, 212, 0.14)',
            textColor: '#FFFFFF',
            leaves: [
              {
                label: d?.one_line_overview
                  ? truncateText(d.one_line_overview, 34)
                  : statementExcerpt,
              },
              { label: `${d?.facts?.length ?? 0} sourced facts extracted` },
              { label: `${d?.unknowns?.length ?? 0} open questions` },
            ],
          },
          {
            label: 'AI findings',
            stroke: '#EDA97E',
            fill: 'rgba(237, 169, 126, 0.16)',
            textColor: '#F7D5BE',
            leaves: findingLeaves,
          },
          {
            label: 'Who does what',
            stroke: '#8CC4A3',
            fill: 'rgba(140, 196, 163, 0.14)',
            textColor: '#BCE0CB',
            leaves: [
              { label: 'AI extracts cited facts' },
              { label: 'Officer verifies every fact' },
              { label: 'Human owns decision' },
            ],
          },
          {
            label: 'Safety labels',
            stroke: '#A3A3A3',
            fill: 'rgba(156, 139, 116, 0.16)',
            textColor: '#FFFFFF',
            leaves: safetyLeaves,
          },
        ],
      };
    }

    case 'stage4_documents': {
      const d = stage.data as Stage4DocumentsOutput | null;
      const mentioned =
        d?.documents?.filter((doc) => doc.status === 'Mentioned by claimant')
          .length ?? 0;
      const missing =
        d?.documents?.filter((doc) => doc.status === 'Not mentioned').length ??
        0;

      const findingLeaves: GraphLeaf[] = d
        ? d.documents.slice(0, 5).map((doc) => ({
            label: `${truncateText(doc.name, 22)} · ${
              doc.status === 'Mentioned by claimant' ? 'Mentioned' : 'Missing'
            }`,
            sourceQuote: doc.source_quote,
          }))
        : [
            {
              label:
                stage.status === 'running'
                  ? 'Mapping India checklist…'
                  : 'Awaiting stage execution',
            },
          ];

      return {
        title: 'Stage 4: Missing Documents & Evidence',
        rootLabel: 'Documents',
        branches: [
          {
            label: 'Stage purpose',
            stroke: '#D9885B',
            fill: 'rgba(217, 136, 91, 0.16)',
            textColor: '#F6D2BA',
            leaves: [
              { label: 'Map claim-type checklist' },
              { label: 'Spot missing evidence' },
              { label: 'Prevent duplicate requests' },
              { label: 'Officer approves outreach' },
            ],
          },
          {
            label: 'Checklist scope',
            stroke: '#D9885B',
            fill: 'rgba(217, 136, 91, 0.14)',
            textColor: '#F6D2BA',
            leaves: [
              { label: 'IRDAI India claim norms' },
              { label: 'Essential vs supporting' },
              { label: 'Mentioned vs unmentioned' },
              { label: 'Clear reason per item' },
            ],
          },
          {
            label: 'Claim context',
            stroke: '#D4D4D4',
            fill: 'rgba(212, 212, 212, 0.14)',
            textColor: '#FFFFFF',
            leaves: [
              { label: `Claim: ${truncateText(s1?.claim_type?.value, 24)}` },
              { label: `${mentioned} mentioned by claimant` },
              { label: `${missing} missing / to request` },
            ],
          },
          {
            label: 'AI findings',
            stroke: '#EDA97E',
            fill: 'rgba(237, 169, 126, 0.16)',
            textColor: '#F7D5BE',
            leaves: findingLeaves,
          },
          {
            label: 'Who does what',
            stroke: '#8CC4A3',
            fill: 'rgba(140, 196, 163, 0.14)',
            textColor: '#BCE0CB',
            leaves: [
              { label: 'AI maps checklist gaps' },
              { label: 'Officer confirms before request' },
              { label: 'Human owns decision' },
            ],
          },
          {
            label: 'Safety labels',
            stroke: '#A3A3A3',
            fill: 'rgba(156, 139, 116, 0.16)',
            textColor: '#FFFFFF',
            leaves: safetyLeaves,
          },
        ],
      };
    }

    case 'stage5_inconsistencies': {
      const d = stage.data as Stage5InconsistenciesOutput | null;
      const flags = d?.flags ?? [];

      const findingLeaves: GraphLeaf[] = d
        ? flags.length > 0
          ? flags.slice(0, 4).flatMap((f) => [
              {
                label: `${truncateText(f.type, 24)} (${f.severity})`,
                sourceQuote: f.quotes?.[0] ?? null,
              },
              {
                label: `Ask: ${truncateText(f.clarification_question, 29)}`,
                sourceQuote: f.quotes?.[0] ?? null,
              },
            ]).slice(0, 5)
          : [
              { label: 'No internal conflicts found' },
              { label: 'Timeline & figures consistent' },
              { label: 'No clarification question needed' },
            ]
        : [
            {
              label:
                stage.status === 'running'
                  ? 'Checking timeline consistency…'
                  : 'Awaiting stage execution',
            },
          ];

      return {
        title: 'Stage 5: Neutral Inconsistency Check',
        rootLabel: 'Clarification',
        branches: [
          {
            label: 'Stage purpose',
            stroke: '#D9885B',
            fill: 'rgba(217, 136, 91, 0.16)',
            textColor: '#F6D2BA',
            leaves: [
              { label: 'Spot timeline or sum gaps' },
              { label: 'Offer benign explanations' },
              { label: 'Draft polite clarification' },
              { label: 'Never allege fraud' },
            ],
          },
          {
            label: 'Checks run',
            stroke: '#D9885B',
            fill: 'rgba(217, 136, 91, 0.14)',
            textColor: '#F6D2BA',
            leaves: [
              { label: 'Date sequence conflicts' },
              { label: 'Claim amount vs losses' },
              { label: 'Location or party shifts' },
              { label: 'Document vs statement gaps' },
            ],
          },
          {
            label: 'Claim context',
            stroke: '#D4D4D4',
            fill: 'rgba(212, 212, 212, 0.14)',
            textColor: '#FFFFFF',
            leaves: [
              { label: `Date: ${truncateText(s1?.incident_date?.value, 24)}` },
              { label: `Amount: ${truncateText(s1?.amount_claimed_inr?.value, 22)}` },
              { label: `${flags.length} clarification point(s)` },
            ],
          },
          {
            label: 'AI findings',
            stroke: '#EDA97E',
            fill: 'rgba(237, 169, 126, 0.16)',
            textColor: '#F7D5BE',
            leaves: findingLeaves,
          },
          {
            label: 'Who does what',
            stroke: '#8CC4A3',
            fill: 'rgba(140, 196, 163, 0.14)',
            textColor: '#BCE0CB',
            leaves: [
              { label: 'AI flags conflicts neutrally' },
              { label: 'Officer marks Valid / Not an issue' },
              { label: 'Human owns decision' },
            ],
          },
          {
            label: 'Safety labels',
            stroke: '#A3A3A3',
            fill: 'rgba(156, 139, 116, 0.16)',
            textColor: '#FFFFFF',
            leaves: safetyLeaves,
          },
        ],
      };
    }

    case 'stage6_next_actions': {
      const d = stage.data as Stage6NextActionsOutput | null;
      const actions = d?.actions ?? [];
      const immediateCount = actions.filter(
        (a) => a.urgency === 'immediate',
      ).length;

      const findingLeaves: GraphLeaf[] = d
        ? actions.slice(0, 5).map((act) => ({
            label: `${truncateText(act.action, 24)} (${act.urgency})`,
          }))
        : [
            {
              label:
                stage.status === 'running'
                  ? 'Drafting procedural steps…'
                  : 'Awaiting stage execution',
            },
          ];

      return {
        title: 'Stage 6: Procedural Next Actions',
        rootLabel: 'Next Actions',
        branches: [
          {
            label: 'Stage purpose',
            stroke: '#D9885B',
            fill: 'rgba(217, 136, 91, 0.16)',
            textColor: '#F6D2BA',
            leaves: [
              { label: 'Concrete workflow steps' },
              { label: 'Assign clear role owners' },
              { label: 'Prioritize by urgency' },
              { label: 'No claim outcome verdict' },
            ],
          },
          {
            label: 'Action criteria',
            stroke: '#D9885B',
            fill: 'rgba(217, 136, 91, 0.14)',
            textColor: '#F6D2BA',
            leaves: [
              { label: 'Align with missing docs' },
              { label: 'Address open clarifications' },
              { label: 'Match handling tier' },
              { label: 'Purely procedural actions' },
            ],
          },
          {
            label: 'Claim context',
            stroke: '#D4D4D4',
            fill: 'rgba(212, 212, 212, 0.14)',
            textColor: '#FFFFFF',
            leaves: [
              {
                label: `Tier: ${truncateText(
                  s2?.suggested_handling_tier ?? 'Standard officer',
                  24,
                )}`,
              },
              { label: `${actions.length} procedural steps` },
              { label: `${immediateCount} immediate action(s)` },
            ],
          },
          {
            label: 'AI findings',
            stroke: '#EDA97E',
            fill: 'rgba(237, 169, 126, 0.16)',
            textColor: '#F7D5BE',
            leaves: findingLeaves,
          },
          {
            label: 'Who does what',
            stroke: '#8CC4A3',
            fill: 'rgba(140, 196, 163, 0.14)',
            textColor: '#BCE0CB',
            leaves: [
              { label: 'AI proposes next steps' },
              { label: 'Officer selects actions to run' },
              { label: 'Human owns decision' },
            ],
          },
          {
            label: 'Safety labels',
            stroke: '#A3A3A3',
            fill: 'rgba(156, 139, 116, 0.16)',
            textColor: '#FFFFFF',
            leaves: safetyLeaves,
          },
        ],
      };
    }

    case 'stage7_qa':
    default: {
      const d = stage.data as Stage7QAOutput | null;
      const findingLeaves: GraphLeaf[] = d
        ? [
            { label: `Traceability: ${d.traceability_pct}%` },
            { label: `Forbidden terms: ${d.forbidden_terms_found.length}` },
            {
              label: d.auditor
                ? `Faithfulness: ${d.auditor.faithfulness_score}/100`
                : 'Auditor unavailable (det. scan ok)',
            },
            { label: `Confidence: ${d.overall_ai_confidence}` },
            {
              label:
                d.flagged_stage_ids.length > 0
                  ? `${d.flagged_stage_ids.length} stage(s) flagged`
                  : 'All audited stages clean',
            },
          ]
        : [
            {
              label:
                stage.status === 'running'
                  ? 'Auditing quotes & guardrails…'
                  : 'Awaiting stage execution',
            },
          ];

      return {
        title: 'Stage 7: Guardrail & Auditor QA',
        rootLabel: 'QA Audit',
        branches: [
          {
            label: 'Stage purpose',
            stroke: '#D9885B',
            fill: 'rgba(217, 136, 91, 0.16)',
            textColor: '#F6D2BA',
            leaves: [
              { label: 'Verify quote fidelity' },
              { label: 'Block verdict language' },
              { label: 'Check tone & balance' },
              { label: 'Flag low-confidence outputs' },
            ],
          },
          {
            label: 'QA checks',
            stroke: '#D9885B',
            fill: 'rgba(217, 136, 91, 0.14)',
            textColor: '#F6D2BA',
            leaves: [
              { label: 'Deterministic quote match' },
              { label: 'Forbidden verdict scan' },
              { label: 'Auditor faithfulness check' },
              { label: 'Missed detail inspection' },
            ],
          },
          {
            label: 'Audit scope',
            stroke: '#D4D4D4',
            fill: 'rgba(212, 212, 212, 0.14)',
            textColor: '#FFFFFF',
            leaves: [
              {
                label: d
                  ? `${d.matched_quotes}/${d.total_quotes} quotes matched`
                  : 'Stages 1–6 outputs',
              },
              {
                label: d?.auditor
                  ? `${d.auditor.issues.length} auditor issue(s)`
                  : 'Rule + LLM audit',
              },
              { label: 'Target ≥ 90% traceability' },
            ],
          },
          {
            label: 'AI findings',
            stroke: '#EDA97E',
            fill: 'rgba(237, 169, 126, 0.16)',
            textColor: '#F7D5BE',
            leaves: findingLeaves,
          },
          {
            label: 'Who does what',
            stroke: '#8CC4A3',
            fill: 'rgba(140, 196, 163, 0.14)',
            textColor: '#BCE0CB',
            leaves: [
              { label: 'Deterministic scan + Auditor AI' },
              { label: 'Officer reviews flagged items' },
              { label: 'Human owns decision' },
            ],
          },
          {
            label: 'Safety labels',
            stroke: '#A3A3A3',
            fill: 'rgba(156, 139, 116, 0.16)',
            textColor: '#FFFFFF',
            leaves: safetyLeaves,
          },
        ],
      };
    }
  }
}

interface BilateralBranchLayout {
  branchIdx: number;
  side: 'left' | 'right';
  branchY: number;
  leaves: Array<{
    x: number;
    y: number;
    w: number;
    h: number;
    lines: string[];
    sourceQuote?: string | null;
  }>;
}

function layoutColumnBranches(
  branches: Array<{ branch: StageGraphSpec['branches'][number]; branchIdx: number }>,
  side: 'left' | 'right',
  leafX: number,
  leafW: number,
  startY: number,
): { nodes: BilateralBranchLayout[]; height: number } {
  const LEAF_GAP = 7;
  const BRANCH_GAP = 16;
  let cursorY = startY;

  const nodes: BilateralBranchLayout[] = branches.map(({ branch, branchIdx }) => {
    const leafLayouts = branch.leaves.map((leaf) => {
      const lines = wrapLines(leaf.label, 22, 2);
      const h = lines.length > 1 ? 46 : 31;
      const y = cursorY;
      cursorY += h + LEAF_GAP;
      return {
        x: leafX,
        y,
        w: leafW,
        h,
        lines,
        sourceQuote: leaf.sourceQuote,
      };
    });

    const first = leafLayouts[0];
    const last = leafLayouts[leafLayouts.length - 1];
    const branchCenterY =
      first && last ? (first.y + last.y + last.h) / 2 : cursorY;

    cursorY += BRANCH_GAP - LEAF_GAP;

    return {
      branchIdx,
      side,
      branchY: branchCenterY,
      leaves: leafLayouts,
    };
  });

  return { nodes, height: cursorY - startY - BRANCH_GAP + LEAF_GAP };
}

function GraphSvgCanvas({
  spec,
  onHoverQuote,
}: {
  spec: StageGraphSpec;
  onHoverQuote: (quote: string | null) => void;
}) {
  const layout = useMemo(() => {
    const WIDTH = 960;
    const TOP_Y = 56;
    const LEFT_LEAF_X = 6;
    const LEAF_W = 240;
    const LEFT_BRANCH_X = 266;
    const BRANCH_W = 136;
    const BRANCH_H = 38;
    const ROOT_X = 420;
    const ROOT_W = 120;
    const ROOT_H = 44;
    const RIGHT_BRANCH_X = 558;
    const RIGHT_LEAF_X = 714;

    const splitIdx = Math.ceil(spec.branches.length / 2);
    const leftGroup = spec.branches
      .slice(0, splitIdx)
      .map((branch, idx) => ({ branch, branchIdx: idx }));
    const rightGroup = spec.branches
      .slice(splitIdx)
      .map((branch, idx) => ({ branch, branchIdx: splitIdx + idx }));

    const leftMeasured = layoutColumnBranches(
      leftGroup,
      'left',
      LEFT_LEAF_X,
      LEAF_W,
      TOP_Y,
    );
    const rightMeasured = layoutColumnBranches(
      rightGroup,
      'right',
      RIGHT_LEAF_X,
      LEAF_W,
      TOP_Y,
    );

    const maxColHeight = Math.max(leftMeasured.height, rightMeasured.height);
    const totalHeight = Math.max(430, TOP_Y + maxColHeight + 18);

    const leftOffsetY = (maxColHeight - leftMeasured.height) / 2;
    const rightOffsetY = (maxColHeight - rightMeasured.height) / 2;

    const shiftNodes = (
      nodes: BilateralBranchLayout[],
      dy: number,
    ): BilateralBranchLayout[] =>
      dy === 0
        ? nodes
        : nodes.map((n) => ({
            ...n,
            branchY: n.branchY + dy,
            leaves: n.leaves.map((l) => ({ ...l, y: l.y + dy })),
          }));

    const positioned = [
      ...shiftNodes(leftMeasured.nodes, leftOffsetY),
      ...shiftNodes(rightMeasured.nodes, rightOffsetY),
    ];

    const rootCenterY = TOP_Y + maxColHeight / 2;

    return {
      width: WIDTH,
      height: totalHeight,
      LEFT_BRANCH_X,
      RIGHT_BRANCH_X,
      BRANCH_W,
      BRANCH_H,
      ROOT_X,
      ROOT_W,
      ROOT_H,
      rootCenterY,
      positioned,
    };
  }, [spec]);

  const {
    width,
    height,
    LEFT_BRANCH_X,
    RIGHT_BRANCH_X,
    BRANCH_W,
    BRANCH_H,
    ROOT_X,
    ROOT_W,
    ROOT_H,
    rootCenterY,
    positioned,
  } = layout;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`${spec.title} mind-map graph`}
      className="w-full h-auto block select-none"
    >
      {/* Title */}
      <text
        x={width / 2}
        y={30}
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="22"
        fontWeight="600"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
      >
        {spec.title}
      </text>

      {/* Root-to-Branch Curved Connectors */}
      {positioned.map((node) => {
        const isLeft = node.side === 'left';
        const startX = isLeft ? ROOT_X : ROOT_X + ROOT_W;
        const startY = rootCenterY;
        const endX = isLeft ? LEFT_BRANCH_X + BRANCH_W : RIGHT_BRANCH_X;
        const endY = node.branchY;
        const ctrlOffset = Math.abs(endX - startX) * 0.52;
        const c1x = isLeft ? startX - ctrlOffset : startX + ctrlOffset;
        const c2x = isLeft ? endX + ctrlOffset : endX - ctrlOffset;
        return (
          <path
            key={`root-edge-${node.branchIdx}`}
            d={`M ${startX} ${startY} C ${c1x} ${startY}, ${c2x} ${endY}, ${endX} ${endY}`}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={1.6}
            strokeOpacity={0.32}
          />
        );
      })}

      {/* Branch-to-Leaf Curved Connectors */}
      {positioned.map((node) => {
        const isLeft = node.side === 'left';
        const startX = isLeft ? LEFT_BRANCH_X : RIGHT_BRANCH_X + BRANCH_W;
        const startY = node.branchY;
        return node.leaves.map((leaf, lIdx) => {
          const endX = isLeft ? leaf.x + leaf.w : leaf.x;
          const endY = leaf.y + leaf.h / 2;
          const ctrlOffset = Math.abs(endX - startX) * 0.52;
          const c1x = isLeft ? startX - ctrlOffset : startX + ctrlOffset;
          const c2x = isLeft ? endX + ctrlOffset : endX - ctrlOffset;
          return (
            <path
              key={`leaf-edge-${node.branchIdx}-${lIdx}`}
              d={`M ${startX} ${startY} C ${c1x} ${startY}, ${c2x} ${endY}, ${endX} ${endY}`}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={1.35}
              strokeOpacity={0.28}
            />
          );
        });
      })}

      {/* Leaf Nodes */}
      {positioned.map((node) => {
        const branch = spec.branches[node.branchIdx];
        return node.leaves.map((leaf, lIdx) => {
          const hasQuote = Boolean(
            leaf.sourceQuote && leaf.sourceQuote !== 'Not stated',
          );
          const centerY = leaf.y + leaf.h / 2;
          return (
            <g
              key={`leaf-${node.branchIdx}-${lIdx}`}
              className={hasQuote ? 'cursor-pointer' : undefined}
              onMouseEnter={() => {
                if (hasQuote) onHoverQuote(leaf.sourceQuote ?? null);
              }}
              onMouseLeave={() => {
                if (hasQuote) onHoverQuote(null);
              }}
            >
              <rect
                x={leaf.x}
                y={leaf.y}
                width={leaf.w}
                height={leaf.h}
                rx={14}
                ry={14}
                fill={branch.fill}
                stroke={branch.stroke}
                strokeWidth={1.35}
              />
              {leaf.lines.length === 1 ? (
                <text
                  x={leaf.x + leaf.w / 2}
                  y={centerY + 5.5}
                  textAnchor="middle"
                  fill={branch.textColor}
                  fontSize="15.5"
                  fontWeight="500"
                  fontFamily="ui-sans-serif, system-ui, sans-serif"
                >
                  {leaf.lines[0]}
                </text>
              ) : (
                <text
                  x={leaf.x + leaf.w / 2}
                  y={centerY - 3.5}
                  textAnchor="middle"
                  fill={branch.textColor}
                  fontSize="14.5"
                  fontWeight="500"
                  fontFamily="ui-sans-serif, system-ui, sans-serif"
                >
                  <tspan x={leaf.x + leaf.w / 2} dy="0">
                    {leaf.lines[0]}
                  </tspan>
                  <tspan x={leaf.x + leaf.w / 2} dy="17">
                    {leaf.lines[1]}
                  </tspan>
                </text>
              )}
            </g>
          );
        });
      })}

      {/* Category Branch Nodes */}
      {positioned.map((node) => {
        const branch = spec.branches[node.branchIdx];
        const bx = node.side === 'left' ? LEFT_BRANCH_X : RIGHT_BRANCH_X;
        const y = node.branchY - BRANCH_H / 2;
        return (
          <g key={`branch-${node.branchIdx}`}>
            <rect
              x={bx}
              y={y}
              width={BRANCH_W}
              height={BRANCH_H}
              rx={19}
              ry={19}
              fill={branch.fill}
              stroke={branch.stroke}
              strokeWidth={1.55}
            />
            <text
              x={bx + BRANCH_W / 2}
              y={node.branchY + 5.5}
              textAnchor="middle"
              fill={branch.textColor}
              fontSize="15.5"
              fontWeight="600"
              fontFamily="ui-sans-serif, system-ui, sans-serif"
            >
              {branch.label}
            </text>
          </g>
        );
      })}

      {/* Center Root Node */}
      <g>
        <rect
          x={ROOT_X}
          y={rootCenterY - ROOT_H / 2}
          width={ROOT_W}
          height={ROOT_H}
          rx={22}
          ry={22}
          fill="#181818"
          stroke="#A3A3A3"
          strokeWidth={1.6}
        />
        <text
          x={ROOT_X + ROOT_W / 2}
          y={rootCenterY + 6}
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="16.5"
          fontWeight="600"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          {spec.rootLabel}
        </text>
      </g>
    </svg>
  );
}

export const StageMindMapGraph: React.FC<{
  stage: PipelineStageState<unknown>;
  session: ActiveClaimSession | null;
  humanReviewed: boolean;
  onHoverQuote: (quote: string | null) => void;
}> = ({ stage, session, humanReviewed, onHoverQuote }) => {
  const [expandedOpen, setExpandedOpen] = useState(false);
  const spec = useMemo(
    () => buildStageGraphSpec(stage, session, humanReviewed),
    [stage, session, humanReviewed],
  );

  return (
    <>
      <div className="rounded-xl border border-[#FFFFFF]/14 bg-[#0B0B0B] p-3 sm:p-4">
        <div className="flex items-center justify-between gap-2 pb-2.5 mb-2 border-b border-[#FFFFFF]/12">
          <span className="text-xs font-sans uppercase tracking-[0.14em] text-[#A3A3A3] truncate">
            Stage Verification Map · AI-Generated · Verify Before Use
          </span>
          <button
            type="button"
            onClick={() => setExpandedOpen(true)}
            className="inline-flex items-center gap-1 rounded-full border border-[#FFFFFF]/18 bg-[#161614] px-3 py-1 text-xs font-medium text-[#FFFFFF] hover:bg-[#FFFFFF] hover:text-[#080808] transition-colors whitespace-nowrap shrink-0"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            Enlarge
          </button>
        </div>

        <GraphSvgCanvas spec={spec} onHoverQuote={onHoverQuote} />
      </div>

      {expandedOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${spec.title} full verification graph`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setExpandedOpen(false);
          }}
        >
          <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-2xl md:rounded-[2rem] border border-[#FFFFFF]/18 bg-[#111111] p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-[#FFFFFF]/14 pb-3">
              <div>
                <div className="text-[11px] font-sans uppercase tracking-[0.2em] text-[#A3A3A3]">
                  AI-Generated · Verify Before Use
                </div>
                <h3 className="font-serif text-lg font-medium text-[#FFFFFF]">
                  {spec.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setExpandedOpen(false)}
                aria-label="Close full graph modal"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#FFFFFF]/18 bg-[#1A1A1A] px-3.5 h-8 text-xs font-medium text-[#FFFFFF] hover:bg-[#FFFFFF] hover:text-[#080808] transition-colors"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                Close
                <X className="w-3.5 h-3.5 ml-0.5" />
              </button>
            </div>
            <div className="rounded-xl border border-[#FFFFFF]/14 bg-[#0B0B0B] p-3">
              <GraphSvgCanvas spec={spec} onHoverQuote={onHoverQuote} />
            </div>
          </div>
        </div>
      )}
    </>
  );
};
