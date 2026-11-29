import { buildPrompt, describeError, generate, hostSampler, keySampler } from "./ai";
import { Engine } from "./engine";
import { PRESETS } from "./presets";
import { decodeText, encodeText } from "./share";
import { fromNdjson, toNdjson, type ItemLine, type Line, type WorldSpec } from "./spec";

const KEY_STORE = "worldsmith.apiKey";
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const engine = new Engine($("scene"));
const promptBox = $<HTMLTextAreaElement>("prompt");
const forgeBtn = $<HTMLButtonElement>("forge");
const statusEl = $("status");
const logEl = $("log");

let current: WorldSpec | null = null;
let fromAI = false; // the current world came from Claude, so "change this world" makes sense
let mode: "new" | "edit" = "new";
let running: AbortController | null = null;
let host: Awaited<ReturnType<typeof hostSampler>> = null;
let hostChecked = false;

const IDEAS = [
  "A floating monastery above a sea of clouds at dawn",
  "A cyberpunk harbour at night with neon towers and rain",
  "A frozen lake village under the northern lights",
  "Whales swimming through the sky over a desert",
  "A volcano island with a lava river and a hidden temple",
  "An enchanted autumn forest with a witch's tower",
  "A tiny planet-sized garden with a windmill and a dragon",
  "The ruins of Atlantis glowing under a stormy sea",
];

// ---- title, log, status ---------------------------------------------------------

function showTitle(title: string, caption: string) {
  const t = $("title"), c = $("caption");
  t.textContent = title;
  c.textContent = caption;
  for (const el of [t, c]) {
    el.classList.remove("fade");
    void el.offsetWidth;
    el.classList.add("fade");
  }
}

function log(label: string, prefix = "+") {
  const row = document.createElement("div");
  const b = document.createElement("b");
  b.textContent = prefix + " ";
  row.append(b, label);
  logEl.append(row);
  const rows = [...logEl.children];
  rows.forEach((r, i) => r.classList.toggle("old", i < rows.length - 4));
  while (logEl.children.length > 9) logEl.firstElementChild!.remove();
}

function clearLog() {
  logEl.replaceChildren();
}

let statusTimer = 0;
function setStatus(text: string, opts: { busy?: boolean; error?: boolean; since?: number } = {}) {
  clearInterval(statusTimer);
  const render = () => {
    statusEl.replaceChildren();
    statusEl.classList.toggle("error", !!opts.error);
    if (opts.busy) statusEl.append(Object.assign(document.createElement("span"), { className: "pulse" }));
    const secs = opts.since ? ` · ${Math.round((performance.now() - opts.since) / 1000)}s` : "";
    statusEl.append(text + secs);
  };
  render();
  if (opts.since) statusTimer = window.setInterval(render, 1000);
}

function setRunning(on: boolean) {
  forgeBtn.textContent = on ? "Stop" : "Forge";
  forgeBtn.classList.toggle("stop", on);
  $("chips").hidden = on || !!promptBox.value.trim();
}

function setMode(m: "new" | "edit") {
  mode = m;
  for (const b of $("mode").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.mode === m));
  promptBox.placeholder = m === "edit" ? "Change something… make it night, add a dragon, flood the valley" : "Describe a world… a floating monastery above a sea of clouds";
}

// ---- loading worlds ---------------------------------------------------------------

// Presets and shared worlds replay piece by piece, the same way a generated world arrives.
async function play(spec: WorldSpec, label?: string) {
  running?.abort();
  const ctl = new AbortController();
  running = ctl;
  clearLog();
  current = { world: spec.world, items: [] };
  engine.setWorld(spec.world);
  showTitle(spec.world.title, spec.world.caption);
  log(`terrain: ${spec.world.terrain.kind}`, "◆");
  await wait(900);
  for (const item of spec.items) {
    if (ctl.signal.aborted) return;
    log(engine.addItem(item));
    current.items.push(item);
    await wait(170);
  }
  if (running === ctl) running = null;
  if (label) setStatus(label);
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---- generation -------------------------------------------------------------------

async function sampler() {
  if (!hostChecked) {
    setStatus("Connecting to Claude…", { busy: true });
    host = await hostSampler();
    hostChecked = true;
  }
  if (host) return host;
  const key = readKey();
  return key ? keySampler(key) : null;
}

async function forge(request: string) {
  const s = await sampler();
  if (!s) {
    setStatus("");
    openKeySheet("To forge new worlds outside Claude, add your Anthropic API key.");
    return;
  }
  const editing = mode === "edit" && current && fromAI;
  const prompt = buildPrompt(request, editing ? toNdjson(current!) : undefined);
  const ctl = new AbortController();
  running?.abort();
  running = ctl;
  setRunning(true);
  const started = performance.now();
  setStatus(editing ? "Claude is reworking the world" : "Claude is imagining your world", { busy: true, since: started });

  let next: WorldSpec | null = null;
  const early: ItemLine[] = [];
  const onLine = (l: Line) => {
    if (ctl.signal.aborted) return;
    if (l.kind === "world") {
      next = { world: l, items: [] };
      current = next;
      fromAI = true;
      clearLog();
      engine.setWorld(l, !editing);
      showTitle(l.title, l.caption);
      log(`terrain: ${l.terrain.kind}`, "◆");
      setStatus("Building", { busy: true, since: started });
      for (const e of early.splice(0)) place(e);
      return;
    }
    if (!next) early.push(l);
    else place(l);
  };
  const place = (item: ItemLine) => {
    log(engine.addItem(item));
    next!.items.push(item);
  };

  try {
    await generate(s, prompt, onLine, ctl.signal);
    const built = next as WorldSpec | null;
    if (!built) throw new Error("Claude's answer didn't contain a world. Try rephrasing.");
    setStatus(`Built ${built.items.length} pieces in ${Math.round((performance.now() - started) / 1000)}s. Try changing something.`);
    $("mode").hidden = false;
    setMode("edit");
    promptBox.value = "";
  } catch (e) {
    const msg = describeError(e);
    setStatus(msg || "Stopped.", { error: !!msg });
  } finally {
    if (running === ctl) running = null;
    setRunning(false);
  }
}

$("composer").addEventListener("submit", (e) => {
  e.preventDefault();
  if (running && forgeBtn.classList.contains("stop")) {
    running.abort();
    return;
  }
  const text = promptBox.value.trim();
  if (text) forge(text);
  else promptBox.focus();
});
promptBox.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    $<HTMLFormElement>("composer").requestSubmit();
  }
});
promptBox.addEventListener("input", () => {
  promptBox.style.height = "auto";
  promptBox.style.height = Math.min(120, promptBox.scrollHeight) + "px";
  $("chips").hidden = !!promptBox.value.trim() || forgeBtn.classList.contains("stop");
});
$("mode").addEventListener("click", (e) => {
  const m = (e.target as HTMLElement).closest("button")?.dataset.mode;
  if (m === "new" || m === "edit") setMode(m);
});

function renderChips() {
  const chips = $("chips");
  chips.replaceChildren();
  for (const idea of [...IDEAS].sort(() => Math.random() - 0.5).slice(0, 3)) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip glass";
    b.textContent = idea;
    b.onclick = () => {
      setMode("new");
      promptBox.value = idea;
      forge(idea);
    };
    chips.append(b);
  }
}

// ---- sheets ---------------------------------------------------------------------

const sheet = $("sheet");
function openSheet(title: string, content: Node, actions: HTMLButtonElement[] = []) {
  $("sheet-title").textContent = title;
  $("sheet-content").replaceChildren(content);
  const close = button("Close", () => (sheet.hidden = true));
  $("sheet-actions").replaceChildren(...actions, close);
  sheet.hidden = false;
}
sheet.addEventListener("click", (e) => {
  if (e.target === sheet) sheet.hidden = true;
});
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") sheet.hidden = true;
});

function button(label: string, onClick: () => void, primary = false) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = primary ? "btn primary" : "btn";
  b.textContent = label;
  b.onclick = onClick;
  return b;
}

function para(text: string) {
  return Object.assign(document.createElement("p"), { textContent: text });
}

$("gallery-btn").onclick = () => {
  const grid = document.createElement("div");
  grid.className = "gallery";
  for (const p of PRESETS) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "card";
    card.innerHTML = "<strong></strong><span></span>";
    card.querySelector("strong")!.textContent = p.spec.world.title;
    card.querySelector("span")!.textContent = p.prompt;
    card.onclick = () => {
      sheet.hidden = true;
      fromAI = false;
      $("mode").hidden = true;
      setMode("new");
      play(p.spec, "A handcrafted world. Describe your own below.");
    };
    grid.append(card);
  }
  const wrap = document.createElement("div");
  wrap.append(para("Worlds written in the same language Claude uses when it builds yours."), grid);
  openSheet("Gallery", wrap);
};

const orbitBtn = $("orbit-btn");
engine.autoRotate = true;
orbitBtn.onclick = () => {
  engine.autoRotate = !engine.autoRotate;
  orbitBtn.setAttribute("aria-pressed", String(engine.autoRotate));
};
// Grabbing the camera stops the slow cinematic orbit.
$("scene").addEventListener("pointerdown", () => {
  engine.autoRotate = false;
  orbitBtn.setAttribute("aria-pressed", "false");
});

$("snap-btn").onclick = () => {
  const img = document.createElement("img");
  img.src = engine.screenshot();
  img.alt = current?.world.title ?? "Worldsmith snapshot";
  const wrap = document.createElement("div");
  wrap.append(img, Object.assign(para("Right-click or long-press the image to save it."), { style: "margin: 10px 0 0" }));
  openSheet(current?.world.title ?? "Snapshot", wrap);
};

$("share-btn").onclick = async () => {
  if (!current) return;
  const code = await encodeText(toNdjson(current));
  history.replaceState(null, "", "#" + code);
  const inClaude = !!(window as unknown as { claude?: unknown }).claude;
  if (inClaude) {
    openSheet("Share this world", para("This world is now saved in the page's link. Use Share › Copy link at the top of this page to send it, and it opens exactly as you see it."));
    return;
  }
  const copy = button("Copy link", () => {
    navigator.clipboard.writeText(location.href).then(
      () => (copy.textContent = "Copied"),
      () => (copy.textContent = "Copy it from the address bar"),
    );
  }, true);
  openSheet("Share this world", para("This world is now saved in the page's link, so whoever opens it sees exactly this world."), [copy]);
};

// ---- API key (outside Claude) ----------------------------------------------------

function readKey() {
  try {
    return localStorage.getItem(KEY_STORE) ?? "";
  } catch {
    return "";
  }
}

function openKeySheet(intro?: string) {
  const wrap = document.createElement("div");
  const input = document.createElement("input");
  input.type = "password";
  input.placeholder = "sk-ant-…";
  input.value = readKey();
  input.setAttribute("aria-label", "Anthropic API key");
  wrap.append(
    para((intro ? intro + " " : "") + "It's stored only in this browser and sent straight to Anthropic. Each world costs a few cents."),
    input,
  );
  const save = button("Save key", () => {
    try {
      if (input.value.trim()) localStorage.setItem(KEY_STORE, input.value.trim());
      else localStorage.removeItem(KEY_STORE);
    } catch {
      // Storage blocked: the key can't be remembered.
    }
    sheet.hidden = true;
    setStatus(input.value.trim() ? "Key saved. Describe a world and press Forge." : "Key removed.");
  }, true);
  openSheet("Your Anthropic API key", wrap, [save]);
  input.focus();
}
$("key-btn").onclick = () => openKeySheet();

// ---- start --------------------------------------------------------------------------

async function start() {
  renderChips();
  const shared = location.hash ? await decodeText(location.hash) : null;
  const spec = shared ? fromNdjson(shared) : null;
  const failed = (e: unknown) => {
    console.error(e instanceof Error ? e.stack : e);
    setStatus("This world couldn't be built. Pick another from the Gallery.", { error: true });
  };
  if (spec) {
    fromAI = true;
    $("mode").hidden = false;
    play(spec, "A shared world. Change it, or describe your own.").catch(failed);
  } else {
    const id = new URLSearchParams(location.search).get("preset");
    play((PRESETS.find((p) => p.id === id) ?? PRESETS[0]).spec).catch(failed);
  }
  // Find out early whether Claude is reachable here, so the key button only shows when needed.
  host = await hostSampler();
  hostChecked = true;
  $("key-btn").hidden = !!host;
}

start();
