interface SliderControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  defaultValue?: number;
  step?: number;
  suffix?: string;
  onChange: (value: number) => void;
}

export function SliderControl({
  label,
  value,
  min,
  max,
  defaultValue = 0,
  step = 1,
  suffix = "",
  onChange,
}: SliderControlProps) {
  const isModified = value !== defaultValue;

  const zeroPos = min < 0 && max > 0 ? ((0 - min) / (max - min)) * 100 : 0;
  const valPos = ((value - min) / (max - min)) * 100;
  const fillLeft = Math.min(zeroPos, valPos);
  const fillWidth = Math.abs(valPos - zeroPos);

  return (
    <div className="py-1.5">
      <div className="flex items-center justify-between mb-1.5">
        <button
          type="button"
          onClick={() => onChange(defaultValue)}
          title={`Reset ${label.toLowerCase()} to ${defaultValue}`}
          className={`text-xs transition-colors cursor-pointer ${
            isModified ? "text-[#F2F2F4] font-medium" : "text-[#B4B4BE] hover:text-[#F2F2F4]"
          }`}
        >
          {label}
        </button>
        <span
          className={`text-xs font-mono tabular-nums ${
            isModified ? "text-[#E5A93B]" : "text-[#7A7A86]"
          }`}
        >
          {min < 0 && value > 0 ? `+${value}` : value}
          {suffix}
        </span>
      </div>
      <div className="relative flex items-center h-4">
        <div className="absolute inset-x-0 h-[3px] rounded-full bg-[#2A2A33]" />
        <div
          className="absolute h-[3px] rounded-full bg-[#E5A93B]"
          style={{
            left: `${fillLeft}%`,
            width: `${fillWidth}%`,
          }}
        />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="studio-slider relative z-10 bg-transparent!"
          aria-label={label}
        />
      </div>
    </div>
  );
}
