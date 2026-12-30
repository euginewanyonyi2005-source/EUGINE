import { useState } from "react";
import { X, Download, Loader2 } from "lucide-react";
import { EditState, MediaAsset, StudioMode } from "../types/studio";
import { getOutputDimensions } from "../utils/canvasEngine";
import { formatTimecode } from "../utils/storage";

interface ExportModalProps {
  mode: StudioMode;
  asset: MediaAsset;
  state: EditState;
  trimIn: number;
  trimOut: number;
  maxTrimSec: number;
  isReversed: boolean;
  exporting: boolean;
  exportProgress: number;
  onClose: () => void;
  onToggleReverse: () => void;
  onExportImage: (format: "image/png" | "image/jpeg" | "image/webp", quality: number, scale: number) => void;
  onExportVideo: (resolution: "720p" | "1080p") => void;
}

export function ExportModal({
  mode,
  asset,
  state,
  trimIn,
  trimOut,
  maxTrimSec,
  isReversed,
  exporting,
  exportProgress,
  onClose,
  onToggleReverse,
  onExportImage,
  onExportVideo,
}: ExportModalProps) {
  const [format, setFormat] = useState<"image/png" | "image/jpeg" | "image/webp">("image/jpeg");
  const [quality, setQuality] = useState(92);
  const [scale, setScale] = useState(1);
  const [resolution, setResolution] = useState<"720p" | "1080p">("720p");

  const dims = getOutputDimensions(asset.width, asset.height, state.transform, state.crop);
  const outW = Math.round(dims.width * scale);
  const outH = Math.round(dims.height * scale);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
      onClick={exporting ? undefined : onClose}
    >
      <div
        className="w-full max-w-md bg-[#141419] border border-[#2A2A34] rounded-xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Export media"
      >
        <div className="px-6 py-4 flex items-center justify-between border-b border-[#24242B]">
          <h2 className="font-display text-lg font-semibold text-[#F2F2F4]">
            {mode === "video" ? "Export Video" : "Export Image"}
          </h2>
          <button
            type="button"
            disabled={exporting}
            onClick={onClose}
            aria-label="Close export modal"
            className="text-[#8C8C98] hover:text-[#F2F2F4] cursor-pointer disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-5">
          {mode !== "video" ? (
            <>
              <div>
                <span className="block text-xs text-[#9898A3] mb-2">File Format</span>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "image/jpeg" as const, label: "JPEG" },
                    { id: "image/png" as const, label: "PNG" },
                    { id: "image/webp" as const, label: "WebP" },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFormat(f.id)}
                      className={`py-2 text-xs font-medium rounded border cursor-pointer transition-colors ${
                        format === f.id
                          ? "bg-[#E5A93B] border-[#E5A93B] text-[#0B0B0D] font-semibold"
                          : "bg-[#1A1A21] border-[#2A2A34] text-[#D4D4DC] hover:border-[#3E3E4B]"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs text-[#9898A3] mb-2">Resolution Scale</span>
                <div className="grid grid-cols-3 gap-2">
                  {[0.5, 1, 1.5].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setScale(s)}
                      className={`py-2 text-xs font-mono rounded border cursor-pointer transition-colors ${
                        scale === s
                          ? "bg-[#2C2C36] border-[#E5A93B] text-[#F2F2F4]"
                          : "bg-[#1A1A21] border-[#2A2A34] text-[#B8B8C2] hover:border-[#3E3E4B]"
                      }`}
                    >
                      {s}x
                    </button>
                  ))}
                </div>
              </div>

              {format !== "image/png" && (
                <div>
                  <div className="flex justify-between text-xs mb-2">
                    <span className="text-[#9898A3]">Quality</span>
                    <span className="font-mono tabular-nums text-[#E5A93B]">{quality}%</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={100}
                    value={quality}
                    onChange={(e) => setQuality(Number(e.target.value))}
                    className="studio-slider"
                  />
                </div>
              )}

              <div className="pt-3 border-t border-[#24242B] flex items-center justify-between text-xs text-[#9898A3] font-mono tabular-nums">
                <span>Output dimensions</span>
                <span className="text-[#F2F2F4]">
                  {outW} × {outH} px
                </span>
              </div>
            </>
          ) : (
            <>
              <div>
                <span className="block text-xs text-[#9898A3] mb-2">Export Resolution</span>
                <div className="grid grid-cols-2 gap-2">
                  {(["720p", "1080p"] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      disabled={exporting}
                      onClick={() => setResolution(r)}
                      className={`py-2.5 text-xs font-mono rounded border cursor-pointer transition-colors ${
                        resolution === r
                          ? "bg-[#E5A93B] border-[#E5A93B] text-[#0B0B0D] font-semibold"
                          : "bg-[#1A1A21] border-[#2A2A34] text-[#D4D4DC] hover:border-[#3E3E4B]"
                      }`}
                    >
                      {r} WebM
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 text-xs text-[#9898A3] font-mono tabular-nums pt-2 border-t border-[#24242B]">
                <div className="flex justify-between">
                  <span>Trimmed range</span>
                  <span className="text-[#F2F2F4]">
                    {formatTimecode(trimIn)} – {formatTimecode(trimOut)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Clip duration</span>
                  <span className="text-[#F2F2F4]">
                    {formatTimecode(Math.max(0.5, Math.min(maxTrimSec, trimOut - trimIn)))}{" "}
                    <span className="text-[#7A7A86]">(max {formatTimecode(maxTrimSec)})</span>
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span>Playback direction</span>
                  <button
                    type="button"
                    disabled={exporting}
                    onClick={onToggleReverse}
                    className={`px-2 py-0.5 text-[11px] rounded border transition-colors cursor-pointer disabled:opacity-50 ${
                      isReversed
                        ? "bg-[#1C1B17] border-[#E5A93B] text-[#E5A93B]"
                        : "bg-[#1A1A21] border-[#2A2A34] text-[#D4D4DC] hover:border-[#3E3E4B]"
                    }`}
                  >
                    {isReversed ? "Reversed" : "Forward"}
                  </button>
                </div>
              </div>

              {exporting && (
                <div className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#E5A93B]">
                      {isReversed ? "Rendering reversed video..." : "Rendering graded video..."}
                    </span>
                    <span className="font-mono tabular-nums text-[#F2F2F4]">
                      {Math.round(exportProgress * 100)}%
                    </span>
                  </div>
                  <div className="h-2 bg-[#23232C] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#E5A93B] transition-all duration-150"
                      style={{ width: `${Math.round(exportProgress * 100)}%` }}
                    />
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="px-6 py-4 bg-[#101014] border-t border-[#24242B] flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={exporting}
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-[#B8B8C2] hover:text-[#F2F2F4] cursor-pointer disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() =>
              mode === "video"
                ? onExportVideo(resolution)
                : onExportImage(format, quality / 100, scale)
            }
            className="flex items-center gap-2 px-5 py-2 text-xs font-semibold text-[#0B0B0D] bg-[#E5A93B] hover:bg-[#F0B84D] rounded-md transition-colors cursor-pointer disabled:opacity-60"
          >
            {exporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            {exporting ? "Rendering..." : "Download"}
          </button>
        </div>
      </div>
    </div>
  );
}
