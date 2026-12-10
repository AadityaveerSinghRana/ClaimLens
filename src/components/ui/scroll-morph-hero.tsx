"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import { AlertTriangle, Bot, UserCheck } from "lucide-react";
import { cn } from "../../lib/utils";
import { ProcessStageRow } from "../../data/processAndComparison";

interface CardTarget {
  x: number;
  y: number;
  rotation: number;
  scale: number;
  opacity: number;
}

interface FlipCardProps {
  stage: ProcessStageRow;
  isSelected: boolean;
  target: CardTarget;
  reducedMotion: boolean;
  onSelect: (stage: ProcessStageRow) => void;
}

const CARD_WIDTH = 124;
const CARD_HEIGHT = 166;

function suitabilityTextClass(
  suitability: ProcessStageRow["aiSuitability"],
): string {
  switch (suitability) {
    case "High":
    case "Medium-High":
      return "text-[#FFFFFF]";
    case "Medium":
      return "text-[#A3A3A3]";
    case "Low":
    case "None":
      return "text-[#EDA97E]";
  }
}

function FlipCard({
  stage,
  isSelected,
  target,
  reducedMotion,
  onSelect,
}: FlipCardProps) {
  const mandatory = stage.humanJudgementMandatory;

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
              x: target.x,
              y: target.y + 20,
              rotate: target.rotation,
              scale: target.scale * 0.94,
              opacity: 0,
            }
      }
      animate={{
        x: target.x,
        y: target.y,
        rotate: target.rotation,
        scale: target.scale,
        opacity: target.opacity,
      }}
      transition={
        reducedMotion
          ? { duration: 0 }
          : { type: "spring", stiffness: 52, damping: 18 }
      }
      style={{
        position: "absolute",
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        transformStyle: "preserve-3d",
        perspective: "1000px",
        zIndex: isSelected ? 30 : 10,
      }}
      className="group cursor-pointer select-none"
      onClick={() => onSelect(stage)}
      role="button"
      tabIndex={0}
      aria-label={`Step ${stage.step}: ${stage.stage}${
        mandatory ? ", human judgement mandatory" : ""
      }`}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(stage);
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
            isSelected
              ? "border border-[#FFFFFF] bg-[#1D1D1D] ring-1 ring-[#FFFFFF]/65"
              : mandatory
                ? "border border-[#EDA97E]/55 bg-[#161614] hover:border-[#EDA97E] hover:bg-[#1D1D1D]"
                : "border border-[#FFFFFF]/20 bg-[#161614] hover:border-[#FFFFFF]/50 hover:bg-[#1D1D1D]",
          )}
          style={{ backfaceVisibility: "hidden" }}
        >
          <div className="flex items-center justify-between gap-1">
            <span
              className={cn(
                "font-mono text-[11px] font-medium tabular-nums",
                mandatory ? "text-[#EDA97E]" : "text-[#A3A3A3]",
              )}
            >
              {String(stage.step).padStart(2, "0")}
            </span>
            {mandatory ? (
              <AlertTriangle
                aria-hidden="true"
                className="size-4 shrink-0 text-[#EDA97E]"
              />
            ) : (
              <Bot
                aria-hidden="true"
                className="size-4 shrink-0 text-[#A3A3A3]"
              />
            )}
          </div>

          <div className="my-auto py-1">
            <p className="font-serif text-xs font-semibold leading-snug text-[#FFFFFF] line-clamp-3">
              {stage.stage}
            </p>
            <p className="mt-1.5 text-[10px] leading-snug text-[#A3A3A3] line-clamp-2">
              {stage.aiTask}
            </p>
          </div>

          <div className="border-t border-[#FFFFFF]/14 pt-2 space-y-0.5">
            <div className="text-[10px] font-mono">
              <span
                className={cn(
                  "font-medium",
                  suitabilityTextClass(stage.aiSuitability),
                )}
              >
                AI: {stage.aiSuitability}
              </span>
            </div>
            {mandatory ? (
              <p className="truncate text-[10px] font-medium text-[#EDA97E]">
                Human mandatory
              </p>
            ) : (
              <p className="truncate text-[10px] text-[#A3A3A3]">
                {stage.decisionOwner}
              </p>
            )}
          </div>
        </div>

        {/* Back Face */}
        <div
          className={cn(
            "absolute inset-0 flex h-full w-full flex-col justify-between overflow-hidden rounded-xl p-3 text-left text-[#FFFFFF] bg-[#0B0B0B]",
            mandatory ? "border border-[#EDA97E]/70" : "border border-[#FFFFFF]/24",
          )}
          style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}
        >
          <div className="flex items-center justify-between">
            <span
              className={cn(
                "font-mono text-[10px] font-medium",
                mandatory ? "text-[#EDA97E]" : "text-[#A3A3A3]",
              )}
            >
              STEP {String(stage.step).padStart(2, "0")}
            </span>
            {mandatory ? (
              <AlertTriangle className="size-4 text-[#EDA97E]" />
            ) : (
              <UserCheck className="size-4 text-[#A3A3A3]" />
            )}
          </div>

          <div>
            <p
              className={cn(
                "text-[10px] uppercase tracking-[0.18em]",
                mandatory ? "text-[#EDA97E]" : "text-[#A3A3A3]",
              )}
            >
              {mandatory ? "Human needed" : "Human check"}
            </p>
            <p className="mt-1 font-serif text-[11px] leading-snug text-[#FFFFFF] line-clamp-5">
              {stage.humanCheck}
            </p>
          </div>

          <div className="border-t border-[#FFFFFF]/14 pt-2">
            <p className="truncate text-[10px] text-[#A3A3A3]">
              Owner: {stage.decisionOwner}
            </p>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

export interface ScrollMorphHeroProps {
  stages: ProcessStageRow[];
  selectedStep: number;
  onSelectStage: (stage: ProcessStageRow) => void;
  className?: string;
}

export default function ScrollMorphHero({
  stages,
  selectedStep,
  onSelectStage,
  className,
}: ScrollMorphHeroProps) {
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const reducedMotion = Boolean(useReducedMotion());

  const mouseX = useMotionValue(0);
  const smoothMouseX = useSpring(mouseX, { stiffness: 30, damping: 20 });
  const [parallaxValue, setParallaxValue] = useState(0);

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

  const totalCards = stages.length;
  const W = containerSize.width || 1280;
  const isMobile = W < 768;

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative h-[420px] sm:h-[450px] lg:h-[min(470px,calc(100vh-14rem))] min-h-[390px] w-full overflow-hidden rounded-2xl md:rounded-[2rem] border border-[#FFFFFF]/14 bg-[#0C0C0C]",
        className,
      )}
    >
      <div className="flex h-full w-full flex-col items-center justify-center">
        {/* Header: All 10 Steps */}
        <div className="pointer-events-none absolute top-4 z-20 flex max-w-2xl flex-col items-center px-4 text-center">
          <span className="font-sans text-[11px] font-medium uppercase tracking-[0.26em] text-[#A3A3A3]">
            All {totalCards} End-to-End Claim Steps
          </span>
          <h2 className="mt-1 font-serif text-xl sm:text-2xl font-normal tracking-tight text-[#FFFFFF]">
            AI assists with speed; humans own judgement
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#A3A3A3]">
            <span className="font-medium text-[#EDA97E]">
              Amber-accented steps require mandatory human judgement
            </span>{" "}
            (Steps 2, 5, 7, 8, and 10). Select any folio card to inspect details below.
          </p>
        </div>

        {/* All 10 Cards Arc */}
        <div className="relative flex h-full w-full items-center justify-center">
          {stages.map((stage, i) => {
            const H = containerSize.height || 450;
            const spreadAngle = isMobile ? 42 : 48;
            const halfSpreadRad = ((spreadAngle / 2) * Math.PI) / 180;
            const maxRotRad = halfSpreadRad * 0.58;

            const headerClearance = isMobile ? 122 : 104;
            const bottomClearance = 14;
            const availV = Math.max(180, H - headerClearance - bottomClearance);

            const prelimHalfAvail = Math.min(560, Math.max(120, W / 2 - 90));
            const prelimArcRadius = prelimHalfAvail / Math.sin(halfSpreadRad);
            const estArcDrop = prelimArcRadius * (1 - Math.cos(halfSpreadRad));

            const widthScale = (W - 60) / (totalCards * (CARD_WIDTH * 1.04));
            const heightScale =
              (availV - estArcDrop - 8) / (CARD_HEIGHT * 1.04);
            const fitScale = Math.min(
              0.92,
              Math.max(0.42, Math.min(widthScale, heightScale)),
            );

            const rotatedHalfW =
              ((CARD_WIDTH / 2) * Math.cos(maxRotRad) +
                (CARD_HEIGHT / 2) * Math.sin(maxRotRad)) *
              fitScale;
            const rotatedHalfH =
              ((CARD_HEIGHT / 2) * Math.cos(maxRotRad) +
                (CARD_WIDTH / 2) * Math.sin(maxRotRad)) *
              fitScale;

            const safeMarginX = rotatedHalfW + 22;
            const halfAvail = Math.min(
              560,
              Math.max(110, W / 2 - safeMarginX),
            );
            const arcRadius = halfAvail / Math.sin(halfSpreadRad);

            const headerBottomRel = -H / 2 + headerClearance;
            const cardTopHalfH = (CARD_HEIGHT / 2) * fitScale;
            const arcDrop = arcRadius * (1 - Math.cos(halfSpreadRad));
            const minApexForHeader = headerBottomRel + cardTopHalfH + 6;
            const maxApexForBottom =
              H / 2 - bottomClearance - rotatedHalfH - arcDrop;
            const arcApexY = (minApexForHeader + maxApexForBottom) / 2;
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

            return (
              <FlipCard
                key={stage.step}
                stage={stage}
                isSelected={selectedStep === stage.step}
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
}
