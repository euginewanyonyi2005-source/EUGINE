export type StudioMode = "image" | "video" | "library";

export type InspectorTab = "adjust" | "presets" | "crop" | "overlay" | "draw" | "watermark" | "ai";

export type AspectRatioPreset = "free" | "1:1" | "4:3" | "16:9" | "9:16" | "4:5" | "21:9";

export interface Adjustments {
  exposure: number; // -100 to 100
  contrast: number; // -100 to 100
  highlights: number; // -100 to 100
  shadows: number; // -100 to 100
  saturation: number; // -100 to 100
  vibrance: number; // -100 to 100
  temperature: number; // -100 to 100
  tint: number; // -100 to 100
  fade: number; // 0 to 100
  vignette: number; // 0 to 100
  grain: number; // 0 to 100
  sharpen: number; // 0 to 100
  blur: number; // 0 to 20
  hue: number; // -180 to 180
}

export interface TransformState {
  rotate: number; // 0, 90, 180, 270
  straighten: number; // -20 to 20 degrees
  flipH: boolean;
  flipV: boolean;
}

export interface CropRect {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  w: number; // normalized 0..1
  h: number; // normalized 0..1
}

export type OverlayFont = "display" | "serif" | "sans" | "mono";

export interface TextOverlay {
  enabled: boolean;
  text: string;
  subtitle: string;
  font: OverlayFont;
  color: string;
  size: number; // 18..96 relative to 1200px width
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  align: "left" | "center" | "right";
  scrim: boolean;
  startSec: number; // video timing
  endSec: number; // video timing (0 = full clip)
}

export type BrushMode = "paint" | "spotlight" | "erase";

export interface DrawStroke {
  id: string;
  mode: BrushMode;
  color: string;
  size: number; // normalized fraction of min canvas dim (0.005..0.08)
  opacity: number; // 0.1..1
  points: Array<{ x: number; y: number }>; // normalized 0..1
}

export type WatermarkMethod = "inpaint" | "clone" | "blur";

export interface WatermarkRegion {
  id: string;
  x: number; // normalized 0..1
  y: number;
  w: number;
  h: number;
  method: WatermarkMethod;
  strength: number; // 10..100 feather/blend strength
  startSec: number; // video timing (0 = start)
  endSec: number; // video timing (0 = full clip)
}

export interface EditState {
  adjustments: Adjustments;
  transform: TransformState;
  crop: CropRect;
  aspectPreset: AspectRatioPreset;
  overlay: TextOverlay;
  strokes: DrawStroke[];
  watermarks: WatermarkRegion[];
  presetId: string;
}

export interface MediaAsset {
  id: string;
  name: string;
  kind: "image" | "video";
  src: string;
  width: number;
  height: number;
  durationSec?: number;
  isSample?: boolean;
  subtitle?: string;
}

export interface ColorPreset {
  id: string;
  name: string;
  description: string;
  adjustments: Partial<Adjustments>;
}

export interface VideoMarker {
  id: string;
  timeSec: number;
  label: string;
  note: string;
  action: "trim_in" | "trim_out" | "cut" | "highlight" | "title";
}

export interface AiGradeResult {
  lookName: string;
  rationale: string;
  recommendedCrop: AspectRatioPreset;
  suggestedCaption: string;
  adjustments: Adjustments;
}

export interface AiVideoPlan {
  title: string;
  summary: string;
  suggestedTitleCard: string;
  adjustments: Adjustments;
  markers: VideoMarker[];
}

export interface SavedSnapshot {
  id: string;
  name: string;
  createdAt: string;
  kind: "image" | "video";
  sourceId: string;
  thumbnail: string;
  state: EditState;
  trimIn?: number;
  trimOut?: number;
}
