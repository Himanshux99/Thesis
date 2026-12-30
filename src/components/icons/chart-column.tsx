"use client";

import type { Variants } from "motion/react";
import { motion, useAnimation } from "motion/react";
import { forwardRef, type HTMLAttributes, useImperativeHandle } from "react";
import { cn } from "@/lib/utils";

const BAR: Variants = {
  normal: { pathLength: 1, opacity: 1 },
  animate: (i: number) => ({ pathLength: [0, 1], opacity: [0, 1], transition: { delay: i * 0.1, duration: 0.3 } }),
};

export const ChartColumnIcon = forwardRef<
  { startAnimation: () => void; stopAnimation: () => void },
  HTMLAttributes<HTMLDivElement> & { size?: number }
>(({ className, size = 16, ...props }, ref) => {
  const controls = useAnimation();
  useImperativeHandle(ref, () => ({
    startAnimation: () => controls.start("animate"),
    stopAnimation: () => controls.start("normal"),
  }));
  return (
    <span className={cn("inline-flex shrink-0", className)} {...props}>
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 3v16a2 2 0 0 0 2 2h16" />
        {["M8 17v-3", "M13 17V5", "M18 17V9"].map((d, i) => (
          <motion.path key={d} d={d} custom={i} variants={BAR} animate={controls} />
        ))}
      </svg>
    </span>
  );
});

ChartColumnIcon.displayName = "ChartColumnIcon";
