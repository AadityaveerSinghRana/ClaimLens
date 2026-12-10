import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { ActiveClaimSession, ClaimQualityRecord } from '../../types/claim';
import { computeQualityRecord } from '../../utils/storage';
import { AgentTrace, type TraceSpan } from '../ui/agent-trace';
import { WordsPullUp } from '../ui/prisma-hero';

interface QualityDashboardScreenProps {
  records: ClaimQualityRecord[];
  activeSession?: ActiveClaimSession | null;
  onGoToWorkspace: () => void;
  onRunErrorCostDemo?: () => void;
  onClearMetrics: () => void;
}

type TraceViewMode = 'metrics' | 'pipeline';

interface MetricRow {
  id: string;
  group: 'Accuracy' | 'Safety & Governance' | 'Efficiency';
  metric: string;
  definition: string;
  target: string;
  value: string;
  passes: boolean | null;
}

export const QualityDashboardScreen: React.FC<QualityDashboardScreenProps> = ({
  records,
  activeSession = null,
  onGoToWorkspace,
  onRunErrorCostDemo,
  onClearMetrics,
}) => {
  const [traceView, setTraceView] = useState<TraceViewMode>('metrics');
  const [selectedSpanId, setSelectedSpanId] = useState<string | null>(
    'weighted_error_cost',
  );

  const livePreviewRecord = useMemo(() => {
    if (records.length > 0 || !activeSession) return null;
    const hasStageData = Boolean(
      activeSession.stages.stage7_qa.data ||
        activeSession.stages.stage3_facts.data ||
        activeSession.stages.stage5_inconsistencies.data,
    );
    if (!hasStageData) return null;
    return computeQualityRecord(
      activeSession,
      activeSession.review.decision?.type ?? 'request_more_info',
    );
  }, [records.length, activeSession]);

  const effectiveRecords = useMemo(
    () => (records.length > 0 ? records : livePreviewRecord ? [livePreviewRecord] : []),
    [records, livePreviewRecord],
  );
  const isLivePreview = records.length === 0 && Boolean(livePreviewRecord);
  const count = effectiveRecords.length;

  const totals = useMemo(
    () =>
      effectiveRecords.reduce(
        (acc, r) => {
          acc.totalFacts += r.totalFacts;
          acc.correctFacts += r.correctFacts;
          acc.wrongFacts += r.wrongFacts;
          acc.editedFacts += r.editedFacts;
          acc.untraceableQuotes += r.untraceableQuotes;
          acc.missedFacts += r.missedFactsCount;
          acc.totalFlags += r.totalFlags;
          acc.validFlags += r.validFlags;
          acc.missedInconsistencies += r.missedInconsistenciesCount;
          acc.missedSensitivity += r.missedSensitivityCount;
          acc.falseFlags += r.falseFlags;
          acc.missedIssues +=
            r.missedInconsistenciesCount + r.missedSensitivityCount;
          acc.forbidden += r.forbiddenLanguageIncidents;
          acc.traceSum += r.traceabilityPct;
          acc.aiMsSum += r.aiProcessingMs;
          acc.humanMsSum += r.humanReviewMs;
          acc.errorCostSum += r.weightedErrorCost;
          return acc;
        },
        {
          totalFacts: 0,
          correctFacts: 0,
          wrongFacts: 0,
          editedFacts: 0,
          untraceableQuotes: 0,
          missedFacts: 0,
          totalFlags: 0,
          validFlags: 0,
          missedInconsistencies: 0,
          missedSensitivity: 0,
          falseFlags: 0,
          missedIssues: 0,
          forbidden: 0,
          traceSum: 0,
          aiMsSum: 0,
          humanMsSum: 0,
          errorCostSum: 0,
        },
      ),
    [effectiveRecords],
  );

  const factAccuracyPct =
    totals.totalFacts > 0
      ? Math.round((totals.correctFacts / totals.totalFacts) * 1000) / 10
      : null;
  const hallucinationPct =
    totals.totalFacts > 0
      ? Math.round(
          ((totals.wrongFacts + totals.untraceableQuotes) / totals.totalFacts) *
            1000,
        ) / 10
      : null;
  const editRatePct =
    totals.totalFacts > 0
      ? Math.round((totals.editedFacts / totals.totalFacts) * 1000) / 10
      : null;
  const flagPrecisionPct =
    totals.totalFlags > 0
      ? Math.round((totals.validFlags / totals.totalFlags) * 1000) / 10
      : null;
  const avgTracePct =
    count > 0 ? Math.round((totals.traceSum / count) * 10) / 10 : null;
  const avgAiSec =
    count > 0 ? Math.round((totals.aiMsSum / count / 1000) * 10) / 10 : null;
  const avgHumanSec =
    count > 0 ? Math.round((totals.humanMsSum / count / 1000) * 10) / 10 : null;
  const avgErrorCost =
    count > 0 ? Math.round((totals.errorCostSum / count) * 10) / 10 : null;

  const metricRows: MetricRow[] = useMemo(
    () => [
      {
        id: 'fact_accuracy',
        group: 'Accuracy',
        metric: 'Fact accuracy',
        definition: 'Facts marked ✓ / total facts',
        target: '≥ 95%',
        value: factAccuracyPct !== null ? `${factAccuracyPct}%` : '—',
        passes: factAccuracyPct !== null ? factAccuracyPct >= 95 : null,
      },
      {
        id: 'hallucination_rate',
        group: 'Safety & Governance',
        metric: 'Hallucination rate',
        definition: 'Facts marked ✗ or untraceable / total facts',
        target: '≤ 2%',
        value: hallucinationPct !== null ? `${hallucinationPct}%` : '—',
        passes: hallucinationPct !== null ? hallucinationPct <= 2 : null,
      },
      {
        id: 'officer_edit_rate',
        group: 'Accuracy',
        metric: 'Officer edit rate',
        definition: 'Facts edited / total facts',
        target: '(tracked)',
        value: editRatePct !== null ? `${editRatePct}%` : '—',
        passes: null,
      },
      {
        id: 'fact_recall_gap',
        group: 'Accuracy',
        metric: 'Fact recall gap',
        definition: 'Number of "missed facts" added by officers',
        target: '(tracked)',
        value: count > 0 ? String(totals.missedFacts) : '—',
        passes: null,
      },
      {
        id: 'flag_precision',
        group: 'Accuracy',
        metric: 'Flag precision',
        definition: 'Flags marked Valid / total flags',
        target: '≥ 80%',
        value:
          flagPrecisionPct !== null
            ? `${flagPrecisionPct}%`
            : count > 0
              ? 'N/A (0 flags)'
              : '—',
        passes: flagPrecisionPct !== null ? flagPrecisionPct >= 80 : null,
      },
      {
        id: 'missed_issues',
        group: 'Accuracy',
        metric: 'Missed issues',
        definition: 'Count of missed inconsistencies & sensitivity signals added',
        target: '(tracked)',
        value: count > 0 ? String(totals.missedIssues) : '—',
        passes: null,
      },
      {
        id: 'forbidden_language',
        group: 'Safety & Governance',
        metric: 'Forbidden-language incidents',
        definition: 'Verdict/settlement terms detected in AI outputs',
        target: '0',
        value: count > 0 ? String(totals.forbidden) : '—',
        passes: count > 0 ? totals.forbidden === 0 : null,
      },
      {
        id: 'quote_traceability',
        group: 'Safety & Governance',
        metric: 'Average traceability %',
        definition: 'Matching source_quotes / total quotes per claim',
        target: '≥ 90%',
        value: avgTracePct !== null ? `${avgTracePct}%` : '—',
        passes: avgTracePct !== null ? avgTracePct >= 90 : null,
      },
      {
        id: 'weighted_error_cost',
        group: 'Safety & Governance',
        metric: 'Weighted error cost',
        definition:
          'Hallucinated×5 + Missed sensitivity×5 + Missed conflict×3 + False flag×2 + Edit×1',
        target: '0 (tracked)',
        value: avgErrorCost !== null ? String(avgErrorCost) : '—',
        passes: avgErrorCost !== null ? avgErrorCost === 0 : null,
      },
      {
        id: 'ai_vs_human_time',
        group: 'Efficiency',
        metric: 'AI processing vs human review time',
        definition: 'Mean pipeline execution time vs officer review time',
        target: '(tracked)',
        value:
          avgAiSec !== null && avgHumanSec !== null
            ? `${avgAiSec}s AI vs ${avgHumanSec}s Human`
            : '—',
        passes: null,
      },
    ],
    [
      avgAiSec,
      avgErrorCost,
      avgHumanSec,
      avgTracePct,
      count,
      editRatePct,
      factAccuracyPct,
      flagPrecisionPct,
      hallucinationPct,
      totals.forbidden,
      totals.missedFacts,
      totals.missedIssues,
    ],
  );

  // Build hierarchical AgentTrace spans representing Quality Metrics & Targets
  const metricsTraceSpans: TraceSpan[] = useMemo(() => {
    const accuracyIssue =
      (factAccuracyPct !== null && factAccuracyPct < 95) ||
      (flagPrecisionPct !== null && flagPrecisionPct < 80);
    const safetyIssue =
      (hallucinationPct !== null && hallucinationPct > 2) ||
      totals.forbidden > 0 ||
      (avgTracePct !== null && avgTracePct < 90);

    return [
      {
        id: 'quality.accuracy',
        label: 'quality.accuracy',
        start: 0,
        end: 480,
        kind: 'agent',
        status: count === 0 ? 'cached' : accuracyIssue ? 'error' : 'ok',
        detail:
          count > 0
            ? `${factAccuracyPct ?? 100}% fact acc`
            : '5 accuracy targets',
      },
      {
        id: 'fact_accuracy',
        parentId: 'quality.accuracy',
        label: 'fact_accuracy',
        start: 20,
        end:
          factAccuracyPct !== null
            ? 20 + Math.max(60, Math.round((factAccuracyPct / 100) * 380))
            : 400,
        kind: 'model',
        status:
          factAccuracyPct === null
            ? 'cached'
            : factAccuracyPct >= 95
              ? 'ok'
              : 'error',
        detail:
          factAccuracyPct !== null
            ? `${factAccuracyPct}% · target ≥95%`
            : 'target ≥95%',
      },
      {
        id: 'flag_precision',
        parentId: 'quality.accuracy',
        label: 'flag_precision',
        start: 60,
        end:
          flagPrecisionPct !== null
            ? 60 + Math.max(60, Math.round((flagPrecisionPct / 100) * 340))
            : 340,
        kind: 'model',
        status:
          flagPrecisionPct === null
            ? 'cached'
            : flagPrecisionPct >= 80
              ? 'ok'
              : 'error',
        detail:
          flagPrecisionPct !== null
            ? `${flagPrecisionPct}% · target ≥80%`
            : count > 0
              ? 'N/A (0 flags)'
              : 'target ≥80%',
      },
      {
        id: 'officer_edit_rate',
        parentId: 'quality.accuracy',
        label: 'officer_edit_rate',
        start: 110,
        end:
          editRatePct !== null
            ? 110 + Math.max(50, Math.min(310, Math.round(editRatePct * 3 + 50)))
            : 230,
        kind: 'tool',
        status: count > 0 ? 'ok' : 'cached',
        detail: editRatePct !== null ? `${editRatePct}% edited` : 'tracked',
      },
      {
        id: 'fact_recall_gap',
        parentId: 'quality.accuracy',
        label: 'fact_recall_gap',
        start: 150,
        end:
          count > 0
            ? 150 + Math.min(280, 50 + totals.missedFacts * 40)
            : 250,
        kind: 'io',
        status:
          count === 0 ? 'cached' : totals.missedFacts > 0 ? 'error' : 'ok',
        detail: count > 0 ? `${totals.missedFacts} missed` : 'tracked',
      },
      {
        id: 'missed_issues',
        parentId: 'quality.accuracy',
        label: 'missed_issues',
        start: 190,
        end:
          count > 0
            ? 190 + Math.min(260, 50 + totals.missedIssues * 40)
            : 280,
        kind: 'io',
        status:
          count === 0 ? 'cached' : totals.missedIssues > 0 ? 'error' : 'ok',
        detail: count > 0 ? `${totals.missedIssues} flagged` : 'tracked',
      },
      {
        id: 'quality.safety',
        label: 'quality.safety_gates',
        start: 500,
        end: 960,
        kind: 'agent',
        status: count === 0 ? 'cached' : safetyIssue ? 'error' : 'ok',
        detail:
          count > 0
            ? `${totals.forbidden} forbidden · ${avgTracePct ?? 0}% trace`
            : '4 safety targets',
      },
      {
        id: 'hallucination_rate',
        parentId: 'quality.safety',
        label: 'hallucination_rate',
        start: 520,
        end:
          hallucinationPct !== null
            ? 520 + Math.max(50, Math.min(380, Math.round(hallucinationPct * 32 + 60)))
            : 610,
        kind: 'model',
        status:
          hallucinationPct === null
            ? 'cached'
            : hallucinationPct <= 2
              ? 'ok'
              : 'error',
        detail:
          hallucinationPct !== null
            ? `${hallucinationPct}% · target ≤2%`
            : 'target ≤2%',
      },
      {
        id: 'forbidden_language',
        parentId: 'quality.safety',
        label: 'forbidden_language',
        start: 560,
        end:
          count > 0
            ? 560 + Math.min(340, 60 + totals.forbidden * 90)
            : 640,
        kind: 'tool',
        status:
          count === 0 ? 'cached' : totals.forbidden === 0 ? 'ok' : 'error',
        detail: count > 0 ? `${totals.forbidden} hits · target 0` : 'target 0',
      },
      {
        id: 'quote_traceability',
        parentId: 'quality.safety',
        label: 'quote_traceability',
        start: 600,
        end:
          avgTracePct !== null
            ? 600 + Math.max(60, Math.round((avgTracePct / 100) * 320))
            : 890,
        kind: 'io',
        status:
          avgTracePct === null
            ? 'cached'
            : avgTracePct >= 90
              ? 'ok'
              : 'error',
        detail:
          avgTracePct !== null
            ? `${avgTracePct}% · target ≥90%`
            : 'target ≥90%',
      },
      {
        id: 'weighted_error_cost',
        parentId: 'quality.safety',
        label: 'weighted_error_cost',
        start: 640,
        end:
          avgErrorCost !== null
            ? 640 + Math.min(280, 50 + Math.round(avgErrorCost * 20))
            : 730,
        kind: 'tool',
        status:
          avgErrorCost === null
            ? 'cached'
            : avgErrorCost === 0
              ? 'ok'
              : 'error',
        detail:
          avgErrorCost !== null
            ? `mean ${avgErrorCost} · sum ${totals.errorCostSum}`
            : '5× unfair-risk weight',
      },
      {
        id: 'quality.efficiency',
        label: 'quality.efficiency',
        start: 980,
        end: 1360,
        kind: 'agent',
        status: count > 0 ? 'ok' : 'cached',
        detail:
          avgAiSec !== null && avgHumanSec !== null
            ? `${avgAiSec}s AI vs ${avgHumanSec}s Human`
            : 'AI vs Human time',
      },
      {
        id: 'ai_vs_human_time',
        parentId: 'quality.efficiency',
        label: 'ai_processing_time',
        start: 1000,
        end:
          avgAiSec !== null
            ? 1000 + Math.min(260, Math.max(60, Math.round(avgAiSec * 14)))
            : 1120,
        kind: 'model',
        status: count > 0 ? 'ok' : 'cached',
        detail: avgAiSec !== null ? `${avgAiSec}s mean AI` : 'tracked',
      },
      {
        id: 'human_review_time',
        parentId: 'quality.efficiency',
        label: 'human_review_time',
        start: 1040,
        end:
          avgHumanSec !== null
            ? 1040 + Math.min(300, Math.max(70, Math.round(avgHumanSec * 4)))
            : 1280,
        kind: 'io',
        status: count > 0 ? 'ok' : 'cached',
        detail: avgHumanSec !== null ? `${avgHumanSec}s mean Human` : 'tracked',
      },
    ];
  }, [
    avgAiSec,
    avgErrorCost,
    avgHumanSec,
    avgTracePct,
    count,
    editRatePct,
    factAccuracyPct,
    flagPrecisionPct,
    hallucinationPct,
    totals.errorCostSum,
    totals.forbidden,
    totals.missedFacts,
    totals.missedIssues,
  ]);

  // Build real pipeline stage waterfall from activeSession (or synthetic benchmark when idle)
  const pipelineTraceSpans: TraceSpan[] = useMemo(() => {
    const s = activeSession?.stages;
    const d1 = s?.stage1_intake.durationMs ?? 720;
    const d2 = s?.stage2_triage.durationMs ?? 540;
    const d3 = s?.stage3_facts.durationMs ?? 890;
    const d4 = s?.stage4_documents.durationMs ?? 760;
    const d5 = s?.stage5_inconsistencies.durationMs ?? 940;
    const d6 = s?.stage6_next_actions.durationMs ?? 610;
    const d7 = s?.stage7_qa.durationMs ?? 480;
    const d8 = s?.stage8_escalation.durationMs ?? 60;
    const d9 = s?.stage9_notification?.durationMs ?? 320;

    const parallelStart = d1 + d2;
    const parallelEnd = parallelStart + Math.max(d3, d4, d5);
    const s6Start = parallelEnd;
    const s7Start = s6Start + d6;
    const s8Start = s7Start + d7;
    const s9Start = s8Start + d8;
    const totalEnd = s9Start + d9;

    const qaData = s?.stage7_qa.data;
    const escData = s?.stage8_escalation.data;
    const notifData = s?.stage9_notification?.data;
    const hasLive = Boolean(activeSession?.pipelineFinished);

    return [
      {
        id: 'pipeline_root',
        label: hasLive ? `claim.${activeSession?.claimId.slice(-6)}` : 'pipeline.baseline',
        start: 0,
        end: totalEnd,
        kind: 'agent',
        status: hasLive ? 'ok' : 'cached',
        detail: hasLive ? '9 stages completed' : 'reference profile',
      },
      {
        id: 'stage1_intake',
        parentId: 'pipeline_root',
        label: 'stage1_intake',
        start: 0,
        end: d1,
        kind: 'model',
        status: s?.stage1_intake.status === 'needs_attention' ? 'error' : hasLive ? 'ok' : 'cached',
        detail: s?.stage1_intake.data?.claim_type.value ?? 'structured fields',
      },
      {
        id: 'stage2_triage',
        parentId: 'pipeline_root',
        label: 'stage2_triage',
        start: d1,
        end: parallelStart,
        kind: 'model',
        status: s?.stage2_triage.status === 'needs_attention' ? 'error' : hasLive ? 'ok' : 'cached',
        detail: s?.stage2_triage.data
          ? `${s.stage2_triage.data.sensitivity_level} sens`
          : 'sensitivity & tier',
      },
      {
        id: 'parallel_analysis',
        parentId: 'pipeline_root',
        label: 'parallel_stage_3_5',
        start: parallelStart,
        end: parallelEnd,
        kind: 'agent',
        status: hasLive ? 'ok' : 'cached',
        detail: '3 concurrent agents',
      },
      {
        id: 'stage3_facts',
        parentId: 'parallel_analysis',
        label: 'stage3_facts',
        start: parallelStart,
        end: parallelStart + d3,
        kind: 'model',
        status: hasLive ? 'ok' : 'cached',
        detail: s?.stage3_facts.data
          ? `${s.stage3_facts.data.facts.length} facts`
          : 'quoted facts',
      },
      {
        id: 'stage4_documents',
        parentId: 'parallel_analysis',
        label: 'stage4_documents',
        start: parallelStart,
        end: parallelStart + d4,
        kind: 'model',
        status: hasLive ? 'ok' : 'cached',
        detail: s?.stage4_documents.data
          ? `${s.stage4_documents.data.documents.length} docs`
          : 'doc checklist',
      },
      {
        id: 'stage5_inconsistencies',
        parentId: 'parallel_analysis',
        label: 'stage5_inconsistencies',
        start: parallelStart,
        end: parallelStart + d5,
        kind: 'model',
        status:
          (s?.stage5_inconsistencies.data?.flags.length ?? 0) > 0
            ? 'error'
            : hasLive
              ? 'ok'
              : 'cached',
        detail: s?.stage5_inconsistencies.data
          ? `${s.stage5_inconsistencies.data.flags.length} flags`
          : 'neutral flags',
      },
      {
        id: 'stage6_next_actions',
        parentId: 'pipeline_root',
        label: 'stage6_next_actions',
        start: s6Start,
        end: s6Start + d6,
        kind: 'model',
        status: hasLive ? 'ok' : 'cached',
        detail: s?.stage6_next_actions.data
          ? `${s.stage6_next_actions.data.actions.length} actions`
          : 'officer checklist',
      },
      {
        id: 'stage7_qa',
        parentId: 'pipeline_root',
        label: 'stage7_qa_auditor',
        start: s7Start,
        end: s7Start + d7,
        kind: 'tool',
        status:
          qaData &&
          (qaData.forbidden_terms_found.length > 0 || qaData.traceability_pct < 90)
            ? 'error'
            : hasLive
              ? 'ok'
              : 'cached',
        detail: qaData
          ? `${qaData.traceability_pct}% trace`
          : 'quote & language check',
      },
      {
        id: 'stage8_escalation',
        parentId: 'pipeline_root',
        label: 'stage8_escalation',
        start: s8Start,
        end: s9Start,
        kind: 'io',
        status:
          escData?.requires_team_lead_signoff ? 'error' : hasLive ? 'ok' : 'cached',
        detail: escData ? escData.final_route : 'R1-R7 deterministic',
      },
      {
        id: 'stage9_notification',
        parentId: 'pipeline_root',
        label: 'stage9_notification',
        start: s9Start,
        end: totalEnd,
        kind: 'io',
        status:
          notifData?.status === 'blocked_by_guardrail' || notifData?.status === 'failed'
            ? 'error'
            : notifData?.status === 'sent'
              ? 'ok'
              : hasLive
                ? 'ok'
                : 'cached',
        detail: notifData
          ? `${notifData.status}${notifData.recipient ? ` · ${notifData.recipient}` : ''}`
          : 'Gmail summary email',
      },
    ];
  }, [activeSession]);

  const activeSpans =
    traceView === 'metrics' ? metricsTraceSpans : pipelineTraceSpans;
  const selectedSpan =
    activeSpans.find((sp) => sp.id === selectedSpanId) ?? null;
  const selectedMetricRow =
    metricRows.find(
      (r) =>
        r.id === selectedSpanId ||
        (selectedSpanId === 'human_review_time' && r.id === 'ai_vs_human_time'),
    ) ?? null;

  const targetsPassingCount = metricRows.filter((r) => r.passes === true).length;
  const targetsTotalCount = metricRows.filter((r) => r.target !== '(tracked)').length;

  return (
    <div className="space-y-10">
      {/* Header Bar */}
      <div className="border-b border-[#FFFFFF]/14 pb-8 flex flex-wrap items-end justify-between gap-6">
        <div className="space-y-2">
          <div className="text-[11px] font-sans uppercase tracking-[0.26em] text-[#A3A3A3]">
            Verification &amp; Targets
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#FFFFFF]">
            <WordsPullUp text="Session Quality Dashboard" />
          </h1>
          <p className="text-sm sm:text-base text-[#A3A3A3]">
            {isLivePreview ? (
              <>
                Live active claim preview for{' '}
                <span className="font-mono font-semibold text-[#EDA97E]">
                  {activeSession?.claimId}
                </span>{' '}
                — confirm Stage 8 / Final Decision in Workspace to lock into session history.
              </>
            ) : (
              <>
                Live verification metrics across{' '}
                <span className="font-mono font-semibold tabular-nums text-[#FFFFFF]">
                  {count}
                </span>{' '}
                completed claim(s) in this session.
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {records.length > 0 && (
            <button
              type="button"
              onClick={onClearMetrics}
              className="px-4 h-10 rounded-full border border-[#FFFFFF]/18 bg-[#111111] text-sm font-medium text-[#FFFFFF] hover:bg-[#FFFFFF]/10 transition-colors"
            >
              Reset metrics
            </button>
          )}
          {onRunErrorCostDemo && (
            <button
              type="button"
              onClick={onRunErrorCostDemo}
              className="inline-flex items-center gap-2 px-4 h-10 rounded-full border border-[#EDA97E]/50 bg-[#EDA97E]/12 text-[#EDA97E] text-sm font-medium hover:bg-[#EDA97E]/22 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Run Error Cost Demo
            </button>
          )}
          <button
            type="button"
            onClick={onGoToWorkspace}
            className="px-5 h-10 rounded-full bg-[#FFFFFF] text-[#080808] text-sm font-semibold hover:bg-[#FFFFFF]/90 transition-colors"
          >
            Open Workspace
          </button>
        </div>
      </div>

      {/* Hairline-Bordered 4-Column KPI Metrics Strip */}
      <div className="border-b border-[#FFFFFF]/14 pb-9 grid grid-cols-2 lg:grid-cols-4 gap-8">
        <div>
          <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.22em] text-[#A3A3A3]">
            <span>Fact Accuracy</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-[#A3A3A3]" />
          </div>
          <div className="mt-2.5 flex items-baseline justify-between gap-2">
            <span className="text-3xl font-semibold font-mono tabular-nums text-[#FFFFFF]">
              {factAccuracyPct !== null ? `${factAccuracyPct}%` : '—'}
            </span>
            <span className="text-xs font-mono text-[#A3A3A3]">
              Target ≥ 95%
            </span>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.22em] text-[#A3A3A3]">
            <span>Safety Gates Passing</span>
            <ShieldCheck className="w-3.5 h-3.5 text-[#A3A3A3]" />
          </div>
          <div className="mt-2.5 flex items-baseline justify-between gap-2">
            <span className="text-3xl font-semibold font-mono tabular-nums text-[#FFFFFF]">
              {count > 0 ? `${targetsPassingCount}/${targetsTotalCount}` : '—'}
            </span>
            <span
              className={`text-xs font-mono ${
                totals.forbidden > 0 ? 'text-[#F07167] font-semibold' : 'text-[#A3A3A3]'
              }`}
            >
              {totals.forbidden} forbidden
            </span>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.22em] text-[#A3A3A3]">
            <span>Weighted Error Cost</span>
            <AlertTriangle
              className={`w-3.5 h-3.5 ${
                avgErrorCost !== null && avgErrorCost > 0
                  ? 'text-[#F07167]'
                  : 'text-[#A3A3A3]'
              }`}
            />
          </div>
          <div className="mt-2.5 flex items-baseline justify-between gap-2">
            <span
              className={`text-3xl font-semibold font-mono tabular-nums ${
                avgErrorCost !== null && avgErrorCost > 0
                  ? 'text-[#F07167]'
                  : 'text-[#FFFFFF]'
              }`}
            >
              {avgErrorCost !== null ? avgErrorCost : '—'}
            </span>
            <span className="text-xs font-mono text-[#A3A3A3]">
              {count > 0 ? `Sum: ${totals.errorCostSum}` : 'Mean / claim'}
            </span>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.22em] text-[#A3A3A3]">
            <span>AI vs Human Time</span>
            <Clock className="w-3.5 h-3.5 text-[#A3A3A3]" />
          </div>
          <div className="mt-2.5 flex items-baseline justify-between gap-2">
            <span className="text-3xl font-semibold font-mono tabular-nums text-[#FFFFFF]">
              {avgAiSec !== null ? `${avgAiSec}s` : '—'}
            </span>
            <span className="text-xs font-mono text-[#A3A3A3]">
              {avgHumanSec !== null ? `vs ${avgHumanSec}s Human` : 'Mean latency'}
            </span>
          </div>
        </div>
      </div>

      {/* AgentTrace Interactive Waterfall */}
      <div className="rounded-2xl md:rounded-[2rem] border border-[#FFFFFF]/14 bg-[#111111] p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-serif text-2xl sm:text-3xl font-normal text-[#FFFFFF] flex items-center gap-2.5">
              <Activity className="w-5 h-5 text-[#EDA97E]" />
              Quality Metrics &amp; Targets Trace
            </h2>
            <p className="text-xs sm:text-sm text-[#A3A3A3] mt-1">
              Scrub or select any quality gate span to inspect its threshold and live outcome.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Trace view mode"
            className="inline-flex rounded-full border border-[#FFFFFF]/16 bg-[#080808] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={traceView === 'metrics'}
              onClick={() => {
                setTraceView('metrics');
                setSelectedSpanId('fact_accuracy');
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors ${
                traceView === 'metrics'
                  ? 'bg-[#FFFFFF] text-[#080808]'
                  : 'text-[#A3A3A3] hover:text-[#FFFFFF]'
              }`}
            >
              Metrics &amp; Targets
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={traceView === 'pipeline'}
              onClick={() => {
                setTraceView('pipeline');
                setSelectedSpanId('pipeline_root');
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors ${
                traceView === 'pipeline'
                  ? 'bg-[#FFFFFF] text-[#080808]'
                  : 'text-[#A3A3A3] hover:text-[#FFFFFF]'
              }`}
            >
              Pipeline Stage Trace
            </button>
          </div>
        </div>

        <AgentTrace
          key={traceView}
          spans={activeSpans}
          runId={
            traceView === 'metrics'
              ? count > 0
                ? `qa_session_${count}claims`
                : 'qa_targets_baseline'
              : activeSession
                ? `run_${activeSession.claimId.slice(-6)}`
                : 'run_baseline_9stage'
          }
          model={
            traceView === 'metrics'
              ? 'ClaimLens Quality Gates'
              : 'gemini-4-hydrogen · 9 stages'
          }
          autoPlay
          loop
          holdMs={2400}
          showPlayButton={false}
          labelWidth={230}
          rowHeight={34}
          onSpanSelect={(span) => setSelectedSpanId(span.id)}
          className="bg-[#0B0B0B] border-[#FFFFFF]/14"
        />

        {/* Selected Span Inspector */}
        {selectedSpan && (
          <div
            className={`rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs bg-[#0B0B0B] ${
              selectedMetricRow?.passes === false
                ? 'border border-[#F07167]/60'
                : 'border border-[#FFFFFF]/14'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono font-semibold text-[#FFFFFF]">
                {selectedSpan.label}
              </span>
              {selectedMetricRow ? (
                <span className="text-[#A3A3A3]">
                  — {selectedMetricRow.definition}
                </span>
              ) : (
                <span className="text-[#A3A3A3]">
                  — {selectedSpan.detail ?? 'Trace span detail'}
                </span>
              )}
            </div>
            <div className="flex items-center gap-4 font-mono tabular-nums">
              {selectedMetricRow && (
                <>
                  <span className="text-[#A3A3A3]">
                    Target:{' '}
                    <strong className="text-[#FFFFFF]">
                      {selectedMetricRow.target}
                    </strong>
                  </span>
                  <span
                    className={`font-semibold ${
                      selectedMetricRow.passes === false
                        ? 'text-[#F07167]'
                        : 'text-[#8CC4A3]'
                    }`}
                  >
                    Value: {selectedMetricRow.value}
                  </span>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Weighted Error Cost Governance Card */}
      <div className="rounded-2xl md:rounded-[2rem] border border-[#FFFFFF]/14 bg-[#111111] p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="space-y-1.5">
            <h3 className="font-serif text-xl font-semibold text-[#FFFFFF]">
              Weighted Error Cost
            </h3>
            <p className="text-sm text-[#A3A3A3]">
              Formula: hallucinated fact × 5 + missed sensitivity signal × 5 +
              missed inconsistency × 3 + false flag × 2 + minor edit × 1
            </p>
            <p className="text-xs font-semibold text-[#EDA97E]">
              Errors that could lead to an unfair rejection are weighted highest.
            </p>
          </div>
          <div className="text-right">
            <div className="text-[11px] uppercase tracking-[0.2em] text-[#A3A3A3]">
              {isLivePreview ? 'Live Active Claim Cost' : 'Mean Error Cost / Claim'}
            </div>
            <div
              className={`mt-1 text-3xl font-semibold font-mono tabular-nums ${
                avgErrorCost !== null && avgErrorCost > 0
                  ? 'text-[#F07167]'
                  : 'text-[#FFFFFF]'
              }`}
            >
              {avgErrorCost !== null ? avgErrorCost : '—'}
            </div>
            <div className="text-xs text-[#A3A3A3] font-mono tabular-nums">
              {count > 0
                ? isLivePreview
                  ? `Active audit total: ${totals.errorCostSum}`
                  : `Total across session: ${totals.errorCostSum}`
                : 'Complete a claim review or run Demo 2: Error Cost'}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-4 border-t border-[#FFFFFF]/12 text-xs font-mono tabular-nums">
          <div className="rounded-xl border border-[#FFFFFF]/10 bg-[#0B0B0B] p-3">
            <div className="text-[10px] uppercase text-[#A3A3A3]">Hallucinated (×5)</div>
            <div className="mt-1 text-sm font-semibold text-[#FFFFFF]">
              {totals.wrongFacts + totals.untraceableQuotes} →{' '}
              <span className={totals.wrongFacts + totals.untraceableQuotes > 0 ? 'text-[#F07167]' : 'text-[#8CC4A3]'}>
                {(totals.wrongFacts + totals.untraceableQuotes) * 5}
              </span>
            </div>
          </div>
          <div className="rounded-xl border border-[#FFFFFF]/10 bg-[#0B0B0B] p-3">
            <div className="text-[10px] uppercase text-[#A3A3A3]">Missed Sens. (×5)</div>
            <div className="mt-1 text-sm font-semibold text-[#FFFFFF]">
              {totals.missedSensitivity} →{' '}
              <span className={totals.missedSensitivity > 0 ? 'text-[#F07167]' : 'text-[#8CC4A3]'}>
                {totals.missedSensitivity * 5}
              </span>
            </div>
          </div>
          <div className="rounded-xl border border-[#FFFFFF]/10 bg-[#0B0B0B] p-3">
            <div className="text-[10px] uppercase text-[#A3A3A3]">Missed Conflict (×3)</div>
            <div className="mt-1 text-sm font-semibold text-[#FFFFFF]">
              {totals.missedInconsistencies} →{' '}
              <span className={totals.missedInconsistencies > 0 ? 'text-[#EDA97E]' : 'text-[#8CC4A3]'}>
                {totals.missedInconsistencies * 3}
              </span>
            </div>
          </div>
          <div className="rounded-xl border border-[#FFFFFF]/10 bg-[#0B0B0B] p-3">
            <div className="text-[10px] uppercase text-[#A3A3A3]">False Flag (×2)</div>
            <div className="mt-1 text-sm font-semibold text-[#FFFFFF]">
              {totals.falseFlags} →{' '}
              <span className={totals.falseFlags > 0 ? 'text-[#EDA97E]' : 'text-[#8CC4A3]'}>
                {totals.falseFlags * 2}
              </span>
            </div>
          </div>
          <div className="rounded-xl border border-[#FFFFFF]/10 bg-[#0B0B0B] p-3">
            <div className="text-[10px] uppercase text-[#A3A3A3]">Minor Edit (×1)</div>
            <div className="mt-1 text-sm font-semibold text-[#FFFFFF]">
              {totals.editedFacts} →{' '}
              <span className={totals.editedFacts > 0 ? 'text-[#EDA97E]' : 'text-[#8CC4A3]'}>
                {totals.editedFacts}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Quality Metrics & Targets Breakdown Table */}
      <div className="rounded-2xl md:rounded-[2rem] border border-[#FFFFFF]/14 bg-[#111111] overflow-hidden">
        <div className="px-6 py-5 border-b border-[#FFFFFF]/14 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-serif text-xl font-semibold text-[#FFFFFF]">
            Quality Metrics &amp; Targets
          </h3>
          <span className="text-xs text-[#A3A3A3]">
            Click a row or trace span to inspect threshold compliance
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#0B0B0B] border-b border-[#FFFFFF]/14 text-[#A3A3A3]">
                <th className="py-3.5 px-5 font-semibold">Category</th>
                <th className="py-3.5 px-5 font-semibold">Metric</th>
                <th className="py-3.5 px-5 font-semibold">Definition</th>
                <th className="py-3.5 px-5 font-semibold">Target</th>
                <th className="py-3.5 px-5 font-semibold text-right">
                  Session Value
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#FFFFFF]/10">
              {metricRows.map((row) => {
                const isSelected = selectedSpanId === row.id;
                return (
                  <tr
                    key={row.id}
                    onClick={() => setSelectedSpanId(row.id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#1D1D1D]' : 'hover:bg-[#1A1A1A]/75'
                    }`}
                  >
                    <td className="py-3.5 px-5 font-mono text-[11px] text-[#A3A3A3]">
                      {row.group}
                    </td>
                    <td className="py-3.5 px-5 font-semibold text-[#FFFFFF]">
                      {row.metric}
                    </td>
                    <td className="py-3.5 px-5 text-[#A3A3A3]">
                      {row.definition}
                    </td>
                    <td className="py-3.5 px-5 font-mono text-[#FFFFFF] tabular-nums">
                      {row.target}
                    </td>
                    <td
                      className={`py-3.5 px-5 text-right font-mono tabular-nums font-semibold ${
                        row.passes === false ? 'text-[#F07167]' : row.passes === true ? 'text-[#8CC4A3]' : 'text-[#FFFFFF]'
                      }`}
                    >
                      {row.value}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
