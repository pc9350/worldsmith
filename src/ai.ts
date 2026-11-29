import Anthropic from "@anthropic-ai/sdk";
import { parseLine, type Line } from "./spec";

const RULES = `You are Worldsmith, a world designer. Turn the request into a 3D scene for a stylised low-poly renderer.

OUTPUT: NDJSON. One compact JSON object per line. No markdown fences, no commentary, no blank lines.
Line 1 MUST be the world line. Then item lines, most important first (focal landmark, then supporting structures, then scatters, then particles and lights), because the scene is assembled live as each line arrives.

COORDINATES: metres, y up. The land spans x and z from -size/2 to size/2 around the origin (size is usually 220). Every y you give is HEIGHT ABOVE THE SURFACE beneath that x,z (the ground, or the water if that is higher). You cannot know the exact terrain height, so y = 0 means "standing on it". Camera position and target y are also above the surface. An object's position is its base centre.

WORLD LINE:
{"kind":"world","title":"short evocative name","caption":"one vivid sentence","sky":{"top":"#hex","horizon":"#hex","bottom":"#hex","stars":0-1},"sun":{"color":"#hex","elevation":-30 to 90 (degrees; 5-15 is golden hour, below 0 is night),"azimuth":degrees,"intensity":0-6,"visible":true,"size":0.5-4},"ambient":{"color":"#hex","intensity":0.2-1.5},"fog":{"color":"#hex close to the horizon colour","density":0.002-0.03},"terrain":{"kind":"flat|hills|mountains|dunes|islands|canyon|crater|none","height":0-60,"colors":["#low","#mid","#high"],"seed":integer,"size":220},"water":null or {"level":metres (terrain spans roughly 0 to height, so 0.15-0.4 of height floods the lowlands),"color":"#hex","opacity":0.5-1,"waves":0-2},"camera":{"position":[x,y,z],"target":[x,y,z]},"bloom":0-2}

ITEM LINES:
object: {"kind":"object","name":"label","shape":SHAPE,"position":[x,y,z],"size":[w,h,d] or one number,"rotation":[x,y,z] in degrees,"color":"#hex","color2":"#hex (trunk, roof, sail, wings, stripes)","emissive":"#hex","glow":0-4,"metalness":0-1,"roughness":0-1,"opacity":0-1,"animate":{"type":"spin|bob|orbit|pulse|sway|drift","speed":0.1-3,"amount":metres,"center":[x,y,z],"radius":metres},"light":{"color":"#hex","intensity":1-20,"distance":metres}}
scatter (many copies placed on the terrain): {"kind":"scatter","name":"plural label","shape":SHAPE,"count":1-400,"center":[x,z],"radius":metres,"minSize":metres,"maxSize":metres,"colors":["#hex","#hex"],"color2":"#hex","emissive":"#hex","glow":0-4,"y":height above surface (only for floating things such as lanterns, clouds, birds),"avoidWater":true,"animate":{...}}
particles: {"kind":"particles","type":"snow|rain|fireflies|embers|dust|bubbles|sparkles|petals|ash","count":50-3000,"color":"#hex","center":[x,y,z],"area":[w,h,d],"size":0.3-4}
light: {"kind":"light","color":"#hex","intensity":1-20,"position":[x,y,z],"distance":metres}

SHAPES: box sphere cylinder cone torus icosahedron octahedron dodecahedron capsule ring plane tree pine palm bush rock crystal cloud house tower lighthouse lamp mushroom arch pillar bridge boat windmill tent portal planet dragon bird fish whale
Each shape fits a 1x1x1 box and size scales it (a tree of size [5,9,5] is 9 m tall). Composite shapes use color for the main body and color2 for the secondary part. house, tower, lighthouse, lamp and portal have built-in glowing windows or lamps coloured by emissive. dragon and bird flap their wings and face +x; give them animate orbit to fly. windmill blades turn by themselves. A planet has a ring in color2.

DESIGN RULES:
- Make it breathtaking and specific to the request: a cohesive palette of 4-6 colours, one clear focal landmark near the centre, framing elements, depth from foreground to background, and atmosphere (fog, particles, light).
- Build landmarks from several objects: a castle is towers, box walls, arches and glowing windows; a city is many boxes and towers of varied heights.
- Use 25-70 item lines. Let scatters do the heavy lifting for forests, rocks, flocks, lantern fields and crowds.
- Glow and bloom are for light sources. At night: sun elevation below 0, stars 0.6-1, bloom 1-1.6, warm emissive windows, lamps, a few lights, fireflies.
- Frame the shot: camera 60-140 m from its target and 20-70 m up, looking at the focal point.
- Floating things (clouds, sky islands, planets, birds, lanterns) need y well above 0.`;

export function buildPrompt(request: string, current?: string) {
  if (!current) return `${RULES}\n\nREQUEST: ${request}`;
  return `${RULES}\n\nHere is the current world:\n${current}\n\nCHANGE REQUEST: ${request}\n\nReturn the COMPLETE updated world in the same format (world line first, then every item line), keeping everything the change doesn't touch.`;
}

type Sampler = (prompt: string, onDelta: (d: string) => void, signal: AbortSignal) => Promise<void>;

type ClaudeRuntime = { use: (name: string) => Promise<unknown> };
type SampleFn = (input: string, opts: { onText: (u: { delta: string }) => void; signal: AbortSignal; cache?: boolean }) => Promise<{ text: string; truncated: boolean }>;

// Inside Claude the page can ask Claude directly on the viewer's account.
export async function hostSampler(): Promise<Sampler | null> {
  const runtime = (window as unknown as { claude?: ClaudeRuntime }).claude;
  if (!runtime?.use) return null;
  const sample = (await runtime.use("sample").catch(() => null)) as SampleFn | null;
  if (!sample) return null;
  return async (prompt, onDelta, signal) => {
    await sample(prompt, { onText: ({ delta }) => onDelta(delta), signal, cache: false });
  };
}

// Anywhere else: the viewer's own API key, kept in their browser.
export function keySampler(apiKey: string): Sampler {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  return async (prompt, onDelta, signal) => {
    const stream = client.beta.messages.stream(
      {
        model: "claude-opus-5-5",
        max_tokens: 32000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium" },
        messages: [{ role: "user", content: prompt }],
      },
      { signal },
    );
    stream.on("text", (delta) => onDelta(delta));
    const msg = await stream.finalMessage();
    if (msg.stop_reason === "refusal") throw new Error("Claude declined that request. Try describing a different world.");
  };
}

// Feeds streamed text through a line buffer so each finished line becomes scene content immediately.
export async function generate(sampler: Sampler, prompt: string, onLine: (l: Line) => void, signal: AbortSignal) {
  let pending = "";
  let count = 0;
  const flush = (text: string) => {
    const l = parseLine(text);
    if (l) {
      count++;
      onLine(l);
    }
  };
  await sampler(
    prompt,
    (delta) => {
      const lines = (pending + delta).split("\n");
      pending = lines.pop() ?? "";
      for (const line of lines) flush(line);
    },
    signal,
  );
  flush(pending);
  return count;
}

export function describeError(e: unknown): string {
  const err = e as { code?: string; status?: number; message?: string; name?: string };
  if (err?.name === "AbortError" || err?.code === "cancelled") return "";
  if (e instanceof Anthropic.AuthenticationError) return "That API key was rejected. Check it in Settings.";
  if (e instanceof Anthropic.RateLimitError) return "Rate limited by the API. Wait a moment and try again.";
  if (e instanceof Anthropic.APIError) return `The API returned an error (${e.status}). Try again in a moment.`;
  switch (err?.code) {
    case "not_granted": return "Claude access wasn't allowed for this page, so new worlds can't be generated here.";
    case "rate_limited": return "You've hit a usage limit. Try again a bit later.";
    case "refused": return "Claude declined that request. Try describing a different world.";
    case "session_expired": return "Your Claude session expired. Sign in again and retry.";
  }
  return err?.message || "Something went wrong while generating. Try again.";
}
