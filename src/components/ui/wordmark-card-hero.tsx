"use client"

import * as React from "react"
import { useEffect, useRef, useState } from "react"

import photoClaimantArrival from "../../assets/images/claimant_desk_arrival_1796926899445.jpg"
import photoOfficerConsult from "../../assets/images/officer_claim_consultation_1796926899872.jpg"
import cardDossierImg from "../../assets/images/halo_card_dossier_1796924168439.jpg"
import cardHospitalCorridorImg from "../../assets/images/halo_card_hospital_corridor_1796924456490.jpg"
import photoEvidenceAudit from "../../assets/images/officer_evidence_audit_1796926899287.jpg"
import cardHighwayRainImg from "../../assets/images/halo_card_highway_rain_1796924453767.jpg"
import cardArchiveSealImg from "../../assets/images/halo_card_archive_seal_1796924455576.jpg"
import photoApprovalSeal from "../../assets/images/officer_approval_seal_1796926914292.jpg"
import photoApprovedHandshake from "../../assets/images/claim_approved_handshake_1796926899517.jpg"

/**
 * Wordmark Card Hero
 * The name, huge and edge to edge, on one saturated field, with the product layered on top:
 * curled obsidian dossier cards casting long shadows across the letters.
 * Supports 3-card or 9+ stage storyline fans with interactive hover/click inspection.
 */

export type WordmarkCard = {
  name: string
  role: string
  place: string
  photo: string
  story?: string
}

export type WordmarkCardLink = {
  label: string
  href: string
  onClick?: () => void
}

export type WordmarkCardHeroProps = {
  /** The wordmark. On narrow screens it breaks into `lines` if given. */
  word?: string
  lines?: [string, string]
  topLabel?: string
  links?: WordmarkCardLink[]
  secondaryAction?: { label: string; onClick: () => void }
  note?: string
  ctaLabel?: string
  ctaHref?: string
  onCtaClick?: () => void
  onSelectCard?: (card: WordmarkCard, index: number) => void
  cards?: WordmarkCard[]
  field?: string
  type?: string
  height?: string | number
  className?: string
}

const STRIPS = 7

const CSS =
  ".wch-root{position:relative;width:100%;overflow:hidden;container-type:size;background:var(--wch-field);color:#0A0A0A;font-family:'Plus Jakarta Sans',ui-sans-serif,system-ui,sans-serif;isolation:isolate}" +
  ".wch-root *{box-sizing:border-box}" +
  ".wch-root img{max-width:none;display:block}" +
  ".wch-top{position:absolute;top:clamp(12px,2cqh,22px);left:var(--wch-g);right:var(--wch-g);display:flex;align-items:center;justify-content:space-between;gap:16px;font-size:12px;font-weight:500;z-index:8;color:#0A0A0A}" +
  ".wch-top nav{display:flex;align-items:center;gap:clamp(10px,1.6cqw,22px);flex-wrap:wrap;justify-content:flex-end}" +
  ".wch-top a,.wch-top button{color:inherit;text-decoration:none;opacity:.88;background:none;border:0;font:inherit;padding:4px 0;cursor:pointer;white-space:nowrap;flex-shrink:0}" +
  ".wch-top a:hover,.wch-top button:hover{opacity:1;text-decoration:underline;text-underline-offset:4px}" +
  ".wch-top a:focus-visible,.wch-top button:focus-visible{outline:2px solid #0A0A0A;outline-offset:3px;border-radius:3px;opacity:1}" +
  ".wch-mark{position:absolute;left:0;right:0;top:calc(clamp(12px,2cqh,22px) + 28px);z-index:1;display:flex;flex-direction:column;gap:0;padding:0 clamp(8px,1.2cqw,18px)}" +
  ".wch-line{display:block;width:100%;height:auto;overflow:visible;clip-path:inset(-4% 0 -8% 0)}" +
  ".wch-line text{font-family:Anton,'Bebas Neue',Impact,sans-serif;fill:var(--wch-type)}" +
  ".wch-slam{animation:wch-slam 1s cubic-bezier(.16,.84,.3,1) both;animation-delay:var(--d,0s)}" +
  ".wch-narrow{display:none}" +
  ".wch-stage{position:absolute;left:0;right:0;top:var(--wch-ct);height:var(--wch-ch);z-index:3;perspective:1300px;perspective-origin:50% 34%}" +
  ".wch-shadows{position:absolute;inset:0;z-index:2;filter:blur(var(--wch-blur));opacity:.38;mix-blend-mode:multiply;pointer-events:none;transform:translate(calc(var(--wch-px) * -20px + 2.6cqw),calc(var(--wch-py) * -10px + 4.2cqh)) skewX(-13deg)}" +
  ".wch-fan{position:absolute;inset:0;transform-style:preserve-3d;transform:rotateX(calc(15deg + var(--wch-py) * -4deg)) rotateY(calc(var(--wch-px) * 7deg))}" +
  ".wch-shadows .wch-fan{transform:rotateX(15deg)}" +
  ".wch-slot{position:absolute;left:50%;top:50%;width:var(--wch-cw);height:calc(var(--wch-cw) * 1.34);transform-style:preserve-3d;transition:transform .35s cubic-bezier(.16,1,.3,1)}" +
  ".wch-slot[data-btn]{cursor:pointer}" +
  ".wch-slot:focus-visible{outline:2px solid #0A0A0A;outline-offset:4px}" +
  ".wch-ghost{position:absolute;inset:0;transform-style:preserve-3d;animation:wch-fly 1.35s cubic-bezier(.2,.75,.25,1) both;animation-delay:var(--d,0s)}" +
  ".wch-shadows .wch-ghost{animation-name:wch-fly-s}" +
  ".wch-bob{position:absolute;inset:0;transform-style:preserve-3d;animation:wch-bob 7.5s ease-in-out infinite;animation-delay:var(--b,0s)}" +
  ".wch-strip{position:absolute;top:0;height:100%;width:calc(var(--wch-cw) / " + STRIPS + " + .7px);transform-style:preserve-3d;transform-origin:0 50%}" +
  ".wch-face{position:absolute;top:0;height:100%;width:var(--wch-cw);background:#0B0B0B;color:#FFFFFF;overflow:hidden;backface-visibility:hidden;border:1px solid rgba(255,255,255,.12);transition:border-color .2s,background-color .2s}" +
  ".wch-slot[data-active='true'] .wch-face{background:#141414;border-color:rgba(237,169,126,.85)}" +
  ".wch-clip{position:absolute;inset:0;overflow:hidden}" +
  ".wch-shadows .wch-face{background:#1E140E;border-color:transparent}" +
  ".wch-shadows .wch-face>*{display:none}" +
  ".wch-name{position:absolute;left:9%;top:7%;right:9%;font-family:'Plus Jakarta Sans',ui-sans-serif,sans-serif;font-weight:600;font-size:clamp(13px,calc(var(--wch-cw) * .126),28px);line-height:1.08;letter-spacing:-.02em;color:#FFFFFF}" +
  ".wch-role{position:absolute;left:9%;right:9%;top:31%;font-size:clamp(10.5px,calc(var(--wch-cw) * .08),17px);line-height:1.26;color:rgba(255,255,255,.78)}" +
  ".wch-role b{display:block;font-weight:600;color:#EDA97E;margin-bottom:2px}" +
  ".wch-rule{position:absolute;left:9%;right:9%;top:53%;height:1px;background:rgba(255,255,255,.18)}" +
  ".wch-photo{position:absolute;right:9%;bottom:7%;width:42%;aspect-ratio:1;overflow:hidden;background:#1A1A1A;border:1px solid rgba(255,255,255,.12)}" +
  ".wch-photo img{width:100%;height:100%;object-fit:cover;object-position:center top}" +
  ".wch-idx{position:absolute;left:9%;bottom:7%;font-size:clamp(10px,calc(var(--wch-cw) * .076),15px);color:rgba(255,255,255,.7);font-variant-numeric:tabular-nums}" +
  ".wch-foot{position:absolute;left:var(--wch-g);right:var(--wch-g);bottom:clamp(12px,2.4cqh,24px);display:flex;justify-content:space-between;align-items:flex-end;gap:20px;z-index:8}" +
  ".wch-note-wrap{max-width:460px;display:flex;flex-direction:column;gap:4px}" +
  ".wch-stage-caption{font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#0A0A0A;opacity:.85}" +
  ".wch-note{margin:0;font-size:clamp(12px,1.55cqh,14px);font-weight:500;line-height:1.42;color:#0A0A0A}" +
  ".wch-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:flex-end}" +
  ".wch-stay{display:inline-flex;align-items:center;height:44px;padding:0 16px;border:1px solid rgba(10,10,10,.35);background:rgba(255,255,255,.22);color:#0A0A0A;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;transition:background-color .2s}" +
  ".wch-stay:hover{background:rgba(255,255,255,.36)}" +
  ".wch-cta{display:inline-flex;align-items:center;gap:14px;height:44px;padding:0 10px 0 18px;background:#0A0A0A;color:#FFFFFF;font-size:13px;font-weight:500;text-decoration:none;white-space:nowrap;cursor:pointer;transition:transform .25s cubic-bezier(.2,.7,.2,1)}" +
  ".wch-cta i{display:grid;place-items:center;width:28px;height:28px;border:1px solid rgba(255,255,255,.3);border-radius:50%;font-style:normal;transition:transform .25s}" +
  ".wch-cta:hover{transform:translateY(-2px)}" +
  ".wch-cta:hover i{transform:rotate(-45deg)}" +
  ".wch-in{animation:wch-rise .9s cubic-bezier(.2,.7,.2,1) both;animation-delay:var(--d,0s)}" +
  "@keyframes wch-slam{0%{opacity:0;transform:translateY(34%) scaleY(1.18);clip-path:inset(100% 0 0 0)}60%{opacity:1}100%{opacity:1;transform:none;clip-path:inset(-4% 0 -8% 0)}}" +
  "@keyframes wch-fly{0%{opacity:0;transform:translate3d(0,55%,-480px) rotateZ(-24deg);filter:blur(8px)}45%{opacity:.35;filter:blur(4px)}100%{opacity:1;transform:none;filter:none}}" +
  "@keyframes wch-fly-s{0%{opacity:0;transform:translate3d(0,55%,-480px) rotateZ(-24deg)}100%{opacity:1;transform:none}}" +
  "@keyframes wch-bob{0%,100%{transform:translate3d(0,0,0) rotateZ(0)}50%{transform:translate3d(0,-2%,16px) rotateZ(.7deg)}}" +
  "@keyframes wch-rise{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}" +
  "@container (max-aspect-ratio:1/1){.wch-wide{display:none}.wch-narrow{display:block}}" +
  "@container (max-width:640px){.wch-top nav{display:none}.wch-note-wrap{display:none}}" +
  "@media (prefers-reduced-motion:reduce){.wch-slam,.wch-ghost,.wch-bob,.wch-in{animation:none}}"

const DEFAULT_CARDS: WordmarkCard[] = [
  {
    name: "Intake Desk",
    role: "Stage 1 · Intake",
    place: "Claimant submits folder",
    photo: photoClaimantArrival,
    story: "Stage 1 structures the claimant statement with verbatim source quotes.",
  },
  {
    name: "Care Triage",
    role: "Stage 2 · Triage",
    place: "Team Lead empathy check",
    photo: photoOfficerConsult,
    story: "Stage 2 flags distress signals and assigns sensitive-handling priority.",
  },
  {
    name: "Fact Anchor",
    role: "Stage 3 · Facts",
    place: "Line-by-line citations",
    photo: cardDossierImg,
    story: "Stage 3 extracts atomic facts tied directly to the claimant's words.",
  },
  {
    name: "Proof Bills",
    role: "Stage 4 · Checklist",
    place: "Hospital & policy docs",
    photo: cardHospitalCorridorImg,
    story: "Stage 4 builds the document checklist before customer requests go out.",
  },
  {
    name: "Conflict Audit",
    role: "Stage 5 · Conflicts",
    place: "Officer reviews alerts",
    photo: photoEvidenceAudit,
    story: "Stage 5 surfaces neutral timeline or rupee mismatches for human judgment.",
  },
  {
    name: "Field Survey",
    role: "Stage 6 · Next Steps",
    place: "Site & loss verification",
    photo: cardHighwayRainImg,
    story: "Stage 6 schedules licensed human survey and medical review steps.",
  },
  {
    name: "QA Fidelity",
    role: "Stage 7 · QA Auditor",
    place: "Zero-fabrication check",
    photo: cardArchiveSealImg,
    story: "Stage 7 audits every draft claim item for source traceability.",
  },
  {
    name: "Guardrails",
    role: "Stage 8 · R1–R7 Rules",
    place: "Officer approval seal",
    photo: photoApprovalSeal,
    story: "Stage 8 enforces seven deterministic IRDAI rules with officer sign-off.",
  },
  {
    name: "Approved Claim",
    role: "Stage 9 · Dispatch",
    place: "Settled with clarity",
    photo: photoApprovedHandshake,
    story: "Stage 9 sends officer-approved notifications and completes settlement.",
  },
]

const DEFAULT_LINKS: WordmarkCardLink[] = [
  { label: "Workspace", href: "#claim-statement-input" },
  { label: "10-Card Story", href: "#approval-loop" },
  { label: "Process Map", href: "#process-map" },
]

type CardPose = {
  x: number
  y: number
  z: number
  rz: number
  ry: number
  curl: number
}

const THREE_CARD_POSE: CardPose[] = [
  { x: -1.08, y: 0.1, z: -60, rz: -16, ry: 22, curl: 7 },
  { x: 0, y: -0.02, z: 0, rz: -4, ry: 4, curl: -6 },
  { x: 1.02, y: -0.16, z: 60, rz: 12, ry: -20, curl: 8 },
]

function computeCardPose(
  i: number,
  total: number,
  isNarrow: boolean,
  isActive: boolean,
): CardPose {
  if (total <= 3) {
    const base = THREE_CARD_POSE[i % THREE_CARD_POSE.length]
    return isActive
      ? { ...base, y: base.y - 0.14, z: base.z + 90, rz: base.rz * 0.4, ry: 0 }
      : base
  }

  if (isNarrow) {
    // 2 balanced rows on narrow/portrait screens so all 9+ cards stay visible without clipping
    const topCount = Math.ceil(total / 2)
    const isTopRow = i < topCount
    const rowLen = isTopRow ? topCount : total - topCount
    const colIdx = isTopRow ? i : i - topCount
    const u = rowLen <= 1 ? 0 : (colIdx / (rowLen - 1)) * 2 - 1
    const base: CardPose = {
      x: u * 2.34,
      y: isTopRow ? -0.76 + u * u * 0.07 : 0.78 + u * u * 0.07,
      z: (1 - u * u) * 35 + (isTopRow ? 0 : 30),
      rz: u * 8,
      ry: -u * 12,
      curl: i % 2 === 0 ? 5 : -5,
    }
    return isActive ? { ...base, z: base.z + 85, rz: 0, ry: 0 } : base
  }

  // Sweeping 2-row staggered desktop arc filling the vertical stage with generous card size and spacing
  const topCount = Math.ceil(total / 2)
  const isTopRow = i < topCount
  const rowLen = isTopRow ? topCount : total - topCount
  const colIdx = isTopRow ? i : i - topCount
  const u = rowLen <= 1 ? 0 : (colIdx / (rowLen - 1)) * 2 - 1
  const spread = isTopRow ? 2.56 : 1.94
  const base: CardPose = {
    x: u * spread,
    y: (isTopRow ? -0.74 : 0.74) + u * u * 0.07,
    z: (1 - u * u) * 45 + (isTopRow ? -10 : 28),
    rz: u * 10,
    ry: -u * 14,
    curl: i % 2 === 0 ? 5 : -5,
  }
  return isActive
    ? { ...base, y: base.y - 0.12, z: base.z + 110, rz: u * 3, ry: 0 }
    : base
}

function Card({
  c,
  i,
  total,
  curl,
}: {
  c: WordmarkCard
  i: number
  total: number
  curl: number
}) {
  const sw = "calc(var(--wch-cw) / " + STRIPS + ")"
  let inner: React.ReactNode = null
  for (let s = STRIPS - 1; s >= 0; s--) {
    inner = (
      <div
        className="wch-strip"
        style={{
          left: s === 0 ? 0 : sw,
          transform:
            s === 0
              ? "rotateY(" + -curl * 1.5 + "deg)"
              : "rotateY(" + curl + "deg)",
        }}
      >
        <div className="wch-clip">
          <div className="wch-face" style={{ left: "calc(" + sw + " * " + -s + ")" }}>
            <div className="wch-name">{c.name}</div>
            <div className="wch-role">
              <b>{c.role}</b>
              {c.place}
            </div>
            <div className="wch-rule" />
            <div className="wch-photo">
              <img
                src={c.photo}
                alt={c.name}
                referrerPolicy="no-referrer"
                width={420}
                height={420}
                draggable={false}
              />
            </div>
            <div className="wch-idx">
              {String(i + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
            </div>
          </div>
        </div>
        {inner}
      </div>
    )
  }
  return inner as React.ReactElement
}

function Fan({
  cards,
  delay,
  isNarrow,
  activeIdx,
  interactive,
  onHoverCard,
  onClickCard,
}: {
  cards: WordmarkCard[]
  delay: number
  isNarrow: boolean
  activeIdx: number | null
  interactive?: boolean
  onHoverCard?: (idx: number | null) => void
  onClickCard?: (card: WordmarkCard, idx: number) => void
}) {
  return (
    <div className="wch-fan">
      {cards.map((c, i) => {
        const isActive = activeIdx === i
        const p = computeCardPose(i, cards.length, isNarrow, isActive)
        const stagger = cards.length > 4 ? 0.08 : 0.16
        return (
          <div
            key={c.name + i}
            className="wch-slot"
            data-btn={interactive ? "true" : undefined}
            data-active={isActive ? "true" : undefined}
            role={interactive ? "button" : undefined}
            tabIndex={interactive ? 0 : undefined}
            aria-label={interactive ? `${c.role}: ${c.name}` : undefined}
            onMouseEnter={interactive ? () => onHoverCard?.(i) : undefined}
            onMouseLeave={interactive ? () => onHoverCard?.(null) : undefined}
            onFocus={interactive ? () => onHoverCard?.(i) : undefined}
            onBlur={interactive ? () => onHoverCard?.(null) : undefined}
            onClick={interactive ? () => onClickCard?.(c, i) : undefined}
            onKeyDown={
              interactive
                ? (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault()
                      onClickCard?.(c, i)
                    }
                  }
                : undefined
            }
            style={{
              zIndex: isActive ? 40 : i + 1,
              transform:
                "translate(-50%,-50%) translate3d(calc(var(--wch-cw) * " +
                p.x.toFixed(3) +
                "),calc(var(--wch-cw) * " +
                p.y.toFixed(3) +
                ")," +
                p.z.toFixed(1) +
                "px) rotateZ(" +
                p.rz.toFixed(2) +
                "deg) rotateY(" +
                p.ry.toFixed(2) +
                "deg) scale(" +
                (isActive ? "1.1" : "1") +
                ")",
            }}
          >
            <div
              className="wch-ghost"
              style={{ ["--d" as string]: delay + i * stagger + "s" }}
            >
              <div className="wch-bob" style={{ ["--b" as string]: -i * 1.4 + "s" }}>
                <Card c={c} i={i} total={cards.length} curl={p.curl} />
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function Line({ text, d }: { text: string; d: number }) {
  const fs = 200
  const w = Math.max(400, Math.round(text.length * fs * 0.39))
  const vh = Math.round(fs * 1.02)
  const yBaseline = Math.round(fs * 0.84)
  return (
    <svg
      className="wch-line wch-slam"
      style={{ ["--d" as string]: d + "s" }}
      viewBox={"0 0 " + w + " " + vh}
      preserveAspectRatio="xMidYMin meet"
      aria-hidden
    >
      <text
        x="0"
        y={yBaseline}
        fontSize={fs}
        textLength={w}
        lengthAdjust="spacingAndGlyphs"
      >
        {text}
      </text>
    </svg>
  )
}

export function WordmarkCardHero({
  word = "Structuring LiFe",
  lines = ["Structuring", "LiFe"],
  topLabel = "ClaimLens · HITL",
  links = DEFAULT_LINKS,
  secondaryAction,
  note = "ClaimLens structures claimant statements across nine transparent stages—keeping human claim officers in sole authority from intake to approval.",
  ctaLabel = "Claim Statement",
  ctaHref = "#claim-statement-input",
  onCtaClick,
  onSelectCard,
  cards = DEFAULT_CARDS,
  field = "rgb(237, 169, 126)",
  type = "#FFFFFF",
  height = "100svh",
  className = "",
}: WordmarkCardHeroProps) {
  const rootRef = useRef<HTMLElement | null>(null)
  const markRef = useRef<HTMLHeadingElement | null>(null)
  const footRef = useRef<HTMLDivElement | null>(null)
  const [isNarrow, setIsNarrow] = useState(false)
  const [activeCardIdx, setActiveCardIdx] = useState<number | null>(null)
  const [stageLayout, setStageLayout] = useState<{
    ct: string
    ch: string
    cw: string
  } | null>(null)

  const manyCards = cards.length > 3

  useEffect(() => {
    const root = rootRef.current
    if (!root) return

    const updateSize = () => {
      const r = root.getBoundingClientRect()
      const narrow = r.width < 768 || r.width / Math.max(1, r.height) < 1
      setIsNarrow(narrow)

      if (manyCards && r.width > 0 && r.height > 0) {
        const markEl = markRef.current
        const footEl = footRef.current
        const markBottom = markEl
          ? markEl.offsetTop + markEl.offsetHeight
          : r.height * (narrow ? 0.24 : 0.31)
        const footReserve = footEl
          ? Math.max(72, r.height - footEl.offsetTop + 14)
          : 88
        const stageTop = Math.round(markBottom + 18)
        const stageBottom = Math.round(r.height - footReserve)
        const stageHeight = Math.max(180, stageBottom - stageTop)

        const availWidthCw = (r.width * 0.92) / (narrow ? 5.68 : 6.12)
        const availHeightCw = stageHeight / 3.06
        const minCw = narrow ? 62 : 96
        const cw = Math.round(
          Math.max(minCw, Math.min(220, availWidthCw, availHeightCw)),
        )

        setStageLayout((prev) => {
          const next = {
            ct: `${stageTop}px`,
            ch: `${stageHeight}px`,
            cw: `${cw}px`,
          }
          if (
            prev &&
            prev.ct === next.ct &&
            prev.ch === next.ch &&
            prev.cw === next.cw
          ) {
            return prev
          }
          return next
        })
      }
    }
    updateSize()
    const ro = new ResizeObserver(updateSize)
    ro.observe(root)
    if (markRef.current) ro.observe(markRef.current)

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return () => ro.disconnect()
    }

    let tx = 0
    let ty = 0
    let x = 0
    let y = 0
    let raf = 0
    let visible = true
    const tick = () => {
      raf = 0
      x += (tx - x) * 0.06
      y += (ty - y) * 0.06
      root.style.setProperty("--wch-px", x.toFixed(4))
      root.style.setProperty("--wch-py", y.toFixed(4))
      if (visible && (Math.abs(tx - x) > 0.0005 || Math.abs(ty - y) > 0.0005)) {
        raf = requestAnimationFrame(tick)
      }
    }
    const kick = () => {
      if (!raf && visible) raf = requestAnimationFrame(tick)
    }
    const move = (e: PointerEvent) => {
      const r = root.getBoundingClientRect()
      tx = ((e.clientX - r.left) / r.width) * 2 - 1
      ty = ((e.clientY - r.top) / r.height) * 2 - 1
      kick()
    }
    const leave = () => {
      tx = 0
      ty = 0
      kick()
    }
    const io = new IntersectionObserver(([en]) => {
      visible = en.isIntersecting
      if (visible) kick()
    })
    io.observe(root)
    root.addEventListener("pointermove", move)
    root.addEventListener("pointerleave", leave)
    return () => {
      ro.disconnect()
      io.disconnect()
      root.removeEventListener("pointermove", move)
      root.removeEventListener("pointerleave", leave)
      cancelAnimationFrame(raf)
    }
  }, [manyCards])

  const cardWidthExpr = manyCards
    ? stageLayout?.cw ??
      (isNarrow
        ? "clamp(64px, min(14.5cqw, 17cqh), 124px)"
        : "clamp(100px, min(13.2cqw, 18.5cqh), 200px)")
    : "clamp(120px, min(17cqw, 30cqh), 300px)"

  const vars = {
    height: typeof height === "number" ? height + "px" : height,
    "--wch-field": field,
    "--wch-type": type,
    "--wch-g": "clamp(14px, 2.4cqw, 36px)",
    "--wch-cw": cardWidthExpr,
    "--wch-ct": manyCards ? (stageLayout?.ct ?? "33cqh") : "17cqh",
    "--wch-ch": manyCards ? (stageLayout?.ch ?? "56cqh") : "66cqh",
    "--wch-blur": "clamp(6px, 1.2cqw, 16px)",
    "--wch-px": "0",
    "--wch-py": "0",
  } as React.CSSProperties

  const inspectedCard = activeCardIdx !== null ? cards[activeCardIdx] : null

  return (
    <section ref={rootRef} className={"wch-root " + className} style={vars} aria-label={word}>
      <style>{CSS}</style>

      <div className="wch-top wch-in" style={{ ["--d" as string]: "0.1s" }}>
        <span>{topLabel}</span>
        <nav aria-label="Primary">
          {links.map((link) => (
            <a
              key={link.label}
              href={link.href}
              onClick={
                link.onClick
                  ? (e) => {
                      e.preventDefault()
                      link.onClick?.()
                    }
                  : undefined
              }
            >
              {link.label}
            </a>
          ))}
        </nav>
      </div>

      <h1 ref={markRef} className="wch-mark" style={{ margin: 0 }}>
        <span className="wch-wide">
          <Line text={word} d={0.95} />
        </span>
        <span className="wch-narrow">
          <Line text={lines[0]} d={0.95} />
          <Line text={lines[1]} d={1.2} />
        </span>
        <span
          style={{
            position: "absolute",
            width: 1,
            height: 1,
            overflow: "hidden",
            clip: "rect(0 0 0 0)",
          }}
        >
          {word}
        </span>
      </h1>

      <div className="wch-shadows" aria-hidden>
        <div className="wch-stage" style={{ top: "var(--wch-ct)" }}>
          <Fan cards={cards} delay={1.45} isNarrow={isNarrow} activeIdx={activeCardIdx} />
        </div>
      </div>
      <div className="wch-stage">
        <Fan
          cards={cards}
          delay={1.45}
          isNarrow={isNarrow}
          activeIdx={activeCardIdx}
          interactive
          onHoverCard={setActiveCardIdx}
          onClickCard={(card, idx) => {
            setActiveCardIdx(idx)
            onSelectCard?.(card, idx)
          }}
        />
      </div>

      <div ref={footRef} className="wch-foot">
        <div className="wch-note-wrap wch-in" style={{ ["--d" as string]: "2.35s" }}>
          {inspectedCard && (
            <div className="wch-stage-caption">
              {inspectedCard.role} — {inspectedCard.name}
            </div>
          )}
          <p className="wch-note">
            {inspectedCard?.story ?? note}
          </p>
        </div>
        <div className="wch-actions wch-in" style={{ ["--d" as string]: "2.55s" }}>
          {secondaryAction && (
            <button
              type="button"
              className="wch-stay"
              onClick={secondaryAction.onClick}
            >
              {secondaryAction.label}
            </button>
          )}
          <a
            className="wch-cta"
            href={ctaHref}
            onClick={
              onCtaClick
                ? (e) => {
                    e.preventDefault()
                    onCtaClick()
                  }
                : undefined
            }
          >
            <span>{ctaLabel}</span>
            <i aria-hidden>→</i>
          </a>
        </div>
      </div>
    </section>
  )
}

export default WordmarkCardHero
