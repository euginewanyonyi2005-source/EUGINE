import { Upload, Share2 } from "lucide-react";
import { StudioMode } from "../types/studio";

interface TopBarProps {
  mode: StudioMode;
  onModeChange: (mode: StudioMode) => void;
  onUpload: () => void;
  onShare: () => void;
  onExport: () => void;
}

const NAV_ITEMS: Array<{ id: StudioMode; label: string }> = [
  { id: "image", label: "Image" },
  { id: "video", label: "Video" },
  { id: "library", label: "Library" },
];

export function TopBar({ mode, onModeChange, onUpload, onShare, onExport }: TopBarProps) {
  return (
    <header className="h-14 shrink-0 flex items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6 bg-[#0F0F12] border-b border-[#24242B]">
      {/* Zone 1: Single-element brand wordmark */}
      <button
        type="button"
        onClick={() => onModeChange("image")}
        className="font-display text-sm sm:text-base font-semibold tracking-tight text-[#F2F2F4] hover:text-[#E5A93B] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93B] rounded"
      >
        EUGINE PHOTO AND VIDEO EDITOR
      </button>

      {/* Zone 2: Clean text navigation links with active underline */}
      <nav className="flex items-center gap-5 sm:gap-7" aria-label="Studio workspace">
        {NAV_ITEMS.map((item) => {
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onModeChange(item.id)}
              className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93B] rounded ${
                active ? "text-[#F2F2F4]" : "text-[#9898A3] hover:text-[#E2E2E8]"
              }`}
            >
              {item.label}
              {active && (
                <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#E5A93B]" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Upload, Share, and Export actions */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onUpload}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-[#F2F2F4] bg-[#18181E] hover:bg-[#23232C] border border-[#2C2C36] hover:border-[#E5A93B]/60 active:scale-[0.98] rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F0F12] focus-visible:ring-[#E5A93B]"
        >
          <Upload className="w-4 h-4" />
          <span className="hidden sm:inline">Upload</span>
        </button>
        <button
          type="button"
          onClick={onShare}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-[#F2F2F4] bg-[#18181E] hover:bg-[#23232C] border border-[#2C2C36] hover:border-[#E5A93B]/60 active:scale-[0.98] rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F0F12] focus-visible:ring-[#E5A93B]"
        >
          <Share2 className="w-4 h-4" />
          <span className="hidden sm:inline">Share</span>
        </button>
        <button
          type="button"
          onClick={onExport}
          className="px-4 py-1.5 text-sm font-semibold text-[#0B0B0D] bg-[#E5A93B] hover:bg-[#F0B84D] active:scale-[0.98] rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F0F12] focus-visible:ring-[#E5A93B]"
        >
          Export
        </button>
      </div>
    </header>
  );
}
