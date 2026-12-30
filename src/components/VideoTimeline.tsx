import { useRef, useState } from "react";
import { Play, Pause, SkipBack, SkipForward, Repeat, Rewind, Upload, Trash2 } from "lucide-react";
import { VideoMarker } from "../types/studio";
import { formatTimecode } from "../utils/storage";

interface VideoTimelineProps {
  durationSec: number;
  maxTrimSec: number;
  currentTime: number;
  trimIn: number;
  trimOut: number;
  isPlaying: boolean;
  isLooping: boolean;
  isReversed: boolean;
  speed: number;
  thumbnails: string[];
  markers: VideoMarker[];
  isSyntheticClip: boolean;
  onTogglePlay: () => void;
  onSeek: (sec: number) => void;
  onTrimChange: (inSec: number, outSec: number) => void;
  onToggleLoop: () => void;
  onToggleReverse: () => void;
  onSpeedChange: (speed: number) => void;
  onUploadVideo: () => void;
  onRemoveMarker: (id: string) => void;
}

const SPEEDS = [0.5, 1, 1.5, 2];

export function VideoTimeline({
  durationSec,
  maxTrimSec,
  currentTime,
  trimIn,
  trimOut,
  isPlaying,
  isLooping,
  isReversed,
  speed,
  thumbnails,
  markers,
  isSyntheticClip,
  onTogglePlay,
  onSeek,
  onTrimChange,
  onToggleLoop,
  onToggleReverse,
  onSpeedChange,
  onUploadVideo,
  onRemoveMarker,
}: VideoTimelineProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<"playhead" | "in" | "out" | null>(null);

  const safeDur = Math.max(0.5, durationSec);
  const toPct = (sec: number) => Math.max(0, Math.min(100, (sec / safeDur) * 100));

  const timeFromClientX = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 0;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return ratio * safeDur;
  };

  const handlePointerDown = (
    e: React.PointerEvent,
    target: "playhead" | "in" | "out"
  ) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragging(target);
    const t = timeFromClientX(e.clientX);
    if (target === "playhead") {
      onSeek(Math.max(0, Math.min(safeDur, t)));
    } else if (target === "in") {
      const minIn = Math.max(0, trimOut - maxTrimSec);
      onTrimChange(Math.max(minIn, Math.min(t, trimOut - 0.5)), trimOut);
    } else {
      const maxOut = Math.min(safeDur, trimIn + maxTrimSec);
      onTrimChange(trimIn, Math.min(maxOut, Math.max(t, trimIn + 0.5)));
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    const t = timeFromClientX(e.clientX);
    if (dragging === "playhead") {
      onSeek(Math.max(0, Math.min(safeDur, t)));
    } else if (dragging === "in") {
      const minIn = Math.max(0, trimOut - maxTrimSec);
      onTrimChange(Math.max(minIn, Math.min(t, trimOut - 0.5)), trimOut);
    } else {
      const maxOut = Math.min(safeDur, trimIn + maxTrimSec);
      onTrimChange(trimIn, Math.min(maxOut, Math.max(t, trimIn + 0.5)));
    }
  };

  const handlePointerUp = () => {
    setDragging(null);
  };

  const trimLength = Math.max(0, trimOut - trimIn);

  return (
    <div className="shrink-0 bg-[#0F0F13] border-t border-[#24242B] px-6 py-3 select-none">
      {/* Transport Bar */}
      <div className="flex items-center justify-between gap-4 mb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSeek(trimIn)}
            aria-label="Jump to start"
            className="p-1.5 text-[#A4A4B0] hover:text-[#F2F2F4] cursor-pointer"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? "Pause" : "Play"}
            className="w-9 h-9 flex items-center justify-center rounded-full bg-[#E5A93B] hover:bg-[#F0B84D] text-[#0B0B0D] transition-colors cursor-pointer"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => onSeek(trimOut)}
            aria-label="Jump to end"
            className="p-1.5 text-[#A4A4B0] hover:text-[#F2F2F4] cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          <div className="ml-3 flex items-center gap-2 text-xs font-mono tabular-nums text-[#D4D4DC]">
            <span>{formatTimecode(currentTime)}</span>
            <span className="text-[#565662]">/</span>
            <span className="text-[#8C8C98]">{formatTimecode(safeDur)}</span>
          </div>
          <span
            className={`ml-2 text-xs hidden md:inline font-mono tabular-nums ${
              durationSec > maxTrimSec ? "text-[#E5A93B]" : "text-[#7A7A86]"
            }`}
            title={`Editable clip length is capped at ${formatTimecode(maxTrimSec)}`}
          >
            Trim {formatTimecode(trimLength)} / max {formatTimecode(maxTrimSec)}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleReverse}
            aria-pressed={isReversed}
            title={isReversed ? "Reverse playback on (click for forward)" : "Reverse video playback"}
            className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isReversed
                ? "bg-[#1C1B17] border-[#E5A93B] text-[#E5A93B]"
                : "bg-[#18181E] border-[#26262F] text-[#A4A4B0] hover:text-[#F2F2F4] hover:border-[#3A3A46]"
            }`}
          >
            <Rewind className="w-3.5 h-3.5" />
            <span>Reverse</span>
          </button>
          <button
            type="button"
            onClick={onToggleLoop}
            title="Loop trimmed region"
            className={`p-1.5 rounded transition-colors cursor-pointer ${
              isLooping ? "text-[#E5A93B]" : "text-[#8C8C98] hover:text-[#F2F2F4]"
            }`}
          >
            <Repeat className="w-4 h-4" />
          </button>
          <div className="flex items-center bg-[#18181E] border border-[#26262F] rounded p-0.5">
            {SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onSpeedChange(s)}
                className={`px-2 py-0.5 text-[11px] font-mono rounded cursor-pointer transition-colors ${
                  speed === s
                    ? "bg-[#2C2C36] text-[#F2F2F4]"
                    : "text-[#8C8C98] hover:text-[#D4D4DC]"
                }`}
              >
                {s}x
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onUploadVideo}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#18181E] hover:bg-[#23232B] border border-[#2A2A34] text-[#F2F2F4] rounded cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            {isSyntheticClip ? "Upload Video" : "Replace Video"}
          </button>
        </div>
      </div>

      {/* Scrubbable Thumbnail Track */}
      <div
        ref={trackRef}
        onPointerDown={(e) => handlePointerDown(e, "playhead")}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative h-14 bg-[#17171C] rounded overflow-hidden cursor-ew-resize border border-[#26262F]"
      >
        <div className="absolute inset-0 flex">
          {thumbnails.length > 0 ? (
            thumbnails.map((src, idx) => (
              <div key={idx} className="flex-1 h-full overflow-hidden border-r border-[#0B0B0D]/40 last:border-r-0">
                <img
                  src={src}
                  alt=""
                  draggable={false}
                  className="w-full h-full object-cover opacity-85 pointer-events-none"
                />
              </div>
            ))
          ) : (
            <div className="w-full h-full bg-[#191920]" />
          )}
        </div>

        {/* Dimmed outside trim regions */}
        <div
          className="absolute top-0 bottom-0 left-0 bg-black/65 pointer-events-none"
          style={{ width: `${toPct(trimIn)}%` }}
        />
        <div
          className="absolute top-0 bottom-0 right-0 bg-black/65 pointer-events-none"
          style={{ width: `${100 - toPct(trimOut)}%` }}
        />

        {/* Active Trim Selection Frame */}
        <div
          className="absolute top-0 bottom-0 border-y-2 border-[#E5A93B] pointer-events-none"
          style={{
            left: `${toPct(trimIn)}%`,
            width: `${Math.max(0.5, toPct(trimOut) - toPct(trimIn))}%`,
          }}
        />

        {/* Left Trim Handle */}
        <div
          onPointerDown={(e) => handlePointerDown(e, "in")}
          style={{ left: `${toPct(trimIn)}%` }}
          className="absolute top-0 bottom-0 w-3 -ml-1.5 bg-[#E5A93B] rounded-l cursor-col-resize z-20 flex items-center justify-center"
          title={`Trim in: ${formatTimecode(trimIn)}`}
        >
          <div className="w-[2px] h-5 bg-[#0B0B0D]/70 rounded-full" />
        </div>

        {/* Right Trim Handle */}
        <div
          onPointerDown={(e) => handlePointerDown(e, "out")}
          style={{ left: `${toPct(trimOut)}%` }}
          className="absolute top-0 bottom-0 w-3 -ml-1.5 bg-[#E5A93B] rounded-r cursor-col-resize z-20 flex items-center justify-center"
          title={`Trim out: ${formatTimecode(trimOut)}`}
        >
          <div className="w-[2px] h-5 bg-[#0B0B0D]/70 rounded-full" />
        </div>

        {/* AI Timeline Markers */}
        {markers.map((m) => (
          <button
            key={m.id}
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onSeek(m.timeSec)}
            style={{ left: `${toPct(m.timeSec)}%` }}
            title={`${m.label} (${formatTimecode(m.timeSec)}): ${m.note}`}
            className="absolute top-0 bottom-0 w-[2px] bg-[#60A5FA] z-10 cursor-pointer group"
          >
            <span className="absolute top-1 left-1/2 -translate-x-1/2 w-2 h-2 rotate-45 bg-[#60A5FA]" />
          </button>
        ))}

        {/* Playhead */}
        <div
          style={{ left: `${toPct(currentTime)}%` }}
          className="absolute top-0 bottom-0 w-[2px] -ml-[1px] bg-[#F2F2F4] shadow-[0_0_8px_rgba(0,0,0,0.8)] z-30 pointer-events-none"
        >
          <div className="absolute -top-0.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#F2F2F4]" />
        </div>
      </div>

      {/* Optional AI Markers list */}
      {markers.length > 0 && (
        <div className="mt-2.5 flex items-center gap-3 overflow-x-auto pb-0.5">
          <span className="text-[11px] font-medium text-[#7A7A86] shrink-0">Markers:</span>
          {markers.map((m) => (
            <div
              key={m.id}
              className="flex items-center gap-1.5 text-xs text-[#C8C8D2] shrink-0"
            >
              <button
                type="button"
                onClick={() => onSeek(m.timeSec)}
                className="hover:text-[#E5A93B] cursor-pointer flex items-center gap-1"
                title={m.note}
              >
                <span className="font-mono text-[#60A5FA] tabular-nums">
                  {formatTimecode(m.timeSec)}
                </span>
                <span>{m.label}</span>
              </button>
              <button
                type="button"
                onClick={() => onRemoveMarker(m.id)}
                aria-label={`Remove ${m.label}`}
                className="text-[#565662] hover:text-red-400 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
