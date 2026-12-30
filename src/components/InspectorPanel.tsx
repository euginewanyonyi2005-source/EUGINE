import { useState } from "react";
import {
  RotateCcw,
  RotateCw,
  FlipHorizontal,
  FlipVertical,
  Loader2,
  Eraser,
  Paintbrush,
  Sun,
  Trash2,
  Wand2,
  Type,
  AlertCircle,
  Eye,
  EyeOff,
  Plus,
} from "lucide-react";
import {
  Adjustments,
  AiGradeResult,
  AiVideoPlan,
  AspectRatioPreset,
  BrushMode,
  EditState,
  InspectorTab,
  OverlayFont,
  StudioMode,
  WatermarkMethod,
  WatermarkRegion,
} from "../types/studio";
import { COLOR_PRESETS, DEFAULT_ADJUSTMENTS } from "../data/samples";
import { HistogramData } from "../utils/canvasEngine";
import { Histogram } from "./Histogram";
import { SliderControl } from "./SliderControl";

interface InspectorPanelProps {
  mode: StudioMode;
  activeTab: InspectorTab;
  state: EditState;
  histogram: HistogramData;
  brushMode: BrushMode;
  brushColor: string;
  brushSize: number;
  brushOpacity: number;
  aiLoading: boolean;
  aiError: string | null;
  lastAiGrade: AiGradeResult | null;
  lastAiVideoPlan: AiVideoPlan | null;
  videoDurationSec: number;
  onUpdateAdjustments: (partial: Partial<Adjustments>) => void;
  onResetAdjustments: () => void;
  onApplyPreset: (presetId: string) => void;
  onRotate: (delta: number) => void;
  onFlip: (axis: "h" | "v") => void;
  onStraighten: (deg: number) => void;
  onAspectPreset: (preset: AspectRatioPreset) => void;
  onResetCrop: () => void;
  onUpdateOverlay: (partial: Partial<EditState["overlay"]>) => void;
  onBrushModeChange: (m: BrushMode) => void;
  onBrushColorChange: (c: string) => void;
  onBrushSizeChange: (s: number) => void;
  onBrushOpacityChange: (o: number) => void;
  onClearStrokes: () => void;
  onUndoStroke: () => void;
  selectedWatermarkId: string | null;
  showWatermarkBoxes: boolean;
  onToggleShowWatermarkBoxes: () => void;
  onSelectWatermark: (id: string | null) => void;
  onAddWatermark: (preset?: "tl" | "tr" | "bl" | "br" | "center") => void;
  onUpdateWatermark: (id: string, partial: Partial<WatermarkRegion>) => void;
  onDeleteWatermark: (id: string) => void;
  onClearWatermarks: () => void;
  onAiEnhance: () => void;
  onAiPromptGrade: (instruction: string) => void;
  onAiVideoPlan: (instruction: string) => void;
  onAiGenerateCaption: (tone: string) => void;
  onApplySuggestedCaption: (text: string) => void;
  onApplySuggestedCrop: (crop: AspectRatioPreset) => void;
  onApplyAiTitleCard: (title: string) => void;
}

const BRUSH_COLORS = ["#E5A93B", "#F2F2F4", "#111115", "#E05D44", "#4D9DE0", "#58A476"];
const OVERLAY_COLORS = ["#F5F3EE", "#E5A93B", "#111115", "#D9E4EC", "#F2C6B8"];
const CROP_PRESETS: Array<{ id: AspectRatioPreset; label: string }> = [
  { id: "free", label: "Free" },
  { id: "1:1", label: "1:1" },
  { id: "4:3", label: "4:3" },
  { id: "16:9", label: "16:9" },
  { id: "9:16", label: "9:16" },
  { id: "4:5", label: "4:5" },
  { id: "21:9", label: "21:9" },
];

const QUICK_LOOKS = [
  "Warm Kodak Portra film with soft shadows",
  "Moody rain-soaked cinema teal & amber",
  "Crisp high-contrast architectural daylight",
  "Timeless silver gelatin black & white",
];

export function InspectorPanel({
  mode,
  activeTab,
  state,
  histogram,
  brushMode,
  brushColor,
  brushSize,
  brushOpacity,
  aiLoading,
  aiError,
  lastAiGrade,
  lastAiVideoPlan,
  videoDurationSec,
  onUpdateAdjustments,
  onResetAdjustments,
  onApplyPreset,
  onRotate,
  onFlip,
  onStraighten,
  onAspectPreset,
  onResetCrop,
  onUpdateOverlay,
  onBrushModeChange,
  onBrushColorChange,
  onBrushSizeChange,
  onBrushOpacityChange,
  onClearStrokes,
  onUndoStroke,
  selectedWatermarkId,
  showWatermarkBoxes,
  onToggleShowWatermarkBoxes,
  onSelectWatermark,
  onAddWatermark,
  onUpdateWatermark,
  onDeleteWatermark,
  onClearWatermarks,
  onAiEnhance,
  onAiPromptGrade,
  onAiVideoPlan,
  onAiGenerateCaption,
  onApplySuggestedCaption,
  onApplySuggestedCrop,
  onApplyAiTitleCard,
}: InspectorPanelProps) {
  const [aiPrompt, setAiPrompt] = useState("");
  const [captionTone, setCaptionTone] = useState("editorial");

  const adj = state.adjustments;
  const hasAdjChanges = Object.keys(DEFAULT_ADJUSTMENTS).some(
    (k) => adj[k as keyof Adjustments] !== DEFAULT_ADJUSTMENTS[k as keyof Adjustments]
  );

  return (
    <aside className="w-[336px] shrink-0 bg-[#121216] border-l border-[#24242B] flex flex-col min-h-0 overflow-hidden">
      <div className="h-12 px-5 flex items-center justify-between border-b border-[#24242B] shrink-0">
        <h2 className="text-sm font-semibold text-[#F2F2F4]">
          {activeTab === "adjust" && "Color & Tone"}
          {activeTab === "presets" && "Color Presets"}
          {activeTab === "crop" && "Crop & Transform"}
          {activeTab === "overlay" && "Text Overlay"}
          {activeTab === "draw" && "Brush & Retouch"}
          {activeTab === "watermark" && "Remove Watermark"}
          {activeTab === "ai" && "AI Director"}
        </h2>
        {activeTab === "adjust" && hasAdjChanges && (
          <button
            type="button"
            onClick={onResetAdjustments}
            className="text-xs text-[#9898A3] hover:text-[#E5A93B] transition-colors cursor-pointer"
          >
            Reset
          </button>
        )}
        {activeTab === "crop" && (
          <button
            type="button"
            onClick={onResetCrop}
            className="text-xs text-[#9898A3] hover:text-[#E5A93B] transition-colors cursor-pointer"
          >
            Reset
          </button>
        )}
        {activeTab === "watermark" && (state.watermarks?.length ?? 0) > 0 && (
          <button
            type="button"
            onClick={onToggleShowWatermarkBoxes}
            className="flex items-center gap-1 text-xs text-[#9898A3] hover:text-[#E5A93B] transition-colors cursor-pointer"
            title={showWatermarkBoxes ? "Hide selection boxes to inspect result" : "Show selection boxes"}
          >
            {showWatermarkBoxes ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showWatermarkBoxes ? "Hide Boxes" : "Show Boxes"}</span>
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        {activeTab === "adjust" && (
          <div>
            <Histogram data={histogram} />

            <div className="pb-4 mb-4 border-b border-[#222229]">
              <h3 className="text-xs font-semibold text-[#8C8C98] mb-2">Light</h3>
              <SliderControl
                label="Exposure"
                value={adj.exposure}
                min={-100}
                max={100}
                onChange={(v) => onUpdateAdjustments({ exposure: v })}
              />
              <SliderControl
                label="Contrast"
                value={adj.contrast}
                min={-100}
                max={100}
                onChange={(v) => onUpdateAdjustments({ contrast: v })}
              />
              <SliderControl
                label="Highlights"
                value={adj.highlights}
                min={-100}
                max={100}
                onChange={(v) => onUpdateAdjustments({ highlights: v })}
              />
              <SliderControl
                label="Shadows"
                value={adj.shadows}
                min={-100}
                max={100}
                onChange={(v) => onUpdateAdjustments({ shadows: v })}
              />
            </div>

            <div className="pb-4 mb-4 border-b border-[#222229]">
              <h3 className="text-xs font-semibold text-[#8C8C98] mb-2">Color</h3>
              <SliderControl
                label="Temperature"
                value={adj.temperature}
                min={-100}
                max={100}
                onChange={(v) => onUpdateAdjustments({ temperature: v })}
              />
              <SliderControl
                label="Tint"
                value={adj.tint}
                min={-100}
                max={100}
                onChange={(v) => onUpdateAdjustments({ tint: v })}
              />
              <SliderControl
                label="Saturation"
                value={adj.saturation}
                min={-100}
                max={100}
                onChange={(v) => onUpdateAdjustments({ saturation: v })}
              />
              <SliderControl
                label="Vibrance"
                value={adj.vibrance}
                min={-100}
                max={100}
                onChange={(v) => onUpdateAdjustments({ vibrance: v })}
              />
              <SliderControl
                label="Hue Shift"
                value={adj.hue}
                min={-180}
                max={180}
                suffix="°"
                onChange={(v) => onUpdateAdjustments({ hue: v })}
              />
            </div>

            <div className="pb-2">
              <h3 className="text-xs font-semibold text-[#8C8C98] mb-2">Optics & Film</h3>
              <SliderControl
                label="Fade"
                value={adj.fade}
                min={0}
                max={100}
                onChange={(v) => onUpdateAdjustments({ fade: v })}
              />
              <SliderControl
                label="Vignette"
                value={adj.vignette}
                min={0}
                max={100}
                onChange={(v) => onUpdateAdjustments({ vignette: v })}
              />
              <SliderControl
                label="Film Grain"
                value={adj.grain}
                min={0}
                max={100}
                onChange={(v) => onUpdateAdjustments({ grain: v })}
              />
              <SliderControl
                label="Sharpen"
                value={adj.sharpen}
                min={0}
                max={100}
                onChange={(v) => onUpdateAdjustments({ sharpen: v })}
              />
              <SliderControl
                label="Soft Blur"
                value={adj.blur}
                min={0}
                max={20}
                step={0.5}
                suffix="px"
                onChange={(v) => onUpdateAdjustments({ blur: v })}
              />
            </div>
          </div>
        )}

        {activeTab === "presets" && (
          <div className="space-y-1.5">
            <p className="text-xs text-[#9898A3] mb-3">
              One-click film and editorial looks. Refine any slider in Color & Tone after applying.
            </p>
            {COLOR_PRESETS.map((preset) => {
              const active = state.presetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onApplyPreset(preset.id)}
                  className={`w-full text-left px-3.5 py-3 rounded-md border transition-colors cursor-pointer flex items-center justify-between ${
                    active
                      ? "bg-[#1C1B17] border-[#E5A93B] text-[#F2F2F4]"
                      : "bg-[#16161B] border-[#24242B] text-[#E4E4E9] hover:border-[#3A3A46]"
                  }`}
                >
                  <div>
                    <div className="text-sm font-medium">{preset.name}</div>
                    <div className="text-xs text-[#8C8C98] mt-0.5">{preset.description}</div>
                  </div>
                  {active && (
                    <span className="text-[11px] font-mono text-[#E5A93B] shrink-0">Active</span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {activeTab === "crop" && (
          <div className="space-y-6">
            <div>
              <h3 className="text-xs font-semibold text-[#8C8C98] mb-2.5">Aspect Ratio</h3>
              <div className="grid grid-cols-4 gap-1.5">
                {CROP_PRESETS.map((p) => {
                  const active = state.aspectPreset === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onAspectPreset(p.id)}
                      className={`py-2 text-xs font-mono rounded border transition-colors cursor-pointer ${
                        active
                          ? "bg-[#E5A93B] border-[#E5A93B] text-[#0B0B0D] font-semibold"
                          : "bg-[#17171D] border-[#26262F] text-[#C8C8D2] hover:border-[#3D3D4A]"
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2.5 text-xs text-[#7A7A86]">
                Drag the corners or edges on the canvas to frame your shot.
              </p>
            </div>

            <div className="pt-5 border-t border-[#222229]">
              <h3 className="text-xs font-semibold text-[#8C8C98] mb-2.5">Orientation</h3>
              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={() => onRotate(-90)}
                  className="py-2.5 flex items-center justify-center bg-[#17171D] border border-[#26262F] hover:border-[#3D3D4A] rounded text-[#D4D4DC] cursor-pointer"
                  title="Rotate left 90°"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onRotate(90)}
                  className="py-2.5 flex items-center justify-center bg-[#17171D] border border-[#26262F] hover:border-[#3D3D4A] rounded text-[#D4D4DC] cursor-pointer"
                  title="Rotate right 90°"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onFlip("h")}
                  className={`py-2.5 flex items-center justify-center border rounded cursor-pointer transition-colors ${
                    state.transform.flipH
                      ? "bg-[#1F1D17] border-[#E5A93B] text-[#E5A93B]"
                      : "bg-[#17171D] border-[#26262F] hover:border-[#3D3D4A] text-[#D4D4DC]"
                  }`}
                  title="Flip horizontal"
                >
                  <FlipHorizontal className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onFlip("v")}
                  className={`py-2.5 flex items-center justify-center border rounded cursor-pointer transition-colors ${
                    state.transform.flipV
                      ? "bg-[#1F1D17] border-[#E5A93B] text-[#E5A93B]"
                      : "bg-[#17171D] border-[#26262F] hover:border-[#3D3D4A] text-[#D4D4DC]"
                  }`}
                  title="Flip vertical"
                >
                  <FlipVertical className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="pt-5 border-t border-[#222229]">
              <SliderControl
                label="Straighten"
                value={state.transform.straighten}
                min={-20}
                max={20}
                step={0.5}
                suffix="°"
                onChange={onStraighten}
              />
            </div>
          </div>
        )}

        {activeTab === "overlay" && (
          <div className="space-y-4">
            <label className="flex items-center justify-between py-1 cursor-pointer">
              <span className="text-sm font-medium text-[#F2F2F4]">Show Text Overlay</span>
              <input
                type="checkbox"
                checked={state.overlay.enabled}
                onChange={(e) => onUpdateOverlay({ enabled: e.target.checked })}
                className="w-4 h-4 accent-[#E5A93B] cursor-pointer"
              />
            </label>

            <div>
              <label className="block text-xs text-[#9898A3] mb-1.5">Headline</label>
              <input
                type="text"
                value={state.overlay.text}
                onChange={(e) =>
                  onUpdateOverlay({ text: e.target.value, enabled: true })
                }
                placeholder="Enter title..."
                className="w-full px-3 py-2 text-sm bg-[#17171D] border border-[#272730] focus:border-[#E5A93B] rounded outline-none text-[#F2F2F4]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#9898A3] mb-1.5">Subtitle</label>
              <input
                type="text"
                value={state.overlay.subtitle}
                onChange={(e) =>
                  onUpdateOverlay({ subtitle: e.target.value, enabled: true })
                }
                placeholder="Optional caption..."
                className="w-full px-3 py-2 text-sm bg-[#17171D] border border-[#272730] focus:border-[#E5A93B] rounded outline-none text-[#F2F2F4]"
              />
            </div>

            <div>
              <span className="block text-xs text-[#9898A3] mb-2">Typeface</span>
              <div className="grid grid-cols-4 gap-1.5">
                {(["display", "serif", "sans", "mono"] as OverlayFont[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => onUpdateOverlay({ font: f, enabled: true })}
                    className={`py-1.5 text-xs capitalize rounded border cursor-pointer transition-colors ${
                      state.overlay.font === f
                        ? "bg-[#E5A93B] border-[#E5A93B] text-[#0B0B0D] font-semibold"
                        : "bg-[#17171D] border-[#26262F] text-[#C8C8D2] hover:border-[#3D3D4A]"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs text-[#9898A3] mb-2">Text Color</span>
              <div className="flex items-center gap-2.5">
                {OVERLAY_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onUpdateOverlay({ color: c, enabled: true })}
                    aria-label={`Set color ${c}`}
                    className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                      state.overlay.color === c
                        ? "border-[#E5A93B] scale-110"
                        : "border-[#2F2F3A] hover:scale-105"
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <SliderControl
              label="Size"
              value={state.overlay.size}
              min={18}
              max={96}
              defaultValue={54}
              suffix="px"
              onChange={(v) => onUpdateOverlay({ size: v, enabled: true })}
            />

            <SliderControl
              label="Horizontal Position"
              value={Math.round(state.overlay.x * 100)}
              min={10}
              max={90}
              defaultValue={50}
              suffix="%"
              onChange={(v) => onUpdateOverlay({ x: v / 100, enabled: true })}
            />

            <SliderControl
              label="Vertical Position"
              value={Math.round(state.overlay.y * 100)}
              min={10}
              max={92}
              defaultValue={80}
              suffix="%"
              onChange={(v) => onUpdateOverlay({ y: v / 100, enabled: true })}
            />

            <label className="flex items-center justify-between pt-2 cursor-pointer">
              <span className="text-xs text-[#B4B4BE]">Soft Contrast Scrim</span>
              <input
                type="checkbox"
                checked={state.overlay.scrim}
                onChange={(e) => onUpdateOverlay({ scrim: e.target.checked })}
                className="w-4 h-4 accent-[#E5A93B] cursor-pointer"
              />
            </label>

            {mode === "video" && (
              <div className="pt-4 border-t border-[#222229] space-y-2">
                <h3 className="text-xs font-semibold text-[#8C8C98]">Video Timing Window</h3>
                <SliderControl
                  label="Fade In At"
                  value={state.overlay.startSec}
                  min={0}
                  max={Math.max(1, videoDurationSec)}
                  step={0.5}
                  defaultValue={0}
                  suffix="s"
                  onChange={(v) => onUpdateOverlay({ startSec: v, enabled: true })}
                />
                <SliderControl
                  label="Fade Out At (0 = end)"
                  value={state.overlay.endSec}
                  min={0}
                  max={Math.max(1, videoDurationSec)}
                  step={0.5}
                  defaultValue={0}
                  suffix="s"
                  onChange={(v) => onUpdateOverlay({ endSec: v, enabled: true })}
                />
              </div>
            )}

            <div className="pt-4 border-t border-[#222229]">
              <div className="flex items-center gap-2 mb-2">
                <select
                  value={captionTone}
                  onChange={(e) => setCaptionTone(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 text-xs bg-[#17171D] border border-[#272730] rounded text-[#E2E2E8] outline-none"
                >
                  <option value="editorial">Editorial tone</option>
                  <option value="minimal">Minimalist tone</option>
                  <option value="documentary">Documentary tone</option>
                  <option value="poetic">Poetic tone</option>
                </select>
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => onAiGenerateCaption(captionTone)}
                  className="px-3 py-1.5 text-xs font-medium bg-[#1F1D17] border border-[#E5A93B]/60 text-[#E5A93B] hover:bg-[#2A261B] rounded transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 flex items-center gap-1.5"
                >
                  {aiLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Type className="w-3 h-3" />}
                  Suggest Copy
                </button>
              </div>
              {aiError && (
                <p className="text-xs text-red-400 mt-1.5">{aiError}</p>
              )}
            </div>
          </div>
        )}

        {activeTab === "draw" && (
          <div className="space-y-5">
            <div>
              <span className="block text-xs text-[#9898A3] mb-2">Tool</span>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: "paint" as BrushMode, label: "Brush", icon: Paintbrush },
                  { id: "spotlight" as BrushMode, label: "Dodge", icon: Sun },
                  { id: "erase" as BrushMode, label: "Erase", icon: Eraser },
                ].map((t) => {
                  const Icon = t.icon;
                  const active = brushMode === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onBrushModeChange(t.id)}
                      className={`py-2 flex items-center justify-center gap-1.5 text-xs rounded border cursor-pointer transition-colors ${
                        active
                          ? "bg-[#E5A93B] border-[#E5A93B] text-[#0B0B0D] font-semibold"
                          : "bg-[#17171D] border-[#26262F] text-[#C8C8D2] hover:border-[#3D3D4A]"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {brushMode === "paint" && (
              <div>
                <span className="block text-xs text-[#9898A3] mb-2">Brush Color</span>
                <div className="flex items-center gap-2.5">
                  {BRUSH_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => onBrushColorChange(c)}
                      aria-label={`Brush color ${c}`}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                        brushColor === c
                          ? "border-[#E5A93B] scale-110"
                          : "border-[#2F2F3A] hover:scale-105"
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            )}

            <SliderControl
              label="Brush Size"
              value={Math.round(brushSize * 1000)}
              min={5}
              max={80}
              defaultValue={22}
              onChange={(v) => onBrushSizeChange(v / 1000)}
            />

            <SliderControl
              label="Opacity"
              value={Math.round(brushOpacity * 100)}
              min={10}
              max={100}
              defaultValue={85}
              suffix="%"
              onChange={(v) => onBrushOpacityChange(v / 100)}
            />

            <div className="pt-4 border-t border-[#222229] flex items-center gap-2">
              <button
                type="button"
                onClick={onUndoStroke}
                disabled={state.strokes.length === 0}
                className="flex-1 py-2 text-xs font-medium bg-[#17171D] border border-[#26262F] hover:border-[#3D3D4A] text-[#D4D4DC] rounded disabled:opacity-40 cursor-pointer"
              >
                Undo Stroke
              </button>
              <button
                type="button"
                onClick={onClearStrokes}
                disabled={state.strokes.length === 0}
                className="flex-1 py-2 flex items-center justify-center gap-1.5 text-xs font-medium bg-[#17171D] border border-[#26262F] hover:border-red-500/60 hover:text-red-400 text-[#D4D4DC] rounded disabled:opacity-40 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            </div>

            <p className="text-xs text-[#7A7A86]">
              Draw directly over the canvas preview. Use Dodge to softly lift local exposure or Brush to mark edits.
            </p>
          </div>
        )}

        {activeTab === "watermark" && (() => {
          const regions = state.watermarks ?? [];
          const selected =
            regions.find((r) => r.id === selectedWatermarkId) ?? regions[0] ?? null;

          return (
            <div className="space-y-5">
              <div className="space-y-3">
                <p className="text-xs text-[#9898A3] leading-relaxed">
                  Cover any logo, timestamp, or text watermark directly on the{" "}
                  {mode === "video" ? "video frame" : "photo"}. Removal applies across live playback and exports.
                </p>
                <button
                  type="button"
                  onClick={() => onAddWatermark("center")}
                  className="w-full py-2.5 px-4 flex items-center justify-center gap-2 text-sm font-semibold text-[#0B0B0D] bg-[#E5A93B] hover:bg-[#F0B84D] rounded-md transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add Watermark Area
                </button>
              </div>

              <div>
                <span className="block text-xs text-[#8C8C98] mb-2">Quick Corner Presets</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: "tl" as const, label: "Top Left" },
                    { id: "tr" as const, label: "Top Right" },
                    { id: "bl" as const, label: "Bottom Left" },
                    { id: "br" as const, label: "Bottom Right" },
                  ].map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onAddWatermark(c.id)}
                      className="py-2 text-xs font-medium bg-[#17171D] border border-[#26262F] hover:border-[#E5A93B]/60 text-[#D4D4DC] rounded transition-colors cursor-pointer"
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-[#7A7A86]">
                  Tip: You can also click and drag directly on the canvas to draw a box over a watermark.
                </p>
              </div>

              {regions.length > 0 && (
                <div className="pt-4 border-t border-[#222229] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#8C8C98]">
                      Active Regions ({regions.length})
                    </span>
                    <button
                      type="button"
                      onClick={onClearWatermarks}
                      className="text-xs text-[#8C8C98] hover:text-red-400 transition-colors cursor-pointer"
                    >
                      Clear All
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {regions.map((r, idx) => {
                      const active = selected?.id === r.id;
                      return (
                        <div
                          key={r.id}
                          className={`flex items-center justify-between gap-2 px-3 py-2 rounded border transition-colors ${
                            active
                              ? "bg-[#1C1B17] border-[#E5A93B] text-[#F2F2F4]"
                              : "bg-[#16161B] border-[#24242B] text-[#C8C8D2] hover:border-[#3A3A46]"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onSelectWatermark(r.id)}
                            className="flex-1 text-left cursor-pointer min-w-0"
                          >
                            <div className="text-xs font-medium truncate">
                              Watermark {idx + 1}{" "}
                              <span className="text-[#8C8C98] font-normal">
                                ·{" "}
                                {r.method === "inpaint"
                                  ? "Smart Fill"
                                  : r.method === "clone"
                                    ? "Patch Clone"
                                    : "Soft Blur"}
                              </span>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteWatermark(r.id)}
                            aria-label={`Delete watermark ${idx + 1}`}
                            className="p-1 text-[#7A7A86] hover:text-red-400 transition-colors cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {selected && (
                <div className="pt-4 border-t border-[#222229] space-y-4">
                  <div>
                    <span className="block text-xs text-[#9898A3] mb-2">Removal Method</span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { id: "inpaint" as WatermarkMethod, label: "Smart Fill" },
                        { id: "clone" as WatermarkMethod, label: "Clone" },
                        { id: "blur" as WatermarkMethod, label: "Soft Blur" },
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => onUpdateWatermark(selected.id, { method: m.id })}
                          className={`py-2 text-xs font-medium rounded border transition-colors cursor-pointer ${
                            selected.method === m.id
                              ? "bg-[#E5A93B] border-[#E5A93B] text-[#0B0B0D] font-semibold"
                              : "bg-[#17171D] border-[#26262F] text-[#C8C8D2] hover:border-[#3D3D4A]"
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                    <p className="mt-2 text-[11px] text-[#7A7A86] leading-relaxed">
                      {selected.method === "inpaint" &&
                        "Blends surrounding edge colors smoothly. Best for skies, walls, and corner logos."}
                      {selected.method === "clone" &&
                        "Copies a clean neighboring texture patch. Best for foliage, water, and patterned surfaces."}
                      {selected.method === "blur" &&
                        "Applies a feathered blur inside the region. Fastest option for heavy moving watermarks."}
                    </p>
                  </div>

                  <SliderControl
                    label="Strength & Feather"
                    value={selected.strength}
                    min={10}
                    max={100}
                    defaultValue={90}
                    suffix="%"
                    onChange={(v) => onUpdateWatermark(selected.id, { strength: v })}
                  />

                  {mode === "video" && (
                    <div className="pt-3 border-t border-[#222229] space-y-2">
                      <h3 className="text-xs font-semibold text-[#8C8C98]">Video Timing Window</h3>
                      <SliderControl
                        label="Start At"
                        value={selected.startSec}
                        min={0}
                        max={Math.max(1, videoDurationSec)}
                        step={0.5}
                        defaultValue={0}
                        suffix="s"
                        onChange={(v) => onUpdateWatermark(selected.id, { startSec: v })}
                      />
                      <SliderControl
                        label="End At (0 = end)"
                        value={selected.endSec}
                        min={0}
                        max={Math.max(1, videoDurationSec)}
                        step={0.5}
                        defaultValue={0}
                        suffix="s"
                        onChange={(v) => onUpdateWatermark(selected.id, { endSec: v })}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {activeTab === "ai" && (
          <div className="space-y-5">
            <div>
              <p className="text-xs text-[#9898A3] leading-relaxed">
                Analyze the current frame with Gemini to auto-balance exposure, build custom color grades, or plan video cuts.
              </p>
              <button
                type="button"
                disabled={aiLoading}
                onClick={onAiEnhance}
                className="mt-3 w-full py-2.5 px-4 flex items-center justify-center gap-2 text-sm font-semibold text-[#0B0B0D] bg-[#E5A93B] hover:bg-[#F0B84D] rounded-md transition-colors cursor-pointer disabled:opacity-60"
              >
                {aiLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Wand2 className="w-4 h-4" />
                )}
                Auto Enhance Frame
              </button>
            </div>

            <div className="pt-4 border-t border-[#222229]">
              <label className="block text-xs font-semibold text-[#9898A3] mb-2">
                {mode === "video" ? "Direct Look or Edit Plan" : "Describe a Color Look"}
              </label>
              <textarea
                rows={3}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder={
                  mode === "video"
                    ? "e.g., Grade like warm 35mm cinema and suggest where to trim & title..."
                    : "e.g., Soft overcast film look with warm highlights and lifted blacks..."
                }
                className="w-full px-3 py-2 text-sm bg-[#17171D] border border-[#272730] focus:border-[#E5A93B] rounded outline-none text-[#F2F2F4] resize-none"
              />
              <div className="mt-2 flex flex-col gap-2">
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => onAiPromptGrade(aiPrompt || "Balanced cinematic film look")}
                  className="w-full py-2 text-xs font-semibold bg-[#1E1E25] hover:bg-[#272731] border border-[#32323D] text-[#F2F2F4] rounded transition-colors cursor-pointer disabled:opacity-50"
                >
                  Apply AI Color Grade
                </button>
                {mode === "video" && (
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() => onAiVideoPlan(aiPrompt || "Tight cinematic edit with title card")}
                    className="w-full py-2 text-xs font-semibold bg-[#1F1D17] hover:bg-[#29251B] border border-[#E5A93B]/60 text-[#E5A93B] rounded transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Generate Timeline Edit Plan
                  </button>
                )}
              </div>
            </div>

            <div>
              <span className="block text-xs text-[#7A7A86] mb-2">Quick Directions</span>
              <div className="space-y-1.5">
                {QUICK_LOOKS.map((look) => (
                  <button
                    key={look}
                    type="button"
                    disabled={aiLoading}
                    onClick={() => {
                      setAiPrompt(look);
                      onAiPromptGrade(look);
                    }}
                    className="w-full text-left px-3 py-2 text-xs text-[#B8B8C2] hover:text-[#F2F2F4] bg-[#16161B] hover:bg-[#1E1E24] border border-[#24242B] rounded transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {look}
                  </button>
                ))}
              </div>
            </div>

            {aiError && (
              <div className="p-3 bg-red-950/40 border border-red-800/60 rounded text-xs text-red-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                <span>{aiError}</span>
              </div>
            )}

            {lastAiGrade && mode === "image" && (
              <div className="pt-4 border-t border-[#222229] space-y-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold text-[#F2F2F4]">
                    {lastAiGrade.lookName}
                  </span>
                  <span className="text-[11px] font-mono text-[#E5A93B]">Applied</span>
                </div>
                <p className="text-xs text-[#A4A4B0] leading-relaxed">{lastAiGrade.rationale}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {lastAiGrade.recommendedCrop !== "free" && (
                    <button
                      type="button"
                      onClick={() => onApplySuggestedCrop(lastAiGrade.recommendedCrop)}
                      className="text-xs px-2.5 py-1.5 bg-[#17171D] border border-[#2D2D38] hover:border-[#E5A93B] text-[#E2E2E8] rounded cursor-pointer"
                    >
                      Crop {lastAiGrade.recommendedCrop}
                    </button>
                  )}
                  {lastAiGrade.suggestedCaption && (
                    <button
                      type="button"
                      onClick={() => onApplySuggestedCaption(lastAiGrade.suggestedCaption)}
                      className="text-xs px-2.5 py-1.5 bg-[#17171D] border border-[#2D2D38] hover:border-[#E5A93B] text-[#E2E2E8] rounded cursor-pointer"
                    >
                      Add Caption
                    </button>
                  )}
                </div>
              </div>
            )}

            {lastAiVideoPlan && mode === "video" && (
              <div className="pt-4 border-t border-[#222229] space-y-2.5">
                <div className="text-sm font-semibold text-[#F2F2F4]">{lastAiVideoPlan.title}</div>
                <p className="text-xs text-[#A4A4B0] leading-relaxed">{lastAiVideoPlan.summary}</p>
                {lastAiVideoPlan.suggestedTitleCard && (
                  <button
                    type="button"
                    onClick={() => onApplyAiTitleCard(lastAiVideoPlan.suggestedTitleCard)}
                    className="w-full py-1.5 text-xs bg-[#17171D] border border-[#2D2D38] hover:border-[#E5A93B] text-[#E2E2E8] rounded cursor-pointer"
                  >
                    Use Title: “{lastAiVideoPlan.suggestedTitleCard}”
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
