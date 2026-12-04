/** 从背景图提取主色调，作为玻璃主题的环境色变量。 */
type Hsl = { h: number; l: number; s: number };

function rgbToHsl(r: number, g: number, b: number): Hsl {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, l: l * 100, s: 0 };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: (h / 6) * 360, l: l * 100, s: s * 100 };
}

function setAccent(accent: Hsl | null) {
  const root = document.documentElement;
  if (!accent) {
    root.style.removeProperty('--glass-image-hue');
    root.style.removeProperty('--glass-image-saturation');
    root.style.removeProperty('--glass-image-lightness');
    root.style.removeProperty('--glass-image-tint-opacity');
    return;
  }
  root.style.setProperty('--glass-image-hue', accent.h.toFixed(0));
  root.style.setProperty(
    '--glass-image-saturation',
    `${Math.min(78, Math.max(28, accent.s)).toFixed(0)}%`,
  );
  root.style.setProperty(
    '--glass-image-lightness',
    `${Math.min(72, Math.max(34, accent.l)).toFixed(0)}%`,
  );
}

function analyze(url: string) {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.onload = () => {
    try {
      const size = 48;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(image, 0, 0, size, size);
      const { data } = ctx.getImageData(0, 0, size, size);
      const buckets = new Map<number, { s: number; w: number }>();
      for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3] ?? 0;
        if (alpha < 180) continue;
        const hsl = rgbToHsl(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0);
        // 过暗、过亮和几乎无彩色的像素不参与主色统计。
        if (hsl.l < 12 || hsl.l > 88 || hsl.s < 16) continue;
        const key = Math.round(hsl.h / 15) * 15;
        const weight = 0.25 + hsl.s / 100;
        const current = buckets.get(key) ?? { s: 0, w: 0 };
        current.s += hsl.s * weight;
        current.w += weight;
        buckets.set(key, current);
      }
      let bestHue = 0;
      let bestWeight = 0;
      let bestSat = 0;
      for (const [hue, value] of buckets) {
        if (value.w > bestWeight) {
          bestHue = hue;
          bestWeight = value.w;
          bestSat = value.s / value.w;
        }
      }
      setAccent(bestWeight > 0 ? { h: bestHue, l: 54, s: bestSat } : null);
    } catch {
      setAccent(null);
    }
  };
  image.onerror = () => setAccent(null);
  image.src = url;
}

export function useImageAccent() {
  function apply(url?: string) {
    if (!url) {
      setAccent(null);
      return;
    }
    // 避免大图解码阻塞首屏。
    setTimeout(() => analyze(url), 80);
  }
  function clear() {
    setAccent(null);
  }
  return { apply, clear };
}
