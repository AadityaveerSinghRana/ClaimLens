import React, { useRef, useState, useEffect } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ExternalLink,
  ImagePlus,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  ActiveClaimSession,
  ClaimPhotoAttachment,
  ClaimQueueStatus,
  DecisionType,
  DemoMode,
  FactReviewState,
  FlagReviewStatus,
  OfficerRole,
  PromptLibraryState,
  StageId,
} from '../../types/claim';
import {
  ACCEPTED_IMAGE_INPUT,
  formatFileSize,
  formatImageFormatLabel,
  processImageFiles,
} from '../../utils/imageFiles';
import { saveTabSessionSnapshot } from '../../utils/storage';
import { LivePipelineArc, PIPELINE_BLUEPRINTS } from './LivePipelineArc';
import { StageCard } from './StageCard';
import { HumanReviewSection } from './HumanReviewSection';
import { VoiceStatementCard } from './VoiceStatementCard';

interface WorkspaceScreenProps {
  statementInput: string;
  onStatementChange: (val: string) => void;
  attachedPhotos: ClaimPhotoAttachment[];
  onAttachedPhotosChange: (photos: ClaimPhotoAttachment[]) => void;
  session: ActiveClaimSession | null;
  role: OfficerRole;
  onRoleChange: (role: OfficerRole) => void;
  promptLibrary: PromptLibraryState;
  onRunAnalysis: (statementOverride?: string) => void;
  onRunDemo: (demoVariant?: DemoMode) => void;
  onResetWorkspace: () => void;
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
  onCompleteHumanStage: (stageId: StageId) => void;
  supabaseReady: boolean;
  automatedMailReady: boolean;
  onCancelStage9Countdown: () => void;
  onSendStage9Now: () => void;
  onSaveStage9Edits: (patch: {
    recipient: string;
    cc: string | null;
    subject: string;
    plainBody: string;
  }) => void;
  onOpenRecipientSettings: () => void;
  initialStageId?: StageId | null;
  anchorTarget?: { stageId: StageId; nonce: number } | null;
}

const ORDERED_STAGE_IDS: StageId[] = [
  'stage1_intake',
  'stage2_triage',
  'stage3_facts',
  'stage4_documents',
  'stage5_inconsistencies',
  'stage6_next_actions',
  'stage7_qa',
  'stage8_escalation',
  'stage9_notification',
];

export const WorkspaceScreen: React.FC<WorkspaceScreenProps> = ({
  statementInput,
  onStatementChange,
  attachedPhotos,
  onAttachedPhotosChange,
  session,
  role,
  onRoleChange,
  promptLibrary: _promptLibrary,
  onRunAnalysis,
  onRunDemo,
  onResetWorkspace,
  onUpdateSession,
  onAudit,
  onRecordCompletedClaim,
  onSyncQueueStatus,
  onCompleteHumanStage,
  supabaseReady,
  automatedMailReady,
  onCancelStage9Countdown,
  onSendStage9Now,
  onSaveStage9Edits,
  onOpenRecipientSettings,
  initialStageId = null,
  anchorTarget = null,
}) => {
  const [openStageId, setOpenStageId] = useState<StageId | null>(
    () => initialStageId ?? null,
  );
  const [userPinnedStage, setUserPinnedStage] = useState(
    () => Boolean(initialStageId),
  );
  const [photoDragOver, setPhotoDragOver] = useState(false);
  const [photoNotice, setPhotoNotice] = useState<string | null>(null);

  const pipelineRef = useRef<HTMLElement>(null);
  const outputSectionRef = useRef<HTMLDivElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const lastStage9AutoOpenedClaimRef = useRef<string | null>(null);
  const isRunning = session?.pipelineRunning ?? false;
  const isAiBusy = Boolean(
    session?.pipelineRunning && !session?.waitingForHumanStageId,
  );
  const canStartAnalysis =
    (Boolean(statementInput.trim()) || attachedPhotos.length > 0) && !isRunning;

  const handleIngestPhotos = async (
    fileList: FileList | File[],
    sourceLabel: string,
  ) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setPhotoNotice(null);
    const { accepted, rejectedNames } = await processImageFiles(files);
    if (accepted.length > 0) {
      onAttachedPhotosChange([...attachedPhotos, ...accepted]);
      onAudit(
        role,
        `Attached ${accepted.length} claim photo(s) (${sourceLabel})`,
        accepted
          .map(
            (p) =>
              `${p.name} (${formatImageFormatLabel(p.mimeType, p.extension)})`,
          )
          .join(', '),
      );
    }
    if (rejectedNames.length > 0) {
      setPhotoNotice(
        `Skipped non-image file(s): ${rejectedNames.join(', ')}`,
      );
    }
  };

  const handleStatementAreaPaste = (e: React.ClipboardEvent<HTMLElement>) => {
    if (isRunning) return;
    const files = Array.from(e.clipboardData?.files ?? []);
    if (files.length === 0) return;
    const imageFiles = files.filter(
      (f) => f.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|bmp|svg|avif|heic|heif|tif|tiff|ico|dng|raw|cr2|nef)$/i.test(f.name),
    );
    if (imageFiles.length > 0) {
      e.preventDefault();
      void handleIngestPhotos(imageFiles, 'clipboard paste');
    }
  };

  const handleRunAndAnchor = () => {
    if (!canStartAnalysis) return;
    onRunAnalysis();
    window.requestAnimationFrame(() => {
      pipelineRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  };

  const handleDemoAndAnchor = (demoVariant: DemoMode = 'standard') => {
    if (isRunning) return;
    onRunDemo(demoVariant);
    window.requestAnimationFrame(() => {
      pipelineRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  };

  useEffect(() => {
    if (initialStageId && session) {
      setOpenStageId(initialStageId);
      setUserPinnedStage(true);
      const timer = window.setTimeout(() => {
        outputSectionRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 160);
      return () => window.clearTimeout(timer);
    }
    // run once on mount when returning from escalation workflow tab
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!session) {
      setOpenStageId(null);
      setUserPinnedStage(false);
      return;
    }
    if (session.pipelineRunning && !anchorTarget?.nonce && !initialStageId) {
      window.requestAnimationFrame(() => {
        pipelineRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      });
    }
  }, [session?.claimId]);

  useEffect(() => {
    if (!anchorTarget?.nonce) return;
    setOpenStageId(anchorTarget.stageId);
    setUserPinnedStage(true);
    const timer = window.setTimeout(() => {
      outputSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 140);
    return () => window.clearTimeout(timer);
  }, [anchorTarget]);

  useEffect(() => {
    const waitingId = session?.waitingForHumanStageId;
    if (!waitingId) return;

    setOpenStageId(waitingId);
    setUserPinnedStage(false);

    let focusTimer: number | undefined;
    const scrollTimer = window.setTimeout(() => {
      const target =
        waitingId === 'stage8_escalation'
          ? outputSectionRef.current
          : document.getElementById('human-review-box');
      target?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
      focusTimer = window.setTimeout(() => {
        document
          .getElementById('human-review-answer-input')
          ?.focus({ preventScroll: true });
      }, 360);
    }, 380);

    return () => {
      window.clearTimeout(scrollTimer);
      if (focusTimer !== undefined) {
        window.clearTimeout(focusTimer);
      }
    };
  }, [session?.waitingForHumanStageId]);

  useEffect(() => {
    if (!session || userPinnedStage || !openStageId) return;

    if (session.pipelineRunning && !session.waitingForHumanStageId) {
      const runningId = ORDERED_STAGE_IDS.find(
        (id) => session.stages[id].status === 'running',
      );
      if (runningId) {
        setOpenStageId(runningId);
      }
    }
  }, [session, userPinnedStage, openStageId]);

  const stage9LiveStatus = session?.stages.stage9_notification?.data?.status;
  useEffect(() => {
    if (!session || !stage9LiveStatus) return;
    if (
      (stage9LiveStatus === 'countdown' ||
        stage9LiveStatus === 'sending' ||
        stage9LiveStatus === 'sent' ||
        stage9LiveStatus === 'blocked_by_guardrail' ||
        stage9LiveStatus === 'failed' ||
        stage9LiveStatus === 'supabase_not_configured') &&
      lastStage9AutoOpenedClaimRef.current !== session.claimId
    ) {
      lastStage9AutoOpenedClaimRef.current = session.claimId;
      setOpenStageId('stage9_notification');
      setUserPinnedStage(false);
      const timer = window.setTimeout(() => {
        outputSectionRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 180);
      return () => window.clearTimeout(timer);
    }
  }, [session?.claimId, stage9LiveStatus]);

  const handleSelectCard = (stageId: StageId) => {
    setOpenStageId(stageId);
    setUserPinnedStage(true);
    window.requestAnimationFrame(() => {
      outputSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  };

  const handleCompleteHumanStageAndScrollUp = (stageId: StageId) => {
    const wasWaitingOnStage = session?.waitingForHumanStageId === stageId;
    onCompleteHumanStage(stageId);
    if (wasWaitingOnStage) {
      setUserPinnedStage(false);
      window.requestAnimationFrame(() => {
        pipelineRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      });
    }
  };

  return (
    <div className="space-y-8 lg:space-y-10">
      {/* Interactive Workbench: Single Intake Box (Voice, Text & Photo Attach) */}
      <section
        id="intake-showcase"
        className="scroll-mt-16 rounded-2xl md:rounded-[2rem] border border-[#FFFFFF]/14 bg-[#111111] p-6 sm:p-8 space-y-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#FFFFFF]/12 pb-5">
          <div>
            <div className="text-[11px] font-sans uppercase tracking-[0.24em] text-[#A3A3A3]">
              Interactive Workbench
            </div>
            <h2 className="mt-1.5 font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#FFFFFF]">
              Claimant Statement
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {session && (() => {
              const waitingId = session.waitingForHumanStageId ?? null;
              const waitingBp = waitingId
                ? PIPELINE_BLUEPRINTS.find((b) => b.id === waitingId) ?? null
                : null;
              const s1Status = session.stages.stage1_intake.status;
              const s1HumanDone = Boolean(
                session.review.stageAnswers?.stage1_intake,
              );
              const s1NeedsReview =
                (s1Status === 'needs_attention' ||
                  s1Status === 'ai_unavailable') &&
                !s1HumanDone;
              return (
                <a
                  href="#live-agent-pipeline"
                  className={`inline-flex items-center gap-2 rounded-full border px-4 h-9 text-xs font-medium transition-colors whitespace-nowrap ${
                    waitingId
                      ? 'border-[#F07167]/60 bg-[#F07167]/12 text-[#F5B09E] hover:bg-[#F07167]/20'
                      : s1Status === 'running'
                        ? 'border-[#EDA97E]/60 bg-[#EDA97E]/12 text-[#EDA97E] hover:bg-[#EDA97E]/20'
                        : s1NeedsReview
                          ? 'border-[#F07167]/60 bg-[#F07167]/12 text-[#F5B09E] hover:bg-[#F07167]/20'
                          : 'border-[#8CC4A3]/55 bg-[#8CC4A3]/10 text-[#8CC4A3] hover:bg-[#8CC4A3]/20'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`size-2 rounded-full ${
                      waitingId
                        ? 'bg-[#F07167] animate-pulse'
                        : s1Status === 'running'
                          ? 'bg-[#EDA97E] animate-pulse'
                          : s1NeedsReview
                            ? 'bg-[#F07167]'
                            : 'bg-[#8CC4A3]'
                    }`}
                  />
                  <span>
                    {waitingBp
                      ? `Stage 0${waitingBp.stepNumber} Paused · Human Review`
                      : s1Status === 'running'
                        ? 'Step 1 Underway · Live Agent Pipeline'
                        : s1NeedsReview
                          ? 'Human Review Flagged · Live Agent Pipeline'
                          : session.pipelineFinished
                            ? 'Pipeline Ready · Live Agent Pipeline'
                            : 'Step 1 Done · Live Agent Pipeline'}
                  </span>
                  <ArrowDownRight className="w-3.5 h-3.5" />
                </a>
              );
            })()}
            {session?.stages.stage8_escalation?.data && (
              <a
                href={`/?view=escalation-workflow&claimId=${encodeURIComponent(
                  session.claimId,
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => saveTabSessionSnapshot(session)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#EDA97E]/45 bg-[#1A1A1A] px-4 h-9 text-xs font-medium text-[#EDA97E] hover:bg-[#EDA97E] hover:text-[#080808] transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Escalation Engine
              </a>
            )}
            {session && (
              <button
                type="button"
                onClick={onResetWorkspace}
                disabled={isAiBusy}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#FFFFFF]/20 bg-[#1A1A1A] px-4 h-9 text-xs font-medium text-[#FFFFFF] hover:bg-[#FFFFFF]/15 disabled:opacity-40 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                New Claim
              </button>
            )}
          </div>
        </div>

        {/* Single Intake Dialog Box: Voice, Text & Photo Attach */}
        <div
          onPaste={handleStatementAreaPaste}
          className="rounded-2xl border border-[#FFFFFF]/12 bg-[#0B0B0B] p-5 sm:p-6 space-y-5 flex flex-col justify-between"
        >
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="text-xs font-medium text-[#A3A3A3]">
                  Voice dictation (English or any Indian language)
                </div>
                <VoiceStatementCard
                  disabled={isRunning}
                  onTranscriptReady={(transcript) => {
                    onStatementChange(transcript);
                    onAudit(
                      role,
                      'Captured voice claimant statement',
                      `${transcript.length} characters transcribed`,
                    );
                  }}
                  onAutoSubmit={(transcript) => {
                    onStatementChange(transcript);
                    onRunAnalysis(transcript);
                    window.requestAnimationFrame(() => {
                      pipelineRef.current?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start',
                      });
                    });
                  }}
                  onClearTranscript={() => onStatementChange('')}
                />
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <label
                    htmlFor="claim-statement-input"
                    className="block text-xs font-medium text-[#FFFFFF]"
                  >
                    Claimant statement (edit or paste text directly)
                  </label>
                  {attachedPhotos.length > 0 && !isRunning && (
                    <button
                      type="button"
                      onClick={() => onAttachedPhotosChange([])}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#A3A3A3] hover:text-[#F07167] transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
                      Clear photos ({attachedPhotos.length})
                    </button>
                  )}
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (!isRunning) setPhotoDragOver(true);
                  }}
                  onDragLeave={() => setPhotoDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setPhotoDragOver(false);
                    if (isRunning) return;
                    if (e.dataTransfer?.files?.length) {
                      void handleIngestPhotos(e.dataTransfer.files, 'drag & drop');
                    }
                  }}
                  className={`rounded-xl border bg-[#111111] transition-colors focus-within:border-[#FFFFFF]/55 ${
                    photoDragOver
                      ? 'border-[#FFFFFF] bg-[#FFFFFF]/5'
                      : 'border-[#FFFFFF]/16'
                  }`}
                >
                  <input
                    ref={photoInputRef}
                    id="claim-photo-upload-input"
                    type="file"
                    multiple
                    accept={ACCEPTED_IMAGE_INPUT}
                    disabled={isRunning}
                    onChange={(e) => {
                      if (e.target.files?.length) {
                        void handleIngestPhotos(e.target.files, 'file picker');
                      }
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />

                  <textarea
                    id="claim-statement-input"
                    rows={4}
                    value={statementInput}
                    onChange={(e) => onStatementChange(e.target.value)}
                    placeholder="Speak above or describe what happened in your own words..."
                    className="scroll-mt-24 w-full bg-transparent p-3.5 text-sm text-[#FFFFFF] placeholder:text-[#A3A3A3]/65 leading-relaxed focus:outline-none resize-y"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#FFFFFF]/10 px-3 py-2">
                    <button
                      type="button"
                      disabled={isRunning}
                      onClick={() => photoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#FFFFFF]/20 bg-[#1A1A1A] px-3.5 h-8 text-xs font-medium text-[#FFFFFF] hover:bg-[#FFFFFF]/15 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ImagePlus className="w-3.5 h-3.5 text-[#EDA97E]" />
                      <span>Attach picture</span>
                    </button>
                    <span className="text-[11px] text-[#A3A3A3]">
                      Paste (Ctrl+V) or drop images anywhere in this box
                    </span>
                  </div>
                </div>

                {photoNotice && (
                  <p className="mt-2 text-[11px] font-medium text-[#F07167]">
                    {photoNotice}
                  </p>
                )}

                {attachedPhotos.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2.5">
                    {attachedPhotos.map((photo) => {
                      const formatLabel = formatImageFormatLabel(
                        photo.mimeType,
                        photo.extension,
                      );
                      return (
                        <div
                          key={photo.id}
                          className="flex items-center justify-between gap-2.5 rounded-xl border border-[#FFFFFF]/16 bg-[#111111] p-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="size-10 shrink-0 rounded-lg border border-[#FFFFFF]/18 bg-[#080808] overflow-hidden flex items-center justify-center">
                              {photo.dataUrl ? (
                                <img
                                  src={photo.dataUrl}
                                  alt={photo.name}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-contain"
                                />
                              ) : (
                                <span className="font-mono text-[9px] text-[#FFFFFF]/75">
                                  {formatLabel}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-[#FFFFFF] truncate">
                                {photo.name}
                              </div>
                              <div className="text-[10px] font-mono tabular-nums text-[#A3A3A3] truncate">
                                {formatLabel} · {formatFileSize(photo.sizeBytes)}
                                {photo.width && photo.height
                                  ? ` · ${photo.width}×${photo.height}`
                                  : ''}
                              </div>
                            </div>
                          </div>
                          {!isRunning && (
                            <button
                              type="button"
                              onClick={() =>
                                onAttachedPhotosChange(
                                  attachedPhotos.filter((p) => p.id !== photo.id),
                                )
                              }
                              aria-label={`Remove ${photo.name}`}
                              className="rounded-full p-1.5 text-[#A3A3A3] hover:bg-[#1E1E1E] hover:text-[#FFFFFF] transition-colors shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleRunAndAnchor}
                  disabled={!canStartAnalysis}
                  className="group flex-1 min-w-[200px] inline-flex items-center justify-between gap-2 rounded-full bg-[#FFFFFF] text-[#080808] h-11 pl-5 pr-1.5 text-sm font-semibold hover:bg-[#EAEAEA] disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                >
                  <span className="inline-flex items-center gap-2">
                    <Play className="w-4 h-4" />
                    {isRunning ? 'Running Pipeline...' : 'Run AI Analysis'}
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#080808] text-[#FFFFFF] transition-transform group-hover:scale-105">
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDemoAndAnchor('standard')}
                  disabled={isRunning}
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-[#FFFFFF]/22 bg-[#141414] text-[#FFFFFF] h-11 px-4 text-sm font-medium hover:bg-[#1E1E1E] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4 text-[#A3A3A3]" />
                  Demo 1: Standard (≤2m)
                </button>

                <button
                  type="button"
                  onClick={() => handleDemoAndAnchor('weighted_error')}
                  disabled={isRunning}
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-[#EDA97E]/50 bg-[#EDA97E]/12 text-[#EDA97E] h-11 px-4 text-sm font-medium hover:bg-[#EDA97E]/22 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4" />
                  Demo 2: Error Cost
                </button>

                {session && (
                  <a
                    href="#live-agent-pipeline"
                    className="inline-flex items-center justify-center gap-2 rounded-full border border-[#FFFFFF]/20 bg-[#1A1A1A] text-[#FFFFFF] h-11 px-4 text-sm font-medium hover:bg-[#FFFFFF]/15 transition-colors whitespace-nowrap"
                  >
                    <span>Jump to Live Agent Pipeline</span>
                    <ArrowDownRight className="w-4 h-4" />
                  </a>
                )}
              </div>
            </div>
          </div>
      </section>

      {/* Dedicated Live Agent Pipeline Section */}
      <section
        id="live-agent-pipeline"
        ref={pipelineRef}
        aria-label="Live Agent Pipeline"
        className="scroll-mt-16"
      >
        <LivePipelineArc
          session={session}
          selectedStageId={openStageId}
          onSelectStage={handleSelectCard}
        />
      </section>

      {/* Row 2 (Same Tab): Single Open Stage Output + Human Review */}
      <div ref={outputSectionRef} className="scroll-mt-16 space-y-4">
        {openStageId ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <section className="lg:col-span-7 space-y-4">
              {!session ? (
                <div className="rounded-2xl border border-[#FFFFFF]/14 bg-[#111111] p-8 text-center space-y-2.5">
                  <div className="text-[11px] font-sans uppercase tracking-[0.24em] text-[#A3A3A3]">
                    Stage {String(
                      PIPELINE_BLUEPRINTS.find((b) => b.id === openStageId)
                        ?.stepNumber ?? 1,
                    ).padStart(2, '0')}
                  </div>
                  <h3 className="font-serif text-xl font-normal text-[#FFFFFF]">
                    {
                      PIPELINE_BLUEPRINTS.find((b) => b.id === openStageId)
                        ?.shortTitle
                    }
                  </h3>
                  <p className="text-sm text-[#A3A3A3] max-w-md mx-auto leading-relaxed">
                    Enter a claim statement or load a sample dossier above and
                    click &ldquo;Run AI Analysis&rdquo; to inspect this
                    stage&apos;s formatted evidence.
                  </p>
                </div>
              ) : (
                <StageCard
                  key={openStageId}
                  stage={session.stages[openStageId]}
                  session={session}
                  onHoverQuote={() => {}}
                  humanReviewed={Boolean(
                    session.review.stageAnswers?.[openStageId],
                  )}
                  supabaseReady={supabaseReady}
                  automatedMailReady={automatedMailReady}
                  onCancelStage9Countdown={onCancelStage9Countdown}
                  onSendStage9Now={onSendStage9Now}
                  onSaveStage9Edits={onSaveStage9Edits}
                  onOpenRecipientSettings={onOpenRecipientSettings}
                  onUpdateFactReview={(factId: string, review: FactReviewState) => {
                    onUpdateSession((prev) => ({
                      ...prev,
                      review: {
                        ...prev.review,
                        factReviews: {
                          ...prev.review.factReviews,
                          [factId]: review,
                        },
                      },
                    }));
                    onAudit(
                      role,
                      `Marked fact ${factId} as ${review.status}`,
                      review.editedText ?? `Fact verification status updated to ${review.status}`,
                    );
                  }}
                  onUpdateFlagReview={(flagId: string, status: FlagReviewStatus) => {
                    onUpdateSession((prev) => ({
                      ...prev,
                      review: {
                        ...prev.review,
                        flagReviews: {
                          ...prev.review.flagReviews,
                          [flagId]: status,
                        },
                      },
                    }));
                    onAudit(
                      role,
                      `Marked flag ${flagId} as ${status}`,
                      `Clarification flag status updated to ${status}`,
                    );
                  }}
                />
              )}
            </section>

            <div className="lg:col-span-5 lg:sticky lg:top-[4.5rem]">
              <HumanReviewSection
                session={session}
                selectedStageId={openStageId}
                role={role}
                onRoleChange={onRoleChange}
                onUpdateSession={onUpdateSession}
                onAudit={onAudit}
                onRecordCompletedClaim={onRecordCompletedClaim}
                onSyncQueueStatus={onSyncQueueStatus}
                onCompleteHumanStage={handleCompleteHumanStageAndScrollUp}
              />
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-[#FFFFFF]/14 bg-[#111111] px-5 py-5 text-center text-xs sm:text-sm text-[#A3A3A3]">
            Select any stage card in the pipeline above to inspect its formatted
            evidence output and{' '}
            <span className="font-semibold text-[#EDA97E]">Human Review</span>{' '}
            controls in this workspace.
          </div>
        )}
      </div>
    </div>
  );
};
