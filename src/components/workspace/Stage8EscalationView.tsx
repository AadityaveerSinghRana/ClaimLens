import React, { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ExternalLink, Maximize2, Minimize2, X } from 'lucide-react';
import {
  ActiveClaimSession,
  EscalationRuleResult,
  Stage8EscalationOutput,
} from '../../types/claim';
import { saveTabSessionSnapshot } from '../../utils/storage';
import { getR1ToR9Completion } from '../../utils/guardrails';

interface Stage8EscalationViewProps {
  data: Stage8EscalationOutput;
  session: ActiveClaimSession | null;
  durationMs: number | null;
  onHoverQuote: (quote: string | null) => void;
}

const LEGAL_REGEX =
  /\b(police|fir|legal|court|lawyer|advocate|third[- ]party|other driver|hit from behind|accident report)\b/i;

function truncate(text: string | null | undefined, max = 56): string {
  if (!text) return '';
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

function wrapLines(text: string, maxChars = 30, maxLines = 3): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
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
        const rest = [current, ...words.slice(i + 1)].filter(Boolean).join(' ');
        if (rest) lines.push(truncate(rest, maxChars));
        return lines;
      }
    }
  }
  if (current) lines.push(truncate(current, maxChars));
  return lines.slice(0, maxLines);
}

function extractMatchingSentence(statement: string, regex: RegExp): string | null {
  if (!statement) return null;
  const parts = statement
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.find((p) => regex.test(p)) ?? null;
}

const AnimatedTickBadge: React.FC<{
  cx: number;
  cy: number;
  delay: number;
  tone: 'emerald' | 'amber' | 'muted' | 'pink';
  animateTick: boolean;
  reducedMotion: boolean;
}> = ({ cx, cy, delay, tone, animateTick, reducedMotion }) => {
  const fill =
    tone === 'amber'
      ? '#D9885B'
      : tone === 'emerald'
        ? '#2E6346'
        : tone === 'pink'
          ? '#EDA97E'
          : '#4D3D32';
  const stroke = tone === 'pink' ? '#231B15' : '#FFFFFF';

  return (
    <motion.g
      initial={
        reducedMotion || !animateTick ? false : { scale: 0, opacity: 0 }
      }
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.22, delay }}
    >
      <circle
        cx={cx}
        cy={cy}
        r={9.5}
        fill={fill}
        stroke="#231B15"
        strokeWidth={1.6}
      />
      <motion.path
        d={`M ${cx - 4.2} ${cy + 0.3} L ${cx - 1.1} ${cy + 3.4} L ${cx + 4.4} ${cy - 3.1}`}
        fill="none"
        stroke={stroke}
        strokeWidth={2.1}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={
          reducedMotion || !animateTick ? false : { pathLength: 0 }
        }
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.24, delay: delay + 0.08 }}
      />
    </motion.g>
  );
};

export const EscalationWorkflowSvg: React.FC<{
  data: Stage8EscalationOutput;
  session: ActiveClaimSession | null;
  durationMs: number | null;
  onHoverQuote: (quote: string | null) => void;
  sequentialAnimation?: boolean;
}> = ({
  data,
  session,
  durationMs,
  onHoverQuote,
  sequentialAnimation = false,
}) => {
  const reducedMotion = Boolean(useReducedMotion());

  const s1 = session?.stages.stage1_intake.data ?? null;
  const s2 = session?.stages.stage2_triage.data ?? null;
  const s5 = session?.stages.stage5_inconsistencies.data ?? null;
  const s7 = session?.stages.stage7_qa.data ?? null;
  const flags = s5?.flags ?? [];

  const firedEscalations = data.rules.filter(
    (r) => r.fired && r.ruleId !== 'R7',
  );
  const priorFired = firedEscalations.length > 0;
  const r1ToR9 = useMemo(() => getR1ToR9Completion(session), [session]);
  const centerDone = r1ToR9.allDone;
  const centerColor = centerDone ? '#8CC4A3' : '#F07167';
  const centerFill = centerDone
    ? 'rgba(140, 196, 163, 0.25)'
    : 'rgba(240, 113, 103, 0.42)';

  const ruleQuotes = useMemo<
    Record<EscalationRuleResult['ruleId'], string | null>
  >(() => {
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

    return {
      R1: r1Quote,
      R2: r2Quote,
      R3: r3Quote,
      R4: r4Quote,
      R5: r5Quote,
      R6: r6Quote,
      R7: null,
    };
  }, [s1, s2, s7, flags, session?.statement]);

  const primaryFiredLabel = priorFired
    ? `${firedEscalations.map((r) => r.ruleId).join(' & ')} triggered`
    : 'R7 Standard routing';

  const primaryFiredDetail = priorFired
    ? firedEscalations[0].triggerReason
    : 'No R1–R6 escalation triggers; standard handling applies';

  const primaryFiredQuote = priorFired
    ? ruleQuotes[firedEscalations[0].ruleId]
    : null;

  const arrowDelay = sequentialAnimation ? 0.45 : 0.2;
  const arrowDuration = sequentialAnimation ? 0.48 : 0.3;
  const publishedDelay = sequentialAnimation ? 0.96 : 0.25;
  const engineStepDelay = sequentialAnimation ? 0.22 : 0.06;

  return (
    <svg
      viewBox="300 145 500 495"
      role="img"
      aria-label={`Escalation Rules Workflow: ${data.final_route}. ${primaryFiredLabel}.`}
      className="w-full max-w-[580px] mx-auto h-auto block select-none"
    >
      {/* =================================================================== */}
      {/* CENTERPIECE: DETERMINISTIC ESCALATION ENGINE                        */}
      {/* =================================================================== */}
      <text
        x={550}
        y={180}
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="21"
        fontWeight="600"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
      >
        Deterministic Escalation Engine
      </text>
      <text
        x={550}
        y={204}
        textAnchor="middle"
        fill="#D4D4D4"
        fontSize="14"
        fontFamily="ui-monospace, monospace"
      >
        {`${durationMs ?? 1} ms · ${
          priorFired
            ? `${firedEscalations.length} escalation rule(s) triggered`
            : '0 escalation triggers (standard route)'
        }`}
      </text>

      {/* Left Interior: Concentric Bullseye Target + Arrow */}
      <g transform="translate(414, 434)">
        <title>
          {centerDone
            ? 'All R1–R9 stages done'
            : `Centre red: pending stages (${r1ToR9.pendingCodes.join(', ')})`}
        </title>
        {[
          { r: 76, color: '#EDA97E', isCenter: false },
          { r: 63, color: '#F3C2A2', isCenter: false },
          { r: 50, color: '#E09265', isCenter: false },
          { r: 37, color: '#D9885B', isCenter: false },
          { r: 24, color: '#EDA97E', isCenter: false },
          { r: 11, color: centerColor, isCenter: true },
        ].map((ring, idx) => (
          <motion.circle
            key={ring.r}
            cx={0}
            cy={0}
            r={ring.r}
            fill={ring.isCenter ? centerFill : 'none'}
            stroke={ring.color}
            strokeWidth={ring.isCenter ? 2.2 : 1.7}
            strokeOpacity={0.95}
            initial={reducedMotion ? false : { scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 0.95 }}
            transition={{ duration: 0.25, delay: 0.08 + idx * 0.04 }}
          />
        ))}
        <circle cx={0} cy={0} r={4.5} fill={centerColor} />
        {/* Bullseye impact pulse wave */}
        {sequentialAnimation && !reducedMotion && (
          <motion.circle
            cx={0}
            cy={0}
            r={12}
            fill="none"
            stroke={centerColor}
            strokeWidth={2.4}
            initial={{ r: 8, opacity: 0 }}
            animate={{ r: [8, 56], opacity: [0, 0.9, 0] }}
            transition={{ duration: 0.55, delay: arrowDelay + arrowDuration - 0.04 }}
          />
        )}
        {/* Wireframe Arrow thrown into exact bullseye */}
        <motion.g
          initial={
            reducedMotion
              ? false
              : sequentialAnimation
                ? { x: 240, y: -240, opacity: 0, scale: 0.72 }
                : { x: 16, y: -16, opacity: 0 }
          }
          animate={{ x: 0, y: 0, opacity: 1, scale: 1 }}
          transition={{
            duration: arrowDuration,
            delay: arrowDelay,
            ease: [0.16, 1, 0.3, 1],
          }}
          stroke="#FFFFFF"
          strokeWidth={1.6}
          fill="#080808"
        >
          <line x1="0" y1="0" x2="62" y2="-62" />
          <polygon points="0,0 11,-4 4,-11" fill="#FFFFFF" />
          {/* Fletching */}
          <polygon points="48,-48 48,-68 58,-78 58,-58" />
          <polygon points="48,-48 68,-48 78,-58 58,-58" />
        </motion.g>
      </g>

      {/* Right Interior: Curved 4-Step Arc */}
      <path
        d="M 526 266 Q 568 426 526 586"
        fill="none"
        stroke="#A3A3A3"
        strokeWidth={1.7}
      />

      {/* Arc Node 1: Fixed rules */}
      <motion.g
        initial={
          reducedMotion || !sequentialAnimation
            ? false
            : { opacity: 0, x: -12 }
        }
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.28, delay: publishedDelay }}
      >
        <circle
          cx={532}
          cy={268}
          r={21}
          fill="#181818"
          stroke="#EDA97E"
          strokeWidth={1.7}
        />
        <g transform="translate(520, 256)" stroke="#EDA97E" strokeWidth="1.5" fill="none">
          <circle cx="12" cy="12" r="9" />
          <path d="M 8 8 L 16 8 L 13 13 L 13 17 L 11 17 L 11 13 Z" />
        </g>
        <AnimatedTickBadge
          cx={548}
          cy={252}
          delay={publishedDelay + 0.12}
          tone="amber"
          animateTick={sequentialAnimation}
          reducedMotion={reducedMotion}
        />
        <text
          x={562}
          y={260}
          fill="#EDA97E"
          fontSize="16.5"
          fontWeight="600"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          Fixed rules
        </text>
        {wrapLines('Checks claim against seven fixed rules (R1–R7)', 22, 2).map(
          (line, i) => (
            <text
              key={i}
              x={562}
              y={280 + i * 17}
              fill="#A3A3A3"
              fontSize="14"
              fontFamily="ui-sans-serif, system-ui, sans-serif"
            >
              {line}
            </text>
          ),
        )}
      </motion.g>

      {/* Arc Node 2: Dynamic Triggered Rule(s) — published right when arrow strikes bullseye */}
      <motion.g
        initial={
          reducedMotion || !sequentialAnimation
            ? false
            : { opacity: 0, x: -16, scale: 0.96 }
        }
        animate={{ opacity: 1, x: 0, scale: 1 }}
        transition={{ duration: 0.32, delay: publishedDelay + engineStepDelay }}
        className={primaryFiredQuote ? 'cursor-pointer' : undefined}
        onMouseEnter={() => {
          if (primaryFiredQuote) onHoverQuote(primaryFiredQuote);
        }}
        onMouseLeave={() => {
          if (primaryFiredQuote) onHoverQuote(null);
        }}
      >
        {sequentialAnimation && priorFired && (
          <rect
            x={524}
            y={346}
            width={236}
            height={74}
            rx={12}
            fill="rgba(217, 136, 91, 0.16)"
            stroke="rgba(217, 136, 91, 0.55)"
            strokeWidth={1.2}
          />
        )}
        <circle
          cx={552}
          cy={374}
          r={21}
          fill="#181818"
          stroke={priorFired ? '#D9885B' : '#8CC4A3'}
          strokeWidth={1.9}
        />
        <g
          transform="translate(540, 362)"
          stroke={priorFired ? '#D9885B' : '#8CC4A3'}
          strokeWidth="1.5"
          fill="none"
        >
          <path d="M 12 3 L 21 19 L 3 19 Z" />
          <line x1="12" y1="9" x2="12" y2="14" />
          <circle cx="12" cy="16.5" r="0.6" fill={priorFired ? '#D9885B' : '#8CC4A3'} />
        </g>
        <AnimatedTickBadge
          cx={568}
          cy={358}
          delay={publishedDelay + engineStepDelay + 0.12}
          tone={priorFired ? 'amber' : 'emerald'}
          animateTick={sequentialAnimation}
          reducedMotion={reducedMotion}
        />
        <text
          x={582}
          y={366}
          fill={priorFired ? '#F6D2BA' : '#8CC4A3'}
          fontSize="16.5"
          fontWeight="600"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          {primaryFiredLabel}
        </text>
        {wrapLines(primaryFiredDetail, 20, 2).map((line, i) => (
          <text
            key={i}
            x={582}
            y={386 + i * 17}
            fill="#FFFFFF"
            fontSize="14"
            fontFamily="ui-sans-serif, system-ui, sans-serif"
          >
            {line}
          </text>
        ))}
      </motion.g>

      {/* Arc Node 3: Human review */}
      <motion.g
        initial={
          reducedMotion || !sequentialAnimation
            ? false
            : { opacity: 0, x: -12 }
        }
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.28, delay: publishedDelay + engineStepDelay * 2 }}
      >
        <circle
          cx={552}
          cy={482}
          r={21}
          fill="#181818"
          stroke={priorFired ? '#E09265' : '#8CC4A3'}
          strokeWidth={1.7}
        />
        <g
          transform="translate(540, 470)"
          stroke={priorFired ? '#E09265' : '#8CC4A3'}
          strokeWidth="1.5"
          fill="none"
        >
          <circle cx="7" cy="15" r="3" />
          <circle cx="17" cy="15" r="3" />
          <rect x="7" y="4" width="10" height="7" rx="1.5" />
          <path d="M 3 21 C 3 18.5 11 18.5 11 21 M 13 21 C 13 18.5 21 18.5 21 21" />
        </g>
        <AnimatedTickBadge
          cx={568}
          cy={466}
          delay={publishedDelay + engineStepDelay * 2 + 0.12}
          tone={priorFired ? 'amber' : 'emerald'}
          animateTick={sequentialAnimation}
          reducedMotion={reducedMotion}
        />
        <text
          x={582}
          y={474}
          fill={priorFired ? '#F5B09E' : '#8CC4A3'}
          fontSize="16.5"
          fontWeight="600"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          Human review
        </text>
        {wrapLines(
          `${data.final_route}${
            data.requires_team_lead_signoff ? ' · Lead sign-off' : ', human review'
          }`,
          20,
          2,
        ).map((line, i) => (
          <text
            key={i}
            x={582}
            y={494 + i * 17}
            fill="#A3A3A3"
            fontSize="14"
            fontFamily="ui-sans-serif, system-ui, sans-serif"
          >
            {line}
          </text>
        ))}
      </motion.g>

      {/* Arc Node 4: Human decision */}
      <motion.g
        initial={
          reducedMotion || !sequentialAnimation
            ? false
            : { opacity: 0, x: -12 }
        }
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.28, delay: publishedDelay + engineStepDelay * 3 }}
      >
        <circle
          cx={532}
          cy={588}
          r={21}
          fill="#181818"
          stroke="#EDA97E"
          strokeWidth={1.7}
        />
        <g transform="translate(520, 576)" stroke="#EDA97E" strokeWidth="1.5" fill="none">
          <circle cx="8" cy="7" r="3.2" />
          <path d="M 3 19 L 3 14 Q 3 11 8 11 Q 13 11 13 14 L 13 19" />
          <path d="M 16 7 L 18 9 L 22 5" />
          <path d="M 16 13 L 18 15 L 22 11" />
          <path d="M 17 17 L 21 21 M 21 17 L 17 21" />
        </g>
        <AnimatedTickBadge
          cx={548}
          cy={572}
          delay={publishedDelay + engineStepDelay * 3 + 0.12}
          tone="pink"
          animateTick={sequentialAnimation}
          reducedMotion={reducedMotion}
        />
        <text
          x={562}
          y={580}
          fill="#F6D2BA"
          fontSize="16.5"
          fontWeight="600"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          Human decision
        </text>
        {wrapLines(
          session?.review.decision
            ? `Recorded: ${session.review.decision.type.replace(/_/g, ' ')}`
            : 'A human claims officer, never the AI',
          22,
          2,
        ).map((line, i) => (
          <text
            key={i}
            x={562}
            y={600 + i * 17}
            fill="#A3A3A3"
            fontSize="14"
            fontFamily="ui-sans-serif, system-ui, sans-serif"
          >
            {line}
          </text>
        ))}
      </motion.g>
    </svg>
  );
};

export const Stage8EscalationView: React.FC<Stage8EscalationViewProps> = ({
  data,
  session,
  durationMs,
  onHoverQuote,
}) => {
  const [expandedOpen, setExpandedOpen] = useState(false);

  useEffect(() => {
    if (session) {
      saveTabSessionSnapshot(session);
    }
  }, [session, data]);

  const r1ToR9 = useMemo(() => getR1ToR9Completion(session), [session]);

  const workflowHref = session
    ? `/?view=escalation-workflow&claimId=${encodeURIComponent(session.claimId)}`
    : '/?view=escalation-workflow';

  return (
    <>
      <div className="rounded-xl border border-[#FFFFFF]/14 bg-[#0B0B0B] p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#FFFFFF]/12">
          <span className="text-xs font-sans uppercase tracking-[0.14em] text-[#A3A3A3]">
            Escalation Rules Workflow · Bullseye Centre:{' '}
            <span className={r1ToR9.allDone ? 'text-[#8CC4A3]' : 'text-[#F07167]'}>
              {r1ToR9.allDone
                ? 'Green (R1–R9 Done)'
                : `Red (${r1ToR9.pendingCodes.join(', ')} Pending)`}
            </span>
          </span>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={workflowHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                if (session) saveTabSessionSnapshot(session);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EDA97E]/50 bg-[#EDA97E]/12 px-3 py-1 text-xs font-medium text-[#EDA97E] hover:bg-[#EDA97E] hover:text-[#080808] transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              8-Rule Checklist (New Tab)
            </a>
            <button
              type="button"
              onClick={() => setExpandedOpen(true)}
              className="inline-flex items-center gap-1 rounded-full border border-[#FFFFFF]/18 bg-[#161614] px-3 py-1 text-xs font-medium text-[#FFFFFF] hover:bg-[#FFFFFF] hover:text-[#080808] transition-colors whitespace-nowrap shrink-0"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              Enlarge
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <EscalationWorkflowSvg
            data={data}
            session={session}
            durationMs={durationMs}
            onHoverQuote={onHoverQuote}
          />
        </div>

        <p className="text-xs text-[#A3A3A3] pt-2 border-t border-[#FFFFFF]/12">
          No rule approves or rejects a claim. Rules only decide which human reviews it—why rules, not AI: fixed checks ensure every routing decision can be audited and explained.
        </p>
      </div>

      {expandedOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Escalation Rules Workflow full view"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setExpandedOpen(false);
          }}
        >
          <div className="w-full max-w-6xl max-h-[94vh] overflow-y-auto rounded-2xl md:rounded-[2rem] border border-[#FFFFFF]/18 bg-[#111111] p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-[#FFFFFF]/14 pb-3">
              <div>
                <div className="text-[11px] font-sans uppercase tracking-[0.2em] text-[#A3A3A3]">
                  Deterministic Rules · Non-AI · {durationMs ?? 1} ms
                </div>
                <h3 className="font-serif text-lg font-medium text-[#FFFFFF]">
                  Escalation Rules Workflow · Routed to {data.final_route}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setExpandedOpen(false)}
                aria-label="Close enlarged workflow graph"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#FFFFFF]/18 bg-[#1A1A1A] px-3.5 h-8 text-xs font-medium text-[#FFFFFF] hover:bg-[#FFFFFF] hover:text-[#080808] transition-colors"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                Close
                <X className="w-3.5 h-3.5 ml-0.5" />
              </button>
            </div>
            <div className="rounded-xl border border-[#FFFFFF]/14 bg-[#0B0B0B] p-3 overflow-x-auto">
              <EscalationWorkflowSvg
                data={data}
                session={session}
                durationMs={durationMs}
                onHoverQuote={onHoverQuote}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
};
