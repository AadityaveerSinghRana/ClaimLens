import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ClipboardCopy,
  Mail,
  Send,
  X,
} from 'lucide-react';
import {
  ActiveClaimSession,
  ClaimQueueStatus,
  DecisionType,
  OfficerRole,
  PhotoReviewStatus,
  Stage1IntakeOutput,
  Stage2TriageOutput,
  Stage3FactsOutput,
  Stage4DocumentsOutput,
  Stage5InconsistenciesOutput,
  Stage6NextActionsOutput,
  Stage7QAOutput,
  Stage8EscalationOutput,
  Stage9NotificationOutput,
  StageId,
} from '../../types/claim';
import { computeQualityRecord } from '../../utils/storage';

interface HumanReviewSectionProps {
  session: ActiveClaimSession | null;
  selectedStageId: StageId;
  role: OfficerRole;
  onRoleChange: (role: OfficerRole) => void;
  onUpdateSession: (
    updater: (prev: ActiveClaimSession) => ActiveClaimSession,
  ) => void;
  onAudit: (actor: string, action: string, details: string) => void;
  onRecordCompletedClaim: (
    completedSession: ActiveClaimSession,
    decisionType: DecisionType,
  ) => void;
  onSyncQueueStatus?: (
    supabaseClaimId: string,
    status: ClaimQueueStatus,
  ) => void;
  onCompleteHumanStage?: (stageId: StageId) => void;
}

function buildAiSuggestion(
  session: ActiveClaimSession | null,
  stageId: StageId,
): { title: string; suggestion: string; advisoryTag: string } {
  if (!session) {
    return {
      title: 'Waiting for AI pipeline run',
      suggestion:
        'Run AI Analysis on a claim statement to receive stage-specific AI suggestions here.',
      advisoryTag: 'Standby',
    };
  }

  const stage = session.stages[stageId];
  if (stage.status === 'running') {
    return {
      title: 'AI stage currently executing',
      suggestion:
        'This stage is still running. Once completed, the AI suggestion will appear automatically.',
      advisoryTag: 'Running',
    };
  }
  if (stage.status === 'queued') {
    return {
      title: 'Stage queued',
      suggestion:
        'This stage is queued behind earlier pipeline steps. You can still enter manual observations below.',
      advisoryTag: 'Queued',
    };
  }
  if (stage.status === 'ai_unavailable' || !stage.data) {
    return {
      title: 'Manual review required (AI unavailable)',
      suggestion:
        stage.error ||
        'AI output could not be generated for this stage. Review the claimant statement directly and enter your answer below.',
      advisoryTag: 'Manual fallback',
    };
  }

  switch (stageId) {
    case 'stage1_intake': {
      const d = stage.data as Stage1IntakeOutput;
      const photoCount = session.attachedPhotos?.length ?? 0;
      return {
        title: photoCount > 0 ? 'Round 1 Intake & Photo Check' : 'AI Intake Suggestion',
        suggestion: `Extracted claim type "${d.claim_type?.value ?? 'Unknown'}" on ${
          d.incident_date?.value ?? 'unspecified date'
        } for ${d.amount_claimed_inr?.value ?? 'unspecified amount'}.${
          photoCount > 0
            ? ` ${photoCount} full-format claim photo(s) placed in the graph panel—verify image clarity & damage match before advancing to Stage 2.`
            : ''
        }${
          d.injection_detected
            ? ' Warning: possible instruction injection detected—verify the original statement word for word.'
            : ' Confirm extracted fields and quotes match the claimant statement.'
        }`,
        advisoryTag:
          d.injection_detected || photoCount > 0 ? 'Human attention' : 'Advisory',
      };
    }
    case 'stage2_triage': {
      const d = stage.data as Stage2TriageOutput;
      return {
        title: 'AI Triage Suggestion',
        suggestion: `Suggests "${d.suggested_handling_tier}" (${d.sensitivity_level} sensitivity, ${d.complexity_level} complexity). Rationale: ${d.reason}`,
        advisoryTag:
          d.sensitivity_level === 'high' ? 'Human judgement mandatory' : 'Advisory',
      };
    }
    case 'stage3_facts': {
      const d = stage.data as Stage3FactsOutput;
      return {
        title: 'AI Fact Summary Suggestion',
        suggestion: `${d.one_line_overview} (${d.facts?.length ?? 0} sourced facts extracted; ${
          d.unknowns?.length ?? 0
        } open question(s) to clarify with the claimant).`,
        advisoryTag: 'Verify quotes',
      };
    }
    case 'stage4_documents': {
      const d = stage.data as Stage4DocumentsOutput;
      const missing =
        d.documents?.filter((doc) => doc.status === 'Not mentioned') ?? [];
      return {
        title: 'AI Document Checklist Suggestion',
        suggestion:
          missing.length > 0
            ? `Recommend requesting ${missing.length} missing document(s): ${missing
                .slice(0, 4)
                .map((m) => m.name)
                .join(', ')}.`
            : 'All listed standard documents were mentioned by the claimant.',
        advisoryTag: `${missing.length} missing`,
      };
    }
    case 'stage5_inconsistencies': {
      const d = stage.data as Stage5InconsistenciesOutput;
      const flags = d.flags ?? [];
      return {
        title: 'AI Clarification Suggestion',
        suggestion:
          flags.length > 0
            ? `Flagged ${flags.length} point(s) for polite clarification (e.g., "${flags[0].type}": ${flags[0].clarification_question}). Judge whether each is valid or not an issue.`
            : 'No timeline or detail conflicts detected. Confirm normal handling.',
        advisoryTag: flags.length > 0 ? 'Human judgement required' : 'Clear',
      };
    }
    case 'stage6_next_actions': {
      const d = stage.data as Stage6NextActionsOutput;
      const top = d.actions?.slice(0, 2).map((a) => a.action) ?? [];
      return {
        title: 'AI Next-Action Suggestion',
        suggestion:
          top.length > 0
            ? `Recommended procedural steps: ${top.join('; ')}. Choose or adapt the actions you approve.`
            : 'No specific procedural actions proposed; enter your own next step below.',
        advisoryTag: `${d.actions?.length ?? 0} actions`,
      };
    }
    case 'stage7_qa': {
      const d = stage.data as Stage7QAOutput;
      return {
        title: 'AI QA & Guardrail Suggestion',
        suggestion: `Quote traceability is ${d.traceability_pct}% (${d.matched_quotes}/${d.total_quotes} matched) with ${d.forbidden_terms_found.length} forbidden verdict term(s) and ${d.overall_ai_confidence} overall confidence.`,
        advisoryTag: d.traceability_pct < 90 ? 'Human review needed' : 'QA check',
      };
    }
    case 'stage8_escalation': {
      const d = stage.data as Stage8EscalationOutput;
      const fired = d.rules.filter((r) => r.fired).map((r) => r.ruleId);
      return {
        title: 'Deterministic Routing Suggestion',
        suggestion: `Recommended route: "${d.final_route}" (Rules triggered: ${
          fired.length > 0 ? fired.join(', ') : 'None'
        }). ${
          d.requires_team_lead_signoff
            ? 'Team Lead sign-off is required before finalising.'
            : 'Officer owns the final claim decision.'
        }`,
        advisoryTag: d.requires_team_lead_signoff ? 'Sign-off required' : 'Route ready',
      };
    }
    case 'stage9_notification': {
      const d = stage.data as Stage9NotificationOutput;
      return {
        title: 'Reviewer Automated Mail (Supabase)',
        suggestion:
          d.status === 'sent'
            ? `Routing email sent via Supabase to ${d.recipient}${
                d.cc ? ` (CC: ${d.cc})` : ''
              }. The reviewer inspects facts inside ClaimLens before deciding.`
            : `Email notification status: ${d.status.replace(/_/g, ' ')}. No coverage verdict is recommended and nothing is sent to the customer.`,
        advisoryTag: d.status === 'sent' ? 'Email sent' : 'Email not sent',
      };
    }
  }
}

const DECISION_OPTIONS: Array<{ id: DecisionType; label: string }> = [
  { id: 'request_more_info', label: 'Request More Info' },
  { id: 'escalate', label: 'Escalate' },
  { id: 'approve', label: 'Approve' },
  { id: 'reject', label: 'Reject' },
];

export const HumanReviewSection: React.FC<HumanReviewSectionProps> = ({
  session,
  selectedStageId,
  role,
  onRoleChange: _onRoleChange,
  onUpdateSession,
  onAudit,
  onRecordCompletedClaim,
  onSyncQueueStatus,
  onCompleteHumanStage,
}) => {
  const [notificationOpen, setNotificationOpen] = useState(true);
  const [answerDraft, setAnswerDraft] = useState('');
  const [decisionType, setDecisionType] =
    useState<DecisionType>('request_more_info');
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const reducedMotion = Boolean(useReducedMotion());

  const savedStageEntry = session?.review.stageAnswers?.[selectedStageId];
  const isWaitingGate = session?.waitingForHumanStageId === selectedStageId;
  const activeStageStatus = session?.stages[selectedStageId]?.status;
  const attachedPhotos = session?.attachedPhotos ?? [];
  const photoReviews = session?.review.photoReviews ?? {};
  const isRound1PhotoGate =
    selectedStageId === 'stage1_intake' && attachedPhotos.length > 0;
  const allRound1PhotosReviewed =
    isRound1PhotoGate &&
    attachedPhotos.every(
      (p) => (photoReviews[p.id] ?? 'unreviewed') !== 'unreviewed',
    );

  useEffect(() => {
    setNotificationOpen(true);
    setSavedBanner(null);
    setAnswerDraft(savedStageEntry?.answer ?? '');
  }, [selectedStageId, session?.claimId, savedStageEntry?.answer]);

  useEffect(() => {
    if (
      activeStageStatus === 'done' ||
      activeStageStatus === 'needs_attention' ||
      activeStageStatus === 'ai_unavailable'
    ) {
      setNotificationOpen(true);
    }
  }, [activeStageStatus, selectedStageId]);

  const aiSuggestion = buildAiSuggestion(session, selectedStageId);

  const handleUseSuggestion = () => {
    setAnswerDraft((prev) =>
      prev.trim()
        ? `${prev.trim()}\n\n${aiSuggestion.suggestion}`
        : aiSuggestion.suggestion,
    );
  };

  const handleSetPhotoReview = (
    photoId: string,
    photoName: string,
    status: PhotoReviewStatus,
  ) => {
    if (!session) return;
    onUpdateSession((prev) => ({
      ...prev,
      review: {
        ...prev.review,
        photoReviews: {
          ...(prev.review.photoReviews ?? {}),
          [photoId]: status,
        },
      },
    }));
    onAudit(
      role,
      `Round 1 photo check: ${status}`,
      `${photoName} marked as ${status}`,
    );
  };

  const handleSubmitFinalDecision = () => {
    if (!session) return;
    const autoPhotoSummary =
      isRound1PhotoGate && !answerDraft.trim() && allRound1PhotosReviewed
        ? `Round 1 photo verification: ${attachedPhotos
            .map(
              (p) =>
                `${p.name} (${photoReviews[p.id] ?? 'verified'})`,
            )
            .join(', ')}.`
        : '';
    const trimmed = answerDraft.trim() || autoPhotoSummary;
    if (!trimmed) return;
    const nowIso = new Date().toISOString();

    const updatedReview = {
      ...session.review,
      stageAnswers: {
        ...(session.review.stageAnswers ?? {}),
        [selectedStageId]: {
          answer: trimmed,
          actor: role,
          savedAt: nowIso,
        },
      },
      decision: {
        type: decisionType,
        reason: trimmed,
        actor: role,
        decidedAt: nowIso,
      },
    };

    const updatedSession: ActiveClaimSession = {
      ...session,
      waitingForHumanStageId:
        session.waitingForHumanStageId === selectedStageId
          ? null
          : session.waitingForHumanStageId,
      review: updatedReview,
    };

    onUpdateSession((prev) => ({
      ...prev,
      waitingForHumanStageId:
        prev.waitingForHumanStageId === selectedStageId
          ? null
          : prev.waitingForHumanStageId,
      review: {
        ...prev.review,
        routingConfirmed:
          selectedStageId === 'stage2_triage' ? true : prev.review.routingConfirmed,
        teamLeadSignedOff:
          selectedStageId === 'stage8_escalation' && role === 'Team Lead'
            ? true
            : prev.review.teamLeadSignedOff,
        stageAnswers: {
          ...(prev.review.stageAnswers ?? {}),
          [selectedStageId]: {
            answer: trimmed,
            actor: role,
            savedAt: nowIso,
          },
        },
        decision: {
          type: decisionType,
          reason: trimmed,
          actor: role,
          decidedAt: nowIso,
        },
      },
    }));
    onAudit(
      role,
      isWaitingGate && selectedStageId === 'stage1_intake'
        ? 'Completed Round 1 human photo & intake check'
        : `Recorded final human decision: ${decisionType}`,
      trimmed.slice(0, 160),
    );
    if (!isWaitingGate || selectedStageId === 'stage8_escalation') {
      onRecordCompletedClaim(updatedSession, decisionType);
    }
    if (session.supabaseClaimId && onSyncQueueStatus) {
      onSyncQueueStatus(session.supabaseClaimId, 'decided');
    }
    setSavedBanner(
      isWaitingGate && selectedStageId === 'stage1_intake'
        ? 'Round 1 photo check saved — advancing to Stage 2.'
        : `Final decision (${decisionType.replace(/_/g, ' ')}) recorded.`,
    );
    onCompleteHumanStage?.(selectedStageId);
  };

  return (
    <>
      <section
        id="human-review-box"
        className={`scroll-mt-20 rounded-2xl border bg-[#111111] p-5 sm:p-6 space-y-4 transition-colors ${
          isWaitingGate ? 'border-[#F07167]/65' : 'border-[#FFFFFF]/14'
        }`}
      >
        {session && isRound1PhotoGate && (
          <div className="rounded-xl border border-[#EDA97E]/45 bg-[#0B0B0B] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#FFFFFF]">
                Round 1 Human Photo Check ({attachedPhotos.length})
              </div>
              <span className="text-[11px] font-mono tabular-nums font-medium text-[#EDA97E]">
                {
                  attachedPhotos.filter(
                    (p) => (photoReviews[p.id] ?? 'unreviewed') !== 'unreviewed',
                  ).length
                }
                /{attachedPhotos.length} checked
              </span>
            </div>
            <p className="text-[11px] text-[#A3A3A3] leading-relaxed">
              Inspect the full-format images placed inside the Round 1 graph view on the left, then mark each photo below before continuing.
            </p>
            <div className="space-y-2">
              {attachedPhotos.map((photo, idx) => {
                const currentStatus = photoReviews[photo.id] ?? 'unreviewed';
                return (
                  <div
                    key={photo.id}
                    className="rounded-lg border border-[#FFFFFF]/14 bg-[#161614] p-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#FFFFFF] truncate">
                        0{idx + 1}. {photo.name}
                      </span>
                      <span className="font-mono text-[10px] text-[#A3A3A3] shrink-0">
                        {photo.extension.toUpperCase() || 'IMG'}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'verified', label: 'Verified' },
                          { id: 'unclear', label: 'Unclear' },
                          { id: 'flagged', label: 'Flagged' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            handleSetPhotoReview(photo.id, photo.name, opt.id)
                          }
                          className={`rounded-full border px-2 h-7 text-[11px] font-medium transition-colors ${
                            currentStatus === opt.id
                              ? opt.id === 'verified'
                                ? 'border-[#8CC4A3]/60 bg-[#8CC4A3]/15 text-[#8CC4A3]'
                                : opt.id === 'unclear'
                                  ? 'border-[#EDA97E]/60 bg-[#EDA97E]/15 text-[#EDA97E]'
                                  : 'border-[#F07167]/60 bg-[#F07167]/15 text-[#F5B09E]'
                              : 'border-[#FFFFFF]/16 bg-[#080808] text-[#A3A3A3] hover:bg-[#1E1E1E] hover:text-[#FFFFFF]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Officer Answer & Rationale */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="human-review-answer-input"
              className="text-xs font-semibold text-[#FFFFFF]"
            >
              Officer Answer &amp; Rationale
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {session && (() => {
                const emailSent =
                  session.stages.stage9_notification?.data?.status === 'sent';
                const recipient =
                  session.stages.stage9_notification?.data?.recipient;
                return (
                  <span
                    title={
                      emailSent && recipient
                        ? `Notification sent via Supabase to ${recipient}`
                        : 'Reviewer automated mail not sent yet'
                    }
                    className={`inline-flex items-center gap-1 text-[11px] font-medium whitespace-nowrap ${
                      emailSent ? 'text-[#8CC4A3]' : 'text-[#A3A3A3]'
                    }`}
                  >
                    {emailSent ? (
                      <>
                        <CheckCircle2 className="w-3 h-3 text-[#8CC4A3]" />
                        Email sent
                      </>
                    ) : (
                      <>
                        <Mail className="w-3 h-3 text-[#A3A3A3]" />
                        Email not sent
                      </>
                    )}
                  </span>
                );
              })()}
              {savedStageEntry && (
                <span className="text-[11px] font-mono tabular-nums text-[#A3A3A3]">
                  Saved {new Date(savedStageEntry.savedAt).toLocaleTimeString()}
                </span>
              )}
              {session && !notificationOpen && (
                <button
                  type="button"
                  onClick={() => setNotificationOpen(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#EDA97E] hover:text-[#FFFFFF] transition-colors"
                >
                  <BellRing className="size-3" />
                  Show AI suggestion
                </button>
              )}
            </div>
          </div>

          <textarea
            id="human-review-answer-input"
            rows={4}
            value={answerDraft}
            onChange={(e) => {
              setAnswerDraft(e.target.value);
              setSavedBanner(null);
            }}
            disabled={!session}
            placeholder={
              session
                ? isRound1PhotoGate
                  ? 'Add notes on attached photos or intake details (or check all photos above)...'
                  : 'Type your verification notes, judgement, or clarification request for this stage...'
                : 'Run AI analysis first to record your officer review.'
            }
            className="w-full rounded-xl border border-[#FFFFFF]/16 bg-[#0B0B0B] p-3.5 text-xs sm:text-sm text-[#FFFFFF] placeholder:text-[#A3A3A3]/65 leading-relaxed focus:border-[#FFFFFF]/55 focus:outline-none disabled:opacity-55"
          />
        </div>

        {/* Final Claim Decision Controls */}
        {session && (
          <div className="border-t border-[#FFFFFF]/12 pt-3.5 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#FFFFFF]">
                Record Final Claim Decision
              </span>
              {session.review.decision && (
                <span className="font-mono text-[11px] font-semibold text-[#EDA97E]">
                  Decided: {session.review.decision.type.replace(/_/g, ' ')}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-1.5">
              {DECISION_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDecisionType(opt.id)}
                  className={`rounded-full border px-3 h-8 text-xs font-medium transition-colors duration-150 ${
                    decisionType === opt.id
                      ? 'border-[#FFFFFF] bg-[#FFFFFF] text-[#080808] font-semibold'
                      : 'border-[#FFFFFF]/16 bg-[#0B0B0B] text-[#FFFFFF]/85 hover:bg-[#1A1A1A]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={!answerDraft.trim() && !allRound1PhotosReviewed}
              onClick={handleSubmitFinalDecision}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#FFFFFF] text-[#080808] h-10 px-4 text-xs sm:text-sm font-semibold hover:bg-[#EAEAEA] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <Send className="size-3.5" />
              {isWaitingGate
                ? selectedStageId === 'stage8_escalation'
                  ? 'Confirm Stage 8 & Start 15s Automated Mail'
                  : selectedStageId === 'stage1_intake'
                    ? 'Confirm Round 1 Check & Continue Pipeline'
                    : 'Submit Final Decision & Continue Pipeline'
                : 'Submit Final Decision'}
            </button>

            {session.stages.stage8_escalation.data?.requires_team_lead_signoff &&
              role !== 'Team Lead' && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-[#F5B09E]">
                  <AlertTriangle className="size-3.5 shrink-0" />
                  Sign-off escalation alert: route requires lead authorization.
                </p>
              )}

            {(() => {
              const liveCost = computeQualityRecord(session, decisionType);
              const showCostAudit =
                session.demoVariant === 'weighted_error' ||
                liveCost.weightedErrorCost > 0 ||
                selectedStageId === 'stage3_facts' ||
                selectedStageId === 'stage5_inconsistencies' ||
                selectedStageId === 'stage7_qa' ||
                selectedStageId === 'stage8_escalation';
              if (!showCostAudit) return null;
              const hallucinated = liveCost.wrongFacts + liveCost.untraceableQuotes;
              return (
                <div className="rounded-xl border border-[#FFFFFF]/14 bg-[#0B0B0B] p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-sans uppercase tracking-[0.18em] text-[#A3A3A3]">
                      Live Weighted Error Cost
                    </span>
                    <span
                      className={`font-mono text-base font-semibold tabular-nums ${
                        liveCost.weightedErrorCost > 0
                          ? 'text-[#F07167]'
                          : 'text-[#8CC4A3]'
                      }`}
                    >
                      {liveCost.weightedErrorCost} pts
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono tabular-nums text-[#A3A3A3]">
                    <div>
                      Hallucinated (×5):{' '}
                      <span className="text-[#FFFFFF]">
                        {hallucinated} ({hallucinated * 5})
                      </span>
                    </div>
                    <div>
                      Missed sensitivity (×5):{' '}
                      <span className="text-[#FFFFFF]">
                        {liveCost.missedSensitivityCount} ({liveCost.missedSensitivityCount * 5})
                      </span>
                    </div>
                    <div>
                      Missed conflict (×3):{' '}
                      <span className="text-[#FFFFFF]">
                        {liveCost.missedInconsistenciesCount} ({liveCost.missedInconsistenciesCount * 3})
                      </span>
                    </div>
                    <div>
                      False flag (×2):{' '}
                      <span className="text-[#FFFFFF]">
                        {liveCost.falseFlags} ({liveCost.falseFlags * 2})
                      </span>
                    </div>
                    <div>
                      Minor edit (×1):{' '}
                      <span className="text-[#FFFFFF]">
                        {liveCost.editedFacts} ({liveCost.editedFacts})
                      </span>
                    </div>
                  </div>
                  {session.review.missedIssues.length > 0 && (
                    <div className="space-y-1 pt-1.5 border-t border-[#FFFFFF]/10">
                      {session.review.missedIssues.map((mi) => (
                        <div
                          key={mi.id}
                          className="text-[11px] text-[#EDA97E] leading-snug"
                        >
                          {mi.kind === 'sensitivity_signal' ? '+5 Missed sensitivity: ' : '+3 Missed conflict: '}
                          <span className="text-[#FFFFFF]/85">{mi.description}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        )}

        {savedBanner && (
          <div className="rounded-xl border border-[#8CC4A3]/45 bg-[#8CC4A3]/10 px-3 py-2 text-xs font-medium text-[#8CC4A3]">
            {savedBanner}
          </div>
        )}
      </section>

      {/* AI Suggestion Notification Toast */}
      <AnimatePresence mode="wait">
        {session && notificationOpen && (
          <motion.div
            key={`notif-${selectedStageId}-${activeStageStatus}`}
            initial={reducedMotion ? false : { opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-5 z-40 w-[calc(100vw-2.5rem)] max-w-md rounded-2xl border border-[#FFFFFF]/20 bg-[#111111]/95 backdrop-blur-md p-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-[#EDA97E]/45 bg-[#EDA97E]/12 text-[#EDA97E]">
                  <BellRing className="size-3.5" />
                </span>
                <div className="min-w-0">
                  <div className="font-serif text-sm font-semibold text-[#FFFFFF] truncate">
                    {aiSuggestion.title}
                  </div>
                  <div className="text-[11px] font-mono font-medium text-[#EDA97E]">
                    {aiSuggestion.advisoryTag}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setNotificationOpen(false)}
                aria-label="Dismiss AI suggestion notification"
                className="rounded-full p-1 text-[#A3A3A3] hover:bg-[#1E1E1E] hover:text-[#FFFFFF] transition-colors shrink-0"
              >
                <X className="size-3.5" />
              </button>
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-[#FFFFFF]/85">
              {aiSuggestion.suggestion}
            </p>

            <div className="mt-3 flex items-center justify-between gap-3 border-t border-[#FFFFFF]/12 pt-2.5">
              <span className="text-[10px] uppercase tracking-[0.16em] text-[#A3A3A3]">
                AI Suggestion · Advisory
              </span>
              <button
                type="button"
                onClick={() => {
                  handleUseSuggestion();
                  setNotificationOpen(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFFFF] text-[#080808] px-3.5 h-7 text-xs font-semibold hover:bg-[#EAEAEA] transition-colors"
              >
                <ClipboardCopy className="size-3" />
                Copy into answer
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
