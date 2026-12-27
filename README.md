# ModelForge — AI Text-to-CAD Studio

**[▶ Try the live demo](https://aditya1234u5.github.io/modelforge/)**: templates, sliders and exports in your browser. AI generation needs a local setup.

Describe a part in plain English (or drop in a reference photo), get **real parametric OpenSCAD** back, compiled to geometry in the browser by OpenSCAD's WebAssembly build. Every dimension in the generated model is exposed as a slider: moving it rewrites the source and recompiles locally, with no further AI request.

![stack](https://img.shields.io/badge/React%2019-TypeScript-3178c6) ![CAD](https://img.shields.io/badge/OpenSCAD-Manifold%20WASM-ff6b35)

---

## What works

| Area | Behaviour |
| --- | --- |
| Text → CAD | Server calls an OpenAI-compatible Chat Completions API, validates and sanitises the returned OpenSCAD, and sends back `{ name, summary, code, notes }`. |
| Image → CAD | Same pipeline with a vision-capable model and a base64 data URL. |
| Parametric sliders | Variables are extracted from the top of the source (customizer hints like `[40:1:260]` supported). A slider edit rewrites that one literal and recompiles — no AI call. |
| Compile | `@lofcz/openscad-wasm` (Manifold backend) inside a dedicated Web Worker, STL parsed with three.js and rendered Z-up with React Three Fiber. |
| Errors | OpenSCAD's own message is shown verbatim, e.g. `Parser error: syntax error in file /input.scad, line 2`. |
| Export | `.stl` (binary), `.scad` (source), `.dxf` (top-down projection), `.off` (colored mesh with per-face colors). |
| Projects | Create / save / reopen / rename / delete with thumbnails captured from the viewport, plus a 25-entry revision history. |
| Auth | Supabase email/password when configured; otherwise a local single-user mode. |
| Templates | Six real parametric models that compile out of the box: mounting enclosure, spur gear, phone stand, angle bracket, threaded container, revolved vase. |

## ✨ New Features (v2.0)

### OpenSCAD Libraries (MCAD, BOSL, BOSL2)
Popular OpenSCAD libraries are now bundled and automatically loaded when referenced via `use <MCAD/...>` or `include <BOSL2/...>` in your code. No manual setup required.

### Colored Mesh Rendering (OFF Format)
Models using OpenSCAD's `color()` function now render with per-face colors in the viewport. Export as `.off` to preserve colors for downstream tools.

### Smart Parameter Ranges
Slider ranges are now calculated intelligently based on default values (e.g., 94mm → 0–100, 2.7 → 0–10), preventing runaway expansion. Supports customizer hints `// [min:max:step]`.

### Mesh File Imports
Use `import("mesh.stl")` or `import("model.obj")` in your OpenSCAD code. Place mesh files in `public/meshes/` and they'll be auto-loaded.

### Fix with AI
When compilation fails, a "Fix with AI" button appears in the error panel. Click it to have the AI regenerate the model with the error fixed.

### Multi-Provider AI Support
Supports OpenAI, Anthropic (Claude), Google (Gemini), OpenRouter, DeepSeek, and custom OpenAI-compatible endpoints. Configure via `AI_PROVIDER` in `.env`.

### GenCAD Integration (MIT) — Image-to-CAD
**Experimental:** Use [GenCAD](https://github.com/ferdous-alam/GenCAD) from MIT for image-to-CAD generation. GenCAD is a research model that generates **parametric CAD command sequences** (not just meshes) using transformer-based contrastive learning and diffusion priors.

- Generates full CAD programs with parameter history
- Uses B-rep (Boundary Representation) for true CAD accuracy
- Runs as a separate Docker microservice (requires GPU)
- Enable with `GENCAD_URL` in `.env`

### text-to-cad Integration (earthtojake/text-to-cad) — Advanced CAD
**Experimental:** Use [text-to-cad](https://github.com/earthtojake/text-to-cad) for advanced CAD generation with build123d + OpenCASCADE. Provides true B-rep CAD with manufacturing analysis, FEA, PCB design, and more.

- True B-rep CAD (STEP, STL, 3MF, GLB) via build123d + OpenCASCADE
- Manufacturing checks (machining, molding, bending, 3D printing)
- FEA stress analysis with CalculiX
- Engineering drawings (PDF with dimensions)
- PCB design (KiCad schematics/boards)
- 3D printing slicing (OrcaSlicer + Bambu)
- Photoreal renders (Blender)
- Robot descriptions (URDF/MJCF)
- SendCutSend manufacturing checks
- Enable with `TEXT_TO_CAD_URL` in `.env`

## Requirements

- Node.js 20+
- npm 10+
- No GPU or native CAD toolchain — OpenSCAD runs as WebAssembly.

## Install

### Option 1: Local Development (Recommended)
```bash
npm install          # postinstall copies openscad.wasm into public/
cp .env.example .env # then edit .env (AI key and/or Supabase keys)
npm run dev          # API on http://127.0.0.1:8787, UI on http://127.0.0.1:5180
```

### Option 2: Docker (Production + GenCAD)
```bash
# Build and start ModelForge + GenCAD
docker-compose up -d --build

# Check logs
docker-compose logs -f
```

Open <http://127.0.0.1:5180>. Without any keys the app still runs: the CAD engine, templates, sliders, editor, exports and project storage all work locally; only generation is disabled and the UI says so.

### GenCAD Setup (for Image-to-CAD)
```bash
# Build GenCAD service
cd gencad-service
docker build -t gencad:latest .

# Download checkpoints (~7GB, first run only)
docker run --rm -it --gpus all \
  -v $(pwd)/data:/app/data \
  gencad:latest /app/download_checkpoints.sh

# Run GenCAD service
docker run -d --gpus all \
  -p 8000:8000 \
  -v $(pwd)/data:/app/data \
  --name gencad \
  gencad:latest
```
Then add `GENCAD_URL=http://localhost:8000` to `.env` and restart ModelForge API.

### text-to-cad Setup (for Advanced CAD)
```bash
# Build text-to-cad service
cd text-to-cad-service
docker build -t text-to-cad:latest .

# Run text-to-cad service (requires GPU)
docker run -d --gpus all \
  -p 8001:8001 \
  -v $(pwd)/data:/app/models \
  --name text-to-cad \
  text-to-cad:latest
```
Then add `TEXT_TO_CAD_URL=http://localhost:8001` to `.env` and restart ModelForge API.

## Configuring AI generation

The key is read by the Express server only — it is never bundled or sent to the browser.

### Quick setup (OpenAI-compatible)
```ini
AI_PROVIDER=openai          # openai, anthropic, google, openrouter, deepseek, custom
AI_API_KEY=sk-...
AI_MODEL=gpt-4o-mini
AI_VISION_MODEL=gpt-4o      # must accept images; defaults to AI_MODEL
AI_JSON_MODE=true           # set false if the provider rejects response_format
```

### Provider-specific examples

**OpenAI (default)**
```ini
AI_PROVIDER=openai
AI_API_KEY=sk-...
AI_MODEL=gpt-4o-mini
AI_VISION_MODEL=gpt-4o
```

**Anthropic (Claude)**
```ini
AI_PROVIDER=anthropic
ANTHROPIC_API_KEY=sk-ant-...
AI_MODEL=claude-3-5-sonnet-20241022
AI_VISION_MODEL=claude-3-5-sonnet-20241022
AI_JSON_MODE=false          # Anthropic doesn't use JSON mode
```

**Google (Gemini) — free tier available**
```ini
AI_PROVIDER=google
GOOGLE_API_KEY=<key from https://aistudio.google.com/apikey>
AI_MODEL=gemini-1.5-flash
AI_VISION_MODEL=gemini-1.5-flash
AI_JSON_MODE=true
```

**OpenRouter**
```ini
AI_PROVIDER=openrouter
OPENROUTER_API_KEY=sk-or-...
AI_MODEL=anthropic/claude-3.5-sonnet
AI_VISION_MODEL=anthropic/claude-3.5-sonnet
```

**DeepSeek**
```ini
AI_PROVIDER=deepseek
AI_API_KEY=sk-...
AI_MODEL=deepseek-chat
AI_VISION_MODEL=deepseek-chat
```

**Custom OpenAI-compatible (Ollama, etc.)**
```ini
AI_PROVIDER=custom
AI_API_KEY=sk-...
AI_BASE_URL=http://127.0.0.1:11434/v1
AI_MODEL=llama3.1
AI_VISION_MODEL=llama3.1
```

### GenCAD (MIT) — Image-to-CAD (Experimental)
```ini
GENCAD_URL=http://localhost:8000
```
Requires separate Docker service with GPU. See [gencad-service/README.md](gencad-service/README.md) for setup.

### text-to-cad (earthtojake/text-to-cad) — Advanced CAD (Experimental)
```ini
TEXT_TO_CAD_URL=http://localhost:8001
```
Requires separate Docker service with GPU. See [text-to-cad-service/README.md](text-to-cad-service/README.md) for setup.

Enables advanced CAD features:
- True B-rep CAD (STEP, STL, 3MF, GLB) via build123d + OpenCASCADE
- Manufacturing checks (machining, molding, bending, 3D printing)
- FEA stress analysis with CalculiX
- Engineering drawings (PDF with dimensions)
- PCB design (KiCad schematics/boards)
- 3D printing slicing (OrcaSlicer + Bambu)
- Photoreal renders (Blender)
- Robot descriptions (URDF/MJCF)
- SendCutSend manufacturing checks

Restart the API after editing `.env`. If the key is missing, `POST /api/ai/generate` returns `503` with a setup hint.

### Using a free Gemini API key

Google's Gemini API exposes an OpenAI-compatible endpoint, and its free tier is enough for this app:

```ini
AI_API_KEY=<key from https://aistudio.google.com/apikey>
AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
AI_MODEL=gemini-3.5-flash-lite
AI_VISION_MODEL=gemini-3.5-flash-lite
AI_JSON_MODE=true
```

Notes: the key works for both text and image generation because Gemini is multimodal. Free-tier model availability moves around — `gemini-3.8-flash` and `gemini-4-hydrogen` answered `503 UNAVAILABLE` (overloaded) while `gemini-3.5-flash-lite` returned in 2–4 s and honoured `response_format: json_object`; `gemini-2.5-flash` returns 404 for new keys. If a model is missing, pick another from AI Studio. Free-tier quotas are per model and per project, so sliders, templates and exports cost nothing; only **Generate** and **Reconstruct model** call the API. `GET /api/health` reports `ai.configured` and the model names, and **Settings → Settings & diagnostics** in the UI shows the same state.

### Using a DeepSeek API key

DeepSeek is also OpenAI-compatible. As of 2026-11-30 its catalogue is `deepseek-v4-pro` (text) and `deepseek-flash` (text **and** images):

```ini
AI_API_KEY=sk-...
AI_BASE_URL=https://api.deepseek.com/v1
AI_MODEL=deepseek-v4-pro
AI_VISION_MODEL=deepseek-flash
AI_JSON_MODE=true
```

DeepSeek is prepaid: a key can authenticate (`GET /v1/models` → 200) while every completion returns `402 Insufficient Balance` until the account is funded at <https://platform.deepseek.com/top_up>. The API surfaces that as `402 ai_payment_required` with a plain-language message in the UI instead of a generic provider error. Check the balance with:

```bash
curl -H "Authorization: Bearer $AI_API_KEY" https://api.deepseek.com/user/balance
```

Restart the API after editing `.env`. If the key is missing, `POST /api/ai/generate` returns `503` with a setup hint instead of a fake model — by design.

## Configuring Supabase (accounts + cloud saves)

1. Create a project at supabase.com.
2. Run [`supabase/schema.sql`](supabase/schema.sql) in the SQL editor. It creates `projects` and `project_versions` with row-level security keyed on `auth.uid()`.
3. Fill in `.env`:

```ini
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_ANON_KEY=...            # public
SUPABASE_SERVICE_ROLE_KEY=...    # server only, never expose
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=...
```

4. In Supabase → Authentication → URL configuration, add `http://127.0.0.1:5180` (and your deployed origin) as a redirect/site URL.
5. Restart `npm run dev`. The sidebar switches from “LOCAL MODE” to the account menu.

How authorisation works: the browser authenticates with the anon key and sends its JWT; the API verifies it with Supabase, then reads and writes through the service-role client with the verified `user.id`. Client-supplied user IDs are never trusted.

### Local mode

With no Supabase variables the API stores everything in `data/local-projects.json` (git-ignored) and reports `mode: "local"`, user `local-user`. It is a real persistence layer, not a stub — but it is single-user and not for deployment.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | API (`tsx watch`) + Vite dev server together. |
| `npm run build` | Typecheck, then production bundle into `dist/`. |
| `npm start` | Run the API only (serve `dist/` behind it with your host of choice). |
| `npm run verify` | 14 unit checks (parameter parsing/rewriting, sanitiser, prompts, AI normalisation) **plus** a real OpenSCAD compile, DXF projection and error capture in Node. |
| `npm run verify:templates` | Compiles all six shipped templates with the real WASM engine. |
| `npm run dev:web` / `dev:api` | Run either half alone. |

## Architecture

```
Browser
  App.tsx ── prompt / image ──► POST /api/ai/generate (JWT optional)
   │                                    │
   │                                    ▼
   │                          server/lib/ai.ts  ── OpenAI-compatible API
   │                          server/lib/validate.ts (sanitise SCAD, reject
   │                                              import/surface/use/include)
   │◄────────── { name, code, notes }
   │
   ├─ lib/parameters.ts  extract variables + ranges from the source
   ├─ hooks/useCadCompiler.ts ──► workers/openscad.worker.ts
   │                                  fresh OpenSCAD instance per compile
   │                                  (cached WebAssembly.Module), fetch /openscad.wasm
   │◄──── STL bytes ──► lib/stl parse ──► three.js viewport
   └─ /api/projects ──► server/lib/store.ts ──► Supabase or data/local-projects.json
```

**Why a fresh instance per compile:** the Emscripten build aborts when `callMain` is rerun on the same instance. The worker caches the compiled `WebAssembly.Module` and instantiates cheaply per request.

**Why DXF needs a wrapper:** OpenSCAD can only export DXF for 2D geometry. The worker wraps the model in a module and applies `projection()` so any solid yields a top-down outline; `use`/`include` lines stay at file scope.

**Why Vite excludes the package from dep optimisation:** the optimiser rewrites the package's `new URL('./openscad.wasm', import.meta.url)`, which breaks the dev worker. `vite.config.ts` lists it under `optimizeDeps.exclude`.

## Project layout

```
server/           Express API: env, auth, AI, validation, storage, routes
supabase/         schema.sql (RLS policies, tables, updated_at trigger)
src/
  App.tsx         workspace state: code, params, project, exports, dialogs
  components/     layout, viewport, panels, editor, dialogs, ui primitives
  hooks/          useCadCompiler (worker lifecycle + timeout), useProjectList
  lib/            api client, parameters, templates, download, thumbnail, utils
  templates/      six parametric .scad models
  workers/        OpenSCAD WebAssembly worker
scripts/          copy-wasm, verify (unit), verify-openscad, verify-templates
```

## Known limitations

- **DXF** is a top-down projection of the solid, not a true 2D drawing with dimensions. Geometry hidden under overhangs is not represented.
- **Image to CAD** infers a single viewpoint; internal features and true scale cannot be recovered. Treat it as a starting point.
- **Compile limits**: very high `$fn` or heavy boolean models can take seconds; the worker enforces a 45 s timeout and restarts itself.
- **No font/text support**: the WASM bundle ships without the font table, so generated models avoid `text()`.
- **Bundle size**: OpenSCAD's WASM is ~11 MB and is served uncompressed from `public/openscad.wasm`. The production build additionally emits the upstream package's font/MCAD assets and a duplicate hashed copy of the wasm (Vite follows the package's `import.meta.url`); they are not fetched at runtime but do sit in `dist/`.
- **Local mode** is single-user and unauthenticated — intended for development.
- Generated code is sanitised but still **review dimensions before manufacturing**; there is no tolerance, material or printability analysis.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Viewport says “The CAD engine crashed” right after changing config | Stop the dev server, delete `node_modules/.vite`, restart, then hard-reload the tab. |
| `Could not load the OpenSCAD engine (HTTP 404)` | Run `npm run postinstall` (or `node scripts/copy-wasm.mjs`); `public/openscad.wasm` should exist. |
| Generation returns 503 | `AI_API_KEY` is missing — see [Configuring AI generation](#configuring-ai-generation). |
| Projects empty after switching to Supabase | Check the schema was applied and that the server log says `Storage: Supabase`. |
| Sliders do nothing on a generated model | The model has no top-level assignments at the file scope. Ask for variables explicitly, e.g. “expose diameter, height and wall thickness as variables”. |

## Verified

Performed against this build:

- `npm run verify` — 14 unit checks + real STL compile (58–208 ms), second fresh instance, parameter recompile, DXF for 2D and for a 3D projection, syntax-error capture.
- `npm run verify:templates` — all six templates compile (36 KB–1.79 MB of STL).
- `npm run build` and `tsc --noEmit` — clean.
- In Chromium: initial model compiles (120 × 80 × 43 mm, 1,964 triangles); slider change recompiles without an AI call; Enter and blur both commit; templates load (gear 52.8 × 52.8 × 16 mm, 2,948 triangles); invalid SCAD surfaces OpenSCAD's parser error; STL (144.0 KB), DXF (10.4 KB) and SCAD exports produce real files; save/reopen/rename/delete against the API with thumbnails and revision history; wireframe/orthographic/grid/axes/reset toggles; image and settings dialogs.

Not verified: generation against a live LLM (no key available here), Supabase sign-in and multi-user isolation (no project available), printing exported meshes.

## Generation pipeline and controls

- After generating from text, the app compiles the model, sends compile errors back to the AI (up to 2 repairs), then checks four rendered views with the vision model. This adds up to 3 AI calls per generation (usually 1).
- Bundled BOSL2, BOSL and MCAD libraries can be used through `include <...>` / `use <...>`.
- Parameter comments create controls: `// [min:step:max]` slider, `// [a, b]` dropdown, `true`/`false` checkbox, `/* [Group] */` section.
- `npm run eval` runs 10 test prompts and reports how many compile on the first try.

## Updating the live demo

To rebuild it: `VITE_DEMO=true npx vite build --base=/modelforge/`, then publish `dist/` to the `gh-pages` branch.
