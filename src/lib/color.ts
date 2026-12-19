import { useEffect, useState } from 'react';

const cache = new Map<string, string | null>();

function dominant(image: HTMLImageElement): string | null {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(image, 0, 0, size, size);
  const { data } = context.getImageData(0, 0, size, size);
  const bins = Array.from({ length: 12 }, () => ({ weight: 0, r: 0, g: 0, b: 0 }));
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
    if (a < 128) continue;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const light = (max + min) / 510;
    if (light < 0.12 || light > 0.9 || max === min) continue;
    const sat = (max - min) / (255 - Math.abs(max + min - 255));
    let hue = 0;
    if (max === r) hue = ((g - b) / (max - min)) % 6;
    else if (max === g) hue = (b - r) / (max - min) + 2;
    else hue = (r - g) / (max - min) + 4;
    const bin = bins[Math.floor(((hue * 60 + 360) % 360) / 30)];
    const weight = sat * sat;
    bin.weight += weight;
    bin.r += r * weight;
    bin.g += g * weight;
    bin.b += b * weight;
  }
  const best = bins.reduce((a, b) => (b.weight > a.weight ? b : a));
  if (best.weight < 1) return null;
  const [r, g, b] = [best.r, best.g, best.b].map((v) => Math.round(v / best.weight));
  return `rgb(${r} ${g} ${b})`;
}

export function useCrestColor(id: number): string | null {
  const key = String(id);
  const [color, setColor] = useState<string | null>(() => cache.get(key) ?? null);

  useEffect(() => {
    if (!id) {
      setColor(null);
      return;
    }
    if (cache.has(key)) {
      setColor(cache.get(key) ?? null);
      return;
    }
    let alive = true;
    const image = new Image();
    image.onload = () => {
      let value: string | null = null;
      try {
        value = dominant(image);
      } catch {
        value = null;
      }
      cache.set(key, value);
      if (alive) setColor(value);
    };
    image.onerror = () => {
      cache.set(key, null);
    };
    image.src = `/api/m/team/${id}?s=64`;
    return () => {
      alive = false;
    };
  }, [id, key]);

  return color;
}
