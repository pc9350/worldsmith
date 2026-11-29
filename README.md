# Worldsmith

**[Try it: pc9350.github.io/worldsmith](https://pc9350.github.io/worldsmith/)**

Describe any world, from "a floating monastery above a sea of clouds" to "whales swimming through the sky over a desert", and watch Claude build it in 3D. The world assembles live while Claude is still writing: the terrain rises, then landmarks, forests, lights and weather pop in one by one as each line streams in. Then keep talking to it ("make it night", "add a dragon circling the tower") and it rebuilds.

## How it works

Claude never writes code that runs in your browser. It writes a small scene language, **one JSON object per line**:

```
{"kind":"world","title":"Ember Canyon","sky":{...},"terrain":{"kind":"canyon",...},"camera":{...}}
{"kind":"object","name":"the dragon","shape":"dragon","position":[40,34,0],"animate":{"type":"orbit",...}}
{"kind":"scatter","name":"hoodoos","shape":"pillar","count":24,"radius":110,...}
{"kind":"particles","type":"embers","count":500,...}
```

Because every line is a complete piece of the world, the renderer places each one the moment it arrives, so you watch the world being built instead of waiting for it.

- **`src/spec.ts`**: the scene language plus a validator that coerces every field, since model output is untrusted.
- **`src/ai.ts`**: the prompt that teaches Claude the language, and a line-buffered stream parser.
- **`src/engine.ts`**: the three.js renderer. It handles the gradient sky with a sun disc and stars, procedural terrain (hills, mountains, dunes, islands, canyons, craters) that rises out of the ground, animated water, fog, bloom, shadows, instanced scatters of up to hundreds of objects, particles, and pop-in animation.
- **`src/shapes.ts`**: 35 low-poly shapes, from primitives to houses, lighthouses, windmills with turning blades, and dragons with flapping wings.
- **`src/presets.ts`**: four handcrafted worlds written in the same language.
- **`src/share.ts`**: a whole world compresses into the page link.

## Run it

```bash
npm install
npm run dev
```

The gallery worlds work right away. To forge new worlds, click **API key** and paste an Anthropic API key. It's kept in your browser's local storage and sent only to Anthropic. When the page runs inside Claude (as a published artifact), it uses the viewer's own Claude account instead and needs no key.

`npm run build` produces a static site in `dist/`. `npm run artifact` produces the hosted copy in `artifact/`.
