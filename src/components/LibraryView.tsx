import { Trash2, Upload, Film, Image as ImageIcon } from "lucide-react";
import { MediaAsset, SavedSnapshot } from "../types/studio";

interface LibraryViewProps {
  mediaAssets: MediaAsset[];
  snapshots: SavedSnapshot[];
  onOpenAsset: (asset: MediaAsset) => void;
  onRestoreSnapshot: (snapshot: SavedSnapshot) => void;
  onDeleteSnapshot: (id: string) => void;
  onUploadClick: () => void;
}

export function LibraryView({
  mediaAssets,
  snapshots,
  onOpenAsset,
  onRestoreSnapshot,
  onDeleteSnapshot,
  onUploadClick,
}: LibraryViewProps) {
  return (
    <div className="flex-1 overflow-y-auto px-8 py-8 bg-[#0B0B0D]">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-end justify-between gap-6 pb-6 border-b border-[#24242B]">
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[#F2F2F4]">
              Media Library
            </h1>
            <p className="mt-1.5 text-sm text-[#9898A3]">
              Open studio references, manage uploaded photos or clips, and restore saved color grades.
            </p>
          </div>
          <button
            type="button"
            onClick={onUploadClick}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#0B0B0D] bg-[#E5A93B] hover:bg-[#F0B84D] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Import Media
          </button>
        </div>

        {/* Media Assets Grid */}
        <section className="mt-8">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="text-sm font-semibold text-[#F2F2F4]">Source Assets</h2>
            <span className="text-xs font-mono tabular-nums text-[#7A7A86]">
              {mediaAssets.length} items
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {mediaAssets.map((asset) => (
              <button
                key={asset.id}
                type="button"
                onClick={() => onOpenAsset(asset)}
                className="group text-left bg-[#131317] border border-[#24242B] hover:border-[#E5A93B]/60 rounded-lg overflow-hidden transition-colors cursor-pointer"
              >
                <div className="relative aspect-[16/10] bg-[#18181D] overflow-hidden">
                  {asset.kind === "image" ? (
                    <img
                      src={asset.src}
                      alt={asset.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  ) : (
                    <video
                      src={asset.src}
                      muted
                      playsInline
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  )}
                </div>
                <div className="p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-[#F2F2F4] truncate">
                      {asset.name}
                    </span>
                    {asset.kind === "video" ? (
                      <Film className="w-3.5 h-3.5 text-[#9898A3] shrink-0" />
                    ) : (
                      <ImageIcon className="w-3.5 h-3.5 text-[#9898A3] shrink-0" />
                    )}
                  </div>
                  <div className="mt-1 text-xs text-[#8C8C98] flex items-center gap-1.5 font-mono tabular-nums">
                    <span>{asset.kind === "video" ? "Video" : "Photo"}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {asset.width}×{asset.height}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Saved Snapshots */}
        <section className="mt-12 pb-8">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="text-sm font-semibold text-[#F2F2F4]">Saved Grades & Edits</h2>
            <span className="text-xs font-mono tabular-nums text-[#7A7A86]">
              {snapshots.length} saved
            </span>
          </div>
          {snapshots.length === 0 ? (
            <div className="py-12 px-6 text-center bg-[#121216] border border-dashed border-[#2A2A33] rounded-lg">
              <p className="text-sm text-[#B4B4BE]">No saved snapshots yet.</p>
              <p className="mt-1 text-xs text-[#7A7A86]">
                Use Save Snapshot in the Image or Video editor toolbar to keep a version here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {snapshots.map((snap) => (
                <div
                  key={snap.id}
                  className="group bg-[#131317] border border-[#24242B] rounded-lg overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => onRestoreSnapshot(snap)}
                    className="block w-full text-left cursor-pointer"
                  >
                    <div className="aspect-[16/10] bg-[#18181D] overflow-hidden">
                      <img
                        src={snap.thumbnail}
                        alt={snap.name}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    </div>
                  </button>
                  <div className="p-3.5 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onRestoreSnapshot(snap)}
                      className="text-left min-w-0 cursor-pointer"
                    >
                      <div className="text-sm font-medium text-[#F2F2F4] truncate">
                        {snap.name}
                      </div>
                      <div className="mt-0.5 text-xs text-[#8C8C98]">
                        {snap.kind === "video" ? "Video grade" : "Image edit"} ·{" "}
                        {new Date(snap.createdAt).toLocaleDateString()}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSnapshot(snap.id)}
                      aria-label={`Delete ${snap.name}`}
                      className="p-1.5 text-[#7A7A86] hover:text-red-400 transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
