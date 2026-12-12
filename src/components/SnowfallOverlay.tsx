import React, { useEffect, useRef } from 'react';

export interface FestiveBurstDetail {
  x?: number; // 0..1 normalized or pixels if > 1
  y?: number; // 0..1 normalized or pixels if > 1
  count?: number;
  kind?: 'sparkle' | 'streak' | 'gift' | 'snowflurry';
}

export function triggerFestiveBurst(detail: FestiveBurstDetail = {}): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<FestiveBurstDetail>('festive-burst', { detail }));
}

interface Snowflake {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  phase: number;
  alpha: number;
  isStar: boolean;
}

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  shape: 'star' | 'circle' | 'flake';
  rot: number;
  vRot: number;
}

const BURST_PALETTE = ['#fbbf24', '#ef4444', '#22c55e', '#ffffff', '#fde047', '#f43f5e'];

interface SnowfallOverlayProps {
  snowEnabled: boolean;
  theme: 'light' | 'dark';
}

export const SnowfallOverlay: React.FC<SnowfallOverlayProps> = ({ snowEnabled, theme }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snowEnabledRef = useRef(snowEnabled);
  const themeRef = useRef(theme);
  snowEnabledRef.current = snowEnabled;
  themeRef.current = theme;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const flakeCount = width < 680 ? 34 : 62;
    const flakes: Snowflake[] = Array.from({ length: flakeCount }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1.4 + Math.random() * 2.8,
      vy: 0.45 + Math.random() * 0.95,
      vx: (Math.random() - 0.5) * 0.35,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.35 + Math.random() * 0.5,
      isStar: i % 11 === 0,
    }));

    const bursts: BurstParticle[] = [];
    let windTarget = 0;
    let windCurrent = 0;

    const onMouseMove = (e: MouseEvent) => {
      const normX = e.clientX / Math.max(1, width) - 0.5;
      windTarget = normX * 1.1;
    };

    const spawnBurst = (detail: FestiveBurstDetail) => {
      const cx =
        detail.x === undefined
          ? width * 0.5
          : detail.x <= 1
          ? detail.x * width
          : detail.x;
      const cy =
        detail.y === undefined
          ? height * 0.32
          : detail.y <= 1
          ? detail.y * height
          : detail.y;
      const count = detail.count ?? (detail.kind === 'streak' ? 42 : detail.kind === 'gift' ? 36 : 24);

      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const speed =
          detail.kind === 'snowflurry'
            ? 1.5 + Math.random() * 3.5
            : 2.2 + Math.random() * 5.2;
        const shapes: Array<'star' | 'circle' | 'flake'> =
          detail.kind === 'snowflurry' ? ['flake', 'circle'] : ['star', 'circle', 'flake'];
        bursts.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (detail.kind === 'snowflurry' ? 1.2 : 2.1),
          size: 3 + Math.random() * 4.5,
          life: 0,
          maxLife: 45 + Math.random() * 30,
          color:
            detail.kind === 'snowflurry'
              ? '#ffffff'
              : BURST_PALETTE[Math.floor(Math.random() * BURST_PALETTE.length)],
          shape: shapes[i % shapes.length],
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.18,
        });
      }
    };

    const onBurstEvent = (e: Event) => {
      const custom = e as CustomEvent<FestiveBurstDetail>;
      spawnBurst(custom.detail || {});
    };

    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('festive-burst', onBurstEvent);

    const drawStar = (x: number, y: number, r: number, rot: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a1 = (i * 2 * Math.PI) / 5 - Math.PI / 2;
        const a2 = a1 + Math.PI / 5;
        ctx.lineTo(Math.cos(a1) * r, Math.sin(a1) * r);
        ctx.lineTo(Math.cos(a2) * (r * 0.45), Math.sin(a2) * (r * 0.45));
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    let rafId = 0;
    let tick = 0;

    const frame = () => {
      tick += 0.016;
      ctx.clearRect(0, 0, width, height);

      windCurrent += (windTarget - windCurrent) * 0.04;

      if (snowEnabledRef.current && !prefersReduced) {
        const isDark = themeRef.current === 'dark';
        for (const f of flakes) {
          f.y += f.vy;
          f.x += f.vx + Math.sin(tick * 1.4 + f.phase) * 0.35 + windCurrent * (f.r * 0.32);

          if (f.y > height + 8) {
            f.y = -8;
            f.x = Math.random() * width;
          }
          if (f.x > width + 10) f.x = -8;
          if (f.x < -10) f.x = width + 8;

          ctx.save();
          ctx.globalAlpha = isDark ? f.alpha : f.alpha * 0.85;
          ctx.fillStyle = isDark ? '#e2f1ff' : '#93c5fd';
          if (f.isStar) {
            drawStar(f.x, f.y, f.r * 1.45, tick + f.phase);
          } else {
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      for (let i = bursts.length - 1; i >= 0; i--) {
        const p = bursts[i];
        p.life++;
        if (p.life >= p.maxLife) {
          bursts.splice(i, 1);
          continue;
        }
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.11; // gentle gravity
        p.vx *= 0.985;
        p.rot += p.vRot;

        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        if (p.shape === 'star') {
          drawStar(p.x, p.y, p.size, p.rot);
        } else if (p.shape === 'flake') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.4;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.beginPath();
          ctx.moveTo(-p.size, 0);
          ctx.lineTo(p.size, 0);
          ctx.moveTo(0, -p.size);
          ctx.lineTo(0, p.size);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('festive-burst', onBurstEvent);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="snowfall-canvas"
      aria-hidden="true"
    />
  );
};
