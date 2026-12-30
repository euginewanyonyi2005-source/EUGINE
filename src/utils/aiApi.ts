import { AiGradeResult, AiVideoPlan } from "../types/studio";

export async function requestAiGrade(params: {
  imageBase64: string;
  instruction?: string;
  mode: "enhance" | "prompt";
}): Promise<AiGradeResult> {
  const res = await fetch("/api/ai/grade", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Unable to analyze frame.");
  }
  return data as AiGradeResult;
}

export async function requestAiVideoPlan(params: {
  frames: Array<{ timeSec: number; imageBase64: string }>;
  instruction: string;
  durationSec: number;
}): Promise<AiVideoPlan> {
  const res = await fetch("/api/ai/video-plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Unable to generate video edit plan.");
  }
  return data as AiVideoPlan;
}

export async function requestAiCaption(params: {
  imageBase64: string;
  tone: string;
}): Promise<{ headline: string; subtitle: string; socialCaption: string }> {
  const res = await fetch("/api/ai/caption", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Unable to write caption.");
  }
  return data;
}
