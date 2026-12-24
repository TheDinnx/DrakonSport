import { useEffect, useRef } from 'react';
import { useApp } from '../i18n';
import { resolveEffect, type ActiveEffect } from '../lib/season';

interface Particle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
  sway: number;
  alpha: number;
  rot: number;
  spin: number;
  hue: number;
}

const COLORS = ['#ff4f87', '#35c9ff', '#ffc83d', '#7cf29a', '#b58cff', '#ffffff'];
const LEAVES = ['#e8742a', '#c9481f', '#f2a23a', '#9a5b2b', '#d98a2b'];

const sprites = new Map<number, HTMLCanvasElement>();

function flake(radius: number): HTMLCanvasElement {
  const key = Math.round(radius * 4);
  const cached = sprites.get(key);
  if (cached) return cached;
  const size = Math.ceil(radius * 3.4 + 4);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.translate(size / 2, size / 2);
  if (radius < 3) {
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 1.6);
    glow.addColorStop(0, 'rgba(238, 243, 250, 0.95)');
    glow.addColorStop(0.5, 'rgba(238, 243, 250, 0.55)');
    glow.addColorStop(1, 'rgba(238, 243, 250, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.6, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = '#eef3fa';
    ctx.fillStyle = '#eef3fa';
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(0.8, radius * 0.13);
    for (let arm = 0; arm < 6; arm += 1) {
      ctx.save();
      ctx.rotate((arm * Math.PI) / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(radius, 0);
      for (const side of [-1, 1]) {
        ctx.moveTo(radius * 0.55, 0);
        ctx.lineTo(
          radius * 0.55 + Math.cos((side * Math.PI) / 3) * radius * 0.32,
          Math.sin((side * Math.PI) / 3) * radius * 0.32,
        );
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.14, 0, Math.PI * 2);
    ctx.fill();
  }
  sprites.set(key, canvas);
  return canvas;
}

const rand = (min: number, max: number): number => min + Math.random() * (max - min);

function spawn(
  kind: Exclude<ActiveEffect, null>,
  w: number,
  h: number,
  scatter: boolean,
): Particle {
  const base: Particle = {
    x: rand(0, w),
    y: scatter ? rand(0, h) : rand(-60, -4),
    r: 2,
    vx: 0,
    vy: 40,
    phase: rand(0, Math.PI * 2),
    sway: rand(0.4, 1.2),
    alpha: rand(0.4, 0.9),
    rot: rand(0, Math.PI * 2),
    spin: rand(-1.5, 1.5),
    hue: Math.floor(rand(0, 5)),
  };
  if (kind === 'snow') {
    const r = 0.9 + Math.pow(Math.random(), 3) * 3.6;
    return {
      ...base,
      r,
      vy: 16 + r * 8 + rand(0, 10),
      vx: rand(-5, 5),
      alpha: 0.35 + Math.min(0.55, r / 6),
    };
  }
  if (kind === 'rain') {
    return { ...base, r: rand(8, 18), vy: rand(520, 760), vx: -90, alpha: rand(0.15, 0.4) };
  }
  if (kind === 'confetti') {
    return { ...base, r: rand(4, 8), vy: rand(70, 150), vx: rand(-30, 30), alpha: 0.95 };
  }
  if (kind === 'leaves') {
    return { ...base, r: rand(6, 12), vy: rand(30, 70), vx: rand(-20, 20), alpha: 0.9 };
  }
  return {
    ...base,
    y: rand(0, h),
    r: rand(1.6, 3.4),
    vx: rand(-12, 12),
    vy: rand(-10, 10),
    alpha: rand(0.2, 1),
  };
}

function countFor(kind: Exclude<ActiveEffect, null>, w: number): number {
  const narrow = w < 640;
  if (kind === 'snow') return narrow ? 44 : 90;
  if (kind === 'rain') return narrow ? 70 : 140;
  if (kind === 'confetti') return narrow ? 50 : 110;
  if (kind === 'leaves') return narrow ? 16 : 30;
  return narrow ? 22 : 40;
}

export function Effects() {
  const { settings } = useApp();
  const ref = useRef<HTMLCanvasElement>(null);
  const active = resolveEffect(settings.effect);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !active) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const kind = active;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let items: Particle[] = [];
    let frame = 0;
    let last = performance.now();

    let pending = 0;

    const fit = (nextW: number, nextH: number) => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (w && h) {
        for (const p of items) {
          p.x *= nextW / w;
          p.y *= nextH / h;
        }
      }
      w = nextW;
      h = nextH;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      const total = countFor(kind, w);
      if (items.length > total) items.length = total;
      while (items.length < total) items.push(spawn(kind, w, h, true));
    };

    const resize = () => {
      window.clearTimeout(pending);
      pending = window.setTimeout(() => {
        const nextW = window.innerWidth;
        const nextH = window.innerHeight;
        if (nextW === w && nextH === h && dpr === Math.min(window.devicePixelRatio || 1, 2)) return;
        fit(nextW, nextH);
      }, 200);
    };

    const draw = (p: Particle, time: number) => {
      ctx.globalAlpha = p.alpha;
      if (kind === 'snow') {
        const sprite = flake(p.r);
        ctx.drawImage(sprite, p.x - sprite.width / 2, p.y - sprite.height / 2);
      } else if (kind === 'rain') {
        ctx.strokeStyle = '#bcd6ff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + 2.4, p.y - p.r);
        ctx.stroke();
      } else if (kind === 'confetti') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.cos(time * 3 + p.phase));
        ctx.fillStyle = COLORS[p.hue % COLORS.length];
        ctx.fillRect(-p.r / 2, -p.r / 3, p.r, p.r * 0.6);
        ctx.restore();
      } else if (kind === 'leaves') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = LEAVES[p.hue % LEAVES.length];
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r, p.r * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        const glow = 0.35 + 0.65 * Math.abs(Math.sin(time * 1.6 + p.phase));
        ctx.globalAlpha = glow * p.alpha;
        ctx.fillStyle = '#d8ff7a';
        ctx.shadowColor = '#d8ff7a';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    };

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const time = now / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < items.length; i += 1) {
        const p = items[i];
        if (kind === 'fireflies') {
          p.vx += rand(-20, 20) * dt;
          p.vy += rand(-20, 20) * dt;
          p.vx = Math.max(-18, Math.min(18, p.vx));
          p.vy = Math.max(-18, Math.min(18, p.vy));
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.x < -10) p.x = w + 10;
          if (p.x > w + 10) p.x = -10;
          if (p.y < -10) p.y = h + 10;
          if (p.y > h + 10) p.y = -10;
        } else {
          p.y += p.vy * dt;
          p.x += (p.vx + Math.sin(time * p.sway + p.phase) * (kind === 'rain' ? 0 : 14)) * dt;
          p.rot += p.spin * dt;
          if (p.y > h + 24 || p.x < -40 || p.x > w + 40) items[i] = spawn(kind, w, h, false);
        }
        draw(items[i], time);
      }
      ctx.globalAlpha = 1;
      frame = requestAnimationFrame(tick);
    };

    const visibility = () => {
      cancelAnimationFrame(frame);
      if (!document.hidden) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    };

    fit(window.innerWidth, window.innerHeight);
    frame = requestAnimationFrame(tick);
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.clearTimeout(pending);
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [active]);

  if (!active) return null;
  return <canvas ref={ref} className="effects" aria-hidden="true" />;
}
