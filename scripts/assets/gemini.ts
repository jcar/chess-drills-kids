// Copied from ../chess-club/scripts/assets/gemini.ts (build time only; never imported by the app).
// A minimal Gemini REST client for build-time assets. Reads GEMINI_API_KEY from
// the environment (loaded from .env.local by run.ts). Never imported by the app.

const BASE = "https://generativelanguage.googleapis.com/v1beta";

function key(): string {
  const k = process.env.GEMINI_API_KEY;
  if (!k) throw new Error("GEMINI_API_KEY is not set. Put it in .env.local.");
  return k;
}

export interface Blob {
  mimeType: string;
  data: Buffer;
}

type Part = { text: string; speech_metadata?: { style: string } } | { inlineData: { mimeType: string; data: string } };

/** Token counts of the last call, for checking real costs against the estimates. */
export let lastUsage: { prompt?: number; output?: number } = {};

async function generate(model: string, parts: Part[], generationConfig: object): Promise<{ blobs: Blob[]; text: string }> {
  const res = await fetch(`${BASE}/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key() },
    body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig }),
  });
  const body = (await res.json()) as {
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    error?: { message: string };
    candidates?: { content?: { parts?: { text?: string; inlineData?: { mimeType: string; data: string } }[] }; finishReason?: string }[];
  };
  if (!res.ok || body.error) throw new Error(`${model}: HTTP ${res.status} ${body.error?.message ?? ""}`.trim());
  lastUsage = { prompt: body.usageMetadata?.promptTokenCount, output: body.usageMetadata?.candidatesTokenCount };
  const out = body.candidates?.[0]?.content?.parts ?? [];
  const blobs = out.filter((p) => p.inlineData).map((p) => ({ mimeType: p.inlineData!.mimeType, data: Buffer.from(p.inlineData!.data, "base64") }));
  const text = out
    .map((p) => p.text ?? "")
    .join("")
    .trim();
  if (!blobs.length) throw new Error(`${model}: no media returned (${body.candidates?.[0]?.finishReason ?? "no candidate"}) ${text.slice(0, 200)}`);
  return { blobs, text };
}

export async function image(model: string, prompt: string, opts: { aspect?: string; size?: "1K" | "2K" | "4K"; refs?: Blob[] }): Promise<Blob> {
  const parts: Part[] = [{ text: prompt }, ...(opts.refs ?? []).map((r) => ({ inlineData: { mimeType: r.mimeType, data: r.data.toString("base64") } }))];
  const { blobs } = await generate(model, parts, { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: opts.aspect ?? "4:3", imageSize: opts.size ?? "2K" } });
  return blobs[0];
}

/**
 * Text to speech. `text` is spoken word for word; `style` says how (it goes in
 * the part's `speech_metadata`, never in the text). Gemini returns WAV, or raw
 * 16-bit PCM from older models, which we wrap as WAV.
 */
export async function speech(model: string, text: string, voiceName: string, style?: string): Promise<Blob> {
  const { blobs } = await generate(model, [style ? { text, speech_metadata: { style } } : { text }], { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } } });
  const b = blobs[0];
  if (b.mimeType.startsWith("audio/L16") || b.mimeType.includes("pcm")) {
    const rate = Number(/rate=(\d+)/.exec(b.mimeType)?.[1] ?? 24000);
    return { mimeType: "audio/wav", data: wav(b.data, rate) };
  }
  return b;
}

export async function music(model: string, prompt: string): Promise<Blob> {
  const { blobs } = await generate(model, [{ text: prompt }], { responseModalities: ["AUDIO"] });
  return blobs[0];
}

export async function listModels(): Promise<string[]> {
  const res = await fetch(`${BASE}/models?pageSize=1000`, { headers: { "x-goog-api-key": key() } });
  const body = (await res.json()) as { models?: { name: string }[]; error?: { message: string } };
  if (!res.ok) throw new Error(`models.list: HTTP ${res.status} ${body.error?.message ?? ""}`);
  return (body.models ?? []).map((m) => m.name.replace(/^models\//, ""));
}

function wav(pcm: Buffer, rate: number): Buffer {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write("WAVE", 8);
  h.write("fmt ", 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); // PCM
  h.writeUInt16LE(1, 22); // mono
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

/** What is actually spoken in a clip, word for word. */
export async function transcribe(model: string, audio: Blob): Promise<string> {
  const { text } = await generateText(model, [
    { text: "Transcribe exactly what is spoken in this audio, word for word. Reply with only the words." },
    { inlineData: { mimeType: audio.mimeType, data: audio.data.toString("base64") } },
  ]);
  return text;
}

async function generateText(model: string, parts: Part[]): Promise<{ text: string }> {
  const res = await fetch(`${BASE}/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key() },
    body: JSON.stringify({ contents: [{ role: "user", parts }] }),
  });
  const body = (await res.json()) as { error?: { message: string }; candidates?: { content?: { parts?: { text?: string }[] } }[] };
  if (!res.ok || body.error) throw new Error(`${model}: HTTP ${res.status} ${body.error?.message ?? ""}`.trim());
  return { text: (body.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("").trim() };
}
