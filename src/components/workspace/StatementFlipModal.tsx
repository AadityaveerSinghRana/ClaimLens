import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Bot,
  FileText,
  Play,
  RotateCw,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';

interface StatementFlipModalProps {
  open: boolean;
  statement: string;
  photoCount?: number;
  isRunning: boolean;
  onClose: () => void;
  onContinueAi: () => void;
  onContinueDemo: () => void;
  onContinueErrorCostDemo: () => void;
  onEditStatement: () => void;
}

export const StatementFlipModal: React.FC<StatementFlipModalProps> = ({
  open,
  statement,
  photoCount = 0,
  isRunning,
  onClose,
  onContinueAi,
  onContinueDemo,
  onContinueErrorCostDemo,
  onEditStatement,
}) => {
  const [flipped, setFlipped] = useState(false);
  const reducedMotion = Boolean(useReducedMotion());

  useEffect(() => {
    if (!open) {
      setFlipped(false);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open || !statement.trim()) return null;

  const trimmed = statement.trim();
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="statement-flip-card-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 sm:p-6"
      onClick={onClose}
    >
      <motion.div
        initial={
          reducedMotion
            ? false
            : { opacity: 0, scale: 0.9, y: 28, rotateX: 8 }
        }
        animate={{ opacity: 1, scale: 1, y: 0, rotateX: 0 }}
        transition={
          reducedMotion
            ? { duration: 0 }
            : { type: 'spring', stiffness: 180, damping: 22 }
        }
        style={{ perspective: '1200px' }}
        className="w-full max-w-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <motion.div
          className="relative h-[min(500px,88vh)] sm:h-[min(480px,86vh)] w-full"
          style={{ transformStyle: 'preserve-3d' }}
          animate={{ rotateY: flipped ? 180 : 0 }}
          transition={
            reducedMotion
              ? { duration: 0 }
              : { duration: 0.5, type: 'spring', stiffness: 220, damping: 24 }
          }
        >
          {/* Front Face: Readable Statement Card */}
          <div
            className={`absolute inset-0 flex h-full w-full flex-col justify-between overflow-hidden rounded-2xl md:rounded-[2rem] border border-[#FFFFFF]/18 bg-[#111111] p-6 text-left shadow-2xl ${
              flipped ? 'pointer-events-none' : 'pointer-events-auto'
            }`}
            style={{ backfaceVisibility: 'hidden' }}
          >
            {/* Card Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[#FFFFFF]/14 pb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#EDA97E]">
                  <span className="size-1.5 rounded-full bg-[#EDA97E]" />
                  <span>Intake Brief · Source Testimony</span>
                </div>
                <h2
                  id="statement-flip-card-title"
                  className="font-serif text-xl font-semibold text-[#FFFFFF]"
                >
                  Review Claimant Statement
                </h2>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setFlipped(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#FFFFFF]/18 bg-[#1A1A1A] px-3 h-8 text-[11px] font-medium text-[#FFFFFF] hover:bg-[#FFFFFF]/10 transition-colors"
                >
                  <RotateCw className="size-3" />
                  <span>Flip</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close statement card"
                  className="inline-flex size-8 items-center justify-center rounded-full border border-[#FFFFFF]/18 bg-[#1A1A1A] text-[#A3A3A3] hover:text-[#FFFFFF] transition-colors"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            </div>

            {/* Statement Reading Prose */}
            <div className="my-4 flex-1 overflow-y-auto pr-1">
              <div className="rounded-xl border border-[#FFFFFF]/14 bg-[#0B0B0B] p-4 sm:p-5">
                <p className="font-serif text-base sm:text-[17px] leading-[1.8] text-[#FFFFFF] first-letter:float-left first-letter:mr-2.5 first-letter:mt-1 first-letter:font-serif first-letter:text-4xl first-letter:font-semibold first-letter:leading-none first-letter:text-[#EDA97E]">
                  {trimmed}
                </p>
              </div>
            </div>

            {/* Card Footer Actions */}
            <div className="border-t border-[#FFFFFF]/14 pt-4 space-y-3">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#A3A3A3]">
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="size-3 text-[#A3A3A3]" />
                  {wordCount} words · {trimmed.length} chars
                  {photoCount > 0 ? ` · ${photoCount} photo(s)` : ''}
                </span>
                <span className="font-medium text-[#8CC4A3]">
                  {photoCount > 0
                    ? 'Includes Round 1 photo check'
                    : 'Ready for 9-stage audit'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={onContinueAi}
                  className="flex-1 min-w-[170px] inline-flex items-center justify-center gap-2 rounded-full bg-[#FFFFFF] text-[#080808] h-10 px-4 text-xs sm:text-sm font-semibold hover:bg-[#FFFFFF]/90 disabled:opacity-45 transition-colors"
                >
                  <Play className="size-3.5" />
                  <span>Continue AI Workflow</span>
                </button>

                <button
                  type="button"
                  disabled={isRunning}
                  onClick={onContinueDemo}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#FFFFFF]/22 bg-[#141414] text-[#FFFFFF] h-10 px-3 text-xs font-medium hover:bg-[#1E1E1E] disabled:opacity-45 transition-colors whitespace-nowrap"
                >
                  <Sparkles className="size-3.5 text-[#A3A3A3]" />
                  <span>Demo 1: Standard</span>
                </button>

                <button
                  type="button"
                  disabled={isRunning}
                  onClick={onContinueErrorCostDemo}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#EDA97E]/50 bg-[#0B0B0B] text-[#EDA97E] h-10 px-3 text-xs font-medium hover:bg-[#EDA97E]/12 disabled:opacity-45 transition-colors whitespace-nowrap"
                >
                  <Sparkles className="size-3.5" />
                  <span>Demo 2: Error Cost</span>
                </button>

                <button
                  type="button"
                  onClick={onEditStatement}
                  className="inline-flex items-center justify-center rounded-full border border-[#FFFFFF]/18 bg-[#1A1A1A] text-[#FFFFFF] h-10 px-3.5 text-xs font-medium hover:bg-[#FFFFFF]/10 transition-colors"
                >
                  Edit
                </button>
              </div>
            </div>
          </div>

          {/* Back Face: Deep Obsidian Contrast Card */}
          <div
            className={`absolute inset-0 flex h-full w-full flex-col justify-between overflow-hidden rounded-2xl md:rounded-[2rem] border border-[#EDA97E]/50 bg-[#0C0C0C] p-6 text-left shadow-2xl ${
              flipped ? 'pointer-events-auto' : 'pointer-events-none'
            }`}
            style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#FFFFFF]/14 pb-4">
              <div className="space-y-1">
                <div className="font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-[#A3A3A3]">
                  STAGES 01–08 · WORKFLOW MAP
                </div>
                <h3 className="font-serif text-xl font-semibold text-[#FFFFFF]">
                  Human-in-the-Loop Path
                </h3>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setFlipped(false)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#FFFFFF]/18 bg-[#161614] px-3 h-8 text-[11px] font-medium text-[#FFFFFF] hover:bg-[#1E1E1E] transition-colors"
                >
                  <RotateCw className="size-3" />
                  <span>Statement</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close statement card"
                  className="inline-flex size-8 items-center justify-center rounded-full border border-[#FFFFFF]/18 bg-[#161614] text-[#A3A3A3] hover:text-[#FFFFFF] transition-colors"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            </div>

            <div className="my-4 flex-1 overflow-y-auto space-y-2.5 pr-1">
              <div className="rounded-xl border border-[#FFFFFF]/14 bg-[#161614] p-3.5 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-[#8CC4A3]">01 · Intake</span>
                  <Bot className="size-3.5 text-[#A3A3A3]" />
                </div>
                <p className="text-xs text-[#FFFFFF]/85">
                  Extracts claim fields strictly with verbatim source quotes from your statement.
                </p>
              </div>

              <div className="rounded-xl border border-[#EDA97E]/50 bg-[#EDA97E]/10 p-3.5 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-[#EDA97E]">
                    02 · 05 · 08 · Human Gates
                  </span>
                  <UserCheck className="size-3.5 text-[#EDA97E]" />
                </div>
                <p className="text-xs text-[#FFFFFF]/90">
                  Pipeline pauses at Sensitivity Triage, Inconsistency Check, and Escalation Rules R1–R7 for your officer rationale before advancing.
                </p>
              </div>

              <div className="rounded-xl border border-[#FFFFFF]/14 bg-[#161614] p-3.5 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-[#A3A3A3]">
                    03 · 04 · 06 · 07 · Evidence &amp; QA
                  </span>
                  <Bot className="size-3.5 text-[#A3A3A3]" />
                </div>
                <p className="text-xs text-[#FFFFFF]/85">
                  Builds neutral facts, missing India insurance documents, procedural steps, and deterministic quote traceability checks.
                </p>
              </div>
            </div>

            <div className="border-t border-[#FFFFFF]/14 pt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isRunning}
                onClick={onContinueAi}
                className="flex-1 min-w-[170px] inline-flex items-center justify-center gap-2 rounded-full bg-[#FFFFFF] text-[#080808] h-10 px-4 text-xs sm:text-sm font-semibold hover:bg-[#FFFFFF]/90 disabled:opacity-45 transition-colors"
              >
                <Play className="size-3.5" />
                <span>Continue AI Workflow</span>
              </button>

              <button
                type="button"
                disabled={isRunning}
                onClick={onContinueDemo}
                className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#FFFFFF]/22 bg-[#141414] text-[#FFFFFF] h-10 px-3 text-xs font-medium hover:bg-[#1E1E1E] disabled:opacity-45 transition-colors whitespace-nowrap"
              >
                <Sparkles className="size-3.5 text-[#A3A3A3]" />
                <span>Demo 1: Standard</span>
              </button>

              <button
                type="button"
                disabled={isRunning}
                onClick={onContinueErrorCostDemo}
                className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#EDA97E]/50 bg-[#EDA97E]/12 text-[#EDA97E] h-10 px-3 text-xs font-medium hover:bg-[#EDA97E]/20 disabled:opacity-45 transition-colors whitespace-nowrap"
              >
                <Sparkles className="size-3.5" />
                <span>Demo 2: Error Cost</span>
              </button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
};
