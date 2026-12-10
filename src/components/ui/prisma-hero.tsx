"use client";

import React, { useRef, useState } from "react";
import { motion, useInView, useReducedMotion } from "motion/react";
import { ArrowRight } from "lucide-react";

const DEFAULT_HERO_IMAGE =
  "/src/assets/images/prisma_claimlens_hero_1796922658890.jpg";

/* ---------------- WordsPullUp ---------------- */
interface WordsPullUpProps {
  text: string;
  className?: string;
  showAsterisk?: boolean;
  style?: React.CSSProperties;
}

export const WordsPullUp = ({
  text,
  className = "",
  showAsterisk = false,
  style,
}: WordsPullUpProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true });
  const reducedMotion = Boolean(useReducedMotion());
  const words = text.split(" ");

  return (
    <div ref={ref} className={`inline-flex flex-wrap ${className}`} style={style}>
      {words.map((word, i) => {
        const isLast = i === words.length - 1;
        return (
          <motion.span
            key={i}
            initial={reducedMotion ? false : { y: 20, opacity: 0 }}
            animate={isInView || reducedMotion ? { y: 0, opacity: 1 } : {}}
            transition={
              reducedMotion
                ? { duration: 0 }
                : { duration: 0.6, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }
            }
            className="inline-block relative"
            style={{ marginRight: isLast ? 0 : "0.25em" }}
          >
            {word}
            {showAsterisk && isLast && (
              <span className="absolute top-[0.65em] -right-[0.3em] text-[0.31em]">
                *
              </span>
            )}
          </motion.span>
        );
      })}
    </div>
  );
};

/* ---------------- WordsPullUpMultiStyle ---------------- */
interface Segment {
  text: string;
  className?: string;
}

interface WordsPullUpMultiStyleProps {
  segments: Segment[];
  className?: string;
  style?: React.CSSProperties;
}

export const WordsPullUpMultiStyle = ({
  segments,
  className = "",
  style,
}: WordsPullUpMultiStyleProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true });
  const reducedMotion = Boolean(useReducedMotion());

  const words: { word: string; className?: string }[] = [];
  segments.forEach((seg) => {
    seg.text.split(" ").forEach((w) => {
      if (w) words.push({ word: w, className: seg.className });
    });
  });

  return (
    <div
      ref={ref}
      className={`inline-flex flex-wrap justify-center ${className}`}
      style={style}
    >
      {words.map((w, i) => (
        <motion.span
          key={i}
          initial={reducedMotion ? false : { y: 20, opacity: 0 }}
          animate={isInView || reducedMotion ? { y: 0, opacity: 1 } : {}}
          transition={
            reducedMotion
              ? { duration: 0 }
              : { duration: 0.6, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }
          }
          className={`inline-block ${w.className ?? ""}`}
          style={{ marginRight: "0.25em" }}
        >
          {w.word}
        </motion.span>
      ))}
    </div>
  );
};

/* ---------------- Hero ---------------- */
export interface PrismaHeroNavItem {
  label: string;
  onClick?: () => void;
  active?: boolean;
}

export interface PrismaHeroProps {
  title?: string;
  showAsterisk?: boolean;
  kicker?: string;
  description?: string;
  ctaLabel?: string;
  onCtaClick?: () => void;
  secondaryActions?: React.ReactNode;
  navItems?: PrismaHeroNavItem[];
  showNav?: boolean;
  imageSrc?: string;
  imageAlt?: string;
  videoSrc?: string;
  compact?: boolean;
  className?: string;
}

const DEFAULT_NAV_ITEMS: PrismaHeroNavItem[] = [
  { label: "Our story" },
  { label: "Collective" },
  { label: "Workshops" },
  { label: "Programs" },
  { label: "Inquiries" },
];

const PrismaHero = ({
  title = "ClaimLens",
  showAsterisk = true,
  kicker,
  description = "ClaimLens structures claimant testimony across nine verifiable stages while keeping human officers in sole authority over every insurance outcome.",
  ctaLabel = "Open Intake Desk",
  onCtaClick,
  secondaryActions,
  navItems = DEFAULT_NAV_ITEMS,
  showNav = false,
  imageSrc = DEFAULT_HERO_IMAGE,
  imageAlt = "Refracted amber light through glass prisms across an archival evidence desk",
  videoSrc,
  compact = false,
  className = "",
}: PrismaHeroProps) => {
  const reducedMotion = Boolean(useReducedMotion());
  const [mediaError, setMediaError] = useState(false);

  return (
    <section
      className={`w-full ${
        compact
          ? "min-h-[460px] h-[calc(100vh-5.5rem)] max-h-[680px]"
          : "h-screen"
      } ${className}`}
    >
      <div className="relative h-full w-full overflow-hidden rounded-2xl md:rounded-[2rem] border border-[#FFFFFF]/14 bg-[#0B0B0B]">
        {/* Atmospheric background media */}
        {videoSrc && !mediaError ? (
          <video
            autoPlay
            loop
            muted
            playsInline
            onError={() => setMediaError(true)}
            className="absolute inset-0 h-full w-full object-cover"
            src={videoSrc}
          />
        ) : !mediaError ? (
          <img
            src={imageSrc}
            alt={imageAlt}
            referrerPolicy="no-referrer"
            onError={() => setMediaError(true)}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-85"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(ellipse_at_35%_40%,rgba(255, 255, 255,0.16),rgba(217, 136, 91,0.1)_40%,#080808_78%)]"
          />
        )}

        {/* Noise overlay */}
        <div className="noise-overlay pointer-events-none absolute inset-0 opacity-[0.45] mix-blend-overlay" />

        {/* Gradient contrast scrim */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/45 via-black/25 to-black/85" />

        {/* Optional centered top black dock navbar */}
        {showNav && navItems.length > 0 && (
          <nav className="absolute left-1/2 top-0 z-20 -translate-x-1/2">
            <div className="flex items-center gap-3 rounded-b-2xl bg-black px-4 py-2 sm:gap-6 md:gap-10 md:rounded-b-3xl md:px-8">
              {navItems.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.onClick}
                  className="text-[11px] sm:text-xs md:text-sm transition-colors whitespace-nowrap shrink-0"
                  style={{
                    color: item.active
                      ? "#FFFFFF"
                      : "rgba(255, 255, 255, 0.72)",
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </nav>
        )}

        {/* Hero content */}
        <div className="absolute bottom-0 left-0 right-0 z-10 px-5 pb-6 sm:px-8 sm:pb-8 md:px-10 md:pb-10">
          <div className="grid grid-cols-12 items-end gap-6">
            <div className="col-span-12 lg:col-span-8 space-y-2">
              {kicker && (
                <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#FFFFFF]/75">
                  {kicker}
                </div>
              )}
              <h1
                className="font-sans font-medium leading-[0.86] tracking-[-0.065em] text-[15vw] sm:text-[13vw] md:text-[11vw] lg:text-[8.5vw] xl:text-[7.5vw]"
                style={{ color: "#FFFFFF" }}
              >
                <WordsPullUp text={title} showAsterisk={showAsterisk} />
              </h1>
            </div>

            <div className="col-span-12 flex flex-col gap-5 pb-1 lg:col-span-4 lg:pb-2">
              <motion.p
                initial={reducedMotion ? false : { y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={
                  reducedMotion
                    ? { duration: 0 }
                    : { duration: 0.8, delay: 0.35, ease: [0.16, 1, 0.3, 1] }
                }
                className="text-xs sm:text-sm md:text-[15px] text-[#FFFFFF]/82"
                style={{ lineHeight: 1.45 }}
              >
                {description}
              </motion.p>

              <motion.div
                initial={reducedMotion ? false : { y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={
                  reducedMotion
                    ? { duration: 0 }
                    : { duration: 0.8, delay: 0.5, ease: [0.16, 1, 0.3, 1] }
                }
                className="flex flex-wrap items-center gap-3"
              >
                <button
                  type="button"
                  onClick={onCtaClick}
                  className="group inline-flex items-center gap-2.5 self-start rounded-full bg-[#FFFFFF] py-1 pl-5 pr-1 text-sm font-semibold text-black transition-all hover:gap-3.5 hover:bg-[#EAEAEA] sm:text-base whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF]/60"
                >
                  <span>{ctaLabel}</span>
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-black transition-transform group-hover:scale-105 sm:h-10 sm:w-10">
                    <ArrowRight
                      className="h-4 w-4"
                      style={{ color: "#FFFFFF" }}
                    />
                  </span>
                </button>
                {secondaryActions}
              </motion.div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export { PrismaHero };
export default PrismaHero;
