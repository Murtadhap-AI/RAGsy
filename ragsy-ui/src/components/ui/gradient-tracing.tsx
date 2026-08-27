"use client"

import React, { useId } from "react"
import { motion } from "motion/react"

/*
 * Two changes from the source component, both required to run here:
 *
 *  1. `import Image from "next/image"` was dropped — it is unused by the
 *     component, and this is a Vite app, so the import alone fails the build.
 *  2. The gradient id came from `Math.random()`, which produces a new id on
 *     every render and is not stable under StrictMode's double render or
 *     concurrent rendering. `useId()` gives a stable, collision-free id; the
 *     colons React puts in it are stripped because they are not valid inside
 *     an SVG `url(#…)` reference.
 */

interface GradientTracingProps {
  width: number
  height: number
  baseColor?: string
  gradientColors?: [string, string, string]
  animationDuration?: number
  strokeWidth?: number
  path?: string
  className?: string
}

export const GradientTracing: React.FC<GradientTracingProps> = ({
  width,
  height,
  baseColor = "black",
  gradientColors = ["#2EB9DF", "#2EB9DF", "#9E00FF"],
  animationDuration = 2,
  strokeWidth = 2,
  path = `M0,${height / 2} L${width},${height / 2}`,
  className,
}) => {
  const rawId = useId()
  const gradientId = `pulse-${rawId.replace(/:/g, "")}`

  return (
    <div className={className ?? "relative"} style={{ width, height }}>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        fill="none"
      >
        <path
          d={path}
          stroke={baseColor}
          strokeOpacity="0.2"
          strokeWidth={strokeWidth}
        />
        <path
          d={path}
          stroke={`url(#${gradientId})`}
          strokeLinecap="round"
          strokeWidth={strokeWidth}
        />
        <defs>
          <motion.linearGradient
            animate={{
              x1: [0, width * 2],
              x2: [0, width],
            }}
            transition={{
              duration: animationDuration,
              repeat: Infinity,
              ease: "linear",
            }}
            id={gradientId}
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor={gradientColors[0]} stopOpacity="0" />
            <stop stopColor={gradientColors[1]} />
            <stop offset="1" stopColor={gradientColors[2]} stopOpacity="0" />
          </motion.linearGradient>
        </defs>
      </svg>
    </div>
  )
}
