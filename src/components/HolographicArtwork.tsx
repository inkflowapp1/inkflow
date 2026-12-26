"use client";

import React, { useEffect, useRef, useState } from "react";

export function InkflowMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient id="inkflow-nib-a" x1="12" y1="52" x2="52" y2="12" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4F46E5" />
          <stop offset="55%" stopColor="#7C5CFF" />
          <stop offset="100%" stopColor="#00D4FF" />
        </linearGradient>
        <linearGradient id="inkflow-nib-b" x1="34" y1="14" x2="52" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#00E5FF" />
          <stop offset="100%" stopColor="#38E8B5" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="#0E101A" />
      <path d="M15 49L28.5 14H39.5L26 49H15Z" fill="url(#inkflow-nib-a)" />
      <path d="M36 27L42 14H50.5L44.5 27H36Z" fill="url(#inkflow-nib-b)" />
      <path d="M30.5 49L37 31H48L41.5 49H30.5Z" fill="#FFFFFF" fillOpacity="0.95" />
      <rect
        x="29.5"
        y="29"
        width="5"
        height="5"
        rx="1"
        transform="rotate(45 32 31.5)"
        fill="#0E101A"
      />
    </svg>
  );
}

export function HeroHoloArches() {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  return (
    <div
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const x = ((e.clientX - r.left) / r.width - 0.5) * 16;
        const y = ((e.clientY - r.top) / r.height - 0.5) * -16;
        setTilt({ x, y });
      }}
      onMouseLeave={() => setTilt({ x: 0, y: 0 })}
      className="relative flex items-center justify-center select-none"
    >
      {/* Subtle ambient Ink aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-6 rounded-full opacity-55 blur-3xl"
        style={{
          background:
            "radial-gradient(circle at 45% 40%, rgba(91,75,255,0.28), rgba(0,194,255,0.2) 52%, transparent 74%)",
        }}
      />

      <div
        className="relative transition-transform duration-300 ease-out"
        style={{
          transform: `perspective(800px) rotateX(${tilt.y}deg) rotateY(${tilt.x}deg)`,
        }}
      >
        <svg
          viewBox="0 0 280 240"
          fill="none"
          className="w-[260px] sm:w-[320px] md:w-[380px] h-auto animate-holo-float drop-shadow-[0_24px_44px_rgba(91,75,255,0.24)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="ink-blade-1" x1="36" y1="215" x2="170" y2="25" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#261B7A">
                <animate attributeName="stop-color" values="#261B7A;#4F46E5;#261B7A" dur="6s" repeatCount="indefinite" />
              </stop>
              <stop offset="40%" stopColor="#5B4BFF" />
              <stop offset="76%" stopColor="#00C2FF" />
              <stop offset="100%" stopColor="#38E8B5" />
            </linearGradient>
            <linearGradient id="ink-blade-2" x1="145" y1="25" x2="245" y2="120" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#00E5FF" />
              <stop offset="55%" stopColor="#38E8B5" />
              <stop offset="100%" stopColor="#9E6BFF" />
            </linearGradient>
            <linearGradient id="ink-blade-3" x1="120" y1="115" x2="225" y2="215" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#7C5CFF" />
              <stop offset="50%" stopColor="#FF6BD6" />
              <stop offset="100%" stopColor="#00C2FF" />
            </linearGradient>
          </defs>

          {/* Architectural kinetic frame accent */}
          <path
            d="M28 190L96 32"
            stroke="url(#ink-blade-2)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeOpacity="0.45"
            strokeDasharray="10 10"
          />
          <path
            d="M250 56L194 208"
            stroke="url(#ink-blade-1)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeOpacity="0.4"
            strokeDasharray="10 10"
          />

          {/* Main primary calligraphic prism blade (I / left nib) */}
          <path
            d="M44 212L108 28H166L102 212H44Z"
            fill="url(#ink-blade-1)"
          />
          {/* Subtle glass edge sheen on primary blade */}
          <path
            d="M114 38L60 198"
            stroke="#FFFFFF"
            strokeOpacity="0.32"
            strokeWidth="5"
            strokeLinecap="round"
          />

          {/* Upper right kinetic flow blade (F top stroke) */}
          <path
            d="M156 102L184 28H236L208 102H156Z"
            fill="url(#ink-blade-2)"
          />

          {/* Lower right kinetic flow blade (F lower stroke / right nib wing) */}
          <path
            d="M122 212L154 122H214L182 212H122Z"
            fill="url(#ink-blade-3)"
          />
          <path
            d="M161 134L138 198"
            stroke="#FFFFFF"
            strokeOpacity="0.3"
            strokeWidth="4.5"
            strokeLinecap="round"
          />

          {/* Center precision diamond nib vent */}
          <rect
            x="130"
            y="102"
            width="20"
            height="20"
            rx="4"
            transform="rotate(45 140 112)"
            fill="#FFFFFF"
          />
        </svg>
      </div>
    </div>
  );
}

export function OrbitalRings() {
  return (
    <svg
      viewBox="0 0 320 240"
      fill="none"
      className="w-full max-w-[300px] h-auto mx-auto"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="orb-g1" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#5B4BFF" />
          <stop offset="50%" stopColor="#00C2FF" />
          <stop offset="100%" stopColor="#38E8B5" />
        </linearGradient>
        <linearGradient id="orb-g2" x1="100%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#5B4BFF" />
          <stop offset="50%" stopColor="#9E6BFF" />
          <stop offset="100%" stopColor="#FF6BD6" />
        </linearGradient>
        <linearGradient id="orb-g3" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#00C2FF" />
          <stop offset="55%" stopColor="#38E8B5" />
          <stop offset="100%" stopColor="#5B4BFF" />
        </linearGradient>
      </defs>
      <g className="animate-orbit-slow" style={{ transformOrigin: "160px 120px" }}>
        <ellipse
          cx="160"
          cy="120"
          rx="116"
          ry="46"
          transform="rotate(-32 160 120)"
          stroke="url(#orb-g1)"
          strokeWidth="3.6"
        />
      </g>
      <g className="animate-orbit-mid" style={{ transformOrigin: "160px 120px" }}>
        <ellipse
          cx="160"
          cy="120"
          rx="116"
          ry="46"
          transform="rotate(32 160 120)"
          stroke="url(#orb-g2)"
          strokeWidth="3.6"
        />
      </g>
      <g className="animate-orbit-fast" style={{ transformOrigin: "160px 120px" }}>
        <ellipse
          cx="160"
          cy="120"
          rx="124"
          ry="40"
          transform="rotate(0 160 120)"
          stroke="url(#orb-g3)"
          strokeWidth="3.2"
          strokeOpacity="0.85"
        />
      </g>
      <rect
        x="151"
        y="111"
        width="18"
        height="18"
        rx="4"
        transform="rotate(45 160 120)"
        fill="url(#orb-g1)"
        className="animate-pulse"
      />
    </svg>
  );
}

export function UsageDonutRing({ percent = 72 }: { percent?: number }) {
  const [filled, setFilled] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setTimeout(() => setFilled(percent), 120);
          io.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [percent]);

  const r = 50;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - filled / 100);

  return (
    <div ref={ref} className="flex items-center gap-5">
      <svg viewBox="0 0 120 120" className="w-28 h-28 -rotate-90 shrink-0" aria-hidden="true">
        <defs>
          <linearGradient id="usage-ring-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#5B4BFF" />
            <stop offset="100%" stopColor="#00C2FF" />
          </linearGradient>
        </defs>
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke="currentColor"
          className="text-black/8 dark:text-white/10"
          strokeWidth="10"
        />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke="url(#usage-ring-grad)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 1.2s cubic-bezier(0.16, 1, 0.3, 1)" }}
        />
      </svg>
      <div>
        <div className="text-4xl font-bold tracking-tight tabular-nums">{filled}%</div>
        <div className="text-sm text-[var(--fg-muted)]">Remaining</div>
      </div>
    </div>
  );
}

export function CtaInfinityRibbon() {
  return (
    <svg
      viewBox="0 0 420 220"
      fill="none"
      className="pointer-events-none select-none w-[320px] md:w-[440px] h-auto opacity-95"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="cta-wave-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#00D4FF" />
          <stop offset="45%" stopColor="#FFFFFF" />
          <stop offset="80%" stopColor="#38E8B5" />
          <stop offset="100%" stopColor="#FF6BD6" />
        </linearGradient>
      </defs>
      <path
        d="M20 140C75 45 145 45 210 115C275 185 345 185 405 80"
        stroke="url(#cta-wave-grad)"
        strokeWidth="8"
        strokeLinecap="round"
      />
      <path
        d="M20 140C75 45 145 45 210 115C275 185 345 185 405 80"
        stroke="#FFFFFF"
        strokeOpacity="0.8"
        strokeWidth="3"
        strokeDasharray="65 355"
        strokeLinecap="round"
        className="animate-ribbon-flow"
      />
      <path
        d="M35 178C95 95 155 95 215 152C275 208 340 202 395 118"
        stroke="#FFFFFF"
        strokeOpacity="0.32"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Reveal({
  children,
  className = "",
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -24px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`${visible ? "reveal-visible" : "reveal-hidden"} ${className}`}
    >
      {children}
    </div>
  );
}

export function ToolIcon({ name }: { name: string }) {
  const cls = "h-4 w-4 text-[var(--fg-muted)] shrink-0";
  switch (name) {
    case "Codex":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cls}>
          <circle cx="12" cy="12" r="8" />
          <path d="M9.5 9.5L7 12l2.5 2.5M14.5 9.5L17 12l-2.5 2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "Claude Code":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cls}>
          <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4" strokeLinecap="round" />
        </svg>
      );
    case "Cursor":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cls}>
          <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" strokeLinejoin="round" />
          <path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" />
        </svg>
      );
    case "Cline":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cls}>
          <rect x="4" y="6" width="16" height="12" rx="4" />
          <circle cx="9.5" cy="12" r="1.2" fill="currentColor" />
          <circle cx="14.5" cy="12" r="1.2" fill="currentColor" />
        </svg>
      );
    case "Roo Code":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cls}>
          <path d="M5 18l4-8 4 4 6-9" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="19" cy="5" r="1.5" fill="currentColor" />
        </svg>
      );
    case "Windsurf":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cls}>
          <path d="M3 16c3-6 6-6 9 0s6 6 9 0" strokeLinecap="round" />
          <path d="M3 10c3-6 6-6 9 0s6 6 9 0" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cls}>
          <path d="M16 4l4 2v12l-4 2-9-8 9-8z" strokeLinejoin="round" />
          <path d="M7 8l-3 2v4l3 2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
}
