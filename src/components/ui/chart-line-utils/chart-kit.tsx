import React, { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "../../../lib/utils";

export type ChartCurve = "smooth" | "linear" | "step";
export type ChartDatum = Record<string, string | number | null | undefined>;
export interface ChartSeries {
  key: string;
  label: string;
  color?: string;
}
export type Point = [number, number];
export type ValueFormat =
  | "number"
  | "compact"
  | "percent"
  | "currency"
  | ((value: number) => string);

export interface ChartBaseProps {
  title?: string;
  description?: string;
  titleSize?: "sm" | "md" | "lg";
  surface?: "dark" | "light";
  accent?: string;
  palette?: string[];
  icon?: React.ReactNode;
  radius?: "none" | "sm" | "md" | "lg" | "xl" | "2xl";
  bare?: boolean;
  animate?: boolean;
  duration?: number;
  delay?: number;
  once?: boolean;
  valueFormat?: ValueFormat;
  currency?: string;
  decimals?: number;
  className?: string;
}

export interface ChartTheme {
  surface: "dark" | "light";
  bg: string;
  cardBg: string;
  border: string;
  fg: string;
  muted: string;
  subtle: string;
  grid: string;
  accent: string;
  tooltipBg: string;
  tooltipBorder: string;
  palette: string[];
}

export function chartTheme(
  surface: "dark" | "light" = "dark",
  accent?: string,
): ChartTheme {
  if (surface === "light") {
    return {
      surface: "light",
      bg: "#FFFFFF",
      cardBg: "#FFFFFF",
      border: "rgba(9, 9, 8, 0.2)",
      fg: "#080808",
      muted: "rgba(9, 9, 8, 0.72)",
      subtle: "rgba(9, 9, 8, 0.45)",
      grid: "rgba(9, 9, 8, 0.14)",
      accent: accent ?? "#D9885B",
      tooltipBg: "#FFFFFF",
      tooltipBorder: "#080808",
      palette: ["#D9885B", "#080808", "#2E6346", "#4D3D32", "#9E3B24"],
    };
  }
  return {
    surface: "dark",
    bg: "#0C0C0C",
    cardBg: "#111111",
    border: "rgba(255, 255, 255, 0.16)",
    fg: "#FFFFFF",
    muted: "rgba(255, 255, 255, 0.72)",
    subtle: "rgba(255, 255, 255, 0.35)",
    grid: "rgba(255, 255, 255, 0.1)",
    accent: accent ?? "#FFFFFF",
    tooltipBg: "#181818",
    tooltipBorder: "rgba(255, 255, 255, 0.25)",
    palette: ["#FFFFFF", "#EDA97E", "#8CC4A3", "#A3A3A3", "#F07167"],
  };
}

export function resolveSeries(
  series: ChartSeries[],
  theme: ChartTheme,
  palette?: string[],
): Array<{ key: string; label: string; color: string }> {
  const colors = palette && palette.length > 0 ? palette : theme.palette;
  return series.map((s, idx) => ({
    key: s.key,
    label: s.label,
    color: s.color ?? colors[idx % colors.length],
  }));
}

export function toNumber(v: unknown): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

export function niceTicks(min: number, max: number, count = 4): number[] {
  const targetCount = Math.max(2, count);
  let lo = Number.isFinite(min) ? min : 0;
  let hi = Number.isFinite(max) ? max : 1;
  if (lo === hi) {
    hi = lo === 0 ? 10 : lo + Math.abs(lo) * 0.2 || 1;
  }
  if (lo > hi) [lo, hi] = [hi, lo];

  const span = hi - lo;
  const roughStep = span / (targetCount - 1);
  const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const norm = roughStep / mag;
  let niceNorm = 1;
  if (norm <= 1) niceNorm = 1;
  else if (norm <= 2) niceNorm = 2;
  else if (norm <= 2.5) niceNorm = 2.5;
  else if (norm <= 5) niceNorm = 5;
  else niceNorm = 10;

  const step = niceNorm * mag;
  const start = Math.floor(lo / step) * step;
  const end = Math.ceil(hi / step) * step;

  const ticks: number[] = [];
  for (let v = start; v <= end + step * 0.001; v += step) {
    ticks.push(Math.round(v * 1e6) / 1e6);
    if (ticks.length > 24) break;
  }
  return ticks;
}

/**
 * Generates an SVG path string using monotone cubic interpolation (Fritsch-Carlson)
 * for smooth curves without overshoot, or linear/step segments.
 */
export function linePath(pts: Point[], curve: ChartCurve = "smooth"): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M${pts[0][0]},${pts[0][1]}`;

  if (curve === "linear") {
    return `M${pts.map(([x, y]) => `${x},${y}`).join("L")}`;
  }

  if (curve === "step") {
    let d = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) {
      d += `L${pts[i][0]},${pts[i - 1][1]}L${pts[i][0]},${pts[i][1]}`;
    }
    return d;
  }

  // Monotone cubic spline (Fritsch-Carlson) prevents curve overshooting [yMin, yMax]
  const n = pts.length;
  const dx: number[] = [];
  const dy: number[] = [];
  const slopes: number[] = [];

  for (let i = 0; i < n - 1; i++) {
    const ddx = pts[i + 1][0] - pts[i][0];
    const ddy = pts[i + 1][1] - pts[i][1];
    dx.push(ddx);
    dy.push(ddy);
    slopes.push(ddx === 0 ? 0 : ddy / ddx);
  }

  const tangents: number[] = new Array(n).fill(0);
  tangents[0] = slopes[0] ?? 0;
  tangents[n - 1] = slopes[n - 2] ?? 0;

  for (let i = 1; i < n - 1; i++) {
    const s0 = slopes[i - 1];
    const s1 = slopes[i];
    if (s0 * s1 <= 0) {
      tangents[i] = 0;
    } else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      tangents[i] = (w1 + w2) / (w1 / s0 + w2 / s1);
    }
  }

  let path = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const seg = (x1 - x0) / 3;
    const cx1 = Math.round((x0 + seg) * 100) / 100;
    const cy1 = Math.round((y0 + tangents[i] * seg) * 100) / 100;
    const cx2 = Math.round((x1 - seg) * 100) / 100;
    const cy2 = Math.round((y1 - tangents[i + 1] * seg) * 100) / 100;
    path += `C${cx1},${cy1} ${cx2},${cy2} ${x1},${y1}`;
  }
  return path;
}

export function createFormatter(
  format: ValueFormat,
  opts?: { currency?: string; decimals?: number },
): (v: number) => string {
  if (typeof format === "function") return format;
  const decimals = opts?.decimals;
  if (format === "currency") {
    const intl = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: opts?.currency ?? "USD",
      maximumFractionDigits: decimals ?? 0,
    });
    return (v) => intl.format(v);
  }
  if (format === "percent") {
    return (v) => `${v.toFixed(decimals ?? 0)}%`;
  }
  if (format === "compact") {
    const intl = new Intl.NumberFormat("en-US", {
      notation: "compact",
      maximumFractionDigits: decimals ?? 1,
    });
    return (v) => intl.format(v);
  }
  const intl = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: decimals ?? 1,
  });
  return (v) => intl.format(v);
}

export function useChartReveal(once = true, animated = true) {
  const ref = useRef<HTMLDivElement | null>(null);
  const reducedMotion = Boolean(useReducedMotion());
  const still = !animated || reducedMotion;
  const [shown, setShown] = useState(still);

  useEffect(() => {
    if (still) {
      setShown(true);
      return;
    }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setShown(true);
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight && rect.bottom > 0) {
      setShown(true);
      if (once) return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          if (once) observer.disconnect();
        } else if (!once) {
          setShown(false);
        }
      },
      { threshold: 0.1 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [once, still]);

  return { ref, shown, still };
}

const RADIUS_CLASS: Record<NonNullable<ChartBaseProps["radius"]>, string> = {
  none: "rounded-none",
  sm: "rounded-sm",
  md: "rounded-md",
  lg: "rounded-lg",
  xl: "rounded-xl",
  "2xl": "rounded-2xl",
};

const TITLE_SIZE_CLASS: Record<NonNullable<ChartBaseProps["titleSize"]>, string> = {
  sm: "text-xs font-semibold",
  md: "text-sm font-semibold",
  lg: "text-base font-semibold",
};

export function ChartCard({
  theme,
  title,
  description,
  titleSize = "md",
  value,
  delta,
  icon,
  radius = "xl",
  bare = false,
  className,
  children,
}: {
  theme: ChartTheme;
  title?: string;
  description?: string;
  titleSize?: ChartBaseProps["titleSize"];
  value?: React.ReactNode;
  delta?: number;
  icon?: React.ReactNode;
  radius?: ChartBaseProps["radius"];
  bare?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const hasHeader = Boolean(title || description || value !== undefined);
  const deltaFormatted =
    delta !== undefined && Number.isFinite(delta)
      ? `${delta >= 0 ? "+" : ""}${delta.toFixed(1)}%`
      : null;
  const deltaPositive = (delta ?? 0) >= 0;

  return (
    <div
      className={cn(
        "w-full transition-colors",
        bare ? "p-0" : cn("p-4 sm:p-5 border", RADIUS_CLASS[radius]),
        className,
      )}
      style={
        bare
          ? undefined
          : {
              backgroundColor: theme.cardBg,
              borderColor: theme.border,
              color: theme.fg,
            }
      }
    >
      {hasHeader && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            {icon && (
              <div
                className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border"
                style={{
                  borderColor: theme.border,
                  color: theme.accent,
                  backgroundColor:
                    theme.surface === "dark"
                      ? "rgba(212, 212, 212,0.08)"
                      : "rgba(212, 212, 212,0.55)",
                }}
              >
                {icon}
              </div>
            )}
            <div className="min-w-0">
              {title && (
                <h3
                  className={cn(
                    "tracking-tight leading-snug",
                    TITLE_SIZE_CLASS[titleSize],
                  )}
                  style={{ color: theme.fg }}
                >
                  {title}
                </h3>
              )}
              {description && (
                <p
                  className="mt-0.5 text-[11px] leading-relaxed"
                  style={{ color: theme.muted }}
                >
                  {description}
                </p>
              )}
            </div>
          </div>

          {value !== undefined && (
            <div className="flex items-baseline gap-2 font-mono tabular-nums">
              <div
                className="text-xl sm:text-2xl font-semibold tracking-tight"
                style={{ color: theme.fg }}
              >
                {value}
              </div>
              {deltaFormatted && (
                <span
                  className={cn(
                    "rounded px-1.5 py-0.5 text-[11px] font-medium border",
                    theme.surface === "dark"
                      ? deltaPositive
                        ? "bg-[#8CC4A3]/15 text-[#8CC4A3] border-[#8CC4A3]/35"
                        : "bg-[#E67E66]/15 text-[#E67E66] border-[#E67E66]/35"
                      : deltaPositive
                        ? "bg-[#2E6346]/10 text-[#2E6346] border-[#2E6346]/30"
                        : "bg-[#9E3B24]/10 text-[#9E3B24] border-[#9E3B24]/30",
                  )}
                >
                  {deltaFormatted}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {children}
    </div>
  );
}

export function ChartPattern({
  id,
  color,
  texture = "hatch",
}: {
  id: string;
  color: string;
  texture?: "hatch" | "dots";
  theme?: ChartTheme;
}) {
  if (texture === "dots") {
    return (
      <pattern id={id} width="5" height="5" patternUnits="userSpaceOnUse">
        <circle cx="1.25" cy="1.25" r="1.1" fill={color} />
        <circle cx="3.75" cy="3.75" r="1.1" fill={color} />
      </pattern>
    );
  }
  return (
    <pattern
      id={id}
      width="6"
      height="6"
      patternUnits="userSpaceOnUse"
      patternTransform="rotate(45)"
    >
      <line
        x1="0"
        y1="0"
        x2="0"
        y2="6"
        stroke={color}
        strokeWidth="1.5"
        strokeOpacity="0.65"
      />
    </pattern>
  );
}

export function ChartTooltip({
  open,
  x,
  y,
  width,
  title,
  rows,
  theme,
}: {
  open: boolean;
  x: number;
  y: number;
  width: number;
  title?: string;
  rows: Array<{ label: string; value: string; color: string }>;
  theme: ChartTheme;
}) {
  if (!open || rows.length === 0 || width <= 0) return null;

  const flipLeft = x > width * 0.62;
  const offsetX = flipLeft ? x - 12 : x + 12;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.12 }}
      className="pointer-events-none absolute top-0 z-20 min-w-[168px] max-w-[230px] rounded-lg border px-3 py-2 shadow-xl backdrop-blur-md"
      style={{
        left: offsetX,
        top: Math.max(4, y - 24),
        transform: flipLeft ? "translateX(-100%)" : "translateX(0)",
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        color: theme.fg,
      }}
    >
      {title && (
        <div
          className="mb-1.5 border-b pb-1 font-mono text-[10px] uppercase tracking-[0.14em]"
          style={{ borderColor: theme.border, color: theme.muted }}
        >
          {title}
        </div>
      )}
      <div className="space-y-1">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between gap-3 text-[11px]"
          >
            <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: row.color }}
              />
              <span className="truncate" style={{ color: theme.muted }}>
                {row.label}
              </span>
            </span>
            <span
              className="font-mono font-medium tabular-nums shrink-0"
              style={{ color: theme.fg }}
            >
              {row.value}
            </span>
          </div>
        ))}
      </div>
    </motion.div>
  );
}

export function ChartLegend({
  series,
  theme,
  hidden,
  onToggle,
}: {
  series: Array<{ key: string; label: string; color: string; texture?: string }>;
  theme: ChartTheme;
  hidden: Set<string>;
  onToggle: (key: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {series.map((s) => {
        const isHidden = hidden.has(s.key);
        return (
          <button
            key={s.key}
            type="button"
            onClick={() => onToggle(s.key)}
            aria-pressed={!isHidden}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-opacity",
              isHidden ? "opacity-45" : "opacity-100 hover:opacity-90",
            )}
            style={{
              borderColor: theme.border,
              backgroundColor:
                theme.surface === "dark"
                  ? "rgba(212, 212, 212,0.08)"
                  : "rgba(212, 212, 212,0.45)",
              color: theme.fg,
            }}
          >
            <span
              className="size-2 rounded-full shrink-0"
              style={{ backgroundColor: s.color }}
            />
            <span>{s.label}</span>
          </button>
        );
      })}
    </div>
  );
}
