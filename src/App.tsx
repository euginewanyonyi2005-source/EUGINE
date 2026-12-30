import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  SlidersHorizontal,
  Palette,
  Crop,
  Type,
  Paintbrush,
  Wand2,
  Upload,
  Undo2,
  Redo2,
  Columns2,
  BookmarkPlus,
  RotateCcw,
  Plus,
  Scan,
} from "lucide-react";
import {
  Adjustments,
  AiGradeResult,
  AiVideoPlan,
  AspectRatioPreset,
  BrushMode,
  DrawStroke,
  EditState,
  InspectorTab,
  MediaAsset,
  SavedSnapshot,
  StudioMode,
  VideoMarker,
  WatermarkRegion,
} from "./types/studio";
import {
  ASPECT_RATIO_VALUES,
  COLOR_PRESETS,
  DEFAULT_ADJUSTMENTS,
  MAX_VIDEO_DURATION_SEC,
  SAMPLE_MEDIA,
  createDefaultEditState,
} from "./data/samples";
import {
  HistogramData,
  canvasToResizedJpeg,
  computeHistogram,
  extractVideoThumbnails,
  getOutputDimensions,
  renderFrameToCanvas,
} from "./utils/canvasEngine";
import { requestAiCaption, requestAiGrade, requestAiVideoPlan } from "./utils/aiApi";
import { loadSnapshots, saveSnapshots } from "./utils/storage";
import { TopBar } from "./components/TopBar";
import { InspectorPanel } from "./components/InspectorPanel";
import { VideoTimeline } from "./components/VideoTimeline";
import { ExportModal } from "./components/ExportModal";
import { ShareModal } from "./components/ShareModal";
import { LibraryView } from "./components/LibraryView";

const TOOL_RAIL: Array<{ id: InspectorTab; label: string; icon: typeof SlidersHorizontal }> = [
  { id: "adjust", label: "Adjust", icon: SlidersHorizontal },
  { id: "presets", label: "Presets", icon: Palette },
  { id: "crop", label: "Crop", icon: Crop },
  { id: "watermark", label: "Clean", icon: Scan },
  { id: "overlay", label: "Text", icon: Type },
  { id: "draw", label: "Brush", icon: Paintbrush },
  { id: "ai", label: "AI", icon: Wand2 },
];

const EMPTY_HIST: HistogramData = {
  lum: new Array(48).fill(0),
  r: new Array(48).fill(0),
  g: new Array(48).fill(0),
  b: new Array(48).fill(0),
};

function computeAspectCrop(ratio: number | null, imgW: number, imgH: number) {
  if (!ratio || imgW <= 0 || imgH <= 0) {
    return { x: 0, y: 0, w: 1, h: 1 };
  }
  const imgRatio = imgW / imgH;
  if (imgRatio > ratio) {
    const newW = ratio / imgRatio;
    return { x: (1 - newW) / 2, y: 0, w: newW, h: 1 };
  }
  const newH = imgRatio / ratio;
  return { x: 0, y: (1 - newH) / 2, w: 1, h: newH };
}

export default function App() {
  const [mode, setMode] = useState<StudioMode>("image");
  const [activeTab, setActiveTab] = useState<InspectorTab>("adjust");
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>(SAMPLE_MEDIA);
  const [activeImageId, setActiveImageId] = useState<string>(SAMPLE_MEDIA[0].id);
  const [activeVideoId, setActiveVideoId] = useState<string>(SAMPLE_MEDIA[0].id);

  // Per-asset edit states so switching photos preserves your grades
  const [editStates, setEditStates] = useState<Record<string, EditState>>({});
  const [historyPast, setHistoryPast] = useState<Record<string, EditState[]>>({});
  const [historyFuture, setHistoryFuture] = useState<Record<string, EditState[]>>({});
  const [snapshots, setSnapshots] = useState<SavedSnapshot[]>(() => loadSnapshots());

  // Canvas & media element refs
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);

  const [imageReadyTick, setImageReadyTick] = useState(0);
  const [histogram, setHistogram] = useState<HistogramData>(EMPTY_HIST);
  const [canvasBox, setCanvasBox] = useState<{ w: number; h: number }>({ w: 800, h: 450 });

  // Comparison split wipe
  const [splitCompare, setSplitCompare] = useState(false);
  const [splitRatio, setSplitRatio] = useState(0.5);
  const [draggingSplit, setDraggingSplit] = useState(false);

  // Brush tools
  const [brushMode, setBrushMode] = useState<BrushMode>("paint");
  const [brushColor, setBrushColor] = useState("#E5A93B");
  const [brushSize, setBrushSize] = useState(0.022);
  const [brushOpacity, setBrushOpacity] = useState(0.85);
  const drawingStrokeRef = useRef<DrawStroke | null>(null);

  // Crop dragging
  const cropDragRef = useRef<{
    corner: "nw" | "ne" | "sw" | "se" | "move";
    startX: number;
    startY: number;
    initial: EditState["crop"];
  } | null>(null);

  // Text overlay dragging
  const textDragRef = useRef<{
    startX: number;
    startY: number;
    initX: number;
    initY: number;
  } | null>(null);

  // Watermark removal state & dragging
  const [selectedWatermarkId, setSelectedWatermarkId] = useState<string | null>(null);
  const [showWatermarkBoxes, setShowWatermarkBoxes] = useState(true);
  const wmDragRef = useRef<{
    mode: "move" | "nw" | "ne" | "sw" | "se" | "create";
    id: string;
    startX: number;
    startY: number;
    initial: { x: number; y: number; w: number; h: number };
  } | null>(null);

  // Video state
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLooping, setIsLooping] = useState(true);
  const [isReversed, setIsReversed] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [videoDuration, setVideoDuration] = useState(8);
  const [videoTime, setVideoTime] = useState(0);
  const [trimIn, setTrimIn] = useState(0);
  const [trimOut, setTrimOut] = useState(8);
  const [videoThumbs, setVideoThumbs] = useState<string[]>([]);
  const [markers, setMarkers] = useState<VideoMarker[]>([]);

  // AI state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [lastAiGrade, setLastAiGrade] = useState<AiGradeResult | null>(null);
  const [lastAiVideoPlan, setLastAiVideoPlan] = useState<AiVideoPlan | null>(null);

  // Export & feedback state
  const [showExport, setShowExport] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  const currentAssetId = mode === "video" ? activeVideoId : activeImageId;
  const currentAsset = useMemo(
    () => mediaAssets.find((a) => a.id === currentAssetId) ?? mediaAssets[0],
    [mediaAssets, currentAssetId]
  );

  const isSyntheticVideo = mode === "video" && currentAsset.kind === "image";

  const state: EditState = useMemo(
    () => editStates[currentAsset.id] ?? createDefaultEditState(),
    [editStates, currentAsset.id]
  );

  const pushEditState = useCallback(
    (updater: (prev: EditState) => EditState, recordHistory = true) => {
      const id = currentAsset.id;
      setEditStates((prevMap) => {
        const prev = prevMap[id] ?? createDefaultEditState();
        const next = updater(prev);
        if (recordHistory) {
          setHistoryPast((pastMap) => ({
            ...pastMap,
            [id]: [...(pastMap[id] ?? []).slice(-29), prev],
          }));
          setHistoryFuture((fMap) => ({ ...fMap, [id]: [] }));
        }
        return { ...prevMap, [id]: next };
      });
    },
    [currentAsset.id]
  );

  const undo = useCallback(() => {
    const id = currentAsset.id;
    const past = historyPast[id] ?? [];
    if (!past.length) return;
    const previous = past[past.length - 1];
    const current = editStates[id] ?? createDefaultEditState();
    setHistoryPast((m) => ({ ...m, [id]: past.slice(0, -1) }));
    setHistoryFuture((m) => ({ ...m, [id]: [current, ...(m[id] ?? [])] }));
    setEditStates((m) => ({ ...m, [id]: previous }));
  }, [currentAsset.id, historyPast, editStates]);

  const redo = useCallback(() => {
    const id = currentAsset.id;
    const future = historyFuture[id] ?? [];
    if (!future.length) return;
    const next = future[0];
    const current = editStates[id] ?? createDefaultEditState();
    setHistoryFuture((m) => ({ ...m, [id]: future.slice(1) }));
    setHistoryPast((m) => ({ ...m, [id]: [...(m[id] ?? []), current] }));
    setEditStates((m) => ({ ...m, [id]: next }));
  }, [currentAsset.id, historyFuture, editStates]);

  // Load image whenever active asset is an image
  useEffect(() => {
    if (currentAsset.kind !== "image") return;
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;
      loadedImageRef.current = img;
      setImageReadyTick((t) => t + 1);
      if (mode === "video") {
        setVideoDuration(8);
        setTrimIn(0);
        setTrimOut(8);
        setVideoTime(0);
        setVideoThumbs(new Array(8).fill(currentAsset.src));
      }
    };
    img.src = currentAsset.src;
    return () => {
      cancelled = true;
    };
  }, [currentAsset.id, currentAsset.kind, currentAsset.src, mode]);

  // Load video thumbnails when switching to an actual video file
  useEffect(() => {
    if (mode !== "video" || currentAsset.kind !== "video") return;
    let cancelled = false;
    setIsPlaying(false);
    setVideoTime(0);
    extractVideoThumbnails(currentAsset.src, 8)
      .then(({ thumbnails, durationSec }) => {
        if (cancelled) return;
        setVideoThumbs(thumbnails);
        setVideoDuration(durationSec);
        setTrimIn(0);
        setTrimOut(Math.min(durationSec, MAX_VIDEO_DURATION_SEC));
        if (durationSec > MAX_VIDEO_DURATION_SEC) {
          showToast("Video exceeds 3:00 — editable range capped to the first 3 minutes.");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setVideoThumbs([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [mode, currentAsset.id, currentAsset.kind, currentAsset.src, showToast]);

  // Render preview canvas whenever state, image, or videoTime changes
  const renderPreview = useCallback(
    (timeOverride?: number, skipPixels = false) => {
      const canvas = previewCanvasRef.current;
      const stage = stageRef.current;
      if (!canvas || !stage) return;

      const source =
        mode === "video" && currentAsset.kind === "video"
          ? videoElRef.current
          : loadedImageRef.current;
      if (!source) return;

      if (source instanceof HTMLVideoElement && source.readyState < 2) return;

      const ignoreCrop = activeTab === "crop";
      const srcW =
        source instanceof HTMLVideoElement
          ? source.videoWidth || currentAsset.width
          : source.naturalWidth || currentAsset.width;
      const srcH =
        source instanceof HTMLVideoElement
          ? source.videoHeight || currentAsset.height
          : source.naturalHeight || currentAsset.height;

      const outDims = getOutputDimensions(srcW, srcH, state.transform, state.crop, ignoreCrop);
      const maxW = Math.max(240, stage.clientWidth - 48);
      const maxH = Math.max(200, stage.clientHeight - 40);
      const fitScale = Math.min(maxW / outDims.width, maxH / outDims.height, 1.4);
      const renderScale = Math.min(fitScale, 1180 / Math.max(outDims.width, outDims.height));

      const targetW = Math.max(1, Math.round(outDims.width * renderScale));
      const targetH = Math.max(1, Math.round(outDims.height * renderScale));
      setCanvasBox((prev) =>
        Math.abs(prev.w - Math.round(outDims.width * fitScale)) > 1 ||
        Math.abs(prev.h - Math.round(outDims.height * fitScale)) > 1
          ? { w: Math.round(outDims.width * fitScale), h: Math.round(outDims.height * fitScale) }
          : prev
      );

      const t = timeOverride ?? videoTime;
      renderFrameToCanvas(canvas, source, state, {
        targetWidth: targetW,
        targetHeight: targetH,
        ignoreCrop,
        skipPixelPass: skipPixels,
        videoTimeSec: mode === "video" ? t : undefined,
        kenBurns: isSyntheticVideo ? { progress: Math.max(0, Math.min(1, t / Math.max(0.5, videoDuration))) } : undefined,
        splitRatio: splitCompare && activeTab !== "crop" && activeTab !== "draw" ? splitRatio : null,
      });

      if (!skipPixels && !isPlaying) {
        setHistogram(computeHistogram(canvas));
      }
    },
    [
      mode,
      currentAsset.kind,
      currentAsset.width,
      currentAsset.height,
      state,
      activeTab,
      videoTime,
      isSyntheticVideo,
      videoDuration,
      splitCompare,
      splitRatio,
      isPlaying,
    ]
  );

  // Re-render on state/image changes
  useEffect(() => {
    if (mode === "library") return;
    const raf = requestAnimationFrame(() => renderPreview());
    return () => cancelAnimationFrame(raf);
  }, [renderPreview, imageReadyTick, mode]);

  // Re-render on resize
  useEffect(() => {
    const onResize = () => renderPreview();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [renderPreview]);

  // Video playback loop (supports both real <video> and synthetic Ken Burns clip, forward or reverse!)
  useEffect(() => {
    if (mode !== "video" || !isPlaying) return;

    const vid = videoElRef.current;
    if (!isSyntheticVideo && vid) {
      if (isReversed) {
        vid.pause();
        if (vid.currentTime > trimOut || vid.currentTime <= trimIn + 0.05) {
          vid.currentTime = trimOut;
        }
      } else {
        vid.playbackRate = playbackSpeed;
        if (vid.currentTime < trimIn || vid.currentTime >= trimOut - 0.05) {
          vid.currentTime = trimIn;
        }
        vid.play().catch(() => setIsPlaying(false));
      }
    }

    let lastTs = performance.now();
    let playheadT = videoTime;
    if (isReversed) {
      if (playheadT > trimOut || playheadT <= trimIn + 0.05) {
        playheadT = trimOut;
      }
    } else if (playheadT < trimIn || playheadT >= trimOut - 0.05) {
      playheadT = trimIn;
    }

    let rafId = 0;
    const tick = (now: number) => {
      const dt = ((now - lastTs) / 1000) * playbackSpeed;
      lastTs = now;

      if (isSyntheticVideo) {
        playheadT = isReversed ? playheadT - dt : playheadT + dt;
        if (isReversed ? playheadT <= trimIn : playheadT >= trimOut) {
          if (isLooping) {
            playheadT = isReversed ? trimOut : trimIn;
          } else {
            playheadT = isReversed ? trimIn : trimOut;
            setVideoTime(playheadT);
            setIsPlaying(false);
            renderPreview(playheadT, false);
            return;
          }
        }
        setVideoTime(playheadT);
        renderPreview(playheadT, true);
      } else if (vid) {
        if (isReversed) {
          playheadT -= dt;
          if (playheadT <= trimIn) {
            if (isLooping) {
              playheadT = trimOut;
            } else {
              playheadT = trimIn;
              vid.currentTime = playheadT;
              setVideoTime(playheadT);
              setIsPlaying(false);
              renderPreview(playheadT, false);
              return;
            }
          }
          if (!vid.seeking) {
            vid.currentTime = playheadT;
          }
          setVideoTime(playheadT);
          renderPreview(playheadT, true);
        } else {
          const cur = vid.currentTime;
          if (cur >= trimOut) {
            if (isLooping) {
              vid.currentTime = trimIn;
            } else {
              vid.pause();
              setIsPlaying(false);
              setVideoTime(trimOut);
              renderPreview(trimOut, false);
              return;
            }
          }
          setVideoTime(vid.currentTime);
          renderPreview(vid.currentTime, true);
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      if (!isSyntheticVideo && vid) {
        vid.pause();
      }
    };
  }, [mode, isPlaying, isSyntheticVideo, trimIn, trimOut, isLooping, isReversed, playbackSpeed]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (e.key === " " && mode === "video") {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo, mode]);

  const handleSeekVideo = useCallback(
    (sec: number) => {
      const clamped = Math.max(0, Math.min(videoDuration, sec));
      setVideoTime(clamped);
      if (!isSyntheticVideo && videoElRef.current) {
        videoElRef.current.currentTime = clamped;
      }
      requestAnimationFrame(() => renderPreview(clamped, false));
    },
    [videoDuration, isSyntheticVideo, renderPreview]
  );

  const ingestFile = useCallback(
    (file: File) => {
      const isVideo = file.type.startsWith("video/");
      const isImage = file.type.startsWith("image/");
      if (!isVideo && !isImage) {
        showToast("Please select an image or video file.");
        return;
      }

      const url = URL.createObjectURL(file);
      const id = `upload-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const cleanName = file.name.replace(/\.[^.]+$/, "");

      if (isVideo) {
        const probe = document.createElement("video");
        probe.src = url;
        probe.onloadedmetadata = () => {
          const asset: MediaAsset = {
            id,
            name: cleanName,
            kind: "video",
            src: url,
            width: probe.videoWidth || 1280,
            height: probe.videoHeight || 720,
            durationSec: probe.duration || 10,
          };
          setMediaAssets((prev) => [asset, ...prev]);
          setActiveVideoId(id);
          setMode("video");
          setMarkers([]);
          setLastAiVideoPlan(null);
          if (probe.duration > MAX_VIDEO_DURATION_SEC) {
            showToast(`Uploaded "${cleanName}" — capped to 3:00 max edit range`);
          } else {
            showToast(`Uploaded video "${cleanName}"`);
          }
        };
        probe.onerror = () => {
          URL.revokeObjectURL(url);
          showToast(`Could not load video "${cleanName}"`);
        };
      } else {
        const img = new Image();
        img.onload = () => {
          const asset: MediaAsset = {
            id,
            name: cleanName,
            kind: "image",
            src: url,
            width: img.naturalWidth || 1600,
            height: img.naturalHeight || 1000,
          };
          setMediaAssets((prev) => [asset, ...prev]);
          setActiveImageId(id);
          setMode("image");
          showToast(`Uploaded image "${cleanName}"`);
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          showToast(`Could not load image "${cleanName}"`);
        };
        img.src = url;
      }
    },
    [showToast]
  );

  // Canvas pointer interactions (Draw, Overlay drag, Split compare)
  const getNormalizedCanvasPos = (e: React.PointerEvent) => {
    const rect = previewCanvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return { x: 0.5, y: 0.5 };
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    const pos = getNormalizedCanvasPos(e);
    if (activeTab === "draw") {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      const stroke: DrawStroke = {
        id: `s-${Date.now()}`,
        mode: brushMode,
        color: brushColor,
        size: brushSize,
        opacity: brushOpacity,
        points: [pos],
      };
      drawingStrokeRef.current = stroke;
      pushEditState((prev) => ({ ...prev, strokes: [...prev.strokes, stroke] }), true);
    } else if (activeTab === "watermark") {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      const id = `wm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const newRegion: WatermarkRegion = {
        id,
        x: pos.x,
        y: pos.y,
        w: 0.01,
        h: 0.01,
        method: "inpaint",
        strength: 90,
        startSec: 0,
        endSec: 0,
      };
      setShowWatermarkBoxes(true);
      setSelectedWatermarkId(id);
      wmDragRef.current = {
        mode: "create",
        id,
        startX: pos.x,
        startY: pos.y,
        initial: { x: pos.x, y: pos.y, w: 0.01, h: 0.01 },
      };
      pushEditState((prev) => ({ ...prev, watermarks: [...(prev.watermarks ?? []), newRegion] }), true);
    } else if (activeTab === "overlay" && state.overlay.enabled) {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      textDragRef.current = {
        startX: pos.x,
        startY: pos.y,
        initX: state.overlay.x,
        initY: state.overlay.y,
      };
    } else if (splitCompare && activeTab !== "crop") {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      setDraggingSplit(true);
      setSplitRatio(Math.max(0.05, Math.min(0.95, pos.x)));
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent) => {
    const pos = getNormalizedCanvasPos(e);
    if (drawingStrokeRef.current) {
      const s = drawingStrokeRef.current;
      s.points = [...s.points, pos];
      pushEditState(
        (prev) => ({
          ...prev,
          strokes: prev.strokes.map((item) => (item.id === s.id ? { ...s } : item)),
        }),
        false
      );
    } else if (wmDragRef.current && wmDragRef.current.mode === "create") {
      const d = wmDragRef.current;
      const x = Math.min(d.startX, pos.x);
      const y = Math.min(d.startY, pos.y);
      const w = Math.max(0.02, Math.abs(pos.x - d.startX));
      const h = Math.max(0.02, Math.abs(pos.y - d.startY));
      pushEditState(
        (prev) => ({
          ...prev,
          watermarks: (prev.watermarks ?? []).map((r) =>
            r.id === d.id ? { ...r, x, y, w: Math.min(1 - x, w), h: Math.min(1 - y, h) } : r
          ),
        }),
        false
      );
    } else if (textDragRef.current) {
      const d = textDragRef.current;
      const nx = Math.max(0.08, Math.min(0.92, d.initX + (pos.x - d.startX)));
      const ny = Math.max(0.08, Math.min(0.92, d.initY + (pos.y - d.startY)));
      pushEditState((prev) => ({ ...prev, overlay: { ...prev.overlay, x: nx, y: ny } }), false);
    } else if (draggingSplit) {
      setSplitRatio(Math.max(0.05, Math.min(0.95, pos.x)));
    }
  };

  const handleCanvasPointerUp = () => {
    if (wmDragRef.current && wmDragRef.current.mode === "create") {
      const createdId = wmDragRef.current.id;
      const created = (state.watermarks ?? []).find((r) => r.id === createdId);
      if (created && created.w < 0.025 && created.h < 0.025) {
        // Accidental tiny click — remove it cleanly
        pushEditState(
          (prev) => ({
            ...prev,
            watermarks: (prev.watermarks ?? []).filter((r) => r.id !== createdId),
          }),
          false
        );
        setSelectedWatermarkId(null);
      }
    }
    wmDragRef.current = null;
    drawingStrokeRef.current = null;
    textDragRef.current = null;
    setDraggingSplit(false);
  };

  const handleAddWatermarkPreset = (preset?: "tl" | "tr" | "bl" | "br" | "center") => {
    const id = `wm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const sizeW = 0.2;
    const sizeH = 0.1;
    const coords =
      preset === "tl"
        ? { x: 0.02, y: 0.03 }
        : preset === "tr"
          ? { x: 1 - sizeW - 0.02, y: 0.03 }
          : preset === "bl"
            ? { x: 0.02, y: 1 - sizeH - 0.03 }
            : preset === "br"
              ? { x: 1 - sizeW - 0.02, y: 1 - sizeH - 0.03 }
              : { x: 0.5 - sizeW / 2, y: 0.5 - sizeH / 2 };

    const region: WatermarkRegion = {
      id,
      x: coords.x,
      y: coords.y,
      w: sizeW,
      h: sizeH,
      method: "inpaint",
      strength: 90,
      startSec: 0,
      endSec: 0,
    };
    setShowWatermarkBoxes(true);
    setSelectedWatermarkId(id);
    pushEditState((prev) => ({ ...prev, watermarks: [...(prev.watermarks ?? []), region] }), true);
    showToast("Watermark area added — drag to align");
  };

  const handleWmPointerDown = (
    e: React.PointerEvent,
    id: string,
    modeType: "move" | "nw" | "ne" | "sw" | "se"
  ) => {
    e.stopPropagation();
    const target = (state.watermarks ?? []).find((r) => r.id === id);
    if (!target) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setSelectedWatermarkId(id);
    wmDragRef.current = {
      mode: modeType,
      id,
      startX: e.clientX,
      startY: e.clientY,
      initial: { x: target.x, y: target.y, w: target.w, h: target.h },
    };
  };

  const handleWmPointerMove = (e: React.PointerEvent) => {
    const drag = wmDragRef.current;
    if (!drag || drag.mode === "create" || !previewCanvasRef.current) return;
    e.stopPropagation();
    const rect = previewCanvasRef.current.getBoundingClientRect();
    const dx = (e.clientX - drag.startX) / rect.width;
    const dy = (e.clientY - drag.startY) / rect.height;
    const init = drag.initial;
    const minSize = 0.03;

    let { x, y, w, h } = init;
    if (drag.mode === "move") {
      x = Math.max(0, Math.min(1 - w, init.x + dx));
      y = Math.max(0, Math.min(1 - h, init.y + dy));
    } else {
      if (drag.mode === "nw" || drag.mode === "sw") {
        const nx = Math.max(0, Math.min(init.x + init.w - minSize, init.x + dx));
        w = init.w - (nx - init.x);
        x = nx;
      } else {
        w = Math.max(minSize, Math.min(1 - init.x, init.w + dx));
      }
      if (drag.mode === "nw" || drag.mode === "ne") {
        const ny = Math.max(0, Math.min(init.y + init.h - minSize, init.y + dy));
        h = init.h - (ny - init.y);
        y = ny;
      } else {
        h = Math.max(minSize, Math.min(1 - init.y, init.h + dy));
      }
    }

    pushEditState(
      (prev) => ({
        ...prev,
        watermarks: (prev.watermarks ?? []).map((r) =>
          r.id === drag.id ? { ...r, x, y, w, h } : r
        ),
      }),
      false
    );
  };

  const handleWmPointerUp = (e: React.PointerEvent) => {
    e.stopPropagation();
    wmDragRef.current = null;
  };

  // Crop overlay dragging
  const handleCropPointerDown = (
    e: React.PointerEvent,
    corner: "nw" | "ne" | "sw" | "se" | "move"
  ) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    cropDragRef.current = {
      corner,
      startX: e.clientX,
      startY: e.clientY,
      initial: { ...state.crop },
    };
  };

  const handleCropPointerMove = (e: React.PointerEvent) => {
    if (!cropDragRef.current || !previewCanvasRef.current) return;
    const rect = previewCanvasRef.current.getBoundingClientRect();
    const dx = (e.clientX - cropDragRef.current.startX) / rect.width;
    const dy = (e.clientY - cropDragRef.current.startY) / rect.height;
    const init = cropDragRef.current.initial;
    const corner = cropDragRef.current.corner;
    const minSize = 0.12;

    let { x, y, w, h } = init;
    if (corner === "move") {
      x = Math.max(0, Math.min(1 - w, init.x + dx));
      y = Math.max(0, Math.min(1 - h, init.y + dy));
    } else {
      if (corner === "nw" || corner === "sw") {
        const nx = Math.max(0, Math.min(init.x + init.w - minSize, init.x + dx));
        w = init.w - (nx - init.x);
        x = nx;
      } else {
        w = Math.max(minSize, Math.min(1 - init.x, init.w + dx));
      }
      if (corner === "nw" || corner === "ne") {
        const ny = Math.max(0, Math.min(init.y + init.h - minSize, init.y + dy));
        h = init.h - (ny - init.y);
        y = ny;
      } else {
        h = Math.max(minSize, Math.min(1 - init.y, init.h + dy));
      }
    }

    pushEditState((prev) => ({ ...prev, crop: { x, y, w, h }, aspectPreset: corner === "move" ? prev.aspectPreset : "free" }), false);
  };

  const handleCropPointerUp = () => {
    cropDragRef.current = null;
  };

  // Inspector handlers
  const handleUpdateAdjustments = (partial: Partial<Adjustments>) => {
    pushEditState(
      (prev) => ({
        ...prev,
        presetId: "custom",
        adjustments: { ...prev.adjustments, ...partial },
      }),
      false
    );
  };

  const handleApplyPreset = (presetId: string) => {
    const preset = COLOR_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    pushEditState((prev) => ({
      ...prev,
      presetId: preset.id,
      adjustments: { ...DEFAULT_ADJUSTMENTS, ...preset.adjustments },
    }));
  };

  const handleAspectPreset = (preset: AspectRatioPreset) => {
    const rotated90 = state.transform.rotate % 180 !== 0;
    const baseW = rotated90 ? currentAsset.height : currentAsset.width;
    const baseH = rotated90 ? currentAsset.width : currentAsset.height;
    const nextCrop = computeAspectCrop(ASPECT_RATIO_VALUES[preset] ?? null, baseW, baseH);
    pushEditState((prev) => ({ ...prev, aspectPreset: preset, crop: nextCrop }));
  };

  // AI handlers
  const getActiveFrameBase64 = () => {
    const source =
      mode === "video" && currentAsset.kind === "video"
        ? videoElRef.current
        : loadedImageRef.current;
    if (!source) throw new Error("Media is still loading.");
    return canvasToResizedJpeg(source, 768, 0.82);
  };

  const handleAiGrade = async (modeType: "enhance" | "prompt", instruction?: string) => {
    setAiLoading(true);
    setAiError(null);
    try {
      const imageBase64 = getActiveFrameBase64();
      const result = await requestAiGrade({ imageBase64, instruction, mode: modeType });
      setLastAiGrade(result);
      pushEditState((prev) => ({
        ...prev,
        presetId: "ai",
        adjustments: result.adjustments,
      }));
      showToast(`Applied AI grade: ${result.lookName}`);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Could not analyze frame.");
    } finally {
      setAiLoading(false);
    }
  };

  const handleAiVideoPlan = async (instruction: string) => {
    setAiLoading(true);
    setAiError(null);
    try {
      const frames: Array<{ timeSec: number; imageBase64: string }> = [];
      if (isSyntheticVideo && loadedImageRef.current) {
        frames.push({
          timeSec: 0,
          imageBase64: canvasToResizedJpeg(loadedImageRef.current, 640, 0.78),
        });
      } else if (videoElRef.current) {
        const vid = videoElRef.current;
        const origTime = vid.currentTime;
        const samples = [0.15, 0.5, 0.85].map((r) => r * videoDuration);
        for (const t of samples) {
          await new Promise<void>((res) => {
            const done = () => {
              vid.removeEventListener("seeked", done);
              frames.push({ timeSec: t, imageBase64: canvasToResizedJpeg(vid, 640, 0.76) });
              res();
            };
            vid.addEventListener("seeked", done);
            vid.currentTime = t;
          });
        }
        vid.currentTime = origTime;
      }

      const plan = await requestAiVideoPlan({
        frames,
        instruction,
        durationSec: videoDuration,
      });
      setLastAiVideoPlan(plan);
      setMarkers(plan.markers);
      pushEditState((prev) => ({
        ...prev,
        presetId: "ai",
        adjustments: plan.adjustments,
      }));
      const inM = plan.markers.find((m) => m.action === "trim_in");
      const outM = plan.markers.find((m) => m.action === "trim_out");
      if (inM && outM && outM.timeSec - inM.timeSec >= 1) {
        setTrimIn(inM.timeSec);
        setTrimOut(Math.min(outM.timeSec, inM.timeSec + MAX_VIDEO_DURATION_SEC));
      }
      showToast(`Edit plan ready: ${plan.markers.length} markers added`);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Could not generate video plan.");
    } finally {
      setAiLoading(false);
    }
  };

  const handleAiCaption = async (tone: string) => {
    setAiLoading(true);
    setAiError(null);
    try {
      const imageBase64 = getActiveFrameBase64();
      const copy = await requestAiCaption({ imageBase64, tone });
      pushEditState((prev) => ({
        ...prev,
        overlay: {
          ...prev.overlay,
          enabled: true,
          text: copy.headline,
          subtitle: copy.subtitle,
        },
      }));
      showToast("Updated overlay text");
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Could not suggest copy.");
    } finally {
      setAiLoading(false);
    }
  };

  // Save snapshot
  const handleSaveSnapshot = () => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const thumb = canvasToResizedJpeg(canvas, 320, 0.72);
    const snap: SavedSnapshot = {
      id: `snap-${Date.now()}`,
      name: `${currentAsset.name}${state.presetId !== "neutral" ? ` · ${state.presetId}` : ""}`,
      createdAt: new Date().toISOString(),
      kind: mode === "video" ? "video" : "image",
      sourceId: currentAsset.id,
      thumbnail: thumb,
      state: JSON.parse(JSON.stringify(state)),
      trimIn: mode === "video" ? trimIn : undefined,
      trimOut: mode === "video" ? trimOut : undefined,
    };
    const next = [snap, ...snapshots].slice(0, 24);
    setSnapshots(next);
    saveSnapshots(next);
    showToast("Snapshot saved to Library");
  };

  // Real Image Export
  const handleExportImage = (
    format: "image/png" | "image/jpeg" | "image/webp",
    quality: number,
    scale: number
  ) => {
    const img = loadedImageRef.current;
    if (!img) return;
    const outDims = getOutputDimensions(img.naturalWidth, img.naturalHeight, state.transform, state.crop);
    const exportCanvas = document.createElement("canvas");
    renderFrameToCanvas(exportCanvas, img, state, {
      targetWidth: Math.round(outDims.width * scale),
      targetHeight: Math.round(outDims.height * scale),
      skipPixelPass: false,
    });
    const ext = format === "image/png" ? "png" : format === "image/webp" ? "webp" : "jpg";
    const dataUrl = exportCanvas.toDataURL(format, quality);
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `${currentAsset.name.toLowerCase().replace(/\s+/g, "-")}-edited.${ext}`;
    a.click();
    setShowExport(false);
    showToast(`Exported ${ext.toUpperCase()} image`);
  };

  // Shared video renderer returning a real WebM Blob
  const renderVideoBlob = async (resolution: "720p" | "1080p"): Promise<Blob> => {
    const targetH = resolution === "1080p" ? 1080 : 720;
    const aspect = currentAsset.width / Math.max(1, currentAsset.height);
    const targetW = Math.round((targetH * aspect) / 2) * 2;
    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = targetW;
    exportCanvas.height = targetH;

    const stream = exportCanvas.captureStream(30);
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";

    let audioSourceEl: HTMLVideoElement | null = null;
    if (!isSyntheticVideo && currentAsset.kind === "video") {
      audioSourceEl = document.createElement("video");
      audioSourceEl.src = currentAsset.src;
      audioSourceEl.muted = isReversed;
      audioSourceEl.playsInline = true;
      audioSourceEl.crossOrigin = "anonymous";
      await new Promise<void>((res, rej) => {
        if (!audioSourceEl) return rej(new Error("Missing video element"));
        audioSourceEl.onloadeddata = () => res();
        audioSourceEl.onerror = () => rej(new Error("Failed to load video for export."));
      });
      // Omit forward audio track when exporting reversed video
      if (!isReversed) {
        const captureFn = (audioSourceEl as HTMLVideoElement & { captureStream?: () => MediaStream }).captureStream;
        if (typeof captureFn === "function") {
          const vidStream = captureFn.call(audioSourceEl);
          for (const track of vidStream.getAudioTracks()) {
            stream.addTrack(track);
          }
        }
      }
    }

    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: resolution === "1080p" ? 5_500_000 : 2_800_000,
    });
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };

    const donePromise = new Promise<Blob>((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));
    });

    const effectiveTrimOut = Math.min(trimOut, trimIn + MAX_VIDEO_DURATION_SEC);
    const clipLen = Math.max(0.5, effectiveTrimOut - trimIn);
    recorder.start();

    if (isSyntheticVideo && loadedImageRef.current) {
      const img = loadedImageRef.current;
      const startTime = performance.now();
      await new Promise<void>((resolve) => {
        const draw = () => {
          const elapsed = (performance.now() - startTime) / 1000;
          if (elapsed >= clipLen) {
            setExportProgress(1);
            resolve();
            return;
          }
          const t = isReversed ? effectiveTrimOut - elapsed : trimIn + elapsed;
          renderFrameToCanvas(exportCanvas, img, state, {
            targetWidth: targetW,
            targetHeight: targetH,
            videoTimeSec: t,
            skipPixelPass: false,
            kenBurns: { progress: Math.max(0, Math.min(1, t / Math.max(0.5, videoDuration))) },
          });
          setExportProgress(elapsed / clipLen);
          requestAnimationFrame(draw);
        };
        draw();
      });
    } else if (audioSourceEl) {
      const vid = audioSourceEl;
      const seekTo = (time: number) =>
        new Promise<void>((res) => {
          const timer = window.setTimeout(() => {
            vid.removeEventListener("seeked", onS);
            res();
          }, 450);
          const onS = () => {
            window.clearTimeout(timer);
            vid.removeEventListener("seeked", onS);
            res();
          };
          vid.addEventListener("seeked", onS);
          vid.currentTime = Math.max(0, Math.min(videoDuration, time));
        });

      if (isReversed) {
        const fps = 20;
        const stepSec = 1 / fps;
        const frameMs = 1000 / fps;
        const videoTrack = stream.getVideoTracks()[0] as (MediaStreamTrack & { requestFrame?: () => void }) | undefined;

        for (let t = effectiveTrimOut; t >= trimIn; t -= stepSec) {
          const frameStart = performance.now();
          await seekTo(t);
          renderFrameToCanvas(exportCanvas, vid, state, {
            targetWidth: targetW,
            targetHeight: targetH,
            videoTimeSec: t,
            skipPixelPass: true,
          });
          if (typeof videoTrack?.requestFrame === "function") {
            videoTrack.requestFrame();
          }
          setExportProgress(Math.min(1, (effectiveTrimOut - t) / clipLen));
          const wait = Math.max(0, frameMs - (performance.now() - frameStart));
          if (wait > 0) {
            await new Promise((r) => window.setTimeout(r, wait));
          }
        }
        setExportProgress(1);
      } else {
        await seekTo(trimIn);
        await vid.play();
        await new Promise<void>((resolve) => {
          const draw = () => {
            if (vid.currentTime >= effectiveTrimOut || vid.ended) {
              vid.pause();
              setExportProgress(1);
              resolve();
              return;
            }
            renderFrameToCanvas(exportCanvas, vid, state, {
              targetWidth: targetW,
              targetHeight: targetH,
              videoTimeSec: vid.currentTime,
              skipPixelPass: true,
            });
            setExportProgress((vid.currentTime - trimIn) / clipLen);
            requestAnimationFrame(draw);
          };
          draw();
        });
      }
    }

    recorder.stop();
    return donePromise;
  };

  // Real Video Export via MediaRecorder
  const handleExportVideo = async (resolution: "720p" | "1080p") => {
    setExporting(true);
    setExportProgress(0);
    setIsPlaying(false);
    try {
      const blob = await renderVideoBlob(resolution);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${currentAsset.name.toLowerCase().replace(/\s+/g, "-")}${isReversed ? "-reversed" : ""}-${resolution}.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setShowExport(false);
      showToast(isReversed ? "Reversed video exported as WebM" : "Video exported as WebM");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Video export failed");
    } finally {
      setExporting(false);
      setExportProgress(0);
    }
  };

  // Prepare real edited File (photo JPEG or video WebM) for ShareModal
  const handlePrepareShareFile = async (platformLabel: string): Promise<File | null> => {
    const slug = `${currentAsset.name.toLowerCase().replace(/\s+/g, "-")}-${platformLabel}`;
    if (mode === "video") {
      setExporting(true);
      setExportProgress(0);
      setIsPlaying(false);
      try {
        const blob = await renderVideoBlob("720p");
        return new File([blob], `${slug}${isReversed ? "-reversed" : ""}.webm`, {
          type: "video/webm",
        });
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Could not prepare video");
        return null;
      } finally {
        setExporting(false);
        setExportProgress(0);
      }
    }

    const img = loadedImageRef.current;
    if (!img) {
      showToast("Image is still loading.");
      return null;
    }
    const outDims = getOutputDimensions(img.naturalWidth, img.naturalHeight, state.transform, state.crop);
    const exportCanvas = document.createElement("canvas");
    renderFrameToCanvas(exportCanvas, img, state, {
      targetWidth: outDims.width,
      targetHeight: outDims.height,
      skipPixelPass: false,
    });
    const blob = await new Promise<Blob | null>((resolve) =>
      exportCanvas.toBlob((b) => resolve(b), "image/jpeg", 0.92)
    );
    if (!blob) {
      showToast("Could not prepare image.");
      return null;
    }
    return new File([blob], `${slug}.jpg`, { type: "image/jpeg" });
  };

  const canUndo = (historyPast[currentAsset.id]?.length ?? 0) > 0;
  const canRedo = (historyFuture[currentAsset.id]?.length ?? 0) > 0;
  const outDims = getOutputDimensions(
    currentAsset.width,
    currentAsset.height,
    state.transform,
    state.crop
  );

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0B0B0D] text-[#F2F2F4] overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = e.target.files;
          if (files) {
            Array.from(files).forEach((f) => ingestFile(f));
          }
          e.target.value = "";
        }}
      />

      {/* Hidden backing video element for real video editing */}
      {mode === "video" && currentAsset.kind === "video" && (
        <video
          ref={videoElRef}
          src={currentAsset.src}
          playsInline
          crossOrigin="anonymous"
          className="hidden"
          onLoadedData={() => renderPreview(videoTime, false)}
        />
      )}

      <TopBar
        mode={mode}
        onModeChange={(nextMode) => {
          setIsPlaying(false);
          setMode(nextMode);
          setAiError(null);
        }}
        onUpload={() => fileInputRef.current?.click()}
        onShare={() => setShowShare(true)}
        onExport={() => setShowExport(true)}
      />

      {mode === "library" ? (
        <LibraryView
          mediaAssets={mediaAssets}
          snapshots={snapshots}
          onUploadClick={() => fileInputRef.current?.click()}
          onOpenAsset={(asset) => {
            if (asset.kind === "video") {
              setActiveVideoId(asset.id);
              setMode("video");
            } else {
              setActiveImageId(asset.id);
              setMode("image");
            }
          }}
          onRestoreSnapshot={(snap) => {
            setEditStates((m) => ({ ...m, [snap.sourceId]: snap.state }));
            if (snap.kind === "video") {
              setActiveVideoId(snap.sourceId);
              const nextIn = typeof snap.trimIn === "number" ? snap.trimIn : 0;
              const rawOut = typeof snap.trimOut === "number" ? snap.trimOut : MAX_VIDEO_DURATION_SEC;
              setTrimIn(nextIn);
              setTrimOut(Math.min(rawOut, nextIn + MAX_VIDEO_DURATION_SEC));
              setMode("video");
            } else {
              setActiveImageId(snap.sourceId);
              setMode("image");
            }
            showToast(`Restored "${snap.name}"`);
          }}
          onDeleteSnapshot={(id) => {
            const next = snapshots.filter((s) => s.id !== id);
            setSnapshots(next);
            saveSnapshots(next);
          }}
        />
      ) : (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left slim tool rail */}
          <nav
            aria-label="Editing tools"
            className="w-16 shrink-0 bg-[#0F0F12] border-r border-[#24242B] flex flex-col items-center py-3 gap-1"
          >
            {TOOL_RAIL.map((tool) => {
              const Icon = tool.icon;
              const active = activeTab === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => setActiveTab(tool.id)}
                  className={`w-12 py-2.5 flex flex-col items-center justify-center gap-1 rounded-md transition-colors cursor-pointer ${
                    active
                      ? "bg-[#1C1B17] text-[#E5A93B]"
                      : "text-[#8C8C98] hover:text-[#F2F2F4] hover:bg-[#17171C]"
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" />
                  <span className="text-[10px] font-medium leading-none">{tool.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Center workspace column */}
          <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#0A0A0C]">
            {/* Compact stage utility toolbar */}
            <div className="h-12 px-5 shrink-0 flex items-center justify-between gap-4 border-b border-[#1E1E24] bg-[#0D0D10]">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#17171C] hover:bg-[#22222A] border border-[#282832] text-[#F2F2F4] rounded transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Open File
                </button>
                <span className="text-sm font-medium text-[#D4D4DC] truncate">
                  {currentAsset.name}
                </span>
                <span className="text-xs font-mono tabular-nums text-[#70707C] hidden sm:inline shrink-0">
                  {outDims.width}×{outDims.height}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={!canUndo}
                  onClick={undo}
                  title="Undo (Ctrl+Z)"
                  className="p-1.5 text-[#A4A4B0] hover:text-[#F2F2F4] disabled:opacity-30 cursor-pointer"
                >
                  <Undo2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={!canRedo}
                  onClick={redo}
                  title="Redo (Ctrl+Shift+Z)"
                  className="p-1.5 text-[#A4A4B0] hover:text-[#F2F2F4] disabled:opacity-30 cursor-pointer"
                >
                  <Redo2 className="w-4 h-4" />
                </button>
                <div className="w-[1px] h-4 bg-[#24242B] mx-1" />
                <button
                  type="button"
                  onClick={() => setSplitCompare((s) => !s)}
                  title="Before / After Split"
                  className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded border transition-colors cursor-pointer whitespace-nowrap ${
                    splitCompare
                      ? "bg-[#1C1B17] border-[#E5A93B] text-[#E5A93B]"
                      : "bg-transparent border-[#26262F] text-[#A4A4B0] hover:text-[#F2F2F4]"
                  }`}
                >
                  <Columns2 className="w-3.5 h-3.5" />
                  Compare
                </button>
                <button
                  type="button"
                  onClick={handleSaveSnapshot}
                  title="Save snapshot to Library"
                  className="flex items-center gap-1.5 px-2.5 py-1 text-xs rounded border border-[#26262F] text-[#A4A4B0] hover:text-[#F2F2F4] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => {
                    pushEditState(() => createDefaultEditState());
                    setMarkers([]);
                    setLastAiGrade(null);
                    setLastAiVideoPlan(null);
                    showToast("Reset all edits");
                  }}
                  title="Reset all adjustments"
                  className="p-1.5 text-[#A4A4B0] hover:text-[#F2F2F4] cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Canvas Stage */}
            <div
              ref={stageRef}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverStage(true);
              }}
              onDragLeave={() => setDragOverStage(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverStage(false);
                const f = e.dataTransfer.files?.[0];
                if (f) ingestFile(f);
              }}
              className={`flex-1 relative flex items-center justify-center p-5 min-h-0 overflow-hidden transition-colors ${
                dragOverStage ? "bg-[#14130E]" : "bg-[#0A0A0C]"
              }`}
            >
              <div
                className="relative shadow-[0_24px_70px_rgba(0,0,0,0.65)] ring-1 ring-[#26262F]"
                style={{ width: canvasBox.w, height: canvasBox.h }}
              >
                <canvas
                  ref={previewCanvasRef}
                  onPointerDown={handleCanvasPointerDown}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerUp={handleCanvasPointerUp}
                  onPointerCancel={handleCanvasPointerUp}
                  className={`block w-full h-full touch-none ${
                    activeTab === "draw" || activeTab === "watermark"
                      ? "cursor-crosshair"
                      : activeTab === "overlay" && state.overlay.enabled
                        ? "cursor-move"
                        : splitCompare && activeTab !== "crop"
                          ? "cursor-ew-resize"
                          : "cursor-default"
                  }`}
                />

                {/* Before / After divider line */}
                {splitCompare && activeTab !== "crop" && activeTab !== "draw" && (
                  <div
                    className="absolute top-0 bottom-0 w-[2px] bg-[#E5A93B] pointer-events-none"
                    style={{ left: `${splitRatio * 100}%` }}
                  >
                    <span className="absolute top-3 right-2 text-[10px] font-mono bg-black/70 text-[#F2F2F4] px-1.5 py-0.5 rounded">
                      Original
                    </span>
                    <span className="absolute top-3 left-2 text-[10px] font-mono bg-black/70 text-[#E5A93B] px-1.5 py-0.5 rounded">
                      Graded
                    </span>
                  </div>
                )}

                {/* Interactive Crop Frame */}
                {activeTab === "crop" && (
                  <div className="absolute inset-0">
                    {/* Dimmed outside mask */}
                    <div
                      className="absolute bg-black/60 pointer-events-none"
                      style={{ top: 0, left: 0, right: 0, height: `${state.crop.y * 100}%` }}
                    />
                    <div
                      className="absolute bg-black/60 pointer-events-none"
                      style={{
                        bottom: 0,
                        left: 0,
                        right: 0,
                        height: `${(1 - state.crop.y - state.crop.h) * 100}%`,
                      }}
                    />
                    <div
                      className="absolute bg-black/60 pointer-events-none"
                      style={{
                        top: `${state.crop.y * 100}%`,
                        height: `${state.crop.h * 100}%`,
                        left: 0,
                        width: `${state.crop.x * 100}%`,
                      }}
                    />
                    <div
                      className="absolute bg-black/60 pointer-events-none"
                      style={{
                        top: `${state.crop.y * 100}%`,
                        height: `${state.crop.h * 100}%`,
                        right: 0,
                        width: `${(1 - state.crop.x - state.crop.w) * 100}%`,
                      }}
                    />

                    {/* Active Crop Box */}
                    <div
                      onPointerDown={(e) => handleCropPointerDown(e, "move")}
                      onPointerMove={handleCropPointerMove}
                      onPointerUp={handleCropPointerUp}
                      style={{
                        left: `${state.crop.x * 100}%`,
                        top: `${state.crop.y * 100}%`,
                        width: `${state.crop.w * 100}%`,
                        height: `${state.crop.h * 100}%`,
                      }}
                      className="absolute border-2 border-[#E5A93B] cursor-move"
                    >
                      {/* Rule of thirds guides */}
                      <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none">
                        {Array.from({ length: 9 }).map((_, i) => (
                          <div key={i} className="border border-white/20" />
                        ))}
                      </div>
                      {(["nw", "ne", "sw", "se"] as const).map((corner) => (
                        <div
                          key={corner}
                          onPointerDown={(e) => handleCropPointerDown(e, corner)}
                          onPointerMove={handleCropPointerMove}
                          onPointerUp={handleCropPointerUp}
                          className={`absolute w-3.5 h-3.5 bg-[#E5A93B] border border-[#0B0B0D] rounded-xs ${
                            corner === "nw"
                              ? "-top-1.5 -left-1.5 cursor-nwse-resize"
                              : corner === "ne"
                                ? "-top-1.5 -right-1.5 cursor-nesw-resize"
                                : corner === "sw"
                                  ? "-bottom-1.5 -left-1.5 cursor-nesw-resize"
                                  : "-bottom-1.5 -right-1.5 cursor-nwse-resize"
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Interactive Watermark Removal Boxes */}
                {activeTab === "watermark" && showWatermarkBoxes && (state.watermarks ?? []).map((r, idx) => {
                  const selected = r.id === (selectedWatermarkId ?? state.watermarks?.[0]?.id);
                  return (
                    <div
                      key={r.id}
                      onPointerDown={(e) => handleWmPointerDown(e, r.id, "move")}
                      onPointerMove={handleWmPointerMove}
                      onPointerUp={handleWmPointerUp}
                      style={{
                        left: `${r.x * 100}%`,
                        top: `${r.y * 100}%`,
                        width: `${r.w * 100}%`,
                        height: `${r.h * 100}%`,
                      }}
                      className={`absolute cursor-move touch-none ${
                        selected
                          ? "border-2 border-[#E5A93B] bg-[#E5A93B]/10"
                          : "border border-dashed border-[#E5A93B]/75 bg-transparent hover:bg-[#E5A93B]/5"
                      }`}
                    >
                      <span className="absolute -top-5 left-0 text-[10px] font-mono bg-[#0B0B0D]/85 text-[#E5A93B] px-1.5 py-0.5 rounded whitespace-nowrap pointer-events-none">
                        WM {idx + 1}
                      </span>
                      {selected &&
                        (["nw", "ne", "sw", "se"] as const).map((corner) => (
                          <div
                            key={corner}
                            onPointerDown={(e) => handleWmPointerDown(e, r.id, corner)}
                            onPointerMove={handleWmPointerMove}
                            onPointerUp={handleWmPointerUp}
                            className={`absolute w-3 h-3 bg-[#E5A93B] border border-[#0B0B0D] rounded-xs ${
                              corner === "nw"
                                ? "-top-1.5 -left-1.5 cursor-nwse-resize"
                                : corner === "ne"
                                  ? "-top-1.5 -right-1.5 cursor-nesw-resize"
                                  : corner === "sw"
                                    ? "-bottom-1.5 -left-1.5 cursor-nesw-resize"
                                    : "-bottom-1.5 -right-1.5 cursor-nwse-resize"
                            }`}
                          />
                        ))}
                    </div>
                  );
                })}
              </div>

              {dragOverStage && (
                <div className="absolute inset-6 border-2 border-dashed border-[#E5A93B] rounded-xl flex items-center justify-center bg-black/50 pointer-events-none">
                  <span className="font-display text-lg font-medium text-[#E5A93B]">
                    Drop image or video to open
                  </span>
                </div>
              )}
            </div>

            {/* Bottom Strip: Image Filmstrip OR Video Timeline */}
            {mode === "video" ? (
              <VideoTimeline
                durationSec={videoDuration}
                maxTrimSec={MAX_VIDEO_DURATION_SEC}
                currentTime={videoTime}
                trimIn={trimIn}
                trimOut={trimOut}
                isPlaying={isPlaying}
                isLooping={isLooping}
                isReversed={isReversed}
                speed={playbackSpeed}
                thumbnails={videoThumbs}
                markers={markers}
                isSyntheticClip={isSyntheticVideo}
                onTogglePlay={() => setIsPlaying((p) => !p)}
                onSeek={handleSeekVideo}
                onTrimChange={(i, o) => {
                  const clampedIn = Math.max(0, i);
                  const clampedOut = Math.min(videoDuration, o);
                  if (clampedOut - clampedIn > MAX_VIDEO_DURATION_SEC) {
                    if (Math.abs(clampedIn - trimIn) > Math.abs(clampedOut - trimOut)) {
                      setTrimIn(Math.max(0, clampedOut - MAX_VIDEO_DURATION_SEC));
                      setTrimOut(clampedOut);
                    } else {
                      setTrimIn(clampedIn);
                      setTrimOut(Math.min(videoDuration, clampedIn + MAX_VIDEO_DURATION_SEC));
                    }
                  } else {
                    setTrimIn(clampedIn);
                    setTrimOut(clampedOut);
                  }
                }}
                onToggleLoop={() => setIsLooping((l) => !l)}
                onToggleReverse={() => {
                  setIsReversed((prev) => {
                    const next = !prev;
                    showToast(next ? "Reverse playback enabled" : "Forward playback enabled");
                    return next;
                  });
                }}
                onSpeedChange={setPlaybackSpeed}
                onUploadVideo={() => fileInputRef.current?.click()}
                onRemoveMarker={(id) => setMarkers((prev) => prev.filter((m) => m.id !== id))}
              />
            ) : (
              <div className="h-[88px] shrink-0 bg-[#0F0F13] border-t border-[#24242B] px-5 flex items-center gap-3 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-14 w-20 shrink-0 rounded border border-dashed border-[#343440] hover:border-[#E5A93B] bg-[#141419] flex flex-col items-center justify-center gap-1 text-[#8C8C98] hover:text-[#E5A93B] transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span className="text-[10px] font-medium">Import</span>
                </button>
                {mediaAssets
                  .filter((a) => a.kind === "image")
                  .map((asset) => {
                    const active = asset.id === activeImageId;
                    return (
                      <button
                        key={asset.id}
                        type="button"
                        onClick={() => {
                          setActiveImageId(asset.id);
                          setAiError(null);
                        }}
                        className={`relative h-14 w-24 shrink-0 rounded overflow-hidden border-2 transition-all cursor-pointer ${
                          active
                            ? "border-[#E5A93B]"
                            : "border-transparent opacity-70 hover:opacity-100"
                        }`}
                        title={asset.name}
                      >
                        <img
                          src={asset.src}
                          alt={asset.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    );
                  })}
              </div>
            )}
          </div>

          {/* Right Inspector Panel */}
          <InspectorPanel
            mode={mode}
            activeTab={activeTab}
            state={state}
            histogram={histogram}
            brushMode={brushMode}
            brushColor={brushColor}
            brushSize={brushSize}
            brushOpacity={brushOpacity}
            aiLoading={aiLoading}
            aiError={aiError}
            lastAiGrade={lastAiGrade}
            lastAiVideoPlan={lastAiVideoPlan}
            videoDurationSec={videoDuration}
            onUpdateAdjustments={handleUpdateAdjustments}
            onResetAdjustments={() =>
              pushEditState((prev) => ({
                ...prev,
                presetId: "neutral",
                adjustments: { ...DEFAULT_ADJUSTMENTS },
              }))
            }
            onApplyPreset={handleApplyPreset}
            onRotate={(delta) =>
              pushEditState((prev) => ({
                ...prev,
                transform: {
                  ...prev.transform,
                  rotate: (prev.transform.rotate + delta + 360) % 360,
                },
              }))
            }
            onFlip={(axis) =>
              pushEditState((prev) => ({
                ...prev,
                transform: {
                  ...prev.transform,
                  flipH: axis === "h" ? !prev.transform.flipH : prev.transform.flipH,
                  flipV: axis === "v" ? !prev.transform.flipV : prev.transform.flipV,
                },
              }))
            }
            onStraighten={(deg) =>
              pushEditState(
                (prev) => ({
                  ...prev,
                  transform: { ...prev.transform, straighten: deg },
                }),
                false
              )
            }
            onAspectPreset={handleAspectPreset}
            onResetCrop={() =>
              pushEditState((prev) => ({
                ...prev,
                crop: { x: 0, y: 0, w: 1, h: 1 },
                aspectPreset: "free",
                transform: { rotate: 0, straighten: 0, flipH: false, flipV: false },
              }))
            }
            onUpdateOverlay={(partial) =>
              pushEditState(
                (prev) => ({ ...prev, overlay: { ...prev.overlay, ...partial } }),
                false
              )
            }
            onBrushModeChange={setBrushMode}
            onBrushColorChange={setBrushColor}
            onBrushSizeChange={setBrushSize}
            onBrushOpacityChange={setBrushOpacity}
            onUndoStroke={() =>
              pushEditState((prev) => ({
                ...prev,
                strokes: prev.strokes.slice(0, -1),
              }))
            }
            onClearStrokes={() => pushEditState((prev) => ({ ...prev, strokes: [] }))}
            selectedWatermarkId={selectedWatermarkId}
            showWatermarkBoxes={showWatermarkBoxes}
            onToggleShowWatermarkBoxes={() => setShowWatermarkBoxes((s) => !s)}
            onSelectWatermark={setSelectedWatermarkId}
            onAddWatermark={handleAddWatermarkPreset}
            onUpdateWatermark={(id, partial) =>
              pushEditState(
                (prev) => ({
                  ...prev,
                  watermarks: (prev.watermarks ?? []).map((r) =>
                    r.id === id ? { ...r, ...partial } : r
                  ),
                }),
                false
              )
            }
            onDeleteWatermark={(id) => {
              pushEditState((prev) => ({
                ...prev,
                watermarks: (prev.watermarks ?? []).filter((r) => r.id !== id),
              }));
              setSelectedWatermarkId((curr) => (curr === id ? null : curr));
            }}
            onClearWatermarks={() => {
              pushEditState((prev) => ({ ...prev, watermarks: [] }));
              setSelectedWatermarkId(null);
              showToast("Cleared all watermark areas");
            }}
            onAiEnhance={() => handleAiGrade("enhance")}
            onAiPromptGrade={(inst) => handleAiGrade("prompt", inst)}
            onAiVideoPlan={handleAiVideoPlan}
            onAiGenerateCaption={handleAiCaption}
            onApplySuggestedCaption={(text) => {
              pushEditState((prev) => ({
                ...prev,
                overlay: { ...prev.overlay, enabled: true, text, subtitle: "" },
              }));
              setActiveTab("overlay");
            }}
            onApplySuggestedCrop={(crop) => {
              handleAspectPreset(crop);
              setActiveTab("crop");
            }}
            onApplyAiTitleCard={(title) => {
              pushEditState((prev) => ({
                ...prev,
                overlay: {
                  ...prev.overlay,
                  enabled: true,
                  text: title,
                  subtitle: "",
                  startSec: 0,
                  endSec: Math.min(4, videoDuration),
                },
              }));
              setActiveTab("overlay");
            }}
          />
        </div>
      )}

      {showExport && (
        <ExportModal
          mode={mode === "library" ? "image" : mode}
          asset={currentAsset}
          state={state}
          trimIn={trimIn}
          trimOut={trimOut}
          maxTrimSec={MAX_VIDEO_DURATION_SEC}
          isReversed={isReversed}
          exporting={exporting}
          exportProgress={exportProgress}
          onClose={() => setShowExport(false)}
          onToggleReverse={() => setIsReversed((prev) => !prev)}
          onExportImage={handleExportImage}
          onExportVideo={handleExportVideo}
        />
      )}
      {showShare && (
        <ShareModal
          mode={mode === "library" ? "image" : mode}
          asset={currentAsset}
          state={state}
          trimIn={trimIn}
          trimOut={trimOut}
          maxTrimSec={MAX_VIDEO_DURATION_SEC}
          isReversed={isReversed}
          exporting={exporting}
          exportProgress={exportProgress}
          onClose={() => setShowShare(false)}
          onApplyCrop={handleAspectPreset}
          onGenerateCaption={async () => {
            const imageBase64 = getActiveFrameBase64();
            const copy = await requestAiCaption({ imageBase64, tone: "editorial" });
            return copy.socialCaption || `${copy.headline} — ${copy.subtitle}`;
          }}
          onPrepareMediaFile={handlePrepareShareFile}
          onShowToast={showToast}
        />
      )}
      {toast && (
        <div className="fixed top-[72px] left-1/2 -translate-x-1/2 px-4 py-2 text-xs font-medium bg-[#1B1B22] border border-[#343440] text-[#F2F2F4] rounded-md shadow-xl pointer-events-none z-50">
          {toast}
        </div>
      )}
    </div>
  );
}
