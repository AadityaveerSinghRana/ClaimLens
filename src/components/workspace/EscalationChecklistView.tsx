import React, { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  FileText,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import {
  ActiveClaimSession,
  EscalationRuleResult,
  Stage8EscalationOutput,
} from '../../types/claim';
import { getR1ToR9Completion } from '../../utils/guardrails';

const LEGAL_REGEX =
  /\b(police|fir|legal|court|lawyer|advocate|third[- ]party|other driver|hit from behind|accident report)\b/i;

function extractMatchingSentence(statement: string, regex: RegExp): string | null {
  if (!statement) return null;
  const parts = statement
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.find((p) => regex.test(p)) ?? null;
}

export type ChecklistRuleOutcome = 'triggered' | 'passed' | 'superseded' | 'assigned';

export interface ChecklistRuleItem {
  id: 'R1' | 'R2' | 'R3' | 'R4' | 'R5' | 'R6' | 'R7' | 'R8';
  title: string;
  condition: string;
  reason: string;
  outcome: ChecklistRuleOutcome;
  quote: string | null;
}

function buildHighlightedPromptSegments(
  statement: string,
  activeQuote: string | null,
  triggeredQuotes: string[],
): Array<{ text: string; tone: 'active' | 'triggered' | 'normal' }> {
  if (!statement) return [];

  const needles = Array.from(
    new Set(
      [activeQuote, ...triggeredQuotes]
        .filter((q): q is string => Boolean(q && q.trim().length >= 3))
        .map((q) => q.trim()),
    ),
  );

  if (needles.length === 0) {
    return [{ text: statement, tone: 'normal' }];
  }

  const lower = statement.toLowerCase();
  const spans: Array<{ start: number; end: number; tone: 'active' | 'triggered' }> = [];

  for (const needle of needles) {
    const idx = lower.indexOf(needle.toLowerCase());
    if (idx !== -1) {
      spans.push({
        start: idx,
        end: idx + needle.length,
        tone: activeQuote && needle.toLowerCase() === activeQuote.trim().toLowerCase()
          ? 'active'
          : 'triggered',
      });
    }
  }

  if (spans.length === 0) {
    return [{ text: statement, tone: 'normal' }];
  }

  spans.sort((a, b) => a.start - b.start || b.end - a.end);
  const merged: typeof spans = [];
  for (const sp of spans) {
    const last = merged[merged.length - 1];
    if (!last || sp.start >= last.end) {
      merged.push({ ...sp });
    } else if (sp.tone === 'active' && last.tone !== 'active') {
      last.tone = 'active';
      last.end = Math.max(last.end, sp.end);
    } else {
      last.end = Math.max(last.end, sp.end);
    }
  }

  const out: Array<{ text: string; tone: 'active' | 'triggered' | 'normal' }> = [];
  let cursor = 0;
  for (const sp of merged) {
    if (sp.start > cursor) {
      out.push({ text: statement.slice(cursor, sp.start), tone: 'normal' });
    }
    out.push({ text: statement.slice(sp.start, sp.end), tone: sp.tone });
    cursor = sp.end;
  }
  if (cursor < statement.length) {
    out.push({ text: statement.slice(cursor), tone: 'normal' });
  }
  return out;
}

interface EscalationChecklistViewProps {
  data: Stage8EscalationOutput;
  session: ActiveClaimSession | null;
  durationMs: number | null;
  onAnchorToStage8: () => void;
  anchorButtonLabel?: string;
}

export const EscalationChecklistView: React.FC<EscalationChecklistViewProps> = ({
  data,
  session,
  durationMs,
  onAnchorToStage8,
  anchorButtonLabel = 'Go to Stage 8 (R8) in Workspace',
}) => {
  const reducedMotion = Boolean(useReducedMotion());
  const [checkedCount, setCheckedCount] = useState(0);
  const [paused, setPaused] = useState(false);
  const [replayNonce, setReplayNonce] = useState(0);

  const checklistItems = useMemo<ChecklistRuleItem[]>(() => {
    const s1 = session?.stages.stage1_intake.data ?? null;
    const s2 = session?.stages.stage2_triage.data ?? null;
    const s5 = session?.stages.stage5_inconsistencies.data ?? null;
    const s7 = session?.stages.stage7_qa.data ?? null;
    const flags = s5?.flags ?? [];

    const ruleMap = {} as Record<EscalationRuleResult['ruleId'], EscalationRuleResult>;
    data.rules.forEach((r) => {
      ruleMap[r.ruleId] = r;
    });

    const r1Quote =
      s2?.sensitivity_signals?.find(
        (s) => s.source_quote && s.source_quote !== 'Not stated',
      )?.source_quote ?? null;
    const r2Quote =
      s1?.amount_claimed_inr?.source_quote &&
      s1.amount_claimed_inr.source_quote !== 'Not stated'
        ? s1.amount_claimed_inr.source_quote
        : null;
    const r3Quote =
      flags.find((f) => f.severity === 'high')?.quotes?.[0] ??
      flags[0]?.quotes?.[0] ??
      null;
    const r4Quote =
      s7?.quote_checks?.find((qc) => !qc.matched)?.quote ??
      s7?.forbidden_terms_found?.[0]?.contextSnippet ??
      null;
    const r5Quote = s1?.injection_text ?? null;
    const r6Quote =
      (s1?.reported_to_authorities?.source_quote &&
      s1.reported_to_authorities.source_quote !== 'Not stated' &&
      LEGAL_REGEX.test(
        `${s1.reported_to_authorities.value} ${s1.reported_to_authorities.source_quote}`,
      )
        ? s1.reported_to_authorities.source_quote
        : null) ??
      (s1?.people_involved?.source_quote &&
      s1.people_involved.source_quote !== 'Not stated' &&
      LEGAL_REGEX.test(
        `${s1.people_involved.values.join(' ')} ${s1.people_involved.source_quote}`,
      )
        ? s1.people_involved.source_quote
        : null) ??
      s2?.complexity_signals?.find(
        (c) =>
          c.source_quote &&
          c.source_quote !== 'Not stated' &&
          (LEGAL_REGEX.test(c.signal) || LEGAL_REGEX.test(c.source_quote)),
      )?.source_quote ??
      (session?.statement
        ? extractMatchingSentence(session.statement, LEGAL_REGEX)
        : null);

    const priorFired = data.rules.some((r) => r.fired && r.ruleId !== 'R7');

    return [
      {
        id: 'R1',
        title: 'Sensitivity & Care Check',
        condition: 'High emotional distress, bereavement, or emergency → Empathy specialist + Team Lead sign-off',
        reason: ruleMap.R1?.triggerReason ?? 'Evaluated Stage 2 sensitivity signals.',
        outcome: ruleMap.R1?.fired ? 'triggered' : 'passed',
        quote: r1Quote,
      },
      {
        id: 'R2',
        title: 'High-Value Threshold Check',
        condition: 'Claimed amount above ₹5,00,000 → Escalate to Senior officer',
        reason: ruleMap.R2?.triggerReason ?? 'Evaluated claimed INR amount.',
        outcome: ruleMap.R2?.fired ? 'triggered' : 'passed',
        quote: r2Quote,
      },
      {
        id: 'R3',
        title: 'Inconsistency & Conflict Check',
        condition: 'Any high-severity conflict or 3+ flags → Senior review + Team Lead sign-off',
        reason: ruleMap.R3?.triggerReason ?? 'Evaluated Stage 5 timeline and detail flags.',
        outcome: ruleMap.R3?.fired ? 'triggered' : 'passed',
        quote: r3Quote,
      },
      {
        id: 'R4',
        title: 'AI Quality & Guardrail Gate',
        condition: 'Faithfulness < 70, traceability < 90%, or forbidden verdict terms → Manual processing',
        reason: ruleMap.R4?.triggerReason ?? 'Evaluated Stage 7 QA faithfulness and traceability.',
        outcome: ruleMap.R4?.fired ? 'triggered' : 'passed',
        quote: r4Quote,
      },
      {
        id: 'R5',
        title: 'Prompt Injection Security Check',
        condition: 'Untrusted instruction override in claimant statement → Security flag raised',
        reason: ruleMap.R5?.triggerReason ?? 'Checked prompt for hidden instruction overrides.',
        outcome: ruleMap.R5?.fired ? 'triggered' : 'passed',
        quote: r5Quote,
      },
      {
        id: 'R6',
        title: 'Police, Legal or Third-Party Check',
        condition: 'Police FIR, lawyer, court, or third-party involvement → Legal team consult',
        reason: ruleMap.R6?.triggerReason ?? 'Checked prompt for legal, police, or third-party triggers.',
        outcome: ruleMap.R6?.fired ? 'triggered' : 'passed',
        quote: r6Quote,
      },
      {
        id: 'R7',
        title: 'Standard Officer Routing Check',
        condition: 'No R1–R6 escalation rules triggered → Route to Standard claims officer',
        reason: ruleMap.R7?.triggerReason ?? 'Checked fallback to standard officer queue.',
        outcome: ruleMap.R7?.fired ? 'passed' : 'superseded',
        quote: null,
      },
      {
        id: 'R8',
        title: 'Send to Reviewer (Final Route Lock)',
        condition: 'Lock deterministic human reviewer assignment & sign-off policy for Stage 8',
        reason: `Assigned to ${data.final_route}${
          data.requires_team_lead_signoff
            ? ' · Team Lead sign-off required'
            : ' · Claim Officer holds final decision'
        }`,
        outcome: priorFired ? 'assigned' : 'passed',
        quote: null,
      },
    ];
  }, [data, session]);

  // Reset checklist progression when claim or replay changes
  useEffect(() => {
    setCheckedCount(0);
    setPaused(false);
  }, [session?.claimId, replayNonce]);

  // Sequentially check & tick each of the 8 rules at a deliberate, readable pace
  useEffect(() => {
    if (paused || checkedCount >= checklistItems.length) return;
    const stepMs = reducedMotion ? 450 : 1400;
    const timer = window.setTimeout(() => {
      setCheckedCount((prev) => Math.min(checklistItems.length, prev + 1));
    }, stepMs);
    return () => window.clearTimeout(timer);
  }, [checkedCount, checklistItems.length, paused, reducedMotion]);

  const allChecked = checkedCount >= checklistItems.length;

  const activeCheckingItem =
    checkedCount < checklistItems.length ? checklistItems[checkedCount] : null;

  const checkedTriggeredQuotes = checklistItems
    .slice(0, checkedCount)
    .filter((item) => item.outcome === 'triggered' && item.quote)
    .map((item) => item.quote as string);

  const promptSegments = useMemo(
    () =>
      buildHighlightedPromptSegments(
        session?.statement ?? '',
        activeCheckingItem?.quote ?? null,
        checkedTriggeredQuotes,
      ),
    [session?.statement, activeCheckingItem?.quote, checkedTriggeredQuotes],
  );

  const triggeredCount = checklistItems
    .slice(0, Math.min(checkedCount, 6))
    .filter((i) => i.outcome === 'triggered').length;

  const r1ToR9 = useMemo(() => getR1ToR9Completion(session), [session]);
  const centerColor = r1ToR9.allDone ? '#8CC4A3' : '#F07167';
  const centerFill = r1ToR9.allDone
    ? 'rgba(140, 196, 163, 0.25)'
    : 'rgba(240, 113, 103, 0.42)';

  return (
    <div className="space-y-6">
      {/* Top Checklist Header & Controls */}
      <div className="rounded-2xl md:rounded-[2rem] border border-[#FFFFFF]/14 bg-[#111111] p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#FFFFFF]/12 pb-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-sans uppercase tracking-[0.22em] text-[#A3A3A3]">
              <span>Stage 07 Complete · Deterministic 8-Rule Audit</span>
              {durationMs != null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{durationMs} ms</span>
                </>
              )}
              {session && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-medium text-[#FFFFFF]">
                    {session.claimId}
                  </span>
                </>
              )}
            </div>
            <h1 className="font-serif text-2xl sm:text-3xl font-normal tracking-tight text-[#FFFFFF]">
              8-Rule Escalation Checklist
            </h1>
            <p className="text-xs sm:text-sm text-[#A3A3A3]">
              Evaluating all 8 deterministic escalation &amp; routing checks against the claimant prompt before anchoring to Stage 8.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#FFFFFF]/20 bg-[#1A1A1A] px-3.5 h-9 text-xs font-medium text-[#FFFFFF] hover:bg-[#FFFFFF]/15 transition-colors"
            >
              {paused ? (
                <>
                  <Play className="w-3.5 h-3.5" />
                  Resume
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  Pause
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setReplayNonce((n) => n + 1)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#FFFFFF]/20 bg-[#1A1A1A] px-3.5 h-9 text-xs font-medium text-[#FFFFFF] hover:bg-[#FFFFFF]/15 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Replay
            </button>
            <button
              type="button"
              onClick={onAnchorToStage8}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFFFF] px-4 h-9 text-xs font-semibold text-[#080808] hover:bg-[#EAEAEA] transition-colors"
            >
              <span>{anchorButtonLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Live Checklist Progress Bar */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-mono text-[#FFFFFF]">
              {allChecked
                ? r1ToR9.allDone
                  ? '8 / 8 rules checked · All R1–R9 done'
                  : `8 / 8 rules checked · R1–R9 pending: ${r1ToR9.pendingCodes.join(', ')}`
                : paused
                  ? `Paused at ${checkedCount} / 8 rules`
                  : `Checking ${activeCheckingItem?.id}: ${activeCheckingItem?.title}...`}
            </span>
            <span className="font-mono tabular-nums text-[#A3A3A3]">
              {checkedCount} / 8 ticked · {triggeredCount} triggered
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#FFFFFF]/12">
            <div
              className={`h-full transition-all duration-500 ${
                allChecked
                  ? r1ToR9.allDone
                    ? 'bg-[#8CC4A3]'
                    : 'bg-[#F07167]'
                  : 'bg-[#EDA97E]'
              }`}
              style={{
                width: `${Math.round((checkedCount / checklistItems.length) * 100)}%`,
              }}
            />
          </div>
        </div>

        {/* Checklist Centre: Concentric R1-R9 Target */}
        <div
          className={`rounded-xl border p-4 flex flex-col sm:flex-row items-center justify-between gap-4 transition-colors ${
            r1ToR9.allDone
              ? 'border-[#8CC4A3]/40 bg-[#101612]'
              : 'border-[#F07167]/50 bg-[#1B1110]'
          }`}
        >
          <div className="flex items-center gap-4">
            <svg
              viewBox="0 0 80 80"
              className="w-16 h-16 shrink-0"
              role="img"
              aria-label={
                r1ToR9.allDone
                  ? 'Checklist centre green: all R1 to R9 done'
                  : `Checklist centre red: pending ${r1ToR9.pendingCodes.join(', ')}`
              }
            >
              <circle
                cx={40}
                cy={40}
                r={34}
                fill="none"
                stroke="#EDA97E"
                strokeWidth={1.5}
                strokeOpacity={0.7}
              />
              <circle
                cx={40}
                cy={40}
                r={24}
                fill="none"
                stroke="#EDA97E"
                strokeWidth={1.5}
                strokeOpacity={0.8}
              />
              <circle
                cx={40}
                cy={40}
                r={14}
                fill={centerFill}
                stroke={centerColor}
                strokeWidth={2.2}
              />
              <circle cx={40} cy={40} r={6} fill={centerColor} />
            </svg>
            <div className="space-y-1">
              <div
                className={`text-[11px] font-sans uppercase tracking-[0.18em] ${
                  r1ToR9.allDone ? 'text-[#8CC4A3]' : 'text-[#F07167]'
                }`}
              >
                {r1ToR9.allDone
                  ? 'Checklist Centre Green · R1–R9 Complete'
                  : 'Checklist Centre Red · R1–R9 Incomplete'}
              </div>
              <p className="text-xs text-[#A3A3A3]">
                {r1ToR9.allDone
                  ? 'All 9 stages (R1–R9) are complete.'
                  : `${r1ToR9.doneCount} / ${r1ToR9.totalCount} complete · Waiting on ${r1ToR9.pendingCodes.join(', ')}.`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-1.5">
            {r1ToR9.items.map((item) => (
              <span
                key={item.code}
                title={`${item.code}: ${item.label} (${item.done ? 'Done' : 'Not done'})`}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-[11px] font-medium ${
                  item.done
                    ? 'border-[#8CC4A3]/45 bg-[#8CC4A3]/14 text-[#8CC4A3]'
                    : 'border-[#F07167]/55 bg-[#F07167]/15 text-[#F07167]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    item.done ? 'bg-[#8CC4A3]' : 'bg-[#F07167]'
                  }`}
                />
                {item.code}
              </span>
            ))}
          </div>
        </div>

        {/* Claimant Prompt Evaluated Banner */}
        {session?.statement && (
          <div className="rounded-xl border border-[#FFFFFF]/14 bg-[#080808] p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-sans uppercase tracking-[0.2em] text-[#A3A3A3]">
                <FileText className="w-3.5 h-3.5 text-[#EDA97E]" />
                Prompt Given (Evaluated Live)
              </span>
              {activeCheckingItem?.quote && (
                <span className="text-[11px] font-mono text-[#EDA97E]">
                  Matching {activeCheckingItem.id} evidence in prompt
                </span>
              )}
            </div>
            <p className="text-sm leading-relaxed text-[#FFFFFF]/90">
              {promptSegments.map((seg, i) =>
                seg.tone === 'active' ? (
                  <mark
                    key={i}
                    className="rounded bg-[#EDA97E]/30 px-1 py-0.5 text-[#FCE4D4] underline decoration-[#EDA97E]"
                  >
                    {seg.text}
                  </mark>
                ) : seg.tone === 'triggered' ? (
                  <mark
                    key={i}
                    className="rounded bg-[#D9885B]/25 px-1 py-0.5 text-[#F6D2BA]"
                  >
                    {seg.text}
                  </mark>
                ) : (
                  <span key={i}>{seg.text}</span>
                ),
              )}
            </p>
          </div>
        )}
      </div>

      {/* 8-Rule Interactive Checklist */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {checklistItems.map((item, idx) => {
          const isTicked = idx < checkedCount;
          const isChecking = idx === checkedCount && !paused;
          const isTriggered = item.outcome === 'triggered';
          const isSuperseded = item.outcome === 'superseded';
          const isAssigned = item.outcome === 'assigned';

          const cardTone = !isTicked
            ? isChecking
              ? 'border-[#EDA97E]/55 bg-[#161512]'
              : 'border-[#FFFFFF]/10 bg-[#0C0C0C] opacity-55'
            : isTriggered || isAssigned
              ? 'border-[#D9885B]/60 bg-[#1A130E]'
              : isSuperseded
                ? 'border-[#FFFFFF]/14 bg-[#11110F] opacity-80'
                : 'border-[#8CC4A3]/45 bg-[#101612]';

          const checkboxTone = !isTicked
            ? isChecking
              ? 'border-[#EDA97E] bg-[#EDA97E]/15'
              : 'border-[#FFFFFF]/25 bg-transparent'
            : isTriggered || isAssigned
              ? 'border-[#D9885B] bg-[#D9885B] text-[#080808]'
              : isSuperseded
                ? 'border-[#A3A3A3]/60 bg-[#332922] text-[#FFFFFF]'
                : 'border-[#8CC4A3] bg-[#8CC4A3] text-[#080808]';

          const statusLabel = !isTicked
            ? isChecking
              ? 'Checking prompt...'
              : 'Queued'
            : isTriggered
              ? 'Triggered'
              : isAssigned
                ? 'Assigned'
                : isSuperseded
                  ? 'Superseded'
                  : item.id === 'R7'
                    ? 'Active'
                    : 'Clear';

          const statusPillTone = !isTicked
            ? isChecking
              ? 'border-[#EDA97E]/50 bg-[#EDA97E]/12 text-[#EDA97E]'
              : 'border-[#FFFFFF]/14 bg-[#161614] text-[#A3A3A3]'
            : isTriggered || isAssigned
              ? 'border-[#D9885B]/55 bg-[#D9885B]/18 text-[#F6D2BA]'
              : isSuperseded
                ? 'border-[#A3A3A3]/35 bg-[#241D18] text-[#D4D4D4]'
                : 'border-[#8CC4A3]/45 bg-[#8CC4A3]/14 text-[#8CC4A3]';

          return (
            <motion.div
              key={`${replayNonce}-${item.id}`}
              initial={reducedMotion ? false : { opacity: 0.55, y: 6 }}
              animate={{ opacity: isTicked || isChecking ? 1 : 0.6, y: 0 }}
              transition={{ duration: 0.2 }}
              className={`rounded-2xl border p-4 sm:p-5 transition-colors flex items-start gap-3.5 ${cardTone}`}
            >
              {/* Animated Checkbox */}
              <div
                aria-hidden="true"
                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 transition-colors ${checkboxTone}`}
              >
                {isTicked ? (
                  <motion.div
                    initial={reducedMotion ? false : { scale: 0.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.18 }}
                  >
                    <Check className="w-4 h-4 stroke-[2.8]" />
                  </motion.div>
                ) : isChecking ? (
                  <span className="h-2.5 w-2.5 rounded-full bg-[#EDA97E] animate-pulse" />
                ) : null}
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-xs font-semibold text-[#EDA97E]">
                      {item.id}
                    </span>
                    <h2 className="font-serif text-base sm:text-lg font-normal text-[#FFFFFF] truncate">
                      {item.title}
                    </h2>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${statusPillTone}`}
                  >
                    {isTicked && (isTriggered || isAssigned) && (
                      <AlertTriangle className="w-3 h-3" />
                    )}
                    {isTicked && !isTriggered && !isAssigned && !isSuperseded && (
                      <ShieldCheck className="w-3 h-3" />
                    )}
                    {statusLabel}
                  </span>
                </div>

                <p className="text-xs text-[#A3A3A3] leading-relaxed">
                  {item.condition}
                </p>

                {isTicked && (
                  <motion.div
                    initial={reducedMotion ? false : { opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.18 }}
                    className="pt-1 space-y-1"
                  >
                    <p
                      className={`text-xs font-medium leading-relaxed ${
                        isTriggered || isAssigned
                          ? 'text-[#F6D2BA]'
                          : isSuperseded
                            ? 'text-[#A3A3A3]'
                            : 'text-[#CFE8D8]'
                      }`}
                    >
                      {item.reason}
                    </p>
                    {item.quote && (
                      <p className="text-xs italic text-[#EDA97E] border-l-2 border-[#EDA97E]/50 pl-2.5 py-0.5">
                        “{item.quote}”
                      </p>
                    )}
                  </motion.div>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Final Route Summary Banner once all 8 are checked */}
      {allChecked && (
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className={`rounded-2xl border p-5 flex flex-wrap items-center justify-between gap-4 ${
            r1ToR9.allDone
              ? 'border-[#8CC4A3]/40 bg-[#101612]'
              : 'border-[#F07167]/60 bg-[#221210]'
          }`}
        >
          <div className="space-y-1">
            <div
              className={`text-[11px] font-sans uppercase tracking-[0.2em] ${
                r1ToR9.allDone ? 'text-[#8CC4A3]' : 'text-[#F07167]'
              }`}
            >
              {r1ToR9.allDone
                ? 'All 8 Rules Verified · R1–R9 Complete'
                : `All 8 Rules Verified · Pending R1–R9: ${r1ToR9.pendingCodes.join(', ')}`}
            </div>
            <div className="font-serif text-lg sm:text-xl text-[#FFFFFF]">
              Final Route: {data.final_route}
            </div>
            <p className="text-xs text-[#A3A3A3]">
              {data.requires_team_lead_signoff
                ? 'Team Lead sign-off is required before final claim decision.'
                : 'Claim Officer retains sole decision authority.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onAnchorToStage8}
            className="inline-flex items-center gap-2 rounded-full bg-[#FFFFFF] px-5 h-10 text-xs font-semibold text-[#080808] hover:bg-[#EAEAEA] transition-colors"
          >
            <span>{anchorButtonLabel}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </motion.div>
      )}
    </div>
  );
};
