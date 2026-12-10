"use client"

import * as React from "react"
import * as THREE from "three"
import skyDuskImg from "../../assets/images/halo_sunset_sky_1796924167713.jpg"
import cardHighwayRainImg from "../../assets/images/halo_card_highway_rain_1796924453767.jpg"
import cardAviationBaggageImg from "../../assets/images/halo_card_aviation_baggage_1796924453640.jpg"
import cardStructuralGlassImg from "../../assets/images/halo_card_structural_glass_1796924453888.jpg"
import cardHospitalCorridorImg from "../../assets/images/halo_card_hospital_corridor_1796924456490.jpg"
import cardMonsoonBridgeImg from "../../assets/images/halo_card_monsoon_bridge_1796924452978.jpg"
import cardArchiveSealImg from "../../assets/images/halo_card_archive_seal_1796924455576.jpg"
import cardMotorImg from "../../assets/images/halo_card_motor_1796924166907.jpg"
import cardDossierImg from "../../assets/images/halo_card_dossier_1796924168439.jpg"
import cardPropertyImg from "../../assets/images/halo_card_property_1796924167385.jpg"
import cardClinicalImg from "../../assets/images/halo_card_clinical_1796924170469.jpg"
import cardMonsoonImg from "../../assets/images/halo_card_monsoon_1796924169580.jpg"

/**
 * Halo Ring Hero
 *
 * A portfolio/landing intro told as one continuous camera move. A rolling
 * odometer count advances while a 3D cylinder ring of portrait cards assembles
 * card by card. When the ring closes, the twilight sky fades in behind it and
 * the camera dives through the open top until standing inside the ring looking
 * across it. The page frames itself around the scene with a nav, editorial
 * headline, animated underlines, and count-up stats. Drag horizontally to spin.
 */

export type HaloRingStat = {
  value: number
  decimals?: number
  suffix?: string
  label: string
}

export type HaloRingWord = {
  text: string
  underline?: boolean
  href?: string
  onClick?: () => void
}

export type HaloRingLink = {
  label: string
  href: string
  onClick?: () => void
}

export type HaloRingHeroProps = {
  /** Definite height of the hero. Defaults to the small viewport height. */
  height?: string
  /** Short wordmark shown big while loading, then in the nav. */
  name?: string
  /** Written in after the short name once it reaches the nav. */
  nameSuffix?: string
  /** Portrait (9:16) images for the ring. 16 to 32 work best. */
  cards?: string[]
  /** Background shown once the ring closes. */
  sky?: string
  /** Nav links. */
  links?: HaloRingLink[]
  /** Optional primary anchor/button shown alongside Replay in the hero nav. */
  primaryAction?: { label: string; href?: string; onClick: () => void }
  /** Optional secondary compact action button in the hero nav (e.g. pause auto-redirect). */
  secondaryAction?: { label: string; onClick: () => void }
  /** Callback when Replay is clicked. */
  onReplay?: () => void
  /** Two lines of headline; words marked `underline` get an animated underline. */
  headline?: HaloRingWord[][]
  /** Three figures that count up at the end of the intro. */
  stats?: HaloRingStat[]
  /** Label above the loading count. */
  loadingLabel?: string
  /** Optional time (in seconds) at which automatic ring rotation stops instead of looping infinitely. */
  stopSpinAtSeconds?: number
  /** Multiplier for the ring's post-intro spin speed (defaults to 1). */
  idleSpinScale?: number
  className?: string
}

const LOCAL_CARD_POOL = [
  cardHighwayRainImg,
  cardArchiveSealImg,
  cardAviationBaggageImg,
  cardMotorImg,
  cardStructuralGlassImg,
  cardHospitalCorridorImg,
  cardMonsoonBridgeImg,
  cardDossierImg,
  cardMonsoonImg,
  cardClinicalImg,
  cardPropertyImg,
]

const DEFAULT_CARDS = Array.from(
  { length: 22 },
  (_, i) => LOCAL_CARD_POOL[i % LOCAL_CARD_POOL.length],
)

const DEFAULT_HEADLINE: HaloRingWord[][] = [
  [
    { text: "We structure claims for " },
    { text: "officers", underline: true },
    { text: ", citations for " },
    { text: "auditors", underline: true },
  ],
  [
    { text: "and guardrails for " },
    { text: "insurers", underline: true },
    { text: ". Or just " },
    { text: "open desk", underline: true },
    { text: "." },
  ],
]

const DEFAULT_STATS: HaloRingStat[] = [
  { value: 9, suffix: "×", label: "Staged Agents" },
  { value: 94.2, decimals: 1, suffix: "%", label: "Traceability" },
  { value: 7, suffix: "", label: "Escalation Rules" },
]

const DEFAULT_LINKS: HaloRingLink[] = [
  { label: "Workspace", href: "#workspace" },
  { label: "Process Map", href: "#process-map" },
  { label: "Quality", href: "#quality" },
]

// #region timeline
// Seconds from the moment the pictures are ready. Read off the reference at 60 fps.
const T = {
  markIn: [0, 0.65],
  countRise: [0, 0.25],
  count: [0.05, 0.8],
  build: [0.1, 1.87],
  pop: 0.3,
  sky: [2.02, 2.45],
  countOut: [2.15, 2.5],
  dive: [2.0, 2.85],
  shrink: [2.2, 2.95],
  suffix: [3.1, 3.4],
  frame: [3.15, 3.55],
  links: [3.2, 3.45],
  line1: [3.2, 3.55],
  line2: [3.38, 3.73],
  stats: [3.55, 4.6],
  underline: [3.7, 4.2],
  idle: 3.0,
  end: 4.7,
}

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
const span = (t: number, ab: number[]) =>
  clamp01((t - ab[0]) / (ab[1] - ab[0]))
const lerp = (a: number, b: number, k: number) => a + (b - a) * k
const easeOut3 = (x: number) => 1 - Math.pow(1 - x, 3)
const easeInOut3 = (x: number) =>
  x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
const easeOutBack = (x: number) => {
  const c1 = 1.4
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2)
}

const BUILD_KNOTS = [
  [0, 0.1],
  [0.4, 0.6],
  [0.8, 1.5],
  [1, 1.87 - 0.3],
]

function cardStart(k: number, n: number) {
  const f = n <= 1 ? 0 : k / (n - 1)
  for (let i = 1; i < BUILD_KNOTS.length; i++) {
    const [f0, t0] = BUILD_KNOTS[i - 1]
    const [f1, t1] = BUILD_KNOTS[i]
    if (f <= f1) return lerp(t0, t1, (f - f0) / (f1 - f0))
  }
  return BUILD_KNOTS[BUILD_KNOTS.length - 1][1]
}

function cardShown(t: number, k: number, n: number) {
  return clamp01((t - cardStart(k, n)) / T.pop)
}

function countAt(t: number) {
  return 100 * easeOut3(span(t, T.count))
}

function odometer(c: number, place: number) {
  const unit = Math.pow(10, place)
  const whole = Math.floor(c / unit)
  const carry = Math.max(0, (c % unit) - (unit - 1))
  const v = (whole % 10) + carry
  return c >= 100 && place === 2 ? 1 : v
}

const YAW_BUILD = 0.16
const YAW_RAMP = [T.dive[0], T.idle + 0.45]

function yawSpeed(t: number, slot: number, idleSpinScale = 1) {
  if (t <= T.build[0]) return 0
  const start = easeOut3(clamp01((t - T.build[0]) / 0.5))
  const k = easeInOut3(span(t, YAW_RAMP))
  return start * lerp(YAW_BUILD, (slot / 0.9) * idleSpinScale, k)
}

function ringYaw(t: number, slot: number, idleSpinScale = 1) {
  const end = Math.min(t, YAW_RAMP[1])
  let yaw = 0
  if (end > T.build[0]) {
    const steps = 48
    const a = T.build[0]
    const h = (end - a) / steps
    let acc = yawSpeed(a, slot, idleSpinScale) + yawSpeed(end, slot, idleSpinScale)
    for (let i = 1; i < steps; i++)
      acc += yawSpeed(a + i * h, slot, idleSpinScale) * (i % 2 ? 4 : 2)
    yaw = (acc * h) / 3
  }
  if (t > YAW_RAMP[1]) yaw += (slot / 0.9) * idleSpinScale * (t - YAW_RAMP[1])
  return yaw
}

function smoothStopTime(t: number, stopAt?: number) {
  if (stopAt === undefined) return t
  const rampWindow = 2.5
  const rampStart = Math.max(T.end, stopAt - rampWindow)
  if (t <= rampStart) return t
  if (t >= stopAt) return rampStart + (stopAt - rampStart) / 3
  const spanLen = stopAt - rampStart
  const u = clamp01((t - rampStart) / spanLen)
  return rampStart + (spanLen * (1 - Math.pow(1 - u, 3))) / 3
}

type Cam = {
  px: number
  py: number
  pz: number
  tx: number
  ty: number
  tz: number
  vfov: number
  roll: number
}

function cameraAt(t: number, outside: Cam, inside: Cam): Cam {
  const pq = span(t, [T.build[0], T.dive[1]])
  const pull = lerp(0.86, 1, pq * (2 - pq))
  const s = easeInOut3(span(t, T.dive))
  const drop = Math.pow(s, 1.6)
  return {
    px: lerp(outside.px * pull, inside.px, s),
    py: lerp(outside.py * pull, inside.py, drop),
    pz: lerp(outside.pz * pull, inside.pz, s),
    tx: lerp(outside.tx, inside.tx, s),
    ty: lerp(outside.ty, inside.ty, s),
    tz: lerp(outside.tz, inside.tz, s),
    vfov: lerp(
      outside.vfov,
      inside.vfov,
      easeInOut3(clamp01((s - 0.5) / 0.5)),
    ),
    roll: lerp(outside.roll, inside.roll, s),
  }
}
// #endregion

// ---------------------------------------------------------------------------

const CSS =
  ".hrh-root{position:relative;width:100%;overflow:hidden;background:var(--color-background,#080808);color:var(--color-foreground,#FFFFFF);container-type:size;isolation:isolate;--hrh-g:clamp(14px,2.2cqw,28px)}" +
  ".hrh-root *{box-sizing:border-box}" +
  ".hrh-scene{position:absolute;inset:0;z-index:0;overflow:hidden;touch-action:pan-y;cursor:default}" +
  ".hrh-scene[data-live]{cursor:grab}.hrh-scene[data-drag]{cursor:grabbing}" +
  ".hrh-sky{position:absolute;inset:-2%;background-size:cover;background-position:50% 42%;opacity:0}" +
  ".hrh-sky-scrim{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 45%,rgba(9,9,8,0.08) 0%,rgba(9,9,8,0.52) 100%);pointer-events:none}" +
  ".hrh-cover{position:absolute;inset:0;background:var(--color-background,#080808)}" +
  ".hrh-canvas{position:absolute;inset:0;width:100%;height:100%;display:block}" +
  ".hrh-ui{position:absolute;inset:0;z-index:2;pointer-events:none}" +
  ".hrh-ui a,.hrh-ui button{pointer-events:auto}" +
  ".hrh-mark{position:absolute;left:var(--hrh-g);top:0;margin:0;font-family:var(--font-serif,Fraunces,Georgia,serif);font-weight:400;letter-spacing:-.02em;line-height:1;white-space:nowrap;transform-origin:0 0}" +
  ".hrh-mark span{display:inline-block;overflow:hidden;vertical-align:top;padding:.04em 0 .12em}" +
  ".hrh-mark span i{display:inline-block;font-style:normal;will-change:transform}" +
  ".hrh-count{position:absolute;right:var(--hrh-g);bottom:var(--hrh-g);text-align:right;font-family:var(--font-mono,'JetBrains Mono',ui-monospace,monospace);line-height:1}" +
  ".hrh-count small{display:block;font-size:9px;letter-spacing:.18em;text-transform:uppercase;opacity:.55;margin-bottom:8px}" +
  ".hrh-digits{display:inline-flex;align-items:flex-end;font-size:clamp(40px,6.2cqw,92px);letter-spacing:-.04em}" +
  ".hrh-col{display:inline-block;height:1em;overflow:hidden;position:relative}" +
  ".hrh-col b{display:block;font-weight:400;will-change:transform}" +
  ".hrh-col b i{display:block;height:1em;font-style:normal}" +
  ".hrh-pct{font-size:11px;margin-left:4px;opacity:.6;align-self:flex-end;padding-bottom:.2em}" +
  ".hrh-nav{position:absolute;left:0;right:0;top:0;display:flex;align-items:center;justify-content:flex-end;gap:clamp(10px,2cqw,22px);padding:0 var(--hrh-g);height:var(--hrh-nav);font-size:12px}" +
  ".hrh-nav a,.hrh-nav button{color:inherit;text-decoration:none;opacity:.72;background:none;border:0;font:inherit;padding:6px 0;cursor:pointer;white-space:nowrap;flex-shrink:0}" +
  ".hrh-nav .hrh-nav-cta{opacity:1;padding:6px 14px;border-radius:9999px;background:#FFFFFF;color:#080808;font-weight:600}" +
  ".hrh-nav .hrh-nav-cta:hover{background:#EAEAEA;opacity:1}" +
  ".hrh-nav [data-done]{transition:opacity .2s,background-color .2s}" +
  ".hrh-nav a:hover,.hrh-nav button:hover{opacity:1}" +
  ".hrh-nav a:focus-visible,.hrh-nav button:focus-visible{outline:2px solid currentColor;outline-offset:3px;border-radius:2px;opacity:1}" +
  ".hrh-links{display:flex;gap:clamp(12px,2cqw,24px);margin-right:auto;margin-left:calc(var(--hrh-markw,120px) + 22px)}" +
  ".hrh-bar{position:absolute;left:0;right:0;bottom:0;height:var(--hrh-bar);display:flex;align-items:center;justify-content:space-between;gap:24px;padding:0 var(--hrh-g)}" +
  ".hrh-head{margin:0;font-family:var(--font-serif,Fraunces,Georgia,serif);font-weight:400;font-size:clamp(21px,2.4cqw,34px);line-height:1.18;letter-spacing:-.02em;min-width:0;max-width:48ch}" +
  ".hrh-line{display:block;overflow:hidden;padding-bottom:.08em;white-space:normal}" +
  ".hrh-line>span{display:block;will-change:transform}" +
  ".hrh-u{background-image:linear-gradient(currentColor,currentColor);background-repeat:no-repeat;background-position:0 100%;background-size:0 1px;padding-bottom:1px}" +
  ".hrh-u-btn{background:none;border:0;color:inherit;font:inherit;padding:0 0 1px 0;margin:0;cursor:pointer}" +
  ".hrh-u sup{font-size:.55em;margin-left:.1em;opacity:0;font-family:var(--font-mono,'JetBrains Mono',ui-monospace,monospace)}" +
  ".hrh-stats{display:flex;gap:clamp(16px,3cqw,44px);flex:none}" +
  ".hrh-stat{text-align:right}" +
  ".hrh-stat b{display:block;font-weight:400;font-family:var(--font-serif,Fraunces,Georgia,serif);font-size:clamp(18px,2.1cqw,30px);letter-spacing:-.02em;font-variant-numeric:tabular-nums;line-height:1}" +
  ".hrh-stat small{display:block;margin-top:6px;font-size:9px;letter-spacing:.16em;text-transform:uppercase;opacity:.62}" +
  "@container (max-width:720px){.hrh-line{white-space:normal}.hrh-bar{flex-direction:column;align-items:flex-start;justify-content:center;gap:12px}.hrh-stats{width:100%;justify-content:space-between}.hrh-stat{text-align:left}.hrh-links{display:none}}" +
  "@container (max-width:420px){.hrh-head{font-size:19px}}" +
  ".hrh-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}"

type Built = {
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  ring: THREE.Group
  cards: THREE.Mesh[]
  mats: THREE.MeshBasicMaterial[]
  dispose: () => void
}

/** A card bent onto the cylinder, centred on its own origin so it can pop and hinge in place. */
function cardGeometry(R: number, w: number, h: number, seg: number) {
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (let j = 0; j <= 1; j++) {
    for (let i = 0; i <= seg; i++) {
      const u = i / seg - 0.5
      const phi = (-u * w) / R
      pos.push(R * Math.sin(phi), (j - 0.5) * h, R * Math.cos(phi) - R)
      uv.push(u + 0.5, j)
    }
  }
  for (let i = 0; i < seg; i++) {
    const a = i
    const b = i + 1
    const c = i + seg + 1
    const d = i + seg + 2
    idx.push(a, c, b, b, c, d)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  return g
}

/** Draw a picture into a rounded 9:16 canvas (object-fit: cover). */
function cardCanvas(img: HTMLImageElement | null) {
  const W = 432
  const H = 768
  const c = document.createElement("canvas")
  c.width = W
  c.height = H
  const x = c.getContext("2d")
  if (!x) return c
  const r = 30
  x.beginPath()
  x.moveTo(r, 0)
  x.arcTo(W, 0, W, H, r)
  x.arcTo(W, H, 0, H, r)
  x.arcTo(0, H, 0, 0, r)
  x.arcTo(0, 0, W, 0, r)
  x.closePath()
  x.clip()
  x.fillStyle = "#181818"
  x.fillRect(0, 0, W, H)
  if (img && img.naturalWidth) {
    const s = Math.max(W / img.naturalWidth, H / img.naturalHeight)
    const dw = img.naturalWidth * s
    const dh = img.naturalHeight * s
    x.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh)
  }
  // Subtle hairline frame inside the card edge
  x.strokeStyle = "rgba(255, 255, 255, 0.16)"
  x.lineWidth = 2
  x.stroke()
  return c
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const im = new Image()
    if (/^https?:\/\//i.test(src)) {
      im.crossOrigin = "anonymous"
    }
    im.decoding = "async"
    im.onload = () => resolve(im)
    im.onerror = () => resolve(null)
    im.src = src
  })
}

const R = 1
const reducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches

export function HaloRingHero({
  height = "100svh",
  name = "ClaimLens",
  nameSuffix = " · HITL",
  cards = DEFAULT_CARDS,
  sky = skyDuskImg,
  links = DEFAULT_LINKS,
  primaryAction,
  secondaryAction,
  onReplay,
  headline = DEFAULT_HEADLINE,
  stats = DEFAULT_STATS,
  loadingLabel = "Indexing dossiers",
  stopSpinAtSeconds,
  idleSpinScale = 1,
  className,
}: HaloRingHeroProps) {
  const rootRef = React.useRef<HTMLDivElement | null>(null)
  const sceneRef = React.useRef<HTMLDivElement | null>(null)
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null)
  const skyRef = React.useRef<HTMLDivElement | null>(null)
  const coverRef = React.useRef<HTMLDivElement | null>(null)
  const markRef = React.useRef<HTMLHeadingElement | null>(null)
  const countRef = React.useRef<HTMLDivElement | null>(null)
  const navRef = React.useRef<HTMLDivElement | null>(null)
  const barRef = React.useRef<HTMLDivElement | null>(null)
  const startRef = React.useRef(-1)
  const [replays, setReplays] = React.useState(0)

  const mark = name.split("")
  const suffix = nameSuffix.split("")
  const n = Math.max(3, cards.length)

  React.useEffect(() => {
    const root = rootRef.current
    const sceneEl = sceneRef.current
    const canvas = canvasRef.current
    if (!root || !sceneEl || !canvas) return
    const reduced = reducedMotion()

    let contextLost = false
    const onContextLost = (e: Event) => {
      e.preventDefault()
      contextLost = true
    }
    const onContextRestored = () => {
      contextLost = false
    }
    canvas.addEventListener("webglcontextlost", onContextLost)
    canvas.addEventListener("webglcontextrestored", onContextRestored)

    let built: Built | null = null
    try {
      const renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      })
      renderer.setClearColor(0x000000, 0)
      renderer.outputColorSpace = THREE.SRGBColorSpace
      const scene = new THREE.Scene()
      const camera = new THREE.PerspectiveCamera(30, 2, 0.02, 60)
      const ring = new THREE.Group()
      scene.add(ring)
      const w = Math.min(0.46, ((2 * Math.PI * R) / n) * 0.86)
      const h = (w * 16) / 9
      const geo = cardGeometry(R, w, h, 18)
      const meshes: THREE.Mesh[] = []
      const mats: THREE.MeshBasicMaterial[] = []
      for (let k = 0; k < n; k++) {
        const mat = new THREE.MeshBasicMaterial({
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0,
          color: 0xffffff,
        })
        const m = new THREE.Mesh(geo, mat)
        const theta = (k / n) * Math.PI * 2
        m.position.set(R * Math.sin(theta), 0, R * Math.cos(theta))
        m.rotation.y = theta
        m.visible = false
        ring.add(m)
        meshes.push(m)
        mats.push(mat)
      }
      built = {
        renderer,
        scene,
        camera,
        ring,
        cards: meshes,
        mats,
        dispose: () => {
          geo.dispose()
          mats.forEach((m) => {
            m.map?.dispose()
            m.dispose()
          })
          renderer.dispose()
        },
      }
    } catch {
      built = null
    }

    // ---- layout ----
    let W = 1
    let H = 1
    let navH = 56
    let barH = 120
    const measure = () => {
      const r = root.getBoundingClientRect()
      W = Math.max(1, r.width)
      H = Math.max(1, r.height)
      navH = Math.round(Math.min(64, Math.max(46, H * 0.07)))
      const narrow = W <= 720
      barH = Math.round(
        narrow
          ? Math.min(260, Math.max(185, H * 0.27))
          : Math.min(200, Math.max(122, H * 0.205)),
      )
      root.style.setProperty("--hrh-nav", navH + "px")
      root.style.setProperty("--hrh-bar", barH + "px")
      if (built) {
        built.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
        built.renderer.setSize(W, H, false)
        built.camera.aspect = W / H
      }
    }
    measure()

    const framings = () => {
      const aspect = W / H
      const frac = aspect > 1.2 ? 0.5 : aspect > 0.8 ? 0.66 : 0.8
      const vfovOut = 30
      const tv = Math.tan(((vfovOut / 2) * Math.PI) / 180)
      const halfW = (2 * R) / frac / 2
      let D = halfW / (aspect * tv)
      D = Math.max(D, (R * 1.35) / tv)
      const el = (37 * Math.PI) / 180
      const outside: Cam = {
        px: 0,
        py: D * Math.sin(el),
        pz: D * Math.cos(el),
        tx: aspect > 1.2 ? 0.1 : 0,
        ty: -0.04,
        tz: 0,
        vfov: vfovOut,
        roll: 0.13,
      }
      const insetH = Math.max(1, H - navH - barH)
      const insetAspect = W / insetH
      const hfov = 128
      const th = Math.tan(((hfov / 2) * Math.PI) / 180)
      const tvIn = Math.min(th / Math.max(0.3, insetAspect), 0.85)
      const vInFull = (2 * Math.atan(tvIn * (H / insetH)) * 180) / Math.PI
      const inside: Cam = {
        px: 0,
        py: 0,
        pz: 0.12 * R,
        tx: 0,
        ty: 0,
        tz: -R,
        vfov: Math.min(160, vInFull),
        roll: 0,
      }
      return { outside, inside }
    }
    let frame = framings()

    // ---- load pictures, then start the clock ----
    let alive = true
    let ready = false
    const skyImg = loadImage(sky)
    const cardImgs = cards.map(loadImage)
    const cap = new Promise<null>((r) => setTimeout(() => r(null), 5000))
    Promise.race([Promise.all([skyImg, ...cardImgs]), cap]).then(async () => {
      if (!alive) return
      const s = await Promise.race([skyImg, Promise.resolve(null)])
      if (s && skyRef.current)
        skyRef.current.style.backgroundImage = "url(" + JSON.stringify(s.src) + ")"
      if (built) {
        const maxAniso = built.renderer.capabilities.getMaxAnisotropy()
        for (let k = 0; k < n; k++) {
          const img = await Promise.race([
            cardImgs[k % cardImgs.length],
            Promise.resolve(null),
          ])
          const tex = new THREE.CanvasTexture(cardCanvas(img))
          tex.colorSpace = THREE.SRGBColorSpace
          tex.anisotropy = Math.min(8, maxAniso)
          built.mats[k].map = tex
          built.mats[k].needsUpdate = true
        }
      }
      ready = true
      startRef.current = performance.now()
    })

    // ---- drag to spin ----
    let drag = 0
    let vel = 0
    let dragging = false
    let lastX = 0
    let lastT = 0
    const onDown = (e: PointerEvent) => {
      if (reduced || clock() < T.idle) return
      dragging = true
      lastX = e.clientX
      lastT = performance.now()
      vel = 0
      sceneEl.setPointerCapture(e.pointerId)
      sceneEl.setAttribute("data-drag", "")
      kick()
    }
    const onMove = (e: PointerEvent) => {
      if (!dragging) return
      const now = performance.now()
      const dx = e.clientX - lastX
      const d = (dx / Math.max(320, W)) * 2.4
      drag += d
      vel = d / Math.max(8, now - lastT)
      lastX = e.clientX
      lastT = now
    }
    const onUp = (e: PointerEvent) => {
      if (!dragging) return
      dragging = false
      sceneEl.removeAttribute("data-drag")
      if (sceneEl.hasPointerCapture(e.pointerId))
        sceneEl.releasePointerCapture(e.pointerId)
    }
    sceneEl.addEventListener("pointerdown", onDown)
    sceneEl.addEventListener("pointermove", onMove)
    sceneEl.addEventListener("pointerup", onUp)
    sceneEl.addEventListener("pointercancel", onUp)

    // ---- the one clock ----
    const clock = () => {
      if (!ready) return 0
      if (reduced) return T.end + 2
      return (performance.now() - startRef.current) / 1000
    }

    const markEl = markRef.current
    const letters = markEl
      ? (Array.from(markEl.querySelectorAll("[data-l]")) as HTMLElement[])
      : []
    const extras = markEl
      ? (Array.from(markEl.querySelectorAll("[data-x]")) as HTMLElement[])
      : []
    const countEl = countRef.current
    const cols = countEl
      ? (Array.from(countEl.querySelectorAll("[data-c]")) as HTMLElement[])
      : []
    const navEl = navRef.current
    const navItems = navEl
      ? (Array.from(navEl.querySelectorAll("[data-n]")) as HTMLElement[])
      : []
    const barEl = barRef.current
    const lines = barEl
      ? (Array.from(barEl.querySelectorAll("[data-line]")) as HTMLElement[])
      : []
    const unders = barEl
      ? (Array.from(barEl.querySelectorAll("[data-u]")) as HTMLElement[])
      : []
    const statEls = barEl
      ? (Array.from(barEl.querySelectorAll("[data-s]")) as HTMLElement[])
      : []
    const slot = (Math.PI * 2) / n

    let raf = 0
    let visible = true
    let lastFrame = performance.now()
    const draw = () => {
      raf = 0
      const now = performance.now()
      const dt = Math.min(0.05, (now - lastFrame) / 1000)
      lastFrame = now
      const t = clock()

      if (markEl) {
        const big = Math.min(58, Math.max(30, W * 0.034))
        const small = W < 480 ? 14 : 15
        const k = easeInOut3(span(t, T.shrink))
        const fs = lerp(big, small, k)
        markEl.style.fontSize = fs.toFixed(2) + "px"
        const topBig = Math.round(H * 0.045)
        const topNav = (navH - small) / 2 - small * 0.06
        markEl.style.top = lerp(topBig, topNav, k).toFixed(2) + "px"
        letters.forEach((el, i) => {
          const p = easeOut3(clamp01((t - T.markIn[0] - i * 0.09) / 0.4))
          el.style.transform =
            "translateY(" + ((1 - p) * 110).toFixed(1) + "%)"
        })
        extras.forEach((el, i) => {
          const p = easeOut3(clamp01((t - T.suffix[0] - i * 0.035) / 0.28))
          el.style.transform =
            "translateY(" + ((1 - p) * 110).toFixed(1) + "%)"
          const box = el.parentElement
          if (box)
            box.style.maxWidth =
              p >= 1 ? "none" : (p * 1.1).toFixed(3) + "em"
        })
        root.style.setProperty("--hrh-markw", Math.round(markEl.offsetWidth) + "px")
      }

      if (countEl) {
        const c = countAt(t)
        const rise = easeOut3(span(t, T.countRise))
        const out = span(t, T.countOut)
        countEl.style.opacity = (rise * (1 - out)).toFixed(3)
        countEl.style.transform =
          "translateY(" + ((1 - rise) * 40 + out * -12).toFixed(1) + "px)"
        countEl.style.visibility =
          out >= 1 || t <= 0 ? "hidden" : "visible"
        cols.forEach((el, i) => {
          el.style.transform =
            "translateY(" +
            (-odometer(c, 2 - i) * (100 / 11)).toFixed(3) +
            "%)"
        })
      }

      const skyK = easeOut3(span(t, T.sky))
      if (skyRef.current) skyRef.current.style.opacity = skyK.toFixed(3)
      if (coverRef.current)
        coverRef.current.style.opacity = (1 - skyK).toFixed(3)

      const fk = easeOut3(span(t, T.frame))
      const side = Math.round(lerp(0, W <= 720 ? 8 : 12, fk))
      sceneEl.style.clipPath =
        "inset(" +
        lerp(0, navH, fk).toFixed(1) +
        "px " +
        side +
        "px " +
        lerp(0, barH, fk).toFixed(1) +
        "px " +
        side +
        "px round " +
        lerp(0, 14, fk).toFixed(1) +
        "px)"
      if (t >= T.idle && !reduced) sceneEl.setAttribute("data-live", "")
      else sceneEl.removeAttribute("data-live")

      navItems.forEach((el, i) => {
        const p = easeOut3(clamp01((t - T.links[0] - i * 0.05) / 0.3))
        if (p >= 1) {
          el.style.opacity = ""
          el.style.transform = ""
          el.style.visibility = ""
          el.setAttribute("data-done", "")
          return
        }
        el.removeAttribute("data-done")
        el.style.opacity = (p * 0.72).toFixed(3)
        el.style.transform =
          "translateY(" + ((1 - p) * 8).toFixed(1) + "px)"
        el.style.visibility = p > 0 ? "visible" : "hidden"
      })
      lines.forEach((el, i) => {
        const p = easeOut3(span(t, i === 0 ? T.line1 : T.line2))
        el.style.transform = "translateY(" + ((1 - p) * 105).toFixed(1) + "%)"
      })
      unders.forEach((el, i) => {
        const p = easeInOut3(clamp01((t - T.underline[0] - i * 0.08) / 0.4))
        el.style.backgroundSize = (p * 100).toFixed(1) + "% 1px"
        const sup = el.querySelector("sup") as HTMLElement | null
        if (sup) sup.style.opacity = (p * 0.72).toFixed(3)
      })
      statEls.forEach((el, i) => {
        const st = stats[i]
        if (!st) return
        const p = easeOut3(span(t, T.stats))
        const shown = span(t, [T.stats[0] - 0.12, T.stats[0] + 0.1])
        const num = el.querySelector("b")
        if (num)
          num.textContent =
            (st.value * p).toFixed(st.decimals || 0) + (st.suffix || "")
        el.style.opacity = shown.toFixed(3)
        el.style.transform =
          "translateY(" + ((1 - shown) * 8).toFixed(1) + "px)"
      })

      if (built && !contextLost) {
        const { renderer, scene, camera, ring, cards: meshes, mats } = built
        if (!dragging) {
          drag += vel * dt * 1000
          vel *= Math.pow(0.0025, dt)
        }
        const spinT = reduced ? 0 : smoothStopTime(t, stopSpinAtSeconds)
        ring.rotation.y = ringYaw(spinT, slot, idleSpinScale) + drag
        const cam = cameraAt(t, frame.outside, frame.inside)
        ring.rotation.z = cam.roll
        camera.fov = cam.vfov
        camera.position.set(cam.px, cam.py, cam.pz)
        camera.lookAt(cam.tx, cam.ty, cam.tz)
        const centre = lerp(H / 2, (navH + (H - barH)) / 2, fk)
        camera.setViewOffset(W, H, 0, H / 2 - centre, W, H)
        camera.updateProjectionMatrix()
        for (let k = 0; k < meshes.length; k++) {
          const p = cardShown(t, k, meshes.length)
          const m = meshes[k]
          m.visible = p > 0
          if (!m.visible) continue
          const s = lerp(0.55, 1, easeOutBack(p))
          m.scale.set(s, s, s)
          m.rotation.x = 0
          m.rotation.z = (1 - easeOut3(p)) * -0.32
          mats[k].opacity = Math.min(1, p * 3)
          m.position.y = (1 - easeOut3(p)) * -0.08
        }
        renderer.render(scene, camera)
      }

      const stopLimit =
        stopSpinAtSeconds !== undefined
          ? Math.max(T.end + 0.4, stopSpinAtSeconds)
          : Infinity
      const moving =
        !reduced &&
        (t < stopLimit || dragging || Math.abs(vel) > 1e-5)
      if (visible && (moving || !ready)) raf = requestAnimationFrame(draw)
    }

    const kick = () => {
      if (!raf && visible) {
        lastFrame = performance.now()
        raf = requestAnimationFrame(draw)
      }
    }
    kick()

    const ro = new ResizeObserver(() => {
      measure()
      frame = framings()
      if (!raf) draw()
    })
    ro.observe(root)
    const io = new IntersectionObserver((es) => {
      visible = es.some((e) => e.isIntersecting)
      if (visible) kick()
    })
    io.observe(root)

    return () => {
      alive = false
      if (raf) cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      canvas.removeEventListener("webglcontextlost", onContextLost)
      canvas.removeEventListener("webglcontextrestored", onContextRestored)
      sceneEl.removeEventListener("pointerdown", onDown)
      sceneEl.removeEventListener("pointermove", onMove)
      sceneEl.removeEventListener("pointerup", onUp)
      sceneEl.removeEventListener("pointercancel", onUp)
      built?.dispose()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replays, n, stopSpinAtSeconds, idleSpinScale])

  const digitStack = (key: string) => (
    <span className="hrh-col" key={key}>
      <b data-c="">
        {Array.from({ length: 11 }, (_, i) => (
          <i key={i}>{i % 10}</i>
        ))}
      </b>
    </span>
  )

  return (
    <div
      ref={rootRef}
      className={"hrh-root" + (className ? " " + className : "")}
      style={{ height }}
    >
      <style>{CSS}</style>
      <div ref={sceneRef} className="hrh-scene" aria-hidden="true">
        <div ref={skyRef} className="hrh-sky">
          <div className="hrh-sky-scrim" />
        </div>
        <div ref={coverRef} className="hrh-cover" />
        <canvas ref={canvasRef} className="hrh-canvas" />
      </div>

      <div className="hrh-ui">
        <h1 ref={markRef} className="hrh-mark" aria-label={name + nameSuffix}>
          {mark.map((ch, i) => (
            <span key={"m" + i} aria-hidden="true">
              <i data-l="">{ch === " " ? "\u00A0" : ch}</i>
            </span>
          ))}
          {suffix.map((ch, i) => (
            <span
              key={"x" + i}
              aria-hidden="true"
              data-xw=""
              style={{ maxWidth: 0 }}
            >
              <i data-x="" style={{ transform: "translateY(110%)" }}>
                {ch === " " ? "\u00A0" : ch}
              </i>
            </span>
          ))}
          <span aria-hidden="true">
            <i data-l="">.</i>
          </span>
        </h1>

        <div
          ref={countRef}
          className="hrh-count"
          aria-hidden="true"
          style={{ opacity: 0 }}
        >
          <small>{loadingLabel}</small>
          <span className="hrh-digits">
            {digitStack("h")}
            {digitStack("t")}
            {digitStack("o")}
            <span className="hrh-pct">%</span>
          </span>
        </div>

        <nav ref={navRef} className="hrh-nav" aria-label="Primary">
          <div className="hrh-links">
            {links.map((l) => (
              <a
                key={l.label}
                href={l.href}
                data-n=""
                style={{ visibility: "hidden" }}
                onClick={
                  l.onClick
                    ? (e) => {
                        e.preventDefault()
                        l.onClick?.()
                      }
                    : undefined
                }
              >
                {l.label}
              </a>
            ))}
          </div>
          {secondaryAction && (
            <button
              type="button"
              data-n=""
              style={{ visibility: "hidden" }}
              onClick={secondaryAction.onClick}
            >
              {secondaryAction.label}
            </button>
          )}
          <button
            type="button"
            data-n=""
            style={{ visibility: "hidden" }}
            onClick={() => {
              setReplays((r) => r + 1)
              onReplay?.()
            }}
          >
            Replay ↺
          </button>
          {primaryAction &&
            (primaryAction.href ? (
              <a
                href={primaryAction.href}
                data-n=""
                className="hrh-nav-cta"
                style={{ visibility: "hidden" }}
                onClick={(e) => {
                  e.preventDefault()
                  primaryAction.onClick()
                }}
              >
                {primaryAction.label}
              </a>
            ) : (
              <button
                type="button"
                data-n=""
                className="hrh-nav-cta"
                style={{ visibility: "hidden" }}
                onClick={primaryAction.onClick}
              >
                {primaryAction.label}
              </button>
            ))}
        </nav>

        <div ref={barRef} className="hrh-bar">
          <p className="hrh-head">
            {headline.map((line, li) => (
              <span className="hrh-line" key={li}>
                <span data-line="" style={{ transform: "translateY(105%)" }}>
                  {line.map((wd, wi) =>
                    wd.underline ? (
                      wd.href ? (
                        <a
                          href={wd.href}
                          className="hrh-u hrh-u-btn"
                          style={{ textDecoration: "none" }}
                          data-u=""
                          key={wi}
                          onClick={(e) => {
                            if (wd.onClick) {
                              e.preventDefault()
                              wd.onClick()
                            }
                          }}
                        >
                          {wd.text}
                          <sup>↗</sup>
                        </a>
                      ) : wd.onClick ? (
                        <button
                          type="button"
                          className="hrh-u hrh-u-btn"
                          data-u=""
                          key={wi}
                          onClick={wd.onClick}
                        >
                          {wd.text}
                          <sup>↗</sup>
                        </button>
                      ) : (
                        <span className="hrh-u" data-u="" key={wi}>
                          {wd.text}
                          <sup>↗</sup>
                        </span>
                      )
                    ) : (
                      <React.Fragment key={wi}>{wd.text}</React.Fragment>
                    ),
                  )}
                </span>
              </span>
            ))}
          </p>
          <div className="hrh-stats">
            {stats.map((s) => (
              <div
                className="hrh-stat"
                data-s=""
                key={s.label}
                style={{ opacity: 0 }}
              >
                <b>{"0" + (s.suffix || "")}</b>
                <small>{s.label}</small>
              </div>
            ))}
          </div>
        </div>
        <span className="hrh-sr">
          {stats
            .map(
              (s) =>
                s.value.toFixed(s.decimals || 0) +
                (s.suffix || "") +
                " " +
                s.label,
            )
            .join(", ")}
        </span>
      </div>
    </div>
  )
}

export default HaloRingHero
