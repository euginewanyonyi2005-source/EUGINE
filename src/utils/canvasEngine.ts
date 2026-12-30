import {
  Adjustments,
  CropRect,
  DrawStroke,
  EditState,
  OverlayFont,
  TextOverlay,
  TransformState,
  WatermarkRegion,
} from "../types/studio";

let grainPatternCanvas: HTMLCanvasElement | null = null;

function getGrainCanvas(): HTMLCanvasElement {
  if (grainPatternCanvas) return grainPatternCanvas;
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (ctx) {
    const img = ctx.createImageData(size, size);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.floor(Math.random() * 255);
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  grainPatternCanvas = c;
  return c;
}

const FONT_STACK: Record<OverlayFont, string> = {
  display: '"Bricolage Grotesque", system-ui, sans-serif',
  serif: '"Fraunces", Georgia, serif',
  sans: '"DM Sans", system-ui, sans-serif',
  mono: '"JetBrains Mono", ui-monospace, monospace',
};

export function buildFilterString(adj: Adjustments): string {
  const brightness = Math.max(0.1, 1 + adj.exposure / 120);
  const contrast = Math.max(0.1, 1 + adj.contrast / 100);
  const saturate = Math.max(0, 1 + adj.saturation / 100);
  const parts = [
    `brightness(${brightness.toFixed(3)})`,
    `contrast(${contrast.toFixed(3)})`,
    `saturate(${saturate.toFixed(3)})`,
  ];
  if (adj.hue !== 0) {
    parts.push(`hue-rotate(${adj.hue}deg)`);
  }
  if (adj.blur > 0) {
    parts.push(`blur(${adj.blur.toFixed(1)}px)`);
  }
  return parts.join(" ");
}

export function needsPixelPass(adj: Adjustments): boolean {
  return (
    adj.highlights !== 0 ||
    adj.shadows !== 0 ||
    adj.vibrance !== 0 ||
    adj.temperature !== 0 ||
    adj.tint !== 0 ||
    adj.fade !== 0 ||
    adj.sharpen !== 0
  );
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

export function applyPixelAdjustments(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  adj: Adjustments
): void {
  if (!needsPixelPass(adj) || width <= 0 || height <= 0) return;

  const imgData = ctx.getImageData(0, 0, width, height);
  const d = imgData.data;

  const tempR = adj.temperature * 0.65;
  const tempB = -adj.temperature * 0.65;
  const tintG = -adj.tint * 0.5;
  const tintRB = adj.tint * 0.25;
  const shadowAmt = adj.shadows * 0.72;
  const highlightAmt = adj.highlights * 0.72;
  const vibAmt = adj.vibrance / 100;
  const fadeAmt = adj.fade * 0.62;
  const fadeScale = 1 - adj.fade / 240;

  for (let i = 0; i < d.length; i += 4) {
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];

    // Temperature & tint
    r += tempR + tintRB;
    g += tintG;
    b += tempB + tintRB;

    // Luminance-weighted highlights / shadows
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (shadowAmt !== 0) {
      const sWeight = Math.pow(Math.max(0, 1 - lum), 1.6);
      const sDelta = shadowAmt * sWeight;
      r += sDelta;
      g += sDelta;
      b += sDelta;
    }
    if (highlightAmt !== 0) {
      const hWeight = Math.pow(Math.max(0, lum), 1.6);
      const hDelta = highlightAmt * hWeight;
      r += hDelta;
      g += hDelta;
      b += hDelta;
    }

    // Vibrance (boosts less-saturated colors more gently)
    if (vibAmt !== 0) {
      const maxC = Math.max(r, g, b);
      const avg = (r + g + b) / 3;
      const amt = ((Math.abs(maxC - avg) * 2) / 255) * -vibAmt;
      r += (maxC - r) * amt;
      g += (maxC - g) * amt;
      b += (maxC - b) * amt;
    }

    // Film fade (lift blacks softly)
    if (fadeAmt > 0) {
      r = r * fadeScale + fadeAmt;
      g = g * fadeScale + fadeAmt;
      b = b * fadeScale + fadeAmt;
    }

    d[i] = clampByte(r);
    d[i + 1] = clampByte(g);
    d[i + 2] = clampByte(b);
  }

  // Optional subtle unsharp/convolution sharpen pass
  if (adj.sharpen > 0 && width * height <= 2_400_000) {
    const k = (adj.sharpen / 100) * 0.45;
    const copy = new Uint8ClampedArray(d);
    const stride = width * 4;
    for (let y = 1; y < height - 1; y++) {
      const row = y * stride;
      for (let x = 1; x < width - 1; x++) {
        const idx = row + x * 4;
        for (let c = 0; c < 3; c++) {
          const center = copy[idx + c];
          const neighbors =
            (copy[idx - 4 + c] +
              copy[idx + 4 + c] +
              copy[idx - stride + c] +
              copy[idx + stride + c]) *
            0.25;
          d[idx + c] = clampByte(center + (center - neighbors) * k * 2.2);
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

export function getOutputDimensions(
  srcW: number,
  srcH: number,
  transform: TransformState,
  crop: CropRect,
  ignoreCrop = false
): { width: number; height: number } {
  const rotated90 = transform.rotate % 180 !== 0;
  const baseW = rotated90 ? srcH : srcW;
  const baseH = rotated90 ? srcW : srcH;
  if (ignoreCrop) {
    return { width: Math.max(1, Math.round(baseW)), height: Math.max(1, Math.round(baseH)) };
  }
  return {
    width: Math.max(1, Math.round(baseW * Math.max(0.05, crop.w))),
    height: Math.max(1, Math.round(baseH * Math.max(0.05, crop.h))),
  };
}

let strokeLayerCanvas: HTMLCanvasElement | null = null;
let wmTempCanvas: HTMLCanvasElement | null = null;

function applyWatermarkRemoval(
  ctx: CanvasRenderingContext2D,
  regions: WatermarkRegion[] | undefined,
  width: number,
  height: number,
  videoTimeSec?: number
): void {
  if (!regions || regions.length === 0 || width <= 0 || height <= 0) return;

  for (const region of regions) {
    if (typeof videoTimeSec === "number") {
      const start = region.startSec || 0;
      const end = region.endSec || 0;
      if (start > 0 && videoTimeSec < start) continue;
      if (end > 0 && videoTimeSec > end) continue;
    }

    const rx = Math.max(0, Math.min(width - 2, Math.round(region.x * width)));
    const ry = Math.max(0, Math.min(height - 2, Math.round(region.y * height)));
    const rw = Math.max(2, Math.min(width - rx, Math.round(region.w * width)));
    const rh = Math.max(2, Math.min(height - ry, Math.round(region.h * height)));
    const strength = Math.max(0.1, Math.min(1, (region.strength ?? 85) / 100));

    if (region.method === "blur") {
      if (!wmTempCanvas) wmTempCanvas = document.createElement("canvas");
      const pad = Math.max(8, Math.round(Math.min(rw, rh) * 0.25));
      const sx = Math.max(0, rx - pad);
      const sy = Math.max(0, ry - pad);
      const sw = Math.min(width - sx, rw + pad * 2);
      const sh = Math.min(height - sy, rh + pad * 2);
      wmTempCanvas.width = sw;
      wmTempCanvas.height = sh;
      const tCtx = wmTempCanvas.getContext("2d");
      if (!tCtx) continue;
      const blurPx = Math.max(4, Math.min(36, Math.round(Math.min(rw, rh) * 0.22 * strength + 3)));
      tCtx.clearRect(0, 0, sw, sh);
      tCtx.filter = `blur(${blurPx}px)`;
      tCtx.drawImage(ctx.canvas, sx, sy, sw, sh, 0, 0, sw, sh);
      tCtx.filter = "none";

      ctx.save();
      ctx.beginPath();
      const radius = Math.min(rw, rh) * 0.22;
      ctx.roundRect(rx, ry, rw, rh, radius);
      ctx.clip();
      ctx.globalAlpha = Math.min(1, 0.55 + strength * 0.45);
      ctx.drawImage(wmTempCanvas, rx - sx, ry - sy, rw, rh, rx, ry, rw, rh);
      ctx.restore();
      continue;
    }

    if (region.method === "clone") {
      // Pick the cleanest neighboring strip with enough room inside the frame
      let srcX = rx;
      let srcY = ry;
      const gap = Math.max(4, Math.round(Math.min(rw, rh) * 0.12));
      if (ry - rh - gap >= 0) {
        srcY = ry - rh - gap;
      } else if (ry + rh + gap + rh <= height) {
        srcY = ry + rh + gap;
      } else if (rx - rw - gap >= 0) {
        srcX = rx - rw - gap;
      } else if (rx + rw + gap + rw <= width) {
        srcX = rx + rw + gap;
      } else {
        // Fallback smoothly to top or left edge clamp
        srcY = Math.max(0, ry - Math.round(rh * 0.6));
        srcX = Math.max(0, rx - Math.round(rw * 0.6));
      }

      if (!wmTempCanvas) wmTempCanvas = document.createElement("canvas");
      wmTempCanvas.width = rw;
      wmTempCanvas.height = rh;
      const tCtx = wmTempCanvas.getContext("2d", { willReadFrequently: true });
      if (!tCtx) continue;
      tCtx.drawImage(ctx.canvas, srcX, srcY, rw, rh, 0, 0, rw, rh);

      const srcData = tCtx.getImageData(0, 0, rw, rh);
      const dstData = ctx.getImageData(rx, ry, rw, rh);
      const sd = srcData.data;
      const dd = dstData.data;
      const feather = Math.max(2, Math.round(Math.min(rw, rh) * 0.16 * strength));

      for (let py = 0; py < rh; py++) {
        for (let px = 0; px < rw; px++) {
          const edgeDist = Math.min(px, py, rw - 1 - px, rh - 1 - py);
          const t = Math.min(1, edgeDist / feather);
          const alpha = t * t * (3 - 2 * t) * Math.min(1, 0.45 + strength * 0.55);
          const idx = (py * rw + px) * 4;
          dd[idx] = Math.round(dd[idx] * (1 - alpha) + sd[idx] * alpha);
          dd[idx + 1] = Math.round(dd[idx + 1] * (1 - alpha) + sd[idx + 1] * alpha);
          dd[idx + 2] = Math.round(dd[idx + 2] * (1 - alpha) + sd[idx + 2] * alpha);
        }
      }
      ctx.putImageData(dstData, rx, ry);
      continue;
    }

    // Default: "inpaint" — boundary-aware inverse-distance harmonic interpolation
    const pad = 3;
    const bx = Math.max(0, rx - pad);
    const by = Math.max(0, ry - pad);
    const bw = Math.min(width - bx, rx + rw + pad - bx);
    const bh = Math.min(height - by, ry + rh + pad - by);
    const hasLeft = rx > 1;
    const hasRight = rx + rw < width - 1;
    const hasTop = ry > 1;
    const hasBot = ry + rh < height - 1;
    if (!hasLeft && !hasRight && !hasTop && !hasBot) continue;

    const fullData = ctx.getImageData(bx, by, bw, bh);
    const data = fullData.data;
    const ox = rx - bx;
    const oy = ry - by;

    const avgBand = (x0: number, y0: number, x1: number, y1: number): [number, number, number] => {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let count = 0;
      for (let yy = y0; yy <= y1; yy++) {
        for (let xx = x0; xx <= x1; xx++) {
          const i = (yy * bw + xx) * 4;
          sr += data[i];
          sg += data[i + 1];
          sb += data[i + 2];
          count++;
        }
      }
      return count > 0 ? [sr / count, sg / count, sb / count] : [0, 0, 0];
    };

    const topRow = new Float32Array(rw * 3);
    const botRow = new Float32Array(rw * 3);
    const leftCol = new Float32Array(rh * 3);
    const rightCol = new Float32Array(rh * 3);

    if (hasTop) {
      const y1 = Math.max(0, oy - 1);
      const y0 = Math.max(0, oy - pad);
      for (let px = 0; px < rw; px++) {
        const [r, g, b] = avgBand(ox + px, y0, ox + px, y1);
        topRow[px * 3] = r;
        topRow[px * 3 + 1] = g;
        topRow[px * 3 + 2] = b;
      }
    }
    if (hasBot) {
      const y0 = Math.min(bh - 1, oy + rh);
      const y1 = Math.min(bh - 1, oy + rh + pad - 1);
      for (let px = 0; px < rw; px++) {
        const [r, g, b] = avgBand(ox + px, y0, ox + px, y1);
        botRow[px * 3] = r;
        botRow[px * 3 + 1] = g;
        botRow[px * 3 + 2] = b;
      }
    }
    if (hasLeft) {
      const x1 = Math.max(0, ox - 1);
      const x0 = Math.max(0, ox - pad);
      for (let py = 0; py < rh; py++) {
        const [r, g, b] = avgBand(x0, oy + py, x1, oy + py);
        leftCol[py * 3] = r;
        leftCol[py * 3 + 1] = g;
        leftCol[py * 3 + 2] = b;
      }
    }
    if (hasRight) {
      const x0 = Math.min(bw - 1, ox + rw);
      const x1 = Math.min(bw - 1, ox + rw + pad - 1);
      for (let py = 0; py < rh; py++) {
        const [r, g, b] = avgBand(x0, oy + py, x1, oy + py);
        rightCol[py * 3] = r;
        rightCol[py * 3 + 1] = g;
        rightCol[py * 3 + 2] = b;
      }
    }

    const feather = Math.max(1.5, Math.min(rw, rh) * 0.1 * strength);
    const blendStrength = Math.min(1, 0.5 + strength * 0.5);

    for (let py = 0; py < rh; py++) {
      const v = (py + 0.5) / rh;
      const wTop = hasTop ? 1 / Math.max(0.0004, v * v) : 0;
      const wBot = hasBot ? 1 / Math.max(0.0004, (1 - v) * (1 - v)) : 0;
      const lIdx = py * 3;
      for (let px = 0; px < rw; px++) {
        const u = (px + 0.5) / rw;
        const wLeft = hasLeft ? 1 / Math.max(0.0004, u * u) : 0;
        const wRight = hasRight ? 1 / Math.max(0.0004, (1 - u) * (1 - u)) : 0;
        const wSum = wTop + wBot + wLeft + wRight;
        if (wSum <= 0) continue;

        const tIdx = px * 3;
        const fr =
          (wTop * topRow[tIdx] +
            wBot * botRow[tIdx] +
            wLeft * leftCol[lIdx] +
            wRight * rightCol[lIdx]) /
          wSum;
        const fg =
          (wTop * topRow[tIdx + 1] +
            wBot * botRow[tIdx + 1] +
            wLeft * leftCol[lIdx + 1] +
            wRight * rightCol[lIdx + 1]) /
          wSum;
        const fb =
          (wTop * topRow[tIdx + 2] +
            wBot * botRow[tIdx + 2] +
            wLeft * leftCol[lIdx + 2] +
            wRight * rightCol[lIdx + 2]) /
          wSum;

        // Smooth inner edge feather while keeping outer edge tightly matched
        const dEdge = Math.min(
          hasLeft ? px : rw,
          hasRight ? rw - 1 - px : rw,
          hasTop ? py : rh,
          hasBot ? rh - 1 - py : rh
        );
        const edgeFade = Math.min(1, (dEdge + 1) / feather);
        const alpha = (edgeFade * edgeFade * (3 - 2 * edgeFade)) * blendStrength;

        // Micro-texture dither so filled areas match natural photo/video grain
        const noise = (((px * 73 + py * 179) & 15) - 7.5) * 0.45 * strength;

        const i = ((oy + py) * bw + (ox + px)) * 4;
        data[i] = clampByte(data[i] * (1 - alpha) + (fr + noise) * alpha);
        data[i + 1] = clampByte(data[i + 1] * (1 - alpha) + (fg + noise) * alpha);
        data[i + 2] = clampByte(data[i + 2] * (1 - alpha) + (fb + noise) * alpha);
      }
    }

    ctx.putImageData(fullData, bx, by);
  }
}

function renderStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: DrawStroke[],
  width: number,
  height: number
): void {
  if (!strokes.length) return;
  if (!strokeLayerCanvas) {
    strokeLayerCanvas = document.createElement("canvas");
  }
  if (strokeLayerCanvas.width !== width || strokeLayerCanvas.height !== height) {
    strokeLayerCanvas.width = width;
    strokeLayerCanvas.height = height;
  }
  const sCtx = strokeLayerCanvas.getContext("2d");
  if (!sCtx) return;
  sCtx.clearRect(0, 0, width, height);

  const minDim = Math.min(width, height);

  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    sCtx.save();
    sCtx.lineCap = "round";
    sCtx.lineJoin = "round";
    sCtx.lineWidth = Math.max(2, stroke.size * minDim);

    if (stroke.mode === "erase") {
      sCtx.globalCompositeOperation = "destination-out";
      sCtx.strokeStyle = "rgba(0,0,0,1)";
      sCtx.globalAlpha = 1;
    } else if (stroke.mode === "spotlight") {
      sCtx.globalCompositeOperation = "source-over";
      sCtx.strokeStyle = "#FFFFFF";
      sCtx.globalAlpha = stroke.opacity * 0.25;
      sCtx.filter = `blur(${Math.max(4, stroke.size * minDim * 0.45)}px)`;
    } else {
      sCtx.globalCompositeOperation = "source-over";
      sCtx.strokeStyle = stroke.color;
      sCtx.globalAlpha = stroke.opacity;
    }

    sCtx.beginPath();
    const first = stroke.points[0];
    sCtx.moveTo(first.x * width, first.y * height);
    if (stroke.points.length === 1) {
      sCtx.lineTo(first.x * width + 0.5, first.y * height + 0.5);
    } else {
      for (let i = 1; i < stroke.points.length; i++) {
        const prev = stroke.points[i - 1];
        const curr = stroke.points[i];
        const mx = ((prev.x + curr.x) / 2) * width;
        const my = ((prev.y + curr.y) / 2) * height;
        sCtx.quadraticCurveTo(prev.x * width, prev.y * height, mx, my);
      }
      const last = stroke.points[stroke.points.length - 1];
      sCtx.lineTo(last.x * width, last.y * height);
    }
    sCtx.stroke();
    sCtx.restore();
  }

  ctx.save();
  ctx.drawImage(strokeLayerCanvas, 0, 0);
  ctx.restore();
}

export function renderTextOverlay(
  ctx: CanvasRenderingContext2D,
  overlay: TextOverlay,
  width: number,
  height: number,
  videoTimeSec?: number
): void {
  if (!overlay.enabled || (!overlay.text.trim() && !overlay.subtitle.trim())) return;

  let alpha = 1;
  if (typeof videoTimeSec === "number") {
    const start = overlay.startSec || 0;
    const end = overlay.endSec || 0;
    if (videoTimeSec < start) return;
    if (end > 0 && videoTimeSec > end) return;
    const fadeWindow = 0.45;
    if (videoTimeSec - start < fadeWindow && start > 0) {
      alpha = Math.min(alpha, Math.max(0, (videoTimeSec - start) / fadeWindow));
    }
    if (end > 0 && end - videoTimeSec < fadeWindow) {
      alpha = Math.min(alpha, Math.max(0, (end - videoTimeSec) / fadeWindow));
    }
  }

  const scale = width / 1200;
  const titleSize = Math.max(14, overlay.size * scale);
  const subSize = Math.max(10, titleSize * 0.36);

  const px = overlay.x * width;
  const py = overlay.y * height;

  ctx.save();
  ctx.globalAlpha = alpha;

  if (overlay.scrim) {
    const grad = ctx.createRadialGradient(px, py, titleSize * 0.4, px, py, titleSize * 5.2);
    grad.addColorStop(0, "rgba(0,0,0,0.58)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.textAlign = overlay.align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = overlay.color;
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = Math.max(4, 14 * scale);
  ctx.shadowOffsetY = Math.max(1, 3 * scale);

  if (overlay.text.trim()) {
    ctx.font = `600 ${titleSize}px ${FONT_STACK[overlay.font]}`;
    ctx.fillText(overlay.text, px, overlay.subtitle.trim() ? py - subSize * 0.65 : py);
  }

  if (overlay.subtitle.trim()) {
    ctx.globalAlpha = alpha * 0.86;
    ctx.font = `500 ${subSize}px ${FONT_STACK.sans}`;
    ctx.fillText(
      overlay.subtitle,
      px,
      overlay.text.trim() ? py + titleSize * 0.62 : py
    );
  }

  ctx.restore();
}

export interface RenderOptions {
  targetWidth: number;
  targetHeight: number;
  ignoreCrop?: boolean;
  skipPixelPass?: boolean;
  videoTimeSec?: number;
  kenBurns?: { progress: number }; // 0..1 gentle camera motion for sample clips
  showOriginal?: boolean;
  splitRatio?: number | null; // 0..1 before/after split
}

let tempSourceCanvas: HTMLCanvasElement | null = null;

function drawTransformedSource(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  srcW: number,
  srcH: number,
  width: number,
  height: number,
  transform: TransformState,
  crop: CropRect,
  ignoreCrop: boolean,
  kenBurns?: { progress: number }
): void {
  const rotated90 = transform.rotate % 180 !== 0;
  const fullW = rotated90 ? srcH : srcW;
  const fullH = rotated90 ? srcW : srcH;

  const activeCrop: CropRect = ignoreCrop ? { x: 0, y: 0, w: 1, h: 1 } : crop;
  const scaleX = width / (fullW * Math.max(0.05, activeCrop.w));
  const scaleY = height / (fullH * Math.max(0.05, activeCrop.h));

  ctx.save();
  // Translate so cropped region fills target canvas
  ctx.translate(-activeCrop.x * fullW * scaleX, -activeCrop.y * fullH * scaleY);
  ctx.scale(scaleX, scaleY);
  ctx.translate(fullW / 2, fullH / 2);

  if (transform.rotate !== 0) {
    ctx.rotate((transform.rotate * Math.PI) / 180);
  }
  if (transform.straighten !== 0) {
    const rad = (transform.straighten * Math.PI) / 180;
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));
    const coverScale = Math.max(cos + (sin * srcH) / srcW, cos + (sin * srcW) / srcH);
    ctx.rotate(rad);
    ctx.scale(coverScale, coverScale);
  }
  if (kenBurns) {
    const p = kenBurns.progress;
    const zoom = 1.0 + p * 0.14;
    const panX = (p - 0.5) * srcW * 0.045;
    const panY = (0.5 - p) * srcH * 0.025;
    ctx.translate(panX, panY);
    ctx.scale(zoom, zoom);
  }

  ctx.scale(transform.flipH ? -1 : 1, transform.flipV ? -1 : 1);
  ctx.drawImage(source, -srcW / 2, -srcH / 2, srcW, srcH);
  ctx.restore();
}

export function renderFrameToCanvas(
  canvas: HTMLCanvasElement,
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  state: EditState,
  opts: RenderOptions
): void {
  const srcW =
    source instanceof HTMLVideoElement
      ? source.videoWidth || 1280
      : source instanceof HTMLImageElement
        ? source.naturalWidth || source.width || 1280
        : source.width;
  const srcH =
    source instanceof HTMLVideoElement
      ? source.videoHeight || 720
      : source instanceof HTMLImageElement
        ? source.naturalHeight || source.height || 720
        : source.height;

  if (srcW <= 0 || srcH <= 0) return;

  const targetW = Math.max(1, Math.round(opts.targetWidth));
  const targetH = Math.max(1, Math.round(opts.targetHeight));
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;

  ctx.clearRect(0, 0, targetW, targetH);

  // If comparing raw original only
  if (opts.showOriginal) {
    drawTransformedSource(
      ctx,
      source,
      srcW,
      srcH,
      targetW,
      targetH,
      state.transform,
      state.crop,
      Boolean(opts.ignoreCrop),
      opts.kenBurns
    );
    return;
  }

  // Render graded frame
  ctx.save();
  ctx.filter = buildFilterString(state.adjustments);
  drawTransformedSource(
    ctx,
    source,
    srcW,
    srcH,
    targetW,
    targetH,
    state.transform,
    state.crop,
    Boolean(opts.ignoreCrop),
    opts.kenBurns
  );
  ctx.restore();

  // Remove watermark regions before pixel adjustments/vignette/grain/overlays so patches match final look
  if (!opts.ignoreCrop && state.watermarks && state.watermarks.length > 0) {
    applyWatermarkRemoval(ctx, state.watermarks, targetW, targetH, opts.videoTimeSec);
  }

  if (!opts.skipPixelPass) {
    applyPixelAdjustments(ctx, targetW, targetH, state.adjustments);
  }

  // Vignette
  if (state.adjustments.vignette > 0) {
    const v = state.adjustments.vignette / 100;
    const radius = Math.max(targetW, targetH) * 0.72;
    const grad = ctx.createRadialGradient(
      targetW / 2,
      targetH / 2,
      radius * 0.32,
      targetW / 2,
      targetH / 2,
      radius
    );
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(1, `rgba(0,0,0,${(v * 0.78).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, targetW, targetH);
  }

  // Film grain
  if (state.adjustments.grain > 0) {
    const g = state.adjustments.grain / 100;
    const pattern = ctx.createPattern(getGrainCanvas(), "repeat");
    if (pattern) {
      ctx.save();
      ctx.globalAlpha = g * 0.16;
      ctx.globalCompositeOperation = "overlay";
      const ox = opts.videoTimeSec ? (opts.videoTimeSec * 97) % 256 : 0;
      const oy = opts.videoTimeSec ? (opts.videoTimeSec * 53) % 256 : 0;
      ctx.translate(-ox, -oy);
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, targetW + 256, targetH + 256);
      ctx.restore();
    }
  }

  // Brush strokes & overlays (skip on ignoreCrop so users draw in output coords cleanly)
  if (!opts.ignoreCrop) {
    renderStrokes(ctx, state.strokes, targetW, targetH);
    renderTextOverlay(ctx, state.overlay, targetW, targetH, opts.videoTimeSec);
  }

  // Optional Before / After wipe divider
  if (typeof opts.splitRatio === "number" && opts.splitRatio > 0 && opts.splitRatio < 1) {
    const splitX = Math.round(targetW * opts.splitRatio);
    if (!tempSourceCanvas) {
      tempSourceCanvas = document.createElement("canvas");
    }
    if (tempSourceCanvas.width !== targetW || tempSourceCanvas.height !== targetH) {
      tempSourceCanvas.width = targetW;
      tempSourceCanvas.height = targetH;
    }
    const oCtx = tempSourceCanvas.getContext("2d");
    if (oCtx) {
      oCtx.clearRect(0, 0, targetW, targetH);
      drawTransformedSource(
        oCtx,
        source,
        srcW,
        srcH,
        targetW,
        targetH,
        state.transform,
        state.crop,
        Boolean(opts.ignoreCrop),
        opts.kenBurns
      );
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, splitX, targetH);
      ctx.clip();
      ctx.drawImage(tempSourceCanvas, 0, 0);
      ctx.restore();
    }
  }
}

export interface HistogramData {
  lum: number[];
  r: number[];
  g: number[];
  b: number[];
}

export function computeHistogram(canvas: HTMLCanvasElement): HistogramData {
  const bins = 48;
  const lum = new Array<number>(bins).fill(0);
  const rArr = new Array<number>(bins).fill(0);
  const gArr = new Array<number>(bins).fill(0);
  const bArr = new Array<number>(bins).fill(0);

  const w = canvas.width;
  const h = canvas.height;
  if (w === 0 || h === 0) return { lum, r: rArr, g: gArr, b: bArr };

  const sample = document.createElement("canvas");
  sample.width = 96;
  sample.height = 54;
  const sCtx = sample.getContext("2d", { willReadFrequently: true });
  if (!sCtx) return { lum, r: rArr, g: gArr, b: bArr };
  sCtx.drawImage(canvas, 0, 0, sample.width, sample.height);
  const d = sCtx.getImageData(0, 0, sample.width, sample.height).data;

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const l = Math.min(255, Math.round(0.299 * r + 0.587 * g + 0.114 * b));
    rArr[Math.min(bins - 1, Math.floor((r / 256) * bins))]++;
    gArr[Math.min(bins - 1, Math.floor((g / 256) * bins))]++;
    bArr[Math.min(bins - 1, Math.floor((b / 256) * bins))]++;
    lum[Math.min(bins - 1, Math.floor((l / 256) * bins))]++;
  }

  const maxVal = Math.max(1, ...lum, ...rArr, ...gArr, ...bArr);
  return {
    lum: lum.map((v) => v / maxVal),
    r: rArr.map((v) => v / maxVal),
    g: gArr.map((v) => v / maxVal),
    b: bArr.map((v) => v / maxVal),
  };
}

export function canvasToResizedJpeg(
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  maxDim = 768,
  quality = 0.82
): string {
  const srcW =
    source instanceof HTMLVideoElement
      ? source.videoWidth || 1280
      : source instanceof HTMLImageElement
        ? source.naturalWidth || source.width || 1280
        : source.width;
  const srcH =
    source instanceof HTMLVideoElement
      ? source.videoHeight || 720
      : source instanceof HTMLImageElement
        ? source.naturalHeight || source.height || 720
        : source.height;

  const scale = Math.min(1, maxDim / Math.max(srcW, srcH, 1));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));

  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return "";
  ctx.drawImage(source, 0, 0, w, h);
  return c.toDataURL("image/jpeg", quality);
}

export async function extractVideoThumbnails(
  videoUrl: string,
  count = 8
): Promise<{ thumbnails: string[]; durationSec: number; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const vid = document.createElement("video");
    vid.crossOrigin = "anonymous";
    vid.muted = true;
    vid.playsInline = true;
    vid.preload = "auto";
    vid.src = videoUrl;

    const cleanup = () => {
      vid.src = "";
      vid.load();
    };

    vid.onerror = () => {
      cleanup();
      reject(new Error("Could not read video metadata."));
    };

    vid.onloadedmetadata = async () => {
      const durationSec = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 10;
      const width = vid.videoWidth || 1280;
      const height = vid.videoHeight || 720;
      const thumbs: string[] = [];
      const c = document.createElement("canvas");
      c.width = 160;
      c.height = Math.max(90, Math.round((160 * height) / width));
      const ctx = c.getContext("2d");

      for (let i = 0; i < count; i++) {
        const t = Math.min(durationSec - 0.05, Math.max(0, (i / Math.max(1, count - 1)) * durationSec));
        await new Promise<void>((res) => {
          const onSeeked = () => {
            vid.removeEventListener("seeked", onSeeked);
            if (ctx) {
              ctx.drawImage(vid, 0, 0, c.width, c.height);
              thumbs.push(c.toDataURL("image/jpeg", 0.65));
            }
            res();
          };
          vid.addEventListener("seeked", onSeeked);
          vid.currentTime = t;
        });
      }

      cleanup();
      resolve({ thumbnails: thumbs, durationSec, width, height });
    };
  });
}
