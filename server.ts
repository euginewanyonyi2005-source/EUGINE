import dotenv from "dotenv";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = "gemini-helium";

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function stripDataUrl(raw: string): { data: string; mimeType: string } | null {
  if (!raw || typeof raw !== "string") return null;
  const match = raw.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,(.+)$/i);
  if (match) {
    const normalized = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
    return { mimeType: normalized, data: match[2] };
  }
  return null;
}

function clamp(n: unknown, min: number, max: number, fallback = 0): number {
  const num = typeof n === "number" && Number.isFinite(n) ? n : fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function sanitizeGrade(raw: Record<string, unknown> | undefined) {
  const g = raw ?? {};
  return {
    exposure: clamp(g.exposure, -100, 100, 0),
    contrast: clamp(g.contrast, -100, 100, 0),
    highlights: clamp(g.highlights, -100, 100, 0),
    shadows: clamp(g.shadows, -100, 100, 0),
    saturation: clamp(g.saturation, -100, 100, 0),
    vibrance: clamp(g.vibrance, -100, 100, 0),
    temperature: clamp(g.temperature, -100, 100, 0),
    tint: clamp(g.tint, -100, 100, 0),
    fade: clamp(g.fade, 0, 100, 0),
    vignette: clamp(g.vignette, 0, 100, 0),
    grain: clamp(g.grain, 0, 100, 0),
    sharpen: clamp(g.sharpen, 0, 100, 0),
    blur: clamp(g.blur, 0, 20, 0),
    hue: clamp(g.hue, -180, 180, 0),
  };
}

function formatApiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes("403") || msg.includes("PERMISSION_DENIED") || msg.includes("API_KEY_INVALID")) {
    return {
      status: 403,
      message: "Gemini API key is missing or invalid. Please check your key in Settings > Secrets.",
    };
  }
  if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message: "Gemini API rate limit reached. Please wait a moment and try again.",
    };
  }
  return {
    status: 500,
    message: msg || "Unable to complete AI analysis right now.",
  };
}

const app = express();
app.use(express.json({ limit: "25mb" }));

const ALLOWED_CROPS = new Set(["free", "1:1", "4:3", "16:9", "9:16", "4:5", "21:9"]);

app.post("/api/ai/grade", async (req, res) => {
  try {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets.",
      });
      return;
    }

    const { imageBase64, mimeType, instruction, mode } = req.body ?? {};
    const parsed = stripDataUrl(typeof imageBase64 === "string" ? imageBase64 : "");
    const finalData = parsed?.data ?? (typeof imageBase64 === "string" ? imageBase64 : "");
    const finalMime =
      parsed?.mimeType ??
      (mimeType === "image/png" || mimeType === "image/webp" || mimeType === "image/jpeg"
        ? mimeType
        : "image/jpeg");

    if (!finalData || finalData.length < 100) {
      res.status(400).json({ error: "A valid image frame is required." });
      return;
    }

    const userPrompt =
      mode === "enhance"
        ? "Analyze this image's exposure, dynamic range, white balance, and color balance. Design a tasteful, natural, magazine-quality auto-enhancement grade that brings out detail without clipping highlights or oversaturating skin tones."
        : `Analyze this image and craft a color grading recipe matching this creative direction: "${String(instruction || "Balanced cinematic editorial look").slice(0, 500)}". Keep adjustments intentional and cohesive.`;

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction:
        "You are a senior DI colorist and film editor. You inspect images and output calibrated numeric color grading adjustments that map directly onto a real-time canvas engine. Ranges: exposure/contrast/highlights/shadows/saturation/vibrance/temperature/tint are integers from -100 to 100 (0 is neutral; keep natural edits within ±45 unless a stylized look is requested). fade/vignette/grain/sharpen are 0 to 100. blur is 0 to 20. hue is -180 to 180 (keep 0 unless creative shift is asked). Always explain your colorist reasoning concisely in 1-2 sentences.",
      input: [
        { type: "image", mime_type: finalMime, data: finalData },
        { type: "text", text: userPrompt },
      ],
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            lookName: { type: "string", description: "Short 2-4 word name for the color grade." },
            rationale: { type: "string", description: "1-2 concise sentences explaining why these adjustments fit the image." },
            recommendedCrop: {
              type: "string",
              enum: ["free", "1:1", "4:3", "16:9", "9:16", "4:5", "21:9"],
            },
            suggestedCaption: { type: "string", description: "Short 3-7 word editorial caption matching the frame." },
            adjustments: {
              type: "object",
              properties: {
                exposure: { type: "integer" },
                contrast: { type: "integer" },
                highlights: { type: "integer" },
                shadows: { type: "integer" },
                saturation: { type: "integer" },
                vibrance: { type: "integer" },
                temperature: { type: "integer" },
                tint: { type: "integer" },
                fade: { type: "integer" },
                vignette: { type: "integer" },
                grain: { type: "integer" },
                sharpen: { type: "integer" },
                blur: { type: "integer" },
                hue: { type: "integer" },
              },
              required: [
                "exposure",
                "contrast",
                "highlights",
                "shadows",
                "saturation",
                "vibrance",
                "temperature",
                "tint",
                "fade",
                "vignette",
                "grain",
                "sharpen",
                "blur",
                "hue",
              ],
            },
          },
          required: ["lookName", "rationale", "recommendedCrop", "suggestedCaption", "adjustments"],
        },
      },
      generation_config: { thinking_level: "low" },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: "No grading data was returned by the AI model." });
      return;
    }

    const parsedJson = JSON.parse(rawText) as Record<string, unknown>;
    const recommendedCrop =
      typeof parsedJson.recommendedCrop === "string" && ALLOWED_CROPS.has(parsedJson.recommendedCrop)
        ? parsedJson.recommendedCrop
        : "free";

    res.json({
      lookName: typeof parsedJson.lookName === "string" ? parsedJson.lookName : "Custom Grade",
      rationale: typeof parsedJson.rationale === "string" ? parsedJson.rationale : "",
      recommendedCrop,
      suggestedCaption:
        typeof parsedJson.suggestedCaption === "string" ? parsedJson.suggestedCaption : "",
      adjustments: sanitizeGrade(parsedJson.adjustments as Record<string, unknown> | undefined),
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post("/api/ai/video-plan", async (req, res) => {
  try {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets.",
      });
      return;
    }

    const { frames, instruction, durationSec } = req.body ?? {};
    if (!Array.isArray(frames) || frames.length === 0) {
      res.status(400).json({ error: "At least one sampled video frame is required." });
      return;
    }

    const dur = Math.max(1, Number(durationSec) || 10);
    const inputBlocks: Array<
      | { type: "image"; mime_type: string; data: string }
      | { type: "text"; text: string }
    > = [];

    for (const f of frames.slice(0, 4)) {
      const parsed = stripDataUrl(typeof f?.imageBase64 === "string" ? f.imageBase64 : "");
      if (parsed) {
        const t = Math.max(0, Math.min(dur, Number(f.timeSec) || 0));
        inputBlocks.push({ type: "text", text: `Frame at ${t.toFixed(1)}s:` });
        inputBlocks.push({ type: "image", mime_type: parsed.mimeType, data: parsed.data });
      }
    }

    if (inputBlocks.length === 0) {
      res.status(400).json({ error: "No valid video frames were provided." });
      return;
    }

    inputBlocks.push({
      type: "text",
      text: `Video total duration: ${dur.toFixed(1)} seconds. Creative editing goal: "${String(
        instruction || "Create a cohesive cinematic cut with tasteful color grading and a crisp title card."
      ).slice(0, 500)}". Return a structured edit plan with 2 to 5 timestamped markers inside [0, ${dur.toFixed(1)}], a cohesive color grade, and a short on-screen title card suggestion.`,
    });

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction:
        "You are a film editor and colorist reviewing sampled frames from a video clip. Provide concrete, usable timeline markers (trim_in, trim_out, cut, highlight, title), a concise title card suggestion, and calibrated canvas color adjustments (-100..100 for exposure/contrast/highlights/shadows/saturation/vibrance/temperature/tint, 0..100 for fade/vignette/grain/sharpen, 0..20 for blur, -180..180 for hue).",
      input: inputBlocks,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            title: { type: "string" },
            summary: { type: "string" },
            suggestedTitleCard: { type: "string" },
            adjustments: {
              type: "object",
              properties: {
                exposure: { type: "integer" },
                contrast: { type: "integer" },
                highlights: { type: "integer" },
                shadows: { type: "integer" },
                saturation: { type: "integer" },
                vibrance: { type: "integer" },
                temperature: { type: "integer" },
                tint: { type: "integer" },
                fade: { type: "integer" },
                vignette: { type: "integer" },
                grain: { type: "integer" },
                sharpen: { type: "integer" },
                blur: { type: "integer" },
                hue: { type: "integer" },
              },
              required: [
                "exposure",
                "contrast",
                "highlights",
                "shadows",
                "saturation",
                "vibrance",
                "temperature",
                "tint",
                "fade",
                "vignette",
                "grain",
                "sharpen",
                "blur",
                "hue",
              ],
            },
            markers: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  timeSec: { type: "number" },
                  label: { type: "string" },
                  note: { type: "string" },
                  action: {
                    type: "string",
                    enum: ["trim_in", "trim_out", "cut", "highlight", "title"],
                  },
                },
                required: ["timeSec", "label", "note", "action"],
              },
            },
          },
          required: ["title", "summary", "suggestedTitleCard", "adjustments", "markers"],
        },
      },
      generation_config: { thinking_level: "low" },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: "No edit plan was returned by the AI model." });
      return;
    }

    const parsedJson = JSON.parse(rawText) as Record<string, unknown>;
    const rawMarkers = Array.isArray(parsedJson.markers) ? parsedJson.markers : [];
    const ALLOWED_ACTIONS = new Set(["trim_in", "trim_out", "cut", "highlight", "title"]);
    const markers = rawMarkers.slice(0, 8).map((m: Record<string, unknown>) => ({
      id: `m-${Math.random().toString(36).slice(2, 9)}`,
      timeSec: Math.max(0, Math.min(dur, Number(m.timeSec) || 0)),
      label: typeof m.label === "string" ? m.label.slice(0, 32) : "Marker",
      note: typeof m.note === "string" ? m.note.slice(0, 140) : "",
      action:
        typeof m.action === "string" && ALLOWED_ACTIONS.has(m.action) ? m.action : "highlight",
    }));

    res.json({
      title: typeof parsedJson.title === "string" ? parsedJson.title : "Edit Plan",
      summary: typeof parsedJson.summary === "string" ? parsedJson.summary : "",
      suggestedTitleCard:
        typeof parsedJson.suggestedTitleCard === "string" ? parsedJson.suggestedTitleCard : "",
      adjustments: sanitizeGrade(parsedJson.adjustments as Record<string, unknown> | undefined),
      markers,
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post("/api/ai/caption", async (req, res) => {
  try {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets.",
      });
      return;
    }

    const { imageBase64, tone } = req.body ?? {};
    const parsed = stripDataUrl(typeof imageBase64 === "string" ? imageBase64 : "");
    if (!parsed) {
      res.status(400).json({ error: "A valid image frame is required." });
      return;
    }

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      input: [
        { type: "image", mime_type: parsed.mimeType, data: parsed.data },
        {
          type: "text",
          text: `Write concise overlay copy for this visual in a ${String(tone || "editorial").slice(0, 40)} tone. Keep the headline under 6 words and subtitle under 10 words.`,
        },
      ],
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            headline: { type: "string" },
            subtitle: { type: "string" },
            socialCaption: { type: "string" },
          },
          required: ["headline", "subtitle", "socialCaption"],
        },
      },
      generation_config: { thinking_level: "minimal" },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: "No caption text returned." });
      return;
    }
    res.json(JSON.parse(rawText));
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer } = await import("vite");
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`EUGINE PHOTO AND VIDEO EDITOR server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
