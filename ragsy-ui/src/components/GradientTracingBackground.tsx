import { useEffect, useRef, useState } from "react"
import { useReducedMotion } from "motion/react"
import { GradientTracing } from "@/components/ui/gradient-tracing"
import "./GradientTracingBackground.css"

type Kink = [xRatio: number, yOffset: number]

interface Trace {
  /** Vertical position of the band, as a fraction of container height. */
  top: number
  band: number
  duration: number
  kinks: Kink[]
  strokeWidth: number
}

/* Durations are deliberately non-multiples of each other: every trace starts
 * animating at mount, so only differing periods keep them from pulsing in
 * lockstep. */
const TRACES: Trace[] = [
  { top: 0.13, band: 56, duration: 5.5, strokeWidth: 1.4, kinks: [[0.24, -16], [0.52, 12], [0.78, -8]] },
  { top: 0.31, band: 48, duration: 7.3, strokeWidth: 1.2, kinks: [[0.36, 14], [0.68, -12]] },
  { top: 0.52, band: 60, duration: 6.1, strokeWidth: 1.4, kinks: [[0.18, 10], [0.46, -18], [0.82, 6]] },
  { top: 0.71, band: 44, duration: 8.7, strokeWidth: 1.2, kinks: [[0.3, -10], [0.6, 12]] },
  { top: 0.88, band: 52, duration: 6.9, strokeWidth: 1.3, kinks: [[0.28, 12], [0.58, -14], [0.86, 8]] },
]

const PALETTE: Record<"dark" | "light", [string, string, string]> = {
  dark: ["#10a37f", "#2EB9DF", "#9E00FF"],
  light: ["#0f8f70", "#1a9fd4", "#7c3aed"],
}

function tracePath(width: number, band: number, kinks: Kink[]): string {
  const mid = band / 2
  const points: Array<[number, number]> = [
    [0, mid],
    ...kinks.map(([xRatio, yOffset]) => [width * xRatio, mid + yOffset] as [number, number]),
    [width, mid],
  ]
  return `M${points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" L")}`
}

interface GradientTracingBackgroundProps {
  theme?: "dark" | "light"
}

export default function GradientTracingBackground({
  theme = "dark",
}: GradientTracingBackgroundProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const reduceMotion = useReducedMotion()

  useEffect(() => {
    const el = hostRef.current
    if (!el) return

    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      // Round to whole pixels: sub-pixel deltas would re-render on every
      // scrollbar twitch without changing anything visible.
      setSize((previous) => {
        const next = { width: Math.round(width), height: Math.round(height) }
        return previous.width === next.width && previous.height === next.height
          ? previous
          : next
      })
    })

    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Decorative only — with reduced motion the honest thing is to draw nothing
  // rather than freeze a grid of lines across the page.
  if (reduceMotion) return <div className="trace-bg" ref={hostRef} aria-hidden="true" />

  const { width, height } = size
  const ready = width > 0 && height > 0

  return (
    <div className="trace-bg" ref={hostRef} aria-hidden="true">
      {ready &&
        TRACES.map((trace, index) => (
          <div
            key={index}
            className="trace-bg__line"
            style={{ top: `${trace.top * height}px` }}
          >
            <GradientTracing
              width={width}
              height={trace.band}
              baseColor="currentColor"
              gradientColors={PALETTE[theme]}
              animationDuration={trace.duration}
              strokeWidth={trace.strokeWidth}
              path={tracePath(width, trace.band, trace.kinks)}
            />
          </div>
        ))}
    </div>
  )
}
