"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  Scale,
  UserCheck,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { saveTabSessionSnapshot } from "../../utils/storage";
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
  Stage8EscalationOutput,
  Stage9NotificationOutput,
  StageId,
} from "../../types/claim";

export interface StageBlueprint {
  id: StageId;
  stepNumber: number;
  shortTitle: string;
  aiTask: string;
  humanCheck: string;
  decisionOwner: string;
  deterministic?: boolean;
  humanNeeded?: boolean;
}

export const PIPELINE_BLUEPRINTS: StageBlueprint[] = [
  {
    id: "stage1_intake",
    stepNumber: 1,
    shortTitle: "Intake & Structuring",
    aiTask: "Extracts explicit fields + verbatim quotes",
    humanCheck: "Officer verifies claim fields & attached photos",
    decisionOwner: "Claim Officer",
  },
  {
    id: "stage2_triage",
    stepNumber: 2,
    shortTitle: "Sensitivity & Triage",
    aiTask: "Detects care, value & legal signals",
    humanCheck: "Team Lead confirms routing",
    decisionOwner: "Claims Team Lead",
    humanNeeded: true,
  },
  {
    id: "stage3_facts",
    stepNumber: 3,
    shortTitle: "Fact Summary",
    aiTask: "Summarises 5–8 atomic sourced facts",
    humanCheck: "Officer verifies every fact",
    decisionOwner: "Claim Officer",
  },
  {
    id: "stage4_documents",
    stepNumber: 4,
    shortTitle: "Missing Documents",
    aiTask: "Maps India insurance document checklist",
    humanCheck: "Officer confirms checklist before request",
    decisionOwner: "Claim Officer",
  },
  {
    id: "stage5_inconsistencies",
    stepNumber: 5,
    shortTitle: "Inconsistency Check",
    aiTask: "Flags timeline/detail conflicts neutrally",
    humanCheck: "Officer marks Valid / Not an issue",
    decisionOwner: "Claim Officer",
    humanNeeded: true,
  },
  {
    id: "stage6_next_actions",
    stepNumber: 6,
    shortTitle: "Next Actions",
    aiTask: "Proposes procedural workflow steps",
    humanCheck: "Officer selects actions to carry out",
    decisionOwner: "Claim Officer",
  },
  {
    id: "stage7_qa",
    stepNumber: 7,
    shortTitle: "Guardrail & QA",
    aiTask: "Deterministic scan + Auditor AI",
    humanCheck: "Officer reviews flagged attention items",
    decisionOwner: "Claim Officer",
  },
  {
    id: "stage8_escalation",
    stepNumber: 8,
    shortTitle: "Escalation Engine",
    aiTask: "Rule-based routing (R1–R7, non-AI)",
    humanCheck: "Team Lead signs off when R1/R3 fires",
    decisionOwner: "Team Lead / Officer",
    deterministic: true,
    humanNeeded: true,
  },
  {
    id: "stage9_notification",
    stepNumber: 9,
    shortTitle: "Reviewer Notification",
    aiTask: "Drafts the summary email",
    humanCheck: "Reviewer reads email & opens full report",
    decisionOwner: "Claim Officer",
  },
];

function getLivePreview(
  stage: PipelineStageState<unknown> | null,
  blueprint: StageBlueprint,
): string {
  if (!stage || stage.status === "queued") return blueprint.aiTask;
  if (stage.status === "running") return "Processing stage...";
  if (stage.status === "ai_unavailable") return "Manual processing required";
  if (!stage.data) return blueprint.aiTask;

  switch (blueprint.id) {
    case "stage1_intake": {
      const d = stage.data as Stage1IntakeOutput;
      return `${d.claim_type?.value ?? "Claim"} · ${d.amount_claimed_inr?.value ?? "Amount N/A"}`;
    }
    case "stage2_triage": {
      const d = stage.data as Stage2TriageOutput;
      return `${d.sensitivity_level} sensitivity · ${d.suggested_handling_tier}`;
    }
    case "stage3_facts": {
      const d = stage.data as Stage3FactsOutput;
      return `${d.facts?.length ?? 0} facts · ${d.unknowns?.length ?? 0} unknowns`;
    }
    case "stage4_documents": {
      const d = stage.data as Stage4DocumentsOutput;
      const missing =
        d.documents?.filter((doc) => doc.status === "Not mentioned").length ?? 0;
      return `${d.documents?.length ?? 0} docs (${missing} missing)`;
    }
    case "stage5_inconsistencies": {
      const d = stage.data as Stage5InconsistenciesOutput;
      const n = d.flags?.length ?? 0;
      return n > 0 ? `${n} clarification flag(s)` : "No conflicts found";
    }
    case "stage6_next_actions": {
      const d = stage.data as Stage6NextActionsOutput;
      return `${d.actions?.length ?? 0} procedural steps`;
    }
    case "stage7_qa": {
      const d = stage.data as Stage7QAOutput;
      return `${d.traceability_pct}% trace · ${d.forbidden_terms_found.length} forbidden`;
    }
    case "stage8_escalation": {
      const d = stage.data as Stage8EscalationOutput;
      return d.final_route;
    }
    case "stage9_notification": {
      const d = stage.data as Stage9NotificationOutput;
      switch (d.status) {
        case "waiting_for_stage8":
          return "Waiting for Stage 8";
        case "drafting":
          return "Drafting summary...";
        case "countdown":
          return `Sending in ${d.countdownRemaining}s`;
        case "sending":
          return "Sending...";
        case "sent":
          return `Sent to ${d.recipient}`;
        case "cancelled":
          return "Cancelled";
        case "blocked_by_guardrail":
          return "Blocked by guardrail";
        case "failed":
          return "Failed (retry)";
        case "supabase_not_configured":
        case "gmail_not_connected":
          return "Supabase setup needed";
      }
    }
  }
}

interface CardTarget {
  x: number;
  y: number;
  rotation: number;
  scale: number;
  opacity: number;
}

interface PipelineFlipCardProps {
  blueprint: StageBlueprint;
  index: number;
  isActiveRun: boolean;
  stage: PipelineStageState<unknown> | null;
  isSelected: boolean;
  isHumanReviewed: boolean;
  target: CardTarget;
  reducedMotion: boolean;
  onSelect: (stageId: StageId) => void;
}

const CARD_WIDTH = 124;
const CARD_HEIGHT = 166;

function PipelineFlipCard({
  blueprint,
  index,
  isActiveRun,
  stage,
  isSelected,
  isHumanReviewed,
  target,
  reducedMotion,
  onSelect,
}: PipelineFlipCardProps) {
  const status = stage?.status ?? "queued";
  const isAttention =
    status === "needs_attention" || status === "ai_unavailable";
  const requiresHumanAnalysis = isAttention || Boolean(blueprint.humanNeeded);
  const isHumanPending = requiresHumanAnalysis && !isHumanReviewed;
  const isRunning = status === "running" && !isHumanPending;
  const isDone =
    (status === "done" && !isHumanPending) ||
    (requiresHumanAnalysis && isHumanReviewed && status !== "running");

  const preview = getLivePreview(stage, blueprint);

  const frontToneClass = isHumanPending
    ? "border border-[#F07167]/75 bg-[#F07167]/14 hover:border-[#F07167] hover:bg-[#F07167]/22"
    : isRunning
      ? "border border-[#EDA97E] bg-[#EDA97E]/16 hover:border-[#FFFFFF]"
      : isDone
        ? "border border-[#8CC4A3]/70 bg-[#8CC4A3]/14 hover:border-[#8CC4A3] hover:bg-[#8CC4A3]/22"
        : "border border-[#FFFFFF]/18 bg-[#141414] hover:border-[#FFFFFF]/55 hover:bg-[#1C1C1C]";

  const backBorderClass = isHumanPending
    ? "border border-[#F07167]/70"
    : isRunning
      ? "border border-[#EDA97E]"
      : isDone
        ? "border border-[#8CC4A3]/70"
        : "border border-[#FFFFFF]/22";

  return (
    <motion.div
      initial={
        reducedMotion
          ? {
              x: target.x,
              y: target.y,
              rotate: target.rotation,
              scale: target.scale,
              opacity: 1,
            }
          : {
              x: target.x * 1.28,
              y: target.y + 40,
              rotate: target.rotation * 1.55,
              scale: target.scale * 0.88,
              opacity: 0,
            }
      }
      animate={{
        x: target.x,
        y: target.y,
        rotate: target.rotation,
        scale: isSelected ? target.scale * 1.04 : target.scale,
        opacity: target.opacity,
      }}
      transition={
        reducedMotion
          ? { duration: 0 }
          : {
              type: "spring",
              stiffness: 52,
              damping: 18,
              delay: isActiveRun ? 0.14 + index * 0.03 : 0,
            }
      }
      style={{
        position: "absolute",
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        transformStyle: "preserve-3d",
        perspective: "1000px",
        zIndex: isSelected ? 35 : isRunning ? 25 : isHumanPending ? 20 : 10,
      }}
      className="group cursor-pointer select-none"
      onClick={() => onSelect(blueprint.id)}
      role="button"
      tabIndex={0}
      aria-label={`Stage ${blueprint.stepNumber}: ${blueprint.shortTitle}, status ${status}${
        isHumanPending
          ? ", human analysis required"
          : isHumanReviewed && requiresHumanAnalysis
            ? ", human analysis complete"
            : ""
      }`}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(blueprint.id);
        }
      }}
    >
      <motion.div
        className="relative h-full w-full"
        style={{ transformStyle: "preserve-3d" }}
        transition={
          reducedMotion
            ? { duration: 0 }
            : { duration: 0.45, type: "spring", stiffness: 260, damping: 24 }
        }
        whileHover={reducedMotion ? undefined : { rotateY: 180 }}
      >
        {/* Front Face */}
        <div
          className={cn(
            "absolute inset-0 flex h-full w-full flex-col justify-between overflow-hidden rounded-xl p-3 text-left transition-colors duration-150",
            frontToneClass,
            isSelected && "ring-2 ring-[#FFFFFF]",
          )}
          style={{ backfaceVisibility: "hidden" }}
        >
          <div className="flex items-center justify-between gap-1">
            <span
              className={cn(
                "font-mono text-[10px] font-medium tabular-nums",
                isHumanPending
                  ? "text-[#F5B09E]"
                  : isRunning
                    ? "text-[#EDA97E]"
                    : isDone
                      ? "text-[#8CC4A3]"
                      : "text-[#A3A3A3]",
              )}
            >
              0{blueprint.stepNumber}
            </span>
            {status === "running" ? (
              <Loader2
                aria-hidden="true"
                className={cn(
                  "size-3.5 shrink-0 animate-spin",
                  isHumanPending ? "text-[#F5B09E]" : "text-[#EDA97E]",
                )}
              />
            ) : isHumanPending ? (
              <AlertTriangle
                aria-hidden="true"
                className="size-3.5 shrink-0 text-[#F5B09E]"
              />
            ) : isDone ? (
              <CheckCircle2
                aria-hidden="true"
                className="size-3.5 shrink-0 text-[#8CC4A3]"
              />
            ) : blueprint.deterministic ? (
              <Scale
                aria-hidden="true"
                className="size-3.5 shrink-0 text-[#A3A3A3]"
              />
            ) : (
              <Clock
                aria-hidden="true"
                className="size-3.5 shrink-0 text-[#A3A3A3]"
              />
            )}
          </div>

          <div className="my-auto py-1">
            <p className="font-serif text-xs font-semibold leading-snug text-[#FFFFFF] line-clamp-2">
              {blueprint.shortTitle}
            </p>
            <p className="mt-1.5 text-[10px] leading-snug text-[#A3A3A3] line-clamp-3">
              {preview}
            </p>
          </div>

          <div className="border-t border-[#FFFFFF]/14 pt-2 space-y-0.5">
            <div className="flex items-center justify-between gap-1 font-mono text-[9px] tabular-nums">
              <span
                className={cn(
                  "font-medium",
                  isHumanPending
                    ? "text-[#F5B09E]"
                    : isRunning
                      ? "text-[#EDA97E]"
                      : isDone
                        ? "text-[#8CC4A3]"
                        : "text-[#A3A3A3]",
                )}
              >
                {blueprint.deterministic
                  ? "Rules R1–R7"
                  : isRunning
                    ? "Underway"
                    : isDone
                      ? "Done"
                      : "AI Stage"}
              </span>
              {stage?.durationMs != null && status !== "queued" && (
                <span className="text-[#A3A3A3]">{stage.durationMs}ms</span>
              )}
            </div>
            {isHumanPending ? (
              <p className="truncate text-[9.5px] font-medium text-[#F5B09E]">
                Human review
              </p>
            ) : requiresHumanAnalysis && isHumanReviewed ? (
              <p className="truncate text-[9.5px] font-medium text-[#8CC4A3]">
                Human reviewed
              </p>
            ) : (
              <p className="truncate text-[9.5px] text-[#A3A3A3]">
                {blueprint.decisionOwner}
              </p>
            )}
          </div>
        </div>

        {/* Back Face */}
        <div
          className={cn(
            "absolute inset-0 flex h-full w-full flex-col justify-between overflow-hidden rounded-xl bg-[#111111] p-3 text-left text-[#FFFFFF]",
            backBorderClass,
          )}
          style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}
        >
          <div className="flex items-center justify-between">
            <span
              className={cn(
                "font-mono text-[9.5px] font-medium tabular-nums",
                isHumanPending
                  ? "text-[#F5B09E]"
                  : isRunning
                    ? "text-[#EDA97E]"
                    : isDone
                      ? "text-[#8CC4A3]"
                      : "text-[#A3A3A3]",
              )}
            >
              STAGE 0{blueprint.stepNumber}
            </span>
            {blueprint.deterministic ? (
              <Scale
                className={cn(
                  "size-3.5",
                  isHumanPending
                    ? "text-[#F5B09E]"
                    : isDone
                      ? "text-[#8CC4A3]"
                      : "text-[#A3A3A3]",
                )}
              />
            ) : (
              <UserCheck
                className={cn(
                  "size-3.5",
                  isHumanPending
                    ? "text-[#F5B09E]"
                    : isRunning
                      ? "text-[#EDA97E]"
                      : isDone
                        ? "text-[#8CC4A3]"
                        : "text-[#A3A3A3]",
                )}
              />
            )}
          </div>

          <div>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#A3A3A3]">
              Human check
            </p>
            <p className="mt-1 font-serif text-[11px] font-normal leading-snug text-[#FFFFFF] line-clamp-4">
              {blueprint.humanCheck}
            </p>
          </div>

          <div className="border-t border-[#FFFFFF]/14 pt-2 flex items-center justify-between gap-1 text-[9.5px] text-[#A3A3A3]">
            <span className="truncate">{blueprint.decisionOwner}</span>
            <Bot className="size-3 shrink-0 text-[#A3A3A3]" />
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

export interface LivePipelineArcProps {
  session: ActiveClaimSession | null;
  selectedStageId: StageId | null;
  onSelectStage: (stageId: StageId) => void;
  className?: string;
}

export const LivePipelineArc: React.FC<LivePipelineArcProps> = ({
  session,
  selectedStageId,
  onSelectStage,
  className,
}) => {
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const reducedMotion = Boolean(useReducedMotion());

  const mouseX = useMotionValue(0);
  const smoothMouseX = useSpring(mouseX, { stiffness: 30, damping: 20 });
  const [parallaxValue, setParallaxValue] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (!session?.pipelineRunning) {
      setElapsedSeconds(0);
      return;
    }
    if (session.waitingForHumanStageId) {
      return;
    }
    const startedMs = new Date(session.startedAt).getTime();
    const update = () => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startedMs) / 1000)));
    };
    update();
    const timer = setInterval(update, 500);
    return () => clearInterval(timer);
  }, [session?.pipelineRunning, session?.startedAt, session?.waitingForHumanStageId]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });
    observer.observe(el);

    setContainerSize({
      width: el.offsetWidth,
      height: el.offsetHeight,
    });

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (reducedMotion) return;
    const container = containerRef.current;
    if (!container) return;

    const handleMouseMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const normalizedX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouseX.set(normalizedX * 14);
    };
    container.addEventListener("mousemove", handleMouseMove);
    return () => container.removeEventListener("mousemove", handleMouseMove);
  }, [mouseX, reducedMotion]);

  useEffect(() => {
    const unsub = smoothMouseX.on("change", setParallaxValue);
    return () => unsub();
  }, [smoothMouseX]);

  const W = containerSize.width || 1280;
  const isMobile = W < 768;
  const totalCards = PIPELINE_BLUEPRINTS.length;

  const completedCount = session
    ? PIPELINE_BLUEPRINTS.filter(
        (b) =>
          session.stages[b.id].status === "done" ||
          session.stages[b.id].status === "needs_attention",
      ).length
    : 0;
  const attentionCount = session
    ? PIPELINE_BLUEPRINTS.filter((b) => {
        const st = session.stages[b.id];
        const isHumanDone = Boolean(session.review.stageAnswers?.[b.id]);
        return (
          (st.status === "needs_attention" || st.status === "ai_unavailable") &&
          !isHumanDone
        );
      }).length
    : 0;

  const waitingStageId = session?.waitingForHumanStageId ?? null;
  const waitingBp = waitingStageId
    ? PIPELINE_BLUEPRINTS.find((b) => b.id === waitingStageId) ?? null
    : null;

  const stage8State = session?.stages.stage8_escalation ?? null;
  const hasStage8Link = Boolean(
    session &&
      stage8State?.data &&
      (stage8State.status === "done" || stage8State.status === "needs_attention"),
  );
  const stage8WorkflowHref = session
    ? `/?view=escalation-workflow&claimId=${encodeURIComponent(session.claimId)}`
    : "/?view=escalation-workflow";

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative h-[400px] sm:h-[430px] lg:h-[min(450px,calc(100vh-11.5rem))] min-h-[380px] w-full overflow-hidden rounded-2xl md:rounded-[2rem] border border-[#FFFFFF]/14 bg-[#0C0C0C]",
        className,
      )}
    >
      <div className="flex h-full w-full flex-col items-center justify-center">
        {/* Top Header */}
        <div className="pointer-events-none absolute top-4 z-20 flex max-w-2xl flex-col items-center px-4 text-center">
          <div className="flex flex-wrap items-center justify-center gap-2 font-sans text-[11px] uppercase tracking-[0.24em] text-[#A3A3A3]">
            <span>Live Agent Pipeline · Nine Stages</span>
            {session && (
              <>
                <span aria-hidden="true">/</span>
                <span className="font-mono text-[#FFFFFF]">{session.claimId}</span>
                {session.isDemoRun && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[#EDA97E]">
                      {session.demoVariant === 'weighted_error'
                        ? 'Demo 2 · Error Cost'
                        : 'Demo 1 · Standard'}
                    </span>
                  </>
                )}
              </>
            )}
          </div>
          <h3 className="mt-1 font-serif text-xl sm:text-2xl font-normal tracking-tight text-[#FFFFFF]">
            {!session
              ? "Ready to audit nine evidence stages"
              : waitingBp
                ? `Paused at Stage 0${waitingBp.stepNumber} · Awaiting human output`
                : session.pipelineRunning
                  ? `Executing pipeline (${completedCount}/${totalCards}) · ${Math.floor(
                      elapsedSeconds / 60,
                    )}:${String(elapsedSeconds % 60).padStart(2, "0")} / 2:00`
                  : attentionCount > 0
                    ? `${completedCount}/${totalCards} stages complete · ${attentionCount} require human attention`
                    : `All ${totalCards} evidence stages verified (${(
                        session.totalAiDurationMs / 1000
                      ).toFixed(1)}s)`}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[#A3A3A3]">
            <span className="text-[#EDA97E] font-medium">Amber</span> underway ·{" "}
            <span className="text-[#8CC4A3] font-medium">Green</span> complete / human reviewed ·{" "}
            <span className="text-[#F5B09E] font-medium">Red</span> human analysis pending. Select any stage card to inspect its output below.
          </p>
          {hasStage8Link && session && (
            <a
              href={stage8WorkflowHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => saveTabSessionSnapshot(session)}
              className="pointer-events-auto mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#FFFFFF] px-4 py-1 text-[11px] font-semibold text-[#080808] shadow-md hover:bg-[#EAEAEA] transition-colors"
            >
              <ExternalLink className="size-3 shrink-0" />
              <span>Open 8-Rule Checklist (New Tab)</span>
            </a>
          )}
        </div>

        {/* 8-Stage Convex Arc — re-converges whenever a new AI analysis run starts */}
        <div
          key={session?.claimId ?? "idle"}
          className="relative flex h-full w-full items-center justify-center"
        >
          {PIPELINE_BLUEPRINTS.map((bp, i) => {
            const H = containerSize.height || 430;
            const spreadAngle = isMobile ? 42 : 48;
            const halfSpreadRad = ((spreadAngle / 2) * Math.PI) / 180;
            const maxRotRad = halfSpreadRad * 0.58;

            const headerClearance = hasStage8Link
              ? isMobile
                ? 152
                : 134
              : isMobile
                ? 122
                : 104;
            const bottomClearance = 14;
            const availV = Math.max(180, H - headerClearance - bottomClearance);

            const prelimHalfAvail = Math.min(540, Math.max(120, W / 2 - 96));
            const prelimArcRadius = prelimHalfAvail / Math.sin(halfSpreadRad);
            const estArcDrop = prelimArcRadius * (1 - Math.cos(halfSpreadRad));

            const widthScale = (W - 64) / (totalCards * (CARD_WIDTH * 1.06));
            const heightScale =
              (availV - estArcDrop - 8) / (CARD_HEIGHT * 1.04);
            const fitScale = Math.min(
              0.94,
              Math.max(0.46, Math.min(widthScale, heightScale)),
            );

            const rotatedHalfW =
              ((CARD_WIDTH / 2) * Math.cos(maxRotRad) +
                (CARD_HEIGHT / 2) * Math.sin(maxRotRad)) *
              fitScale;
            const rotatedHalfH =
              ((CARD_HEIGHT / 2) * Math.cos(maxRotRad) +
                (CARD_WIDTH / 2) * Math.sin(maxRotRad)) *
              fitScale;

            const safeMarginX = rotatedHalfW + 24;
            const halfAvail = Math.min(
              540,
              Math.max(110, W / 2 - safeMarginX),
            );
            const arcRadius = halfAvail / Math.sin(halfSpreadRad);

            const headerBottomRel = -H / 2 + headerClearance;
            const cardTopHalfH = (CARD_HEIGHT / 2) * fitScale;
            const arcDrop = arcRadius * (1 - Math.cos(halfSpreadRad));
            const minApexForHeader = headerBottomRel + cardTopHalfH + 6;
            const maxApexForBottom =
              H / 2 - bottomClearance - rotatedHalfH - arcDrop;
            const arcApexY =
              minApexForHeader <= maxApexForBottom
                ? (minApexForHeader + maxApexForBottom) / 2
                : (minApexForHeader + maxApexForBottom) / 2;
            const arcCenterY = arcApexY + arcRadius;

            const startAngle = -90 - spreadAngle / 2;
            const stepAngle =
              totalCards > 1 ? spreadAngle / (totalCards - 1) : 0;

            const currentArcAngle = startAngle + i * stepAngle;
            const arcRad = (currentArcAngle * Math.PI) / 180;

            const target: CardTarget = {
              x: Math.cos(arcRad) * arcRadius + (reducedMotion ? 0 : parallaxValue),
              y: Math.sin(arcRad) * arcRadius + arcCenterY,
              rotation: (currentArcAngle + 90) * 0.58,
              scale: fitScale,
              opacity: 1,
            };

            const liveStage = session ? session.stages[bp.id] : null;
            const isHumanReviewed = Boolean(
              session?.review.stageAnswers?.[bp.id],
            );

            return (
              <PipelineFlipCard
                key={bp.id}
                blueprint={bp}
                index={i}
                isActiveRun={Boolean(session)}
                stage={liveStage}
                isSelected={selectedStageId === bp.id}
                isHumanReviewed={isHumanReviewed}
                target={target}
                reducedMotion={reducedMotion}
                onSelect={onSelectStage}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
};
