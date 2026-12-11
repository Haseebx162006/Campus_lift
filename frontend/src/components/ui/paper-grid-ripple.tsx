"use client";

import { useEffect, useRef } from "react";

interface ClickWave {
  /** Center X in document coordinates (clientX + scrollX) */
  docX: number;
  /** Center Y in document coordinates (clientY + scrollY) */
  docY: number;
  startTime: number;
  maxRadius: number;
  durationMs: number;
  strength: number;
}

interface GridCellState {
  gx: number;
  gy: number;
  energy: number;
  holdUntil: number;
  cobalt: number;
}

const CELL_SIZE = 24;
const CURSOR_RADIUS_PX = 68;
const HOLD_MS = 210;
const COOL_RATE = 4.2;
const PULSE_SPEED_PX_PER_S = 620;
const LEADING_SIGMA = CELL_SIZE * 0.65;
const TRAILING_SIGMA = CELL_SIZE * 1.5;

/** Smoothstep easing from 0..1 */
function smooth01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Pixel-locked quantized graph-paper grid ripple layer.
 * - Aligns every cell 1:1 with the document's 24px `.paper-grid` squares (scroll-aware).
 * - Cursor movement paints a continuous, velocity-interpolated highlighter trail with soft hold & decay,
 *   plus a subtle live pointer spotlight on surrounding grid lines.
 * - Clicking triggers an asymmetric Gaussian shockwave quantized to 24px squares (fill + glowing borders).
 * - Automatically pauses rAF when idle and honors `prefers-reduced-motion`.
 */
export function PaperGridRipple() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduceMotion = reducedMotionQuery.matches;

    const onMotionChange = (e: MediaQueryListEvent) => {
      reduceMotion = e.matches;
    };
    reducedMotionQuery.addEventListener("change", onMotionChange);

    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const cells = new Map<string, GridCellState>();
    const waves: ClickWave[] = [];

    let lastPointer: { x: number; y: number; time: number } | null = null;
    const liveSpotlight: { x: number; y: number; alpha: number } = { x: -999, y: -999, alpha: 0 };
    let pointerInside = false;
    let rafId = 0;
    let lastFrameTime = 0;

    const addCellEnergy = (
      gx: number,
      gy: number,
      energy: number,
      now: number,
      cobalt = 0
    ) => {
      const key = `${gx},${gy}`;
      const clamped = Math.min(1, energy);
      const existing = cells.get(key);
      if (existing) {
        if (clamped >= existing.energy * 0.9) {
          existing.energy = Math.max(existing.energy, clamped);
          existing.holdUntil = Math.max(existing.holdUntil, now + HOLD_MS);
        }
        existing.cobalt = Math.max(existing.cobalt, Math.min(1, cobalt));
      } else {
        cells.set(key, {
          gx,
          gy,
          energy: clamped,
          holdUntil: now + HOLD_MS,
          cobalt: Math.min(1, cobalt),
        });
      }
    };

    const paintStamp = (docX: number, docY: number, speedFactor: number, now: number) => {
      const radius = CURSOR_RADIUS_PX + speedFactor * 16;
      const minGx = Math.floor((docX - radius + 1) / CELL_SIZE);
      const maxGx = Math.floor((docX + radius + 1) / CELL_SIZE);
      const minGy = Math.floor((docY - radius + 1) / CELL_SIZE);
      const maxGy = Math.floor((docY + radius + 1) / CELL_SIZE);

      for (let gx = minGx; gx <= maxGx; gx++) {
        const cx = gx * CELL_SIZE - 1 + CELL_SIZE * 0.5;
        for (let gy = minGy; gy <= maxGy; gy++) {
          const cy = gy * CELL_SIZE - 1 + CELL_SIZE * 0.5;
          const dist = Math.hypot(cx - docX, cy - docY);
          if (dist <= radius) {
            const norm = 1 - dist / radius;
            const s = smooth01(norm);
            const falloff = s * s * (3 - 2 * s);
            const peak = (0.58 + speedFactor * 0.25) * falloff;
            if (peak > 0.03) {
              addCellEnergy(gx, gy, peak, now, speedFactor * falloff * 0.5);
            }
          }
        }
      }
    };

    const wake = () => {
      if (rafId) return;
      lastFrameTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const tick = (now: number) => {
      rafId = 0;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      const scrollX = window.scrollX;
      const scrollY = window.scrollY;

      ctx.clearRect(0, 0, width, height);

      // Update live cursor spotlight alpha
      const targetSpotAlpha = !reduceMotion && pointerInside ? 1 : 0;
      liveSpotlight.alpha += (targetSpotAlpha - liveSpotlight.alpha) * Math.min(1, dt * 10);

      // 0. Subtle pointer spotlight illuminating nearby grid lines
      if (liveSpotlight.alpha > 0.02 && !reduceMotion) {
        const spotRadius = 110;
        const docX = liveSpotlight.x + scrollX;
        const docY = liveSpotlight.y + scrollY;
        const minGx = Math.floor((docX - spotRadius + 1) / CELL_SIZE);
        const maxGx = Math.floor((docX + spotRadius + 1) / CELL_SIZE);
        const minGy = Math.floor((docY - spotRadius + 1) / CELL_SIZE);
        const maxGy = Math.floor((docY + spotRadius + 1) / CELL_SIZE);

        for (let gx = minGx; gx <= maxGx; gx++) {
          const cx = gx * CELL_SIZE - 1 + CELL_SIZE * 0.5;
          const vx = gx * CELL_SIZE - scrollX;
          for (let gy = minGy; gy <= maxGy; gy++) {
            const cy = gy * CELL_SIZE - 1 + CELL_SIZE * 0.5;
            const dist = Math.hypot(cx - docX, cy - docY);
            if (dist < spotRadius) {
              const g = 1 - dist / spotRadius;
              const spot = g * g * liveSpotlight.alpha * 0.22;
              if (spot > 0.015) {
                const vy = gy * CELL_SIZE - scrollY;
                ctx.strokeStyle = `rgba(37, 99, 168, ${(spot * 0.55).toFixed(3)})`;
                ctx.lineWidth = 1;
                ctx.strokeRect(vx - 0.5, vy - 0.5, CELL_SIZE, CELL_SIZE);
              }
            }
          }
        }
      }

      // 1. Cool and draw cursor-trail cells
      const decay = Math.exp(-dt * COOL_RATE);
      for (const [key, cell] of cells.entries()) {
        if (now > cell.holdUntil) {
          cell.energy *= decay;
          cell.cobalt *= decay;
        }
        if (cell.energy < 0.015) {
          cells.delete(key);
          continue;
        }

        const vx = cell.gx * CELL_SIZE - scrollX;
        const vy = cell.gy * CELL_SIZE - scrollY;
        if (vx + CELL_SIZE < 0 || vy + CELL_SIZE < 0 || vx > width || vy > height) {
          continue;
        }

        const fillAlpha = Math.min(0.42, cell.energy * 0.44);
        const borderAlpha = Math.min(0.75, cell.energy * 0.72);

        ctx.fillStyle = `rgba(247, 230, 74, ${fillAlpha.toFixed(3)})`;
        ctx.fillRect(vx, vy, CELL_SIZE - 1, CELL_SIZE - 1);

        ctx.strokeStyle =
          cell.cobalt > 0.16
            ? `rgba(37, 99, 168, ${(borderAlpha * 0.34).toFixed(3)})`
            : `rgba(247, 230, 74, ${(borderAlpha * 0.85).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.strokeRect(vx - 0.5, vy - 0.5, CELL_SIZE, CELL_SIZE);
      }

      // 2. Advance and draw expanding click waves quantized to 24px grid squares
      for (let i = waves.length - 1; i >= 0; i--) {
        const wave = waves[i];
        const elapsed = now - wave.startTime;
        const progress = elapsed / wave.durationMs;

        if (progress >= 1) {
          waves.splice(i, 1);
          continue;
        }

        const elapsedSec = elapsed / 1000;
        const radius = Math.min(wave.maxRadius, elapsedSec * PULSE_SPEED_PX_PER_S);
        const distanceAtten = Math.pow(Math.max(0, 1 - radius / (wave.maxRadius + TRAILING_SIGMA)), 0.6);
        const fade = distanceAtten * Math.pow(1 - progress, 0.85) * wave.strength;

        if (reduceMotion) {
          const gx = Math.floor((wave.docX + 1) / CELL_SIZE);
          const gy = Math.floor((wave.docY + 1) / CELL_SIZE);
          const vx = gx * CELL_SIZE - scrollX;
          const vy = gy * CELL_SIZE - scrollY;
          ctx.fillStyle = `rgba(247, 230, 74, ${(0.38 * fade).toFixed(3)})`;
          ctx.fillRect(vx, vy, CELL_SIZE - 1, CELL_SIZE - 1);
          continue;
        }

        const reach = radius + LEADING_SIGMA * 2.4;
        const minGx = Math.max(
          Math.floor((scrollX - CELL_SIZE) / CELL_SIZE),
          Math.floor((wave.docX - reach + 1) / CELL_SIZE)
        );
        const maxGx = Math.min(
          Math.floor((scrollX + width + CELL_SIZE) / CELL_SIZE),
          Math.floor((wave.docX + reach + 1) / CELL_SIZE)
        );
        const minGy = Math.max(
          Math.floor((scrollY - CELL_SIZE) / CELL_SIZE),
          Math.floor((wave.docY - reach + 1) / CELL_SIZE)
        );
        const maxGy = Math.min(
          Math.floor((scrollY + height + CELL_SIZE) / CELL_SIZE),
          Math.floor((wave.docY + reach + 1) / CELL_SIZE)
        );

        for (let gx = minGx; gx <= maxGx; gx++) {
          const cx = gx * CELL_SIZE - 1 + CELL_SIZE * 0.5;
          const vx = gx * CELL_SIZE - scrollX;
          for (let gy = minGy; gy <= maxGy; gy++) {
            const cy = gy * CELL_SIZE - 1 + CELL_SIZE * 0.5;
            const dist = Math.hypot(cx - wave.docX, cy - wave.docY);
            const delta = dist - radius;
            const sigma = delta >= 0 ? LEADING_SIGMA : TRAILING_SIGMA;
            const ringIntensity = Math.exp(-Math.pow(delta / sigma, 2));
            const total = ringIntensity * fade;

            if (total > 0.025) {
              const vy = gy * CELL_SIZE - scrollY;
              const fillAlpha = Math.min(0.48, total * 0.48);
              const borderAlpha = Math.min(0.8, total * 0.78);

              ctx.fillStyle = `rgba(247, 230, 74, ${fillAlpha.toFixed(3)})`;
              ctx.fillRect(vx, vy, CELL_SIZE - 1, CELL_SIZE - 1);

              // Glowing highlighter border, with a subtle cobalt crest on the leading outer wavefront
              if (delta >= 0 && delta < LEADING_SIGMA * 1.1) {
                ctx.strokeStyle = `rgba(37, 99, 168, ${(borderAlpha * 0.52).toFixed(3)})`;
              } else {
                ctx.strokeStyle = `rgba(247, 230, 74, ${borderAlpha.toFixed(3)})`;
              }
              ctx.lineWidth = 1;
              ctx.strokeRect(vx - 0.5, vy - 0.5, CELL_SIZE, CELL_SIZE);
            }
          }
        }
      }

      if (cells.size > 0 || waves.length > 0 || liveSpotlight.alpha > 0.02) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (reduceMotion || e.pointerType === "touch") return;
      const now = performance.now();
      pointerInside = true;
      liveSpotlight.x = e.clientX;
      liveSpotlight.y = e.clientY;

      const docX = e.clientX + window.scrollX;
      const docY = e.clientY + window.scrollY;

      if (lastPointer && now - lastPointer.time < 120) {
        const dx = docX - lastPointer.x;
        const dy = docY - lastPointer.y;
        const dist = Math.hypot(dx, dy);
        const dt = Math.max(4, now - lastPointer.time);
        const speedFactor = Math.min(1, dist / (dt * 1.35));
        const steps = Math.max(1, Math.min(28, Math.ceil(dist / 10)));
        for (let s = 1; s <= steps; s++) {
          const t = s / steps;
          paintStamp(lastPointer.x + dx * t, lastPointer.y + dy * t, speedFactor, now);
        }
      } else {
        paintStamp(docX, docY, 0.2, now);
      }

      lastPointer = { x: docX, y: docY, time: now };
      wake();
    };

    const onPointerLeave = () => {
      lastPointer = null;
      pointerInside = false;
      wake();
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const docX = e.clientX + window.scrollX;
      const docY = e.clientY + window.scrollY;
      const diag = Math.min(540, Math.max(320, Math.hypot(width, height) * 0.34));

      waves.push({
        docX,
        docY,
        startTime: performance.now(),
        maxRadius: reduceMotion ? 24 : diag,
        durationMs: reduceMotion ? 220 : 820,
        strength: 1,
      });

      if (waves.length > 8) {
        waves.shift();
      }
      wake();
    };

    // Subtle initial center pulse once on mount so the interactive paper grid introduces itself
    let introTimer: number | undefined;
    if (!reduceMotion) {
      introTimer = window.setTimeout(() => {
        waves.push({
          docX: width * 0.5 + window.scrollX,
          docY: Math.min(height * 0.42, 360) + window.scrollY,
          startTime: performance.now(),
          maxRadius: Math.min(420, width * 0.4),
          durationMs: 760,
          strength: 0.65,
        });
        wake();
      }, 180);
    }

    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    document.addEventListener("mouseleave", onPointerLeave, { passive: true });

    return () => {
      if (introTimer !== undefined) window.clearTimeout(introTimer);
      window.cancelAnimationFrame(rafId);
      reducedMotionQuery.removeEventListener("change", onMotionChange);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("mouseleave", onPointerLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[5] block h-full w-full"
    />
  );
}
