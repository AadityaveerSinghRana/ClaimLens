import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  XCircle,
} from 'lucide-react';
import {
  ActiveClaimSession,
  FactReviewState,
  FlagReviewStatus,
  PipelineStageState,
  Stage1IntakeOutput,
  Stage2TriageOutput,
  Stage3FactsOutput,
  Stage4DocumentsOutput,
  Stage5InconsistenciesOutput,
  Stage6NextActionsOutput,
  Stage7QAOutput,
  Stage8EscalationOutput,
  Stage9NotificationOutput,
} from '../../types/claim';
import { StageMindMapGraph } from './StageMindMapGraph';
import { FullFormatPhotoGallery } from './FullFormatPhotoGallery';
import { Stage8EscalationView } from './Stage8EscalationView';
import { Stage9NotificationView } from './Stage9NotificationView';

interface StageCardProps {
  stage: PipelineStageState<unknown>;
  session?: ActiveClaimSession | null;
  onHoverQuote: (quote: string | null) => void;
  humanReviewed?: boolean;
  supabaseReady?: boolean;
  automatedMailReady?: boolean;
  onCancelStage9Countdown?: () => void;
  onSendStage9Now?: () => void;
  onSaveStage9Edits?: (patch: {
    recipient: string;
    cc: string | null;
    subject: string;
    plainBody: string;
  }) => void;
  onOpenRecipientSettings?: () => void;
  onUpdateFactReview?: (factId: string, review: FactReviewState) => void;
  onUpdateFlagReview?: (flagId: string, status: FlagReviewStatus) => void;
}

function StatusIndicator({
  status,
  humanReviewed,
}: {
  status: PipelineStageState['status'];
  humanReviewed?: boolean;
}) {
  if (
    humanReviewed &&
    (status === 'needs_attention' || status === 'ai_unavailable')
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8CC4A3] whitespace-nowrap shrink-0">
        <CheckCircle2 className="w-3.5 h-3.5" />
        Human reviewed
      </span>
    );
  }
  switch (status) {
    case 'queued':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A3A3A3] whitespace-nowrap shrink-0">
          <Clock className="w-3.5 h-3.5" />
          Queued
        </span>
      );
    case 'running':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#EDA97E] whitespace-nowrap shrink-0">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          Underway
        </span>
      );
    case 'done':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8CC4A3] whitespace-nowrap shrink-0">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Done
        </span>
      );
    case 'needs_attention':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F5B09E] whitespace-nowrap shrink-0">
          <AlertTriangle className="w-3.5 h-3.5" />
          Needs attention
        </span>
      );
    case 'ai_unavailable':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F5B09E] whitespace-nowrap shrink-0">
          <XCircle className="w-3.5 h-3.5" />
          AI unavailable
        </span>
      );
  }
}

function QuoteLine({
  quote,
  english,
  onHoverQuote,
}: {
  quote: string | null | undefined;
  english?: string | null;
  onHoverQuote: (q: string | null) => void;
}) {
  if (!quote || quote === 'Not stated') return null;
  return (
    <div
      onMouseEnter={() => onHoverQuote(quote)}
      onMouseLeave={() => onHoverQuote(null)}
      className="mt-2 text-xs text-[#FFFFFF] bg-[#161614] border border-[#FFFFFF]/14 rounded-xl px-3 py-2 cursor-default hover:border-[#FFFFFF]/35 hover:bg-[#1C1C1C] transition-colors"
    >
      <span className="font-semibold text-[#A3A3A3]">Citation:</span> &ldquo;{quote}&rdquo;
      {english && english.trim() !== '' && (
        <span className="block text-[#A3A3A3] mt-1">
          Translation: &ldquo;{english}&rdquo;
        </span>
      )}
    </div>
  );
}

export const StageCard: React.FC<StageCardProps> = ({
  stage,
  session = null,
  onHoverQuote,
  humanReviewed = false,
  supabaseReady = false,
  automatedMailReady = false,
  onCancelStage9Countdown = () => {},
  onSendStage9Now = () => {},
  onSaveStage9Edits = () => {},
  onOpenRecipientSettings = () => {},
  onUpdateFactReview,
  onUpdateFlagReview,
}) => {
  const [viewMode, setViewMode] = useState<'graph' | 'details'>('graph');
  const reducedMotion = Boolean(useReducedMotion());

  const isAttention =
    stage.status === 'needs_attention' || stage.status === 'ai_unavailable';
  const isAttentionPending = isAttention && !humanReviewed;
  const isDeterministicStage = stage.id === 'stage8_escalation';
  const isNotificationStage = stage.id === 'stage9_notification';
  const showGraphView =
    !isDeterministicStage && !isNotificationStage && viewMode === 'graph';

  return (
    <motion.article
      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16 }}
      className={`rounded-2xl p-5 sm:p-6 transition-colors bg-[#111111] ${
        isAttentionPending
          ? 'border border-[#F07167]/60'
          : humanReviewed
            ? 'border border-[#8CC4A3]/55'
            : 'border border-[#FFFFFF]/14'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2 pb-3.5 border-b border-[#FFFFFF]/12">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-sans uppercase tracking-[0.2em] text-[#A3A3A3]">
            <span>
              {isDeterministicStage
                ? 'Deterministic Rules · Non-AI'
                : isNotificationStage
                  ? 'Supabase Automated Mail · AI Summary Draft'
                  : 'AI-Generated · Verify Before Use'}
            </span>
            {stage.durationMs !== null && stage.status !== 'queued' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {stage.durationMs} ms
                </span>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="font-serif text-lg sm:text-xl font-normal text-[#FFFFFF]">
              {stage.title}
            </h3>
            {isAttentionPending && (
              <span className="text-[11px] font-medium text-[#F5B09E]">
                · Human judgement required
              </span>
            )}
            {isAttention && humanReviewed && (
              <span className="text-[11px] font-medium text-[#8CC4A3]">
                · Human analysis complete
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {!isDeterministicStage && !isNotificationStage && (
            <div className="inline-flex rounded-full border border-[#FFFFFF]/16 bg-[#080808] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setViewMode('graph')}
                className={`px-3 py-1 rounded-full font-medium transition-colors ${
                  viewMode === 'graph'
                    ? 'bg-[#FFFFFF] text-[#080808]'
                    : 'text-[#A3A3A3] hover:text-[#FFFFFF]'
                }`}
              >
                Graph
              </button>
              <button
                type="button"
                onClick={() => setViewMode('details')}
                className={`px-3 py-1 rounded-full font-medium transition-colors ${
                  viewMode === 'details'
                    ? 'bg-[#FFFFFF] text-[#080808]'
                    : 'text-[#A3A3A3] hover:text-[#FFFFFF]'
                }`}
              >
                Details
              </button>
            </div>
          )}
          <StatusIndicator status={stage.status} humanReviewed={humanReviewed} />
        </div>
      </div>

      {/* Attention Reasons */}
      {stage.attentionReasons.length > 0 && (
        <div className="mt-3.5 rounded-xl border border-[#F07167]/45 bg-[#F07167]/10 px-3.5 py-2.5 text-xs text-[#FFFFFF] space-y-1">
          {stage.attentionReasons.map((reason, idx) => (
            <div key={idx} className="flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-[#F5B09E] shrink-0 mt-0.5" />
              <span>{reason}</span>
            </div>
          ))}
        </div>
      )}

      {/* AI Unavailable Fallback */}
      {stage.status === 'ai_unavailable' && (
        <div className="mt-3.5 rounded-xl border border-[#F07167]/45 bg-[#F07167]/10 px-3.5 py-2.5 text-xs text-[#FFFFFF]">
          <p className="font-semibold text-[#F5B09E]">
            AI unavailable: manual processing required
          </p>
          {stage.error && (
            <p className="mt-1 text-[#FFFFFF]/80">{stage.error}</p>
          )}
        </div>
      )}

      {/* Stage Body */}
      {isDeterministicStage ? (
        stage.data !== null && (
          <div className="mt-4 text-sm text-[#FFFFFF]">
            <Stage8EscalationView
              data={stage.data as Stage8EscalationOutput}
              session={session}
              durationMs={stage.durationMs}
              onHoverQuote={onHoverQuote}
            />
          </div>
        )
      ) : isNotificationStage ? (
        <div className="mt-4 text-sm text-[#FFFFFF]">
          <Stage9NotificationView
            data={stage.data as Stage9NotificationOutput | null}
            session={session}
            supabaseReady={supabaseReady}
            automatedMailReady={automatedMailReady}
            onCancelCountdown={onCancelStage9Countdown}
            onSendNow={onSendStage9Now}
            onSaveEdits={onSaveStage9Edits}
            onOpenSettings={onOpenRecipientSettings}
          />
        </div>
      ) : showGraphView ? (
        <div className="mt-4 space-y-4">
          {session?.attachedPhotos && session.attachedPhotos.length > 0 && (
            <FullFormatPhotoGallery
              photos={session.attachedPhotos}
              photoReviews={session.review.photoReviews}
              title={
                stage.id === 'stage1_intake'
                  ? 'Round 1 Claim Photo Evidence (Full Format)'
                  : 'Attached Claim Photo Evidence (Full Format)'
              }
            />
          )}
          <StageMindMapGraph
            stage={stage}
            session={session}
            humanReviewed={humanReviewed}
            onHoverQuote={onHoverQuote}
          />
        </div>
      ) : (
        stage.data !== null && (
          <div className="mt-4 text-sm text-[#FFFFFF] space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
            {stage.id === 'stage1_intake' && (
              <Stage1View
                data={stage.data as Stage1IntakeOutput}
                onHoverQuote={onHoverQuote}
              />
            )}
            {stage.id === 'stage2_triage' && (
              <Stage2View
                data={stage.data as Stage2TriageOutput}
                onHoverQuote={onHoverQuote}
              />
            )}
            {stage.id === 'stage3_facts' && (
              <Stage3View
                data={stage.data as Stage3FactsOutput}
                factReviews={session?.review.factReviews}
                untraceableQuotes={
                  session?.stages.stage7_qa.data?.quote_checks
                    .filter((q) => !q.matched && q.stageId === 'stage3_facts')
                    .map((q) => q.quote) ?? []
                }
                onUpdateFactReview={onUpdateFactReview}
                onHoverQuote={onHoverQuote}
              />
            )}
            {stage.id === 'stage4_documents' && (
              <Stage4View
                data={stage.data as Stage4DocumentsOutput}
                onHoverQuote={onHoverQuote}
              />
            )}
            {stage.id === 'stage5_inconsistencies' && (
              <Stage5View
                data={stage.data as Stage5InconsistenciesOutput}
                flagReviews={session?.review.flagReviews}
                onUpdateFlagReview={onUpdateFlagReview}
                onHoverQuote={onHoverQuote}
              />
            )}
            {stage.id === 'stage6_next_actions' && (
              <Stage6View data={stage.data as Stage6NextActionsOutput} />
            )}
            {stage.id === 'stage7_qa' && (
              <Stage7View data={stage.data as Stage7QAOutput} />
            )}
          </div>
        )
      )}
    </motion.article>
  );
};

function Stage1View({
  data,
  onHoverQuote,
}: {
  data: Stage1IntakeOutput;
  onHoverQuote: (q: string | null) => void;
}) {
  const rows: Array<{
    label: string;
    value: string;
    quote: string | null;
    english?: string | null;
  }> = [
    {
      label: 'Claim type',
      value: data.claim_type?.value ?? 'Not stated',
      quote: data.claim_type?.source_quote ?? null,
      english: data.claim_type?.source_quote_english,
    },
    {
      label: 'Incident date',
      value: data.incident_date?.value ?? 'Not stated',
      quote: data.incident_date?.source_quote ?? null,
      english: data.incident_date?.source_quote_english,
    },
    {
      label: 'Location',
      value: data.incident_location?.value ?? 'Not stated',
      quote: data.incident_location?.source_quote ?? null,
      english: data.incident_location?.source_quote_english,
    },
    {
      label: 'People involved',
      value:
        data.people_involved?.values?.length > 0
          ? data.people_involved.values.join(', ')
          : 'Not stated',
      quote: data.people_involved?.source_quote ?? null,
      english: data.people_involved?.source_quote_english,
    },
    {
      label: 'What happened',
      value: data.what_happened?.value ?? 'Not stated',
      quote: data.what_happened?.source_quote ?? null,
      english: data.what_happened?.source_quote_english,
    },
    {
      label: 'Losses',
      value:
        data.losses?.values?.length > 0
          ? data.losses.values.join(', ')
          : 'Not stated',
      quote: data.losses?.source_quote ?? null,
      english: data.losses?.source_quote_english,
    },
    {
      label: 'Amount claimed (INR)',
      value: data.amount_claimed_inr?.value ?? 'Not stated',
      quote: data.amount_claimed_inr?.source_quote ?? null,
      english: data.amount_claimed_inr?.source_quote_english,
    },
    {
      label: 'Documents mentioned',
      value:
        data.documents_mentioned?.values?.length > 0
          ? data.documents_mentioned.values.join(', ')
          : 'Not stated',
      quote: data.documents_mentioned?.source_quote ?? null,
      english: data.documents_mentioned?.source_quote_english,
    },
    {
      label: 'Reported to authorities',
      value: data.reported_to_authorities?.value ?? 'Not stated',
      quote: data.reported_to_authorities?.source_quote ?? null,
      english: data.reported_to_authorities?.source_quote_english,
    },
  ];

  return (
    <div className="space-y-3">
      {data.injection_detected && (
        <div className="rounded-xl border border-[#EDA97E]/60 bg-[#EDA97E]/10 p-3.5 text-xs text-[#FFFFFF]">
          <div className="flex items-center gap-2 font-semibold text-[#F5B09E]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Possible instruction injection — manual verification required</span>
          </div>
          {data.injection_text && (
            <p className="mt-2 font-mono text-[11px] bg-[#080808] border border-[#FFFFFF]/16 rounded-lg p-2 text-[#FFFFFF]">
              &ldquo;{data.injection_text}&rdquo;
            </p>
          )}
        </div>
      )}
      <div className="divide-y divide-[#FFFFFF]/10 border border-[#FFFFFF]/14 rounded-xl bg-[#0B0B0B]">
        {rows.map((r) => (
          <div key={r.label} className="p-3.5">
            <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 text-xs">
              <span className="font-medium text-[#A3A3A3] shrink-0">
                {r.label}
              </span>
              <span className="font-semibold text-[#FFFFFF] sm:text-right">
                {r.value}
              </span>
            </div>
            <QuoteLine
              quote={r.quote}
              english={r.english}
              onHoverQuote={onHoverQuote}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function Stage2View({
  data,
  onHoverQuote,
}: {
  data: Stage2TriageOutput;
  onHoverQuote: (q: string | null) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div
          className={`rounded-xl border p-3.5 ${
            data.sensitivity_level === 'high'
              ? 'border-[#EDA97E]/55 bg-[#EDA97E]/10'
              : 'border-[#FFFFFF]/14 bg-[#0B0B0B]'
          }`}
        >
          <div className="text-[11px] uppercase tracking-[0.18em] text-[#A3A3A3]">
            Sensitivity
          </div>
          <div
            className={`mt-1 text-sm font-semibold capitalize ${
              data.sensitivity_level === 'high' ? 'text-[#EDA97E]' : 'text-[#FFFFFF]'
            }`}
          >
            {data.sensitivity_level}
          </div>
        </div>
        <div className="rounded-xl border border-[#FFFFFF]/14 bg-[#0B0B0B] p-3.5">
          <div className="text-[11px] uppercase tracking-[0.18em] text-[#A3A3A3]">
            Complexity
          </div>
          <div className="mt-1 text-sm font-semibold capitalize text-[#FFFFFF]">
            {data.complexity_level}
          </div>
        </div>
        <div className="rounded-xl border border-[#FFFFFF]/14 bg-[#0B0B0B] p-3.5">
          <div className="text-[11px] uppercase tracking-[0.18em] text-[#A3A3A3]">
            Suggested Tier
          </div>
          <div className="mt-1 text-sm font-semibold text-[#FFFFFF]">
            {data.suggested_handling_tier}
          </div>
        </div>
      </div>

      <p className="text-sm text-[#FFFFFF]/85 leading-relaxed">{data.reason}</p>

      {data.sensitivity_signals?.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-semibold text-[#EDA97E]">
            Sensitivity signals requiring human verification
          </div>
          {data.sensitivity_signals.map((s, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-[#EDA97E]/45 bg-[#0B0B0B] p-3.5 text-xs"
            >
              <div className="font-semibold text-[#FFFFFF]">{s.signal}</div>
              <QuoteLine
                quote={s.source_quote}
                english={s.source_quote_english}
                onHoverQuote={onHoverQuote}
              />
            </div>
          ))}
        </div>
      )}

      {data.complexity_signals?.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-semibold text-[#FFFFFF]">
            Complexity signals
          </div>
          {data.complexity_signals.map((s, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-[#FFFFFF]/14 bg-[#0B0B0B] p-3.5 text-xs"
            >
              <div className="font-semibold text-[#FFFFFF]">{s.signal}</div>
              <QuoteLine
                quote={s.source_quote}
                english={s.source_quote_english}
                onHoverQuote={onHoverQuote}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Stage3View({
  data,
  factReviews = {},
  untraceableQuotes = [],
  onUpdateFactReview,
  onHoverQuote,
}: {
  data: Stage3FactsOutput;
  factReviews?: Record<string, FactReviewState>;
  untraceableQuotes?: string[];
  onUpdateFactReview?: (factId: string, review: FactReviewState) => void;
  onHoverQuote: (q: string | null) => void;
}) {
  return (
    <div className="space-y-3">
      <p className="font-serif text-base text-[#FFFFFF] bg-[#0B0B0B] border border-[#FFFFFF]/14 rounded-xl p-4 leading-relaxed">
        {data.one_line_overview}
      </p>
      <ul className="space-y-2.5">
        {data.facts?.map((f, idx) => {
          const rev = factReviews[f.id]?.status ?? 'unreviewed';
          const editedText = factReviews[f.id]?.editedText;
          const isUntraceable = Boolean(
            f.source_quote && untraceableQuotes.includes(f.source_quote),
          );
          return (
            <li
              key={f.id || idx}
              className={`rounded-xl border p-3.5 text-xs ${
                rev === 'wrong' || isUntraceable
                  ? 'border-[#F07167]/60 bg-[#F07167]/8'
                  : rev === 'edited'
                    ? 'border-[#EDA97E]/55 bg-[#EDA97E]/8'
                    : rev === 'correct'
                      ? 'border-[#8CC4A3]/45 bg-[#0B0B0B]'
                      : 'border-[#FFFFFF]/14 bg-[#0B0B0B]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <span className="text-[#FFFFFF] leading-relaxed">
                  <span className="font-mono text-[#A3A3A3] mr-2 tabular-nums">
                    0{idx + 1}.
                  </span>
                  {f.fact}
                </span>
                <span className="text-[11px] font-mono text-[#A3A3A3] capitalize shrink-0">
                  {f.confidence}
                </span>
              </div>
              {editedText && (
                <div className="mt-2 rounded-lg border border-[#EDA97E]/40 bg-[#141414] px-2.5 py-1.5 text-[11px] text-[#EDA97E]">
                  Officer correction: {editedText}
                </div>
              )}
              <QuoteLine
                quote={f.source_quote}
                english={f.source_quote_english}
                onHoverQuote={onHoverQuote}
              />
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#FFFFFF]/10">
                <span className="text-[11px] font-mono">
                  {isUntraceable ? (
                    <span className="text-[#F07167]">Untraceable quote (+5 cost)</span>
                  ) : rev === 'wrong' ? (
                    <span className="text-[#F07167]">Hallucinated / Wrong (+5 cost)</span>
                  ) : rev === 'edited' ? (
                    <span className="text-[#EDA97E]">Minor edit (+1 cost)</span>
                  ) : rev === 'correct' ? (
                    <span className="text-[#8CC4A3]">Verified ✓ (0 cost)</span>
                  ) : (
                    <span className="text-[#A3A3A3]">Unreviewed</span>
                  )}
                </span>
                {onUpdateFactReview && (
                  <div className="flex items-center gap-1.5">
                    {(['correct', 'edited', 'wrong'] as const).map((statusOption) => (
                      <button
                        key={statusOption}
                        type="button"
                        onClick={() =>
                          onUpdateFactReview(f.id, {
                            status: statusOption,
                            editedText:
                              statusOption === 'edited'
                                ? editedText ?? `Officer verified wording for ${f.id}`
                                : undefined,
                          })
                        }
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-mono transition-colors ${
                          rev === statusOption
                            ? statusOption === 'wrong'
                              ? 'bg-[#F07167] text-[#080808] font-semibold'
                              : statusOption === 'edited'
                                ? 'bg-[#EDA97E] text-[#080808] font-semibold'
                                : 'bg-[#8CC4A3] text-[#080808] font-semibold'
                            : 'border border-[#FFFFFF]/16 bg-[#161614] text-[#A3A3A3] hover:text-[#FFFFFF]'
                        }`}
                      >
                        {statusOption === 'correct'
                          ? '✓'
                          : statusOption === 'edited'
                            ? 'Edit +1'
                            : '✗ +5'}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {data.unknowns?.length > 0 && (
        <div className="rounded-xl border border-[#FFFFFF]/14 bg-[#0B0B0B] p-4 text-xs">
          <div className="font-semibold text-[#FFFFFF] mb-2">
            Open questions to verify
          </div>
          <ul className="list-disc pl-4 space-y-1 text-[#A3A3A3]">
            {data.unknowns.map((u, i) => (
              <li key={i}>{u}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Stage4View({
  data,
  onHoverQuote,
}: {
  data: Stage4DocumentsOutput;
  onHoverQuote: (q: string | null) => void;
}) {
  return (
    <div className="divide-y divide-[#FFFFFF]/10 border border-[#FFFFFF]/14 rounded-xl bg-[#0B0B0B]">
      {data.documents?.map((doc, idx) => (
        <div key={idx} className="p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[#FFFFFF]">{doc.name}</span>
            <div className="flex items-center gap-2 text-[11px]">
              <span className="text-[#A3A3A3] capitalize">{doc.priority}</span>
              <span aria-hidden="true" className="text-[#A3A3A3]/50">
                ·
              </span>
              <span
                className={
                  doc.status === 'Mentioned by claimant'
                    ? 'text-[#8CC4A3] font-semibold'
                    : 'text-[#EDA97E] font-semibold'
                }
              >
                {doc.status}
              </span>
            </div>
          </div>
          <p className="mt-1 text-[#A3A3A3]">{doc.why_needed}</p>
          {doc.status === 'Mentioned by claimant' && (
            <QuoteLine
              quote={doc.source_quote}
              english={doc.source_quote_english}
              onHoverQuote={onHoverQuote}
            />
          )}
        </div>
      ))}
    </div>
  );
}

function Stage5View({
  data,
  flagReviews = {},
  onUpdateFlagReview,
  onHoverQuote,
}: {
  data: Stage5InconsistenciesOutput;
  flagReviews?: Record<string, FlagReviewStatus>;
  onUpdateFlagReview?: (flagId: string, status: FlagReviewStatus) => void;
  onHoverQuote: (q: string | null) => void;
}) {
  if (!data.flags || data.flags.length === 0) {
    return (
      <p className="text-sm text-[#FFFFFF] bg-[#0B0B0B] border border-[#FFFFFF]/14 rounded-xl p-4">
        No internal inconsistencies or timeline conflicts detected in the claimant statement.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      {data.flags.map((flag, idx) => {
        const flagStatus = flagReviews[flag.id] ?? 'unreviewed';
        return (
          <div
            key={flag.id || idx}
            className={`rounded-xl border bg-[#0B0B0B] p-4 space-y-2.5 text-xs ${
              flagStatus === 'not_an_issue'
                ? 'border-[#F07167]/55 bg-[#F07167]/8'
                : flagStatus === 'valid'
                  ? 'border-[#8CC4A3]/50'
                  : 'border-[#EDA97E]/50'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-serif text-sm font-semibold text-[#FFFFFF]">
                Clarification point: {flag.type}
              </span>
              <span className="text-[11px] font-mono uppercase font-semibold text-[#EDA97E]">
                {flag.severity} · {flagStatus === 'not_an_issue' ? 'False flag (+2 cost)' : flagStatus === 'valid' ? 'Valid ✓' : 'Human review'}
              </span>
            </div>
            <p className="text-[#FFFFFF]/85 leading-relaxed">{flag.explanation}</p>
            {flag.quotes?.map((q, qi) => (
              <QuoteLine
                key={qi}
                quote={q}
                english={flag.quotes_english?.[qi]}
                onHoverQuote={onHoverQuote}
              />
            ))}
            {flag.possible_innocent_explanations?.length > 0 && (
              <div className="pt-1">
                <span className="font-semibold text-[#FFFFFF]">
                  Possible benign explanations:
                </span>
                <ul className="list-disc pl-4 mt-1 text-[#A3A3A3] space-y-0.5">
                  {flag.possible_innocent_explanations.map((exp, ei) => (
                    <li key={ei}>{exp}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="rounded-lg bg-[#161614] border border-[#FFFFFF]/14 p-3 text-[#FFFFFF]">
              <span className="font-semibold text-[#FFFFFF]">
                Suggested polite question:{' '}
              </span>
              {flag.clarification_question}
            </div>
            {onUpdateFlagReview && (
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#FFFFFF]/10">
                <span className="font-mono text-[11px] text-[#A3A3A3]">
                  Officer flag audit:
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdateFlagReview(flag.id, 'valid')}
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-mono transition-colors ${
                      flagStatus === 'valid'
                        ? 'bg-[#8CC4A3] text-[#080808] font-semibold'
                        : 'border border-[#FFFFFF]/16 bg-[#161614] text-[#A3A3A3] hover:text-[#FFFFFF]'
                    }`}
                  >
                    Valid flag (0)
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateFlagReview(flag.id, 'not_an_issue')}
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-mono transition-colors ${
                      flagStatus === 'not_an_issue'
                        ? 'bg-[#F07167] text-[#080808] font-semibold'
                        : 'border border-[#FFFFFF]/16 bg-[#161614] text-[#A3A3A3] hover:text-[#FFFFFF]'
                    }`}
                  >
                    False flag (+2)
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Stage6View({ data }: { data: Stage6NextActionsOutput }) {
  return (
    <ol className="space-y-2.5">
      {data.actions?.map((act, idx) => (
        <li
          key={idx}
          className="rounded-xl border border-[#FFFFFF]/14 bg-[#0B0B0B] p-3.5 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[#FFFFFF]">
              <span className="font-mono text-[#A3A3A3] mr-2 tabular-nums">
                0{idx + 1}.
              </span>
              {act.action}
            </span>
            <span className="text-[11px] text-[#A3A3A3] capitalize">
              {act.owner} · {act.urgency}
            </span>
          </div>
          <p className="mt-1.5 text-[#A3A3A3] leading-relaxed">{act.reason}</p>
        </li>
      ))}
    </ol>
  );
}

function Stage7View({ data }: { data: Stage7QAOutput }) {
  return (
    <div className="space-y-3 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-[#FFFFFF]/14 bg-[#0B0B0B] p-3">
          <div className="text-[11px] text-[#A3A3A3]">Traceability</div>
          <div
            className={`mt-1 text-base font-semibold font-mono tabular-nums ${
              data.traceability_pct < 90 ? 'text-[#EDA97E]' : 'text-[#FFFFFF]'
            }`}
          >
            {data.traceability_pct}%
          </div>
          <div className="text-[10px] text-[#A3A3A3] tabular-nums">
            {data.matched_quotes}/{data.total_quotes} quotes
          </div>
        </div>
        <div className="rounded-xl border border-[#FFFFFF]/14 bg-[#0B0B0B] p-3">
          <div className="text-[11px] text-[#A3A3A3]">Forbidden Terms</div>
          <div
            className={`mt-1 text-base font-semibold font-mono tabular-nums ${
              data.forbidden_terms_found.length > 0
                ? 'text-[#F07167]'
                : 'text-[#FFFFFF]'
            }`}
          >
            {data.forbidden_terms_found.length}
          </div>
          <div className="text-[10px] text-[#A3A3A3]">Deterministic scan</div>
        </div>
        <div className="rounded-xl border border-[#FFFFFF]/14 bg-[#0B0B0B] p-3">
          <div className="text-[11px] text-[#A3A3A3]">Faithfulness</div>
          <div
            className={`mt-1 text-base font-semibold font-mono tabular-nums ${
              (data.auditor?.faithfulness_score ?? 0) < 70
                ? 'text-[#EDA97E]'
                : 'text-[#FFFFFF]'
            }`}
          >
            {data.auditor ? `${data.auditor.faithfulness_score}/100` : 'N/A'}
          </div>
          <div className="text-[10px] text-[#A3A3A3]">Auditor AI</div>
        </div>
        <div className="rounded-xl border border-[#FFFFFF]/14 bg-[#0B0B0B] p-3">
          <div className="text-[11px] text-[#A3A3A3]">AI Confidence</div>
          <div className="mt-1 text-base font-semibold text-[#FFFFFF]">
            {data.overall_ai_confidence}
          </div>
        </div>
      </div>

      {data.auditor_unavailable && (
        <p className="text-[#FFFFFF] bg-[#EDA97E]/10 border border-[#EDA97E]/45 rounded-xl p-3">
          AI Auditor unavailable; deterministic quote traceability and forbidden-word checks completed.
        </p>
      )}

      {data.forbidden_terms_found.length > 0 && (
        <div className="rounded-xl border border-[#F07167]/50 bg-[#F07167]/10 p-3 space-y-1">
          <div className="font-semibold text-[#F5B09E]">
            Forbidden language hits
          </div>
          {data.forbidden_terms_found.map((hit, idx) => (
            <div key={idx} className="text-[#FFFFFF]">
              [{hit.stageId}] Matched &ldquo;{hit.term}&rdquo;
            </div>
          ))}
        </div>
      )}

      {data.quote_checks.some((q) => !q.matched) && (
        <div className="rounded-xl border border-[#EDA97E]/50 bg-[#EDA97E]/10 p-3 space-y-1">
          <div className="font-semibold text-[#EDA97E]">
            Untraceable quotes
          </div>
          {data.quote_checks
            .filter((q) => !q.matched)
            .map((q, idx) => (
              <div key={idx} className="text-[#FFFFFF]">
                [{q.stageId} · {q.field}] &ldquo;{q.quote}&rdquo;
              </div>
            ))}
        </div>
      )}

      {data.auditor && data.auditor.issues.length > 0 && (
        <div className="space-y-1.5">
          <div className="font-semibold text-[#FFFFFF]">Auditor findings</div>
          {data.auditor.issues.map((iss, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-[#EDA97E]/45 bg-[#0B0B0B] p-3 text-[#FFFFFF]"
            >
              <span className="font-semibold text-[#EDA97E]">{iss.stage_id}</span> ·{' '}
              <span className="capitalize">
                {iss.category.replace('_', ' ')}
              </span>{' '}
              ({iss.severity}): {iss.description}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
