import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import {
  WordmarkCardHero,
  WordmarkCard,
  WordmarkCardLink,
} from '../ui/wordmark-card-hero';
import { SAMPLE_CLAIMS } from '../../data/samples';
import { ScreenId } from '../../types/claim';

import cardArchiveSealImg from '../../assets/images/halo_card_archive_seal_1796924455576.jpg';
import cardMonsoonBridgeImg from '../../assets/images/halo_card_monsoon_bridge_1796924452978.jpg';
import cardDossierImg from '../../assets/images/halo_card_dossier_1796924168439.jpg';
import cardHighwayRainImg from '../../assets/images/halo_card_highway_rain_1796924453767.jpg';
import cardHospitalCorridorImg from '../../assets/images/halo_card_hospital_corridor_1796924456490.jpg';
import cardStructuralGlassImg from '../../assets/images/halo_card_structural_glass_1796924453888.jpg';
import cardAviationBaggageImg from '../../assets/images/halo_card_aviation_baggage_1796924453640.jpg';

import photoClaimantArrival from '../../assets/images/claimant_desk_arrival_1796926899445.jpg';
import photoOfficerConsult from '../../assets/images/officer_claim_consultation_1796926899872.jpg';
import photoEvidenceAudit from '../../assets/images/officer_evidence_audit_1796926899287.jpg';
import photoApprovalSeal from '../../assets/images/officer_approval_seal_1796926914292.jpg';
import photoApprovedHandshake from '../../assets/images/claim_approved_handshake_1796926899517.jpg';

interface LandingScreenProps {
  onOpenWorkspace: () => void;
  onAnchorToStatement: () => void;
  onLaunchDemo: () => void;
  onLaunchErrorCostDemo: () => void;
  onSelectSample: (statement: string) => void;
  onNavigateScreen: (screen: ScreenId) => void;
}

const STORY_DURATION_MS = 27000;

const PIPELINE_ROUND_CARDS = [
  {
    round: 'R1',
    step: '01',
    timeRange: '0.0s – 3.0s',
    stage: 'Intake & Structuring',
    actionTag: 'Claim Officer',
    humanGate: false,
    title: 'Extract claim fields & guard against injection',
    detail:
      'Structures claimant statement, audio notes, and field photos into explicit fields anchored to verbatim source quotes while scanning for prompt injection.',
    image: photoClaimantArrival,
    alt: 'Indian claimant carrying a claim folder arriving at the verification desk',
  },
  {
    round: 'R2',
    step: '02',
    timeRange: '3.0s – 6.0s',
    stage: 'Sensitivity & Triage',
    actionTag: 'Team Lead Gate',
    humanGate: true,
    title: 'Detect distress, value & legal signals',
    detail:
      'Flags emotional distress, bereavement, high value, and legal complexity, then pauses for a human Team Lead to confirm sensitive routing.',
    image: photoOfficerConsult,
    alt: 'Claim officer consulting warmly with a claimant over policy documents',
  },
  {
    round: 'R3',
    step: '03',
    timeRange: '6.0s – 9.0s',
    stage: 'Fact Summary',
    actionTag: 'Officer Verify',
    humanGate: false,
    title: 'Distill 5–8 atomic quote-grounded facts',
    detail:
      'Summarises key events and claimed amounts strictly from explicit text so the officer can mark every fact correct, edited, or wrong.',
    image: cardDossierImg,
    alt: 'Bound linen insurance dossier with brass lens and fountain pen',
  },
  {
    round: 'R4',
    step: '04',
    timeRange: '9.0s – 12.0s',
    stage: 'Missing Documents',
    actionTag: 'Checklist Review',
    humanGate: false,
    title: 'Map India insurance document checklist',
    detail:
      'Cross-references mentioned bills, discharge summaries, and FIRs against required IRDAI claim documents before requesting missing gaps.',
    image: cardHospitalCorridorImg,
    alt: 'Quiet hospital reception desk with clipped linen medical file',
  },
  {
    round: 'R5',
    step: '05',
    timeRange: '12.0s – 15.0s',
    stage: 'Inconsistency Check',
    actionTag: 'Human Judgement',
    humanGate: true,
    title: 'Surface timeline & detail conflicts neutrally',
    detail:
      'Highlights contradicting dates or amounts alongside innocent explanations and waits for the officer to judge Valid vs Not an issue.',
    image: photoEvidenceAudit,
    alt: 'Claim officer verifying receipts and dossier timelines line by line',
  },
  {
    round: 'R6',
    step: '06',
    timeRange: '15.0s – 18.0s',
    stage: 'Next Actions',
    actionTag: 'Officer Queue',
    humanGate: false,
    title: 'Propose procedural next workflow steps',
    detail:
      'Suggests targeted verification steps—licensed surveyor dispatch, hospital records check, or claimant follow-up—for officer selection.',
    image: cardHighwayRainImg,
    alt: 'Rain-slicked highway interchange representing field survey action',
  },
  {
    round: 'R7',
    step: '07',
    timeRange: '18.0s – 21.0s',
    stage: 'Guardrail & QA',
    actionTag: 'Fidelity Audit',
    humanGate: false,
    title: 'Deterministic quote trace & Auditor AI scan',
    detail:
      'Verifies 100% quote traceability, blocks verdict words like approve or deny, and scores faithfulness before any routing proceeds.',
    image: cardArchiveSealImg,
    alt: 'Archival policy ledger representing deterministic QA and guardrail checks',
  },
  {
    round: 'R8',
    step: '08',
    timeRange: '21.0s – 24.0s',
    stage: 'Escalation Engine',
    actionTag: 'Human Sign-Off Gate',
    humanGate: true,
    title: 'Run 8-rule checklist & lock reviewer route',
    detail:
      'Applies fixed deterministic rules (R1–R7) and checklist verification (R8), requiring human confirmation before dispatch starts.',
    image: photoApprovalSeal,
    alt: 'Claim officer pressing a formal seal onto an audited dossier',
  },
  {
    round: 'R9',
    step: '09',
    timeRange: '24.0s – 27.0s',
    stage: 'Automated Mail',
    actionTag: '15s Countdown ✓',
    humanGate: false,
    title: 'Guardrail-checked summary & email dispatch',
    detail:
      'Drafts a neutral reviewer brief, validates it against forbidden terms, and auto-dispatches after a 15-second officer review countdown.',
    image: photoApprovedHandshake,
    alt: 'Claimant shaking hands with a claim officer after verified completion',
  },
].map((item, idx, arr) => {
  const angleRad = ((-90 + (idx * 360) / arr.length) * Math.PI) / 180;
  const topPct = (50 + 50 * Math.sin(angleRad)).toFixed(1);
  const leftPct = (50 + 50 * Math.cos(angleRad)).toFixed(1);
  return {
    ...item,
    topPct: `${topPct}%`,
    leftPct: `${leftPct}%`,
  };
});

const HERO_WORDMARK_CARDS: WordmarkCard[] = [
  {
    name: 'Intake Desk',
    role: 'Stage 1 · Intake',
    place: 'Claimant submits folder',
    photo: photoClaimantArrival,
    story: 'Stage 1 (Intake): Claimant arrives with folder & statement; AI structures key entities with verbatim quotes.',
  },
  {
    name: 'Care Triage',
    role: 'Stage 2 · Triage',
    place: 'Officer empathy & urgency',
    photo: photoOfficerConsult,
    story: 'Stage 2 (Triage): Human Lead reviews distress signals and confirms empathetic handling tier.',
  },
  {
    name: 'Fact Anchor',
    role: 'Stage 3 · Facts',
    place: 'Line-by-line citations',
    photo: cardDossierImg,
    story: 'Stage 3 (Fact Summary): Every extracted date, rupee amount, and policy detail stays locked to source text.',
  },
  {
    name: 'Proof Bills',
    role: 'Stage 4 · Documents',
    place: 'Hospital & policy docs',
    photo: cardHospitalCorridorImg,
    story: 'Stage 4 (Checklist): Medical discharge summaries, FIRs, and bills verified before requesting gaps.',
  },
  {
    name: 'Conflict Audit',
    role: 'Stage 5 · Conflicts',
    place: 'Officer reviews alerts',
    photo: photoEvidenceAudit,
    story: 'Stage 5 (Inconsistencies): Date or billing mismatches are flagged neutrally for human officer judgement.',
  },
  {
    name: 'Field Survey',
    role: 'Stage 6 · Actions',
    place: 'Incident & site proof',
    photo: cardHighwayRainImg,
    story: 'Stage 6 (Next Actions): Physical site survey, repair validation, or medical review steps queued.',
  },
  {
    name: 'QA Fidelity',
    role: 'Stage 7 · QA Auditor',
    place: 'Zero-hallucination audit',
    photo: cardArchiveSealImg,
    story: 'Stage 7 (QA Auditor): Automated fidelity check confirms zero unsupported claims or silent assumptions.',
  },
  {
    name: 'Guardrails',
    role: 'Stage 8 · R1–R7 Rules',
    place: 'Official officer seal',
    photo: photoApprovalSeal,
    story: 'Stage 8 (Guardrails): Deterministic IRDAI escalation rules (R1–R7) applied before officer sign-off.',
  },
  {
    name: 'Approved Claim',
    role: 'Stage 9 · Dispatch',
    place: 'Settled with clarity',
    photo: photoApprovedHandshake,
    story: 'Stage 9 (Approval & Dispatch): Claim officer authorizes settlement and delivers verified closure.',
  },
];

const CAPABILITY_PILLARS = [
  {
    index: '01',
    title: 'Explicit Intake & Citation Extraction',
    detail:
      'Captures claimant statements, multilingual audio transcripts, and field photographs while grounding every extracted field with a verbatim source quote.',
    meta: 'Stages 1 – 4 · Zero fabrication',
    image: cardArchiveSealImg,
    imageAlt: 'Archival cream policy ledger with brass divider and amber prism',
  },
  {
    index: '02',
    title: 'Deterministic Escalation Guardrails',
    detail:
      'Cross-checks claims against seven fixed IRDAI rules (R1–R7), flags contradictory timelines, and locks high-sensitivity cases for Lead review.',
    meta: 'Stage 5 & Stage 8 · Fixed rule engine',
    image: cardMonsoonBridgeImg,
    imageAlt: 'Coastal cable-stayed bridge in monsoon rain at twilight',
  },
  {
    index: '03',
    title: 'Human-Only Settlement Authority',
    detail:
      'AI structures facts, checklists, and QA audits, but human officers hold exclusive decision authority with mandatory two-round verification.',
    meta: 'Human Gates & Stage 9 Dispatch',
    image: cardDossierImg,
    imageAlt: 'Bound linen insurance dossier with brass lens and fountain pen',
  },
];

const SAMPLE_CARD_IMAGES: Record<string, { src: string; alt: string }> = {
  A: {
    src: cardHighwayRainImg,
    alt: 'Rain-slicked Mumbai elevated highway interchange at twilight',
  },
  B: {
    src: cardHospitalCorridorImg,
    alt: 'Quiet hospital reception desk with clipped linen medical file',
  },
  C: {
    src: cardStructuralGlassImg,
    alt: 'Fractured structural atrium glass reflecting sunset light',
  },
  D: {
    src: cardAviationBaggageImg,
    alt: 'Minimalist airport concourse with solitary suitcase overlooking runway lights',
  },
};

const ORBIT_SVG_RADIUS = 48;
const ORBIT_SVG_CIRCUMFERENCE = 2 * Math.PI * ORBIT_SVG_RADIUS;

export const LandingScreen: React.FC<LandingScreenProps> = ({
  onOpenWorkspace,
  onAnchorToStatement,
  onLaunchDemo,
  onLaunchErrorCostDemo,
  onSelectSample,
  onNavigateScreen,
}) => {
  // Non-looping 10-card storyboard playback state
  const storySectionRef = useRef<HTMLDivElement | null>(null);
  const [storyElapsedMs, setStoryElapsedMs] = useState<number>(0);
  const [isStoryPlaying, setIsStoryPlaying] = useState<boolean>(false);
  const hasStartedStoryRef = useRef<boolean>(false);

  // Start the 25-second 10-card story once when the circular story section enters view (never loops)
  useEffect(() => {
    const el = storySectionRef.current;
    if (!el || hasStartedStoryRef.current) return;

    const io = new IntersectionObserver(
      (entries) => {
        if (!hasStartedStoryRef.current && entries.some((entry) => entry.isIntersecting)) {
          hasStartedStoryRef.current = true;
          setIsStoryPlaying(true);
        }
      },
      { threshold: 0.25 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Linear 25.0s playback advancing from 0ms to 25000ms once without looping
  useEffect(() => {
    if (!isStoryPlaying) return;
    if (storyElapsedMs >= STORY_DURATION_MS) {
      setIsStoryPlaying(false);
      return;
    }

    let rafId = 0;
    const startOffset = storyElapsedMs;
    const startedAt = performance.now();

    const tick = (now: number) => {
      const next = Math.min(STORY_DURATION_MS, startOffset + (now - startedAt));
      setStoryElapsedMs(next);
      if (next < STORY_DURATION_MS) {
        rafId = requestAnimationFrame(tick);
      } else {
        setIsStoryPlaying(false);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isStoryPlaying, storyElapsedMs]);

  const storyCompleted = storyElapsedMs >= STORY_DURATION_MS;
  const activeCardIdx = Math.min(
    PIPELINE_ROUND_CARDS.length - 1,
    Math.floor((storyElapsedMs / STORY_DURATION_MS) * PIPELINE_ROUND_CARDS.length),
  );
  const activeCard = PIPELINE_ROUND_CARDS[activeCardIdx];
  const progressFraction = Math.min(1, storyElapsedMs / STORY_DURATION_MS);
  const orbitStrokeDashoffset = ORBIT_SVG_CIRCUMFERENCE * (1 - progressFraction);

  const handleSelectStoryCard = (idx: number) => {
    hasStartedStoryRef.current = true;
    setIsStoryPlaying(false);
    // Position playhead inside the selected round's 3.0s slice (at R9, lock to 27.0s complete)
    if (idx === PIPELINE_ROUND_CARDS.length - 1) {
      setStoryElapsedMs(STORY_DURATION_MS);
    } else {
      setStoryElapsedMs(idx * (STORY_DURATION_MS / PIPELINE_ROUND_CARDS.length) + 400);
    }
  };

  const handleReplayStory = () => {
    hasStartedStoryRef.current = true;
    setStoryElapsedMs(0);
    setIsStoryPlaying(true);
  };

  const handleTogglePlayPause = () => {
    hasStartedStoryRef.current = true;
    if (storyCompleted) {
      setStoryElapsedMs(0);
      setIsStoryPlaying(true);
      return;
    }
    setIsStoryPlaying((prev) => !prev);
  };

  const heroLinks: WordmarkCardLink[] = [
    {
      label: 'Workspace',
      href: '#claim-statement-input',
      onClick: onAnchorToStatement,
    },
    {
      label: 'All 9 Rounds',
      href: '#approval-loop',
      onClick: () => {
        document
          .getElementById('approval-loop')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      },
    },
    {
      label: 'Process Map',
      href: '#process-map',
      onClick: () => {
        onNavigateScreen('process-map');
      },
    },
    {
      label: 'Quality',
      href: '#quality',
      onClick: () => {
        onNavigateScreen('quality');
      },
    },
    {
      label: 'Prompts',
      href: '#prompts',
      onClick: () => {
        onNavigateScreen('prompts');
      },
    },
  ];

  return (
    <div className="bg-[#080808] text-[#FFFFFF]">
      {/* Wordmark Card Hero with "Structuring LiFe" & 3D Curled ClaimCards */}
      <WordmarkCardHero
        height="100svh"
        word="Structuring LiFe"
        lines={['Structuring', 'LiFe']}
        topLabel="ClaimLens · HITL"
        links={heroLinks}
        cards={HERO_WORDMARK_CARDS}
        field="rgb(237, 169, 126)"
        type="#FFFFFF"
        note="ClaimLens structures claimant statements across nine auditable stages—keeping human claim officers in sole authority from intake to approval."
        ctaLabel="Claim Statement"
        ctaHref="#claim-statement-input"
        onCtaClick={onAnchorToStatement}
        onSelectCard={(_card, idx) => {
          handleSelectStoryCard(Math.min(PIPELINE_ROUND_CARDS.length - 1, idx));
          document
            .getElementById('approval-loop')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
      />

      {/* Below-the-Fold 10-Card 6-Second Circular Story & Architectural Overview */}
      <section
        id="architecture"
        className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 space-y-20"
      >
        {/* Proposition & Direct Anchor Entry Bar */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end border-b border-[#FFFFFF]/14 pb-12">
          <div className="lg:col-span-7 space-y-4">
            <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#A3A3A3]">
              Human-in-the-Loop Claim Verification · India General Insurance
            </div>
            <h2 className="font-serif text-3xl sm:text-5xl font-medium tracking-[-0.03em] leading-[1.06] text-[#FFFFFF] max-w-2xl">
              Every extracted fact anchored to verbatim claimant evidence.
            </h2>
          </div>

          <div className="lg:col-span-5 space-y-5">
            <p className="text-sm sm:text-base text-[#A3A3A3] leading-relaxed">
              ClaimLens runs raw intake narratives, regional voice notes, and field
              evidence photographs across nine transparent stages—stopping for mandatory
              officer sign-off before any escalation or notification leaves the desk.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <a
                href="#claim-statement-input"
                onClick={(e) => {
                  e.preventDefault();
                  onAnchorToStatement();
                }}
                className="group inline-flex items-center gap-2.5 rounded-full bg-[#FFFFFF] py-1 pl-5 pr-1 text-sm font-semibold text-[#080808] hover:bg-[#EAEAEA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Go to Claimant Statement</span>
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#080808] text-[#FFFFFF] transition-transform group-hover:scale-105">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </a>

              <button
                type="button"
                onClick={onLaunchDemo}
                className="inline-flex items-center gap-2 rounded-full border border-[#FFFFFF]/22 bg-[#111111] px-5 h-11 text-sm font-medium text-[#FFFFFF] hover:border-[#FFFFFF]/50 hover:bg-[#1A1A1A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 text-[#FFFFFF]" />
                <span>Demo 1: Standard (≤2m)</span>
              </button>

              <button
                type="button"
                onClick={onLaunchErrorCostDemo}
                className="inline-flex items-center gap-2 rounded-full border border-[#EDA97E]/50 bg-[#EDA97E]/12 px-5 h-11 text-sm font-medium text-[#EDA97E] hover:bg-[#EDA97E]/22 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 text-[#EDA97E]" />
                <span>Demo 2: Error Cost</span>
              </button>
            </div>
          </div>
        </div>

        {/* All 9 Rounds Circular Pipeline Loop (R1–R9) */}
        <div
          id="approval-loop"
          ref={storySectionRef}
          className="rounded-3xl border border-[#FFFFFF]/14 bg-[#0C0C0C] p-6 sm:p-10 lg:p-14"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            {/* Circular 9-Round Orbital Stage */}
            <div className="lg:col-span-7 flex flex-col items-center justify-center py-8 sm:py-10">
              <div className="relative w-[290px] h-[290px] sm:w-[410px] sm:h-[410px] lg:w-[460px] lg:h-[460px] flex items-center justify-center">
                {/* Base dashed orbital guide */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full border border-dashed border-[#FFFFFF]/18"
                />
                {/* Non-looping 0% -> 100% apricot progress ring synced to the 27.0s 9-round loop */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 100 100"
                  className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
                >
                  <circle
                    cx="50"
                    cy="50"
                    r={ORBIT_SVG_RADIUS}
                    fill="none"
                    stroke="rgba(237, 169, 126, 0.72)"
                    strokeWidth="0.75"
                    strokeLinecap="round"
                    strokeDasharray={ORBIT_SVG_CIRCUMFERENCE}
                    strokeDashoffset={orbitStrokeDashoffset}
                  />
                </svg>

                {/* Center Spotlight Circular Portrait */}
                <div className="relative z-10 flex flex-col items-center text-center">
                  <div className="relative w-40 h-40 sm:w-52 sm:h-52 lg:w-56 lg:h-56 rounded-full overflow-hidden border-2 border-[#EDA97E]/85 bg-[#141414] shadow-[0_0_55px_rgba(237,169,126,0.18)]">
                    <img
                      key={activeCard.round}
                      src={activeCard.image}
                      alt={activeCard.alt}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-top transition-opacity duration-500"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />
                    <div className="absolute inset-x-0 bottom-3.5 px-3 text-center space-y-0.5">
                      <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#EDA97E]">
                        {activeCard.round} · {activeCard.actionTag}
                      </div>
                      <div className="font-serif text-xs sm:text-sm font-medium text-[#FFFFFF] leading-tight">
                        {activeCard.stage}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 9 Circular Round Medallions Around the Ring (40° intervals: R1–R9) */}
                {PIPELINE_ROUND_CARDS.map((item, idx) => {
                  const isActive = idx === activeCardIdx;
                  const isVisited = idx < activeCardIdx || storyCompleted;
                  return (
                    <button
                      key={item.round}
                      type="button"
                      aria-label={`Round ${item.round}: ${item.stage}`}
                      onClick={() => handleSelectStoryCard(idx)}
                      style={{ top: item.topPct, left: item.leftPct }}
                      className="group absolute -translate-x-1/2 -translate-y-1/2 z-20 rounded-full transition-all duration-300 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EDA97E]"
                    >
                      <div
                        className={`relative w-12 h-12 sm:w-16 sm:h-16 lg:w-[70px] lg:h-[70px] rounded-full overflow-hidden border-2 transition-all duration-300 bg-[#141414] ${
                          isActive
                            ? 'border-[#EDA97E] scale-115 shadow-[0_0_26px_rgba(237,169,126,0.45)]'
                            : isVisited
                              ? 'border-[#8CC4A3]/75 opacity-95 hover:scale-105'
                              : item.humanGate
                                ? 'border-[#EDA97E]/45 opacity-80 hover:opacity-100 hover:border-[#EDA97E] hover:scale-105'
                                : 'border-[#FFFFFF]/25 opacity-65 hover:opacity-100 hover:border-[#FFFFFF]/70 hover:scale-105'
                        }`}
                      >
                        <img
                          src={item.image}
                          alt={item.alt}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover object-top"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                        <span
                          className={`absolute bottom-0.5 left-1/2 -translate-x-1/2 font-mono text-[9px] sm:text-[10px] font-semibold tabular-nums ${
                            isActive
                              ? 'text-[#EDA97E]'
                              : isVisited
                                ? 'text-[#8CC4A3]'
                                : 'text-[#FFFFFF]/90'
                          }`}
                        >
                          {item.round}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Single-Pass 27.0s 9-Round Playback Bar & Controls */}
              <div className="mt-10 w-full max-w-md space-y-3">
                <div className="grid grid-cols-9 gap-1.5">
                  {PIPELINE_ROUND_CARDS.map((card, idx) => {
                    const isDone = idx < activeCardIdx || storyCompleted;
                    const isCurrent = idx === activeCardIdx && !storyCompleted;
                    return (
                      <button
                        key={card.round}
                        type="button"
                        aria-label={`Jump to ${card.round}: ${card.stage}`}
                        onClick={() => handleSelectStoryCard(idx)}
                        className={`h-1.5 rounded-full transition-colors cursor-pointer ${
                          isDone
                            ? 'bg-[#8CC4A3]'
                            : isCurrent
                              ? 'bg-[#EDA97E]'
                              : 'bg-[#FFFFFF]/15 hover:bg-[#FFFFFF]/35'
                        }`}
                      />
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] uppercase tracking-[0.16em] text-[#A3A3A3]">
                  <span className="tabular-nums text-[#FFFFFF]">
                    {(storyElapsedMs / 1000).toFixed(1)}s / 27.0s ·{' '}
                    {storyCompleted ? 'All 9 Rounds ✓' : `${activeCard.round} (Stage ${Number(activeCard.step)} / 9)`}
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleTogglePlayPause}
                      className="inline-flex items-center gap-1.5 text-[#EDA97E] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                    >
                      {isStoryPlaying ? (
                        <>
                          <Pause className="w-3.5 h-3.5" />
                          <span>Pause</span>
                        </>
                      ) : storyCompleted ? (
                        <>
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Replay 9 Rounds</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" />
                          <span>Play 9 Rounds</span>
                        </>
                      )}
                    </button>
                    {!storyCompleted && storyElapsedMs > 0 && (
                      <button
                        type="button"
                        onClick={handleReplayStory}
                        className="inline-flex items-center gap-1 text-[#A3A3A3] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Restart</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Narrative & All 9 Rounds Selector (R1–R9) */}
            <div className="lg:col-span-5 space-y-6">
              <div className="space-y-3">
                <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#EDA97E]">
                  All 9 Rounds · R1 through R9
                </div>
                <h3 className="font-serif text-2xl sm:text-4xl font-medium tracking-[-0.025em] leading-[1.1] text-[#FFFFFF]">
                  Nine auditable rounds from intake to dispatch.
                </h3>
                <p className="text-sm text-[#A3A3A3] leading-relaxed">
                  Every claim moves sequentially through all nine ClaimLens rounds—pausing
                  at mandatory human gates in R2, R5, and R8 before final mail dispatch in R9.
                </p>
              </div>

              {/* Active Round Spotlight Detail */}
              <div className="rounded-2xl border border-[#EDA97E]/40 bg-[#111111] p-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="font-mono text-xs sm:text-sm uppercase tracking-[0.18em] text-[#EDA97E]">
                    Round {activeCard.round} · Stage {Number(activeCard.step)} / 9
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-mono text-xs ${
                      activeCard.humanGate ? 'text-[#EDA97E]' : 'text-[#8CC4A3]'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{activeCard.actionTag}</span>
                  </span>
                </div>
                <div className="font-serif text-xl sm:text-2xl font-medium text-[#FFFFFF]">
                  {activeCard.stage}: {activeCard.title}
                </div>
                <p className="text-sm sm:text-base text-[#A3A3A3] leading-relaxed">
                  {activeCard.detail}
                </p>
              </div>

              {/* All 9 Clickable Rounds (3 rows of 3: R1–R9) */}
              <div className="grid grid-cols-3 gap-3 sm:gap-3.5">
                {PIPELINE_ROUND_CARDS.map((item, idx) => {
                  const isActive = idx === activeCardIdx;
                  const isDone = idx < activeCardIdx || storyCompleted;
                  return (
                    <button
                      key={item.round}
                      type="button"
                      onClick={() => handleSelectStoryCard(idx)}
                      className={`flex flex-col items-center gap-1.5 rounded-xl p-2.5 sm:p-3 border transition-colors cursor-pointer ${
                        isActive
                          ? 'border-[#EDA97E] bg-[#191919]'
                          : isDone
                            ? 'border-[#8CC4A3]/40 bg-[#111111]'
                            : 'border-[#FFFFFF]/12 bg-[#111111]/60 hover:border-[#FFFFFF]/35'
                      }`}
                    >
                      <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-full overflow-hidden border border-[#FFFFFF]/25">
                        <img
                          src={item.image}
                          alt={item.alt}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover object-top"
                        />
                      </span>
                      <span
                        className={`font-mono text-xs sm:text-sm font-semibold tabular-nums ${
                          isActive
                            ? 'text-[#EDA97E]'
                            : isDone
                              ? 'text-[#8CC4A3]'
                              : 'text-[#FFFFFF]'
                        }`}
                      >
                        {item.round}
                      </span>
                      <span className="font-mono text-[11px] text-[#A3A3A3] truncate max-w-full">
                        {item.stage}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* 3-Column Capability Architecture with Editorial Photography */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-10">
          {CAPABILITY_PILLARS.map((pillar) => (
            <div
              key={pillar.index}
              className="group rounded-2xl md:rounded-[1.75rem] border border-[#FFFFFF]/14 bg-[#111111] overflow-hidden flex flex-col justify-between"
            >
              <div className="relative h-52 w-full overflow-hidden bg-[#181818]">
                <img
                  src={pillar.image}
                  alt={pillar.imageAlt}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#111111] via-[#111111]/25 to-transparent" />
                <div className="absolute left-5 bottom-3 font-mono text-sm tabular-nums text-[#EDA97E]">
                  {pillar.index}
                </div>
              </div>

              <div className="p-6 sm:p-8 pt-4 flex-1 flex flex-col justify-between gap-6">
                <div className="space-y-3.5">
                  <h3 className="font-serif text-2xl font-medium tracking-[-0.02em] text-[#FFFFFF]">
                    {pillar.title}
                  </h3>
                  <p className="text-base text-[#A3A3A3] leading-relaxed">
                    {pillar.detail}
                  </p>
                </div>
                <div className="pt-4 border-t border-[#FFFFFF]/10 flex items-center justify-between gap-2">
                  <span className="font-mono text-xs sm:text-sm text-[#A3A3A3]">
                    {pillar.meta}
                  </span>
                  <a
                    href="#claim-statement-input"
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenWorkspace();
                      onAnchorToStatement();
                    }}
                    className="text-sm font-medium text-[#FFFFFF] hover:text-[#EDA97E] transition-colors whitespace-nowrap"
                  >
                    Open desk →
                  </a>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Quick-Launch Sample Dossiers with Photographic Headers */}
        <div className="space-y-7">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <div className="font-mono text-xs uppercase tracking-[0.22em] text-[#A3A3A3]">
                Fictional Bench Cases
              </div>
              <h3 className="mt-1.5 font-serif text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-[#FFFFFF]">
                Launch a sample dossier directly in the workspace
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateScreen('process-map')}
              className="inline-flex items-center gap-2 text-sm font-medium text-[#EDA97E] hover:text-[#FFFFFF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Inspect 9-Stage Governance Map</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-7 lg:gap-8">
            {SAMPLE_CLAIMS.slice(0, 4).map((sample) => {
              const photo = SAMPLE_CARD_IMAGES[sample.id];
              return (
                <a
                  key={sample.id}
                  href="#claim-statement-input"
                  onClick={(e) => {
                    e.preventDefault();
                    onSelectSample(sample.statement);
                  }}
                  className="group text-left rounded-2xl border border-[#FFFFFF]/14 bg-[#111111] overflow-hidden hover:border-[#FFFFFF]/45 hover:bg-[#171717] transition-colors flex flex-col justify-between cursor-pointer"
                >
                  <div className="relative h-44 w-full overflow-hidden bg-[#181818]">
                    {photo && (
                      <img
                        src={photo.src}
                        alt={photo.alt}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.04]"
                      />
                    )}
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#111111] via-[#111111]/30 to-transparent" />
                    <div className="absolute left-4 bottom-2.5 font-mono text-xs text-[#FFFFFF]/90">
                      {sample.category} · Sample {sample.id}
                    </div>
                  </div>

                  <div className="p-6 pt-3.5 flex-1 flex flex-col justify-between gap-5">
                    <div className="space-y-2.5">
                      <div className="font-serif text-lg sm:text-xl font-medium text-[#FFFFFF] group-hover:text-white leading-snug">
                        {sample.shortTitle}
                      </div>
                      <p className="text-sm text-[#A3A3A3] line-clamp-3 leading-relaxed">
                        {sample.statement}
                      </p>
                    </div>
                    <div className="inline-flex items-center gap-1.5 text-sm font-medium text-[#EDA97E] group-hover:text-[#FFFFFF]">
                      <span>Load in statement desk</span>
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </div>
                </a>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};

