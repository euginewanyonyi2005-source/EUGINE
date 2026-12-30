import { useMemo, useState } from "react";
import {
  X,
  Copy,
  Check,
  ExternalLink,
  Download,
  Share2,
  Loader2,
  Sparkles,
  AlertCircle,
} from "lucide-react";
import { AspectRatioPreset, EditState, MediaAsset, StudioMode } from "../types/studio";
import { getOutputDimensions } from "../utils/canvasEngine";
import { formatTimecode } from "../utils/storage";

type PlatformId = "tiktok" | "instagram" | "facebook" | "x" | "whatsapp";

interface PlatformConfig {
  id: PlatformId;
  name: string;
  aspect: AspectRatioPreset;
  aspectNote: string;
  actionLabel: string;
  getUrl: (caption: string) => string;
  accent: string;
}

const PLATFORMS: PlatformConfig[] = [
  {
    id: "tiktok",
    name: "TikTok",
    aspect: "9:16",
    aspectNote: "9:16 vertical",
    actionLabel: "Open TikTok Studio",
    getUrl: () => "https://www.tiktok.com/tiktokstudio/upload",
    accent: "#25F4EE",
  },
  {
    id: "instagram",
    name: "Instagram",
    aspect: "4:5",
    aspectNote: "4:5 feed / 9:16 Reels",
    actionLabel: "Open Instagram",
    getUrl: () => "https://www.instagram.com/",
    accent: "#E1306C",
  },
  {
    id: "facebook",
    name: "Facebook",
    aspect: "16:9",
    aspectNote: "16:9 or 1:1",
    actionLabel: "Open Facebook",
    getUrl: () => "https://www.facebook.com/",
    accent: "#1877F2",
  },
  {
    id: "x",
    name: "X",
    aspect: "16:9",
    aspectNote: "16:9 landscape",
    actionLabel: "Compose on X",
    getUrl: (caption) =>
      `https://x.com/intent/tweet?text=${encodeURIComponent(caption.slice(0, 280))}`,
    accent: "#F2F2F4",
  },
  {
    id: "whatsapp",
    name: "WhatsApp",
    aspect: "1:1",
    aspectNote: "Any ratio / Status 9:16",
    actionLabel: "Share on WhatsApp",
    getUrl: (caption) => `https://wa.me/?text=${encodeURIComponent(caption)}`,
    accent: "#25D366",
  },
];

function PlatformIcon({ id }: { id: PlatformId }) {
  if (id === "tiktok") {
    return (
      <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
        <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1Z" />
      </svg>
    );
  }
  if (id === "instagram") {
    return (
      <svg viewBox="0 0 24 24" className="w-4 h-4 stroke-current fill-none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
        <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
        <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
      </svg>
    );
  }
  if (id === "facebook") {
    return (
      <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
        <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
      </svg>
    );
  }
  if (id === "x") {
    return (
      <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38c1.45.79 3.08 1.21 4.79 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2Zm5.79 14.08c-.24.68-1.42 1.3-1.95 1.38-.5.07-1.13.11-1.82-.11-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.38-.14-.2-1.18-1.57-1.18-3 0-1.42.74-2.12 1-2.41.26-.29.57-.36.76-.36h.55c.17 0 .41-.07.64.49.24.58.82 2 .89 2.15.07.14.12.31.02.5-.1.2-.15.32-.29.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.29.76 1.25 1.63 2.02 1.12 1 2.06 1.31 2.35 1.46.29.14.46.12.63-.07.17-.2.73-.85.92-1.14.2-.29.39-.24.65-.15.27.1 1.69.8 1.98.94.29.15.48.22.55.34.07.13.07.72-.17 1.4Z" />
    </svg>
  );
}

interface ShareModalProps {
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
  onApplyCrop: (preset: AspectRatioPreset) => void;
  onGenerateCaption: () => Promise<string | null>;
  onPrepareMediaFile: (platformLabel: string) => Promise<File | null>;
  onShowToast: (msg: string) => void;
}

export function ShareModal({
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
  onApplyCrop,
  onGenerateCaption,
  onPrepareMediaFile,
  onShowToast,
}: ShareModalProps) {
  const initialCaption = useMemo(() => {
    const parts = [
      state.overlay.enabled ? state.overlay.text.trim() : "",
      state.overlay.enabled ? state.overlay.subtitle.trim() : "",
    ].filter(Boolean);
    return parts.join(" — ");
  }, [state.overlay.enabled, state.overlay.text, state.overlay.subtitle]);

  const [caption, setCaption] = useState(initialCaption);
  const [copied, setCopied] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiErr, setAiErr] = useState<string | null>(null);
  const [preparedPlatform, setPreparedPlatform] = useState<PlatformId | null>(null);
  const [preparingId, setPreparingId] = useState<PlatformId | "native" | null>(null);

  const dims = getOutputDimensions(asset.width, asset.height, state.transform, state.crop);
  const clipDuration = Math.max(0.5, Math.min(maxTrimSec, trimOut - trimIn));
  const isVideo = mode === "video";
  const canNativeShare =
    typeof navigator !== "undefined" && typeof navigator.share === "function";

  const copyCaption = async (silent = false) => {
    if (!caption.trim()) return;
    try {
      await navigator.clipboard.writeText(caption);
      setCopied(true);
      if (!silent) onShowToast("Caption copied to clipboard");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      if (!silent) onShowToast("Could not copy caption");
    }
  };

  const downloadBlob = (file: File) => {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handlePrepareForPlatform = async (platform: PlatformConfig) => {
    if (exporting || preparingId) return;
    setPreparingId(platform.id);
    try {
      const file = await onPrepareMediaFile(platform.id);
      if (file) {
        downloadBlob(file);
        if (caption.trim()) {
          await copyCaption(true);
        }
        setPreparedPlatform(platform.id);
        onShowToast(
          caption.trim()
            ? `Saved for ${platform.name} and copied caption`
            : `Saved ${file.name} for ${platform.name}`
        );
      }
    } finally {
      setPreparingId(null);
    }
  };

  const handleNativeShare = async () => {
    if (exporting || preparingId || !canNativeShare) return;
    setPreparingId("native");
    try {
      const file = await onPrepareMediaFile("share");
      if (!file) return;
      const canShareFile =
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] });
      if (canShareFile) {
        await navigator.share({
          title: asset.name,
          text: caption.trim() || undefined,
          files: [file],
        });
        onShowToast("Opened device share sheet");
      } else {
        downloadBlob(file);
        if (caption.trim()) await copyCaption(true);
        await navigator.share({
          title: asset.name,
          text: caption.trim() || asset.name,
        });
        onShowToast("Media downloaded — attach it in your chosen app");
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        // User canceled share sheet cleanly
        return;
      }
      onShowToast(err instanceof Error ? err.message : "Could not open share sheet");
    } finally {
      setPreparingId(null);
    }
  };

  const handleAiCaptionClick = async () => {
    setAiBusy(true);
    setAiErr(null);
    try {
      const next = await onGenerateCaption();
      if (next) {
        setCaption(next);
        onShowToast("Generated social caption");
      }
    } catch (err) {
      setAiErr(err instanceof Error ? err.message : "Could not generate caption.");
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
      onClick={exporting ? undefined : onClose}
    >
      <div
        className="w-full max-w-xl max-h-[90vh] flex flex-col bg-[#141419] border border-[#2A2A34] rounded-xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Share to social media"
      >
        <div className="px-6 py-4 flex items-center justify-between border-b border-[#24242B] shrink-0">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#F2F2F4]">
              Post to Social Media
            </h2>
            <p className="text-xs text-[#8C8C98] font-mono tabular-nums mt-0.5">
              {isVideo
                ? `Video · ${formatTimecode(clipDuration)}${isReversed ? " · Reversed" : ""}`
                : `Photo · ${dims.width} × ${dims.height} px`}
            </p>
          </div>
          <button
            type="button"
            disabled={exporting}
            onClick={onClose}
            aria-label="Close share dialog"
            className="text-[#8C8C98] hover:text-[#F2F2F4] cursor-pointer disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Caption composer */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <label htmlFor="social-caption" className="text-xs font-semibold text-[#D4D4DC]">
                Caption & Hashtags
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={aiBusy || exporting}
                  onClick={handleAiCaptionClick}
                  className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-[#1C1B17] border border-[#E5A93B]/60 text-[#E5A93B] hover:bg-[#2A261B] rounded transition-colors cursor-pointer disabled:opacity-50"
                >
                  {aiBusy ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  <span>Write with AI</span>
                </button>
                <button
                  type="button"
                  disabled={!caption.trim()}
                  onClick={() => copyCaption(false)}
                  className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-[#1A1A21] border border-[#2A2A34] text-[#D4D4DC] hover:border-[#3E3E4B] rounded transition-colors cursor-pointer disabled:opacity-40"
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>
              </div>
            </div>
            <textarea
              id="social-caption"
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Write your post caption and #hashtags..."
              className="w-full px-3 py-2 text-sm bg-[#17171D] border border-[#272730] focus:border-[#E5A93B] rounded-md outline-none text-[#F2F2F4] resize-none"
            />
            <div className="mt-1 flex items-center justify-between text-[11px] text-[#7A7A86] font-mono tabular-nums">
              <span>X limit: {caption.length}/280</span>
              {aiErr && (
                <span className="text-red-400 flex items-center gap-1 font-sans">
                  <AlertCircle className="w-3 h-3" />
                  {aiErr}
                </span>
              )}
            </div>
          </div>

          {/* Video export progress inside modal */}
          {exporting && (
            <div className="p-3.5 bg-[#191920] border border-[#2C2C36] rounded-lg space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-[#E5A93B]">
                  {isReversed ? "Rendering reversed clip..." : "Rendering video for sharing..."}
                </span>
                <span className="font-mono tabular-nums text-[#F2F2F4]">
                  {Math.round(exportProgress * 100)}%
                </span>
              </div>
              <div className="h-1.5 bg-[#262630] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#E5A93B] transition-all duration-150"
                  style={{ width: `${Math.round(exportProgress * 100)}%` }}
                />
              </div>
            </div>
          )}

          {/* Native Share Sheet (when supported by device/browser) */}
          {canNativeShare && (
            <button
              type="button"
              disabled={exporting || preparingId !== null}
              onClick={handleNativeShare}
              className="w-full py-2.5 px-4 flex items-center justify-center gap-2 text-sm font-semibold text-[#0B0B0D] bg-[#E5A93B] hover:bg-[#F0B84D] rounded-md transition-colors cursor-pointer disabled:opacity-60"
            >
              {preparingId === "native" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Share2 className="w-4 h-4" />
              )}
              <span>
                {preparingId === "native"
                  ? "Preparing media..."
                  : "Share Directly to Installed Apps"}
              </span>
            </button>
          )}

          {/* Social Media Platform Cards */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[#8C8C98]">
              Social Platforms
            </span>
            <div className="space-y-2">
              {PLATFORMS.map((p) => {
                const isPreparing = preparingId === p.id;
                const isReady = preparedPlatform === p.id;
                const activeRatioMatch = state.aspectPreset === p.aspect;
                return (
                  <div
                    key={p.id}
                    className={`p-3 rounded-lg border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isReady
                        ? "bg-[#191812] border-[#E5A93B]/60"
                        : "bg-[#17171D] border-[#26262F]"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-9 h-9 rounded-md flex items-center justify-center shrink-0 bg-[#0F0F13] border border-[#2A2A34]"
                        style={{ color: p.accent }}
                      >
                        <PlatformIcon id={p.id} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[#F2F2F4]">
                            {p.name}
                          </span>
                          {isReady && (
                            <span className="text-[10px] font-mono text-[#E5A93B]">
                              Saved & ready
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-[#8C8C98] mt-0.5">
                          <span>Best: {p.aspectNote}</span>
                          {!activeRatioMatch && (
                            <button
                              type="button"
                              onClick={() => {
                                onApplyCrop(p.aspect);
                                onShowToast(`Cropped to ${p.aspect} for ${p.name}`);
                              }}
                              className="text-[#E5A93B] hover:underline cursor-pointer"
                            >
                              Apply {p.aspect}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={exporting || preparingId !== null}
                        onClick={() => handlePrepareForPlatform(p)}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#22222B] hover:bg-[#2C2C37] border border-[#32323F] text-[#F2F2F4] rounded transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        {isPreparing ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : isReady ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>{isReady ? "Saved" : "Save File"}</span>
                      </button>
                      <a
                        href={p.getUrl(caption)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0B0B0D] bg-[#E5A93B] hover:bg-[#F0B84D] rounded transition-colors whitespace-nowrap"
                      >
                        <span>{p.actionLabel}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="text-[11px] text-[#7A7A86] leading-relaxed">
            Direct background uploading requires registered developer OAuth credentials for each platform. Clicking <strong>Save File</strong> downloads your edited {isVideo ? "video" : "photo"} and copies your caption so you can attach it immediately on the opened platform page.
          </p>
        </div>
      </div>
    </div>
  );
}
