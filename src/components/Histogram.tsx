import { HistogramData } from "../utils/canvasEngine";

interface HistogramProps {
  data: HistogramData;
}

function buildAreaPath(values: number[], width: number, height: number): string {
  if (!values.length) return "";
  const step = width / (values.length - 1);
  let d = `M 0 ${height}`;
  for (let i = 0; i < values.length; i++) {
    const x = i * step;
    const y = height - values[i] * (height - 4);
    d += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  d += ` L ${width} ${height} Z`;
  return d;
}

export function Histogram({ data }: HistogramProps) {
  const width = 280;
  const height = 64;

  return (
    <div className="pb-4 mb-4 border-b border-[#24242B]">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-[#9898A3]">Histogram</span>
        <span className="text-[11px] font-mono tabular-nums text-[#70707C]">RGB · Luma</span>
      </div>
      <div className="h-16 w-full bg-[#0C0C0F] rounded overflow-hidden border border-[#1E1E24]">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-full block"
          preserveAspectRatio="none"
          aria-label="Live RGB and luminance histogram"
        >
          <path d={buildAreaPath(data.r, width, height)} fill="rgba(239, 68, 68, 0.28)" />
          <path d={buildAreaPath(data.g, width, height)} fill="rgba(34, 197, 94, 0.26)" />
          <path d={buildAreaPath(data.b, width, height)} fill="rgba(59, 130, 246, 0.30)" />
          <path d={buildAreaPath(data.lum, width, height)} fill="rgba(242, 242, 244, 0.20)" />
        </svg>
      </div>
    </div>
  );
}
