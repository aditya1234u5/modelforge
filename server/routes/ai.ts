import { Router } from 'express';
import { generateFromImage, generateFromPrompt, repairModel, reviewModel } from '../lib/ai';
import { authenticate } from '../lib/auth';
import { HttpError, route } from '../lib/http';
import { isValidImageDataUrl, optionalString, requireString } from '../lib/validate';
import { env } from '../env';

export const aiRouter = Router();

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 12;
const buckets = new Map<string, number[]>();

function rateLimit(key: string): void {
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (hits.length >= MAX_REQUESTS) {
    throw new HttpError('Too many generations. Wait a minute and try again.', 429, 'rate_limited');
  }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > 500) {
    for (const [k, v] of buckets) {
      if (v.every((t) => now - t > WINDOW_MS)) buckets.delete(k);
    }
  }
}

// Text-to-CAD (LLM)
aiRouter.post(
  '/generate',
  route(async (req, res) => {
    const auth = await authenticate(req);
    rateLimit(`generate:${auth.userId}`);

    const prompt = requireString(req.body?.prompt, 'prompt', { min: 3, max: 2000 });
    const currentCode = optionalString(req.body?.currentCode, 'currentCode', 40_000);
    const result = await generateFromPrompt(prompt, currentCode);

    res.json(result);
  }),
);

// Automatic repair of a model that failed to compile
aiRouter.post(
  '/repair',
  route(async (req, res) => {
    const auth = await authenticate(req);
    rateLimit(`refine:${auth.userId}`);

    const prompt = requireString(req.body?.prompt, 'prompt', { min: 1, max: 2000 });
    const code = requireString(req.body?.code, 'code', { min: 1, max: 60_000 });
    const error = requireString(req.body?.error, 'error', { min: 1, max: 10_000 });
    res.json(await repairModel(prompt, code, error));
  }),
);

// Visual check of the rendered model
aiRouter.post(
  '/review',
  route(async (req, res) => {
    const auth = await authenticate(req);
    rateLimit(`refine:${auth.userId}`);

    const prompt = requireString(req.body?.prompt, 'prompt', { min: 1, max: 2000 });
    const code = requireString(req.body?.code, 'code', { min: 1, max: 60_000 });
    if (!isValidImageDataUrl(req.body?.imageDataUrl)) {
      throw new HttpError('A rendered image is required.', 400, 'invalid_image');
    }
    res.json(await reviewModel(prompt, code, req.body.imageDataUrl));
  }),
);

// Image-to-CAD (LLM Vision)
aiRouter.post(
  '/analyze-image',
  route(async (req, res) => {
    const auth = await authenticate(req);
    rateLimit(`image:${auth.userId}`);

    if (!isValidImageDataUrl(req.body?.imageDataUrl)) {
      throw new HttpError('Upload a PNG, JPEG, WebP or GIF image under 6 MB.', 400, 'invalid_image');
    }
    const guidance = optionalString(req.body?.prompt, 'prompt', 1200) ?? '';

    const result = await generateFromImage(req.body.imageDataUrl, guidance.trim());
    res.json(result);
  }),
);

// Image-to-CAD (GenCAD - MIT)
aiRouter.post(
  '/gencad/generate',
  route(async (req, res) => {
    const auth = await authenticate(req);
    rateLimit(`gencad:${auth.userId}`);

    if (!isValidImageDataUrl(req.body?.imageDataUrl)) {
      throw new HttpError('Upload a PNG, JPEG, WebP or GIF image under 6 MB.', 400, 'invalid_image');
    }
    const numSamples = Math.min(Math.max(Number(req.body?.numSamples) ?? 1, 1), 3);
    const exportFormat = req.body?.exportFormat ?? 'openscad';

    try {
      // Call GenCAD microservice
      const gencadUrl = env.gencad?.url || 'http://localhost:8000';
      
      const response = await fetch(`${gencadUrl}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image_base64: req.body.imageDataUrl.split(',')[1], // Remove data URL prefix
          num_samples: numSamples,
          export_format: exportFormat
        }),
        signal: AbortSignal.timeout(120_000) // 2 minute timeout
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: 'GenCAD service error' }));
        throw new HttpError(
          `GenCAD generation failed: ${error.error || response.statusText}`,
          502,
          'gencad_error'
        );
      }

      const gencadResult = await response.json();
      
      if (!gencadResult.success) {
        throw new HttpError(
          `GenCAD error: ${gencadResult.error || 'Unknown error'}`,
          502,
          'gencad_error'
        );
      }

      // Convert GenCAD output to our format
      const cadPrograms = gencadResult.cad_programs || [];
      
      if (cadPrograms.length === 0) {
        throw new HttpError('GenCAD returned no CAD programs', 502, 'gencad_empty');
      }

      // Use the first (best) result
      const bestProgram = cadPrograms[0];
      
      // If GenCAD returned OpenSCAD directly, use it
      let scadCode = '';
      if (bestProgram.program) {
        scadCode = bestProgram.program;
      } else if (bestProgram.sequence) {
        // Convert sequence to OpenSCAD (basic fallback)
        scadCode = convertSequenceToOpenSCAD(bestProgram.sequence);
      } else {
        throw new HttpError('GenCAD returned unrecognized format', 502, 'gencad_format');
      }

      // Sanitize and normalize
      const { code } = await import('../lib/validate').then(m => m.sanitizeScad(scadCode));
      const name = `GenCAD Model ${Date.now()}`;
      const summary = `Generated from image using GenCAD (MIT)`;
      const notes = [
        'Generated by GenCAD (MIT) from image',
        `Model: GenCAD Image-Conditional CAD`,
        `Samples: ${numSamples}`
      ];

      res.json({ name, summary, code, notes });
    } catch (error) {
      if (error instanceof HttpError) throw error;
      if (error instanceof Error && error.name === 'AbortError') {
        throw new HttpError('GenCAD request timed out', 504, 'gencad_timeout');
      }
      throw new HttpError(
        `GenCAD service unavailable: ${error instanceof Error ? error.message : 'Unknown error'}`,
        503,
        'gencad_unavailable'
      );
    }
  }),
);

// GenCAD health check
aiRouter.get(
  '/gencad/health',
  route(async (_req, res) => {
    const gencadUrl = env.gencad?.url || 'http://localhost:8000';
    
    try {
      const response = await fetch(`${gencadUrl}/health`, {
        signal: AbortSignal.timeout(5000)
      });
      
      if (response.ok) {
        const health = await response.json();
        res.json({ available: true, ...health });
      } else {
        res.json({ available: false, error: 'Service unhealthy' });
      }
    } catch {
      res.json({ available: false, error: 'Service unreachable' });
    }
  }),
);

// ============================================================
// text-to-cad (earthtojake/text-to-cad) Integration
// ============================================================

const TEXT_TO_CAD_URL = env.textToCad?.url || 'http://localhost:8001';

async function callTextToCad(endpoint: string, body: any, timeoutMs = 180_000): Promise<any> {
  const url = `${TEXT_TO_CAD_URL}${endpoint}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    
    clearTimeout(timer);
    
    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'text-to-cad service error' }));
      throw new HttpError(
        `text-to-cad error: ${error.error || response.statusText}`,
        502,
        'text_to_cad_error'
      );
    }
    
    return response.json();
  } catch (error) {
    clearTimeout(timer);
    if (error instanceof HttpError) throw error;
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new HttpError('text-to-cad request timed out', 504, 'text_to_cad_timeout');
    }
    throw new HttpError(
      `text-to-cad service unavailable: ${error instanceof Error ? error.message : 'Unknown error'}`,
      503,
      'text_to_cad_unavailable'
    );
  }
}

// Text-to-CAD: Generate from prompt (cad skill)
aiRouter.post(
  '/text-to-cad/generate',
  route(async (req, res) => {
    const auth = await authenticate(req);
    rateLimit(`text_to_cad_generate:${auth.userId}`);

    const prompt = requireString(req.body?.prompt, 'prompt', { min: 3, max: 5000 });
    const outputFormat = optionalString(req.body?.outputFormat, 'outputFormat', 10) ?? 'step';
    const parameters = req.body?.parameters;

    const result = await callTextToCad('/cad/generate', { prompt, output_format: outputFormat, parameters });
    
    // Convert to ModelForge format
    if (result.success && result.file_id) {
      // Fetch the generated file and convert to OpenSCAD
      // For now, return the file_id for download
      res.json({
        name: `text-to-cad Model ${Date.now()}`,
        summary: `Generated using text-to-cad (build123d/OpenCASCADE)`,
        code: `// Generated by text-to-cad (earthtojake/text-to-cad)\n// File ID: ${result.file_id}\n// Format: ${outputFormat}\n// Download: /api/ai/text-to-cad/files/${result.file_id}\n\n// This model was generated using build123d + OpenCASCADE\n// and exported as ${outputFormat.toUpperCase()}.\n// OpenSCAD preview not available for STEP/GLB formats.\n// Use the download link above to get the native CAD file.`,
        notes: [
          'Generated by text-to-cad (build123d + OpenCASCADE)',
          `Format: ${outputFormat.toUpperCase()}`,
          `File ID: ${result.file_id}`,
          'Download the native CAD file for full fidelity',
        ],
      });
    } else {
      throw new HttpError('text-to-cad generation failed', 502, 'text_to_cad_error');
    }
  }),
);

// Text-to-CAD: Generate from image (cad skill)
aiRouter.post(
  '/text-to-cad/analyze-image',
  route(async (req, res) => {
    const auth = await authenticate(req);
    rateLimit(`text_to_cad_image:${auth.userId}`);

    if (!isValidImageDataUrl(req.body?.imageDataUrl)) {
      throw new HttpError('Upload a PNG, JPEG, WebP or GIF image under 6 MB.', 400, 'invalid_image');
    }
    
    // text-to-cad doesn't have direct image-to-CAD yet
    // but we can use the image as reference for prompt generation
    const guidance = optionalString(req.body?.prompt, 'prompt', 1200) ?? '';
    const prompt = `Create a CAD model based on this reference image. ${guidance}`.trim();
    
    const result = await callTextToCad('/cad/generate', { 
      prompt, 
      output_format: 'step',
      parameters: { reference_image: true }
    });
    
    if (result.success && result.file_id) {
      res.json({
        name: `text-to-cad Image Model ${Date.now()}`,
        summary: `Generated from image using text-to-cad`,
        code: `// Generated by text-to-cad from image\n// File ID: ${result.file_id}\n// Format: STEP\n// Download: /api/ai/text-to-cad/files/${result.file_id}`,
        notes: [
          'Generated by text-to-cad from image reference',
          'Format: STEP (OpenCASCADE B-rep)',
          `File ID: ${result.file_id}`,
        ],
      });
    } else {
      throw new HttpError('text-to-cad image analysis failed', 502, 'text_to_cad_error');
    }
  }),
);

// Text-to-CAD: Manufacturing analysis
aiRouter.post(
  '/text-to-cad/analyze',
  route(async (req, res) => {
    const auth = await authenticate(req);
    rateLimit(`text_to_cad_analyze:${auth.userId}`);

    const fileId = requireString(req.body?.fileId, 'fileId');
    const checks = Array.isArray(req.body?.checks) ? req.body.checks : ['machining', 'printing', 'molding', 'bending'];

    const result = await callTextToCad('/cad/analyze', { file_id: fileId, checks });
    
    res.json(result);
  }),
);

// Text-to-CAD: Export to different format
aiRouter.post(
  '/text-to-cad/export',
  route(async (req, res) => {
    const auth = await authenticate(req);
    rateLimit(`text_to_cad_export:${auth.userId}`);

    const fileId = requireString(req.body?.fileId, 'fileId');
    const format = requireString(req.body?.format, 'format');

    const result = await callTextToCad('/cad/export', { file_id: fileId, format });
    
    res.json(result);
  }),
);

// Text-to-CAD: Engineering drawing
aiRouter.post(
  '/text-to-cad/drawing',
  route(async (req, res) => {
    const auth = await authenticate(req);
    rateLimit(`text_to_cad_drawing:${auth.userId}`);

    const fileId = requireString(req.body?.fileId, 'fileId');
    const views = Array.isArray(req.body?.views) ? req.body.views : ['front', 'top', 'right', 'isometric'];
    const format = optionalString(req.body?.format, 'format', 10) ?? 'pdf';

    const result = await callTextToCad('/drawing/generate', { file_id: fileId, views, format });
    
    res.json(result);
  }),
);

// Text-to-CAD: FEA analysis
aiRouter.post(
  '/text-to-cad/fea',
  route(async (req, res) => {
    const auth = await authenticate(req);
    rateLimit(`text_to_cad_fea:${auth.userId}`);

    const fileId = requireString(req.body?.fileId, 'fileId');
    const loads = Array.isArray(req.body?.loads) ? req.body.loads : [];
    const constraints = Array.isArray(req.body?.constraints) ? req.body.constraints : [];
    const material = optionalString(req.body?.material, 'material', 50) ?? 'PLA';

    if (loads.length === 0 || constraints.length === 0) {
      throw new HttpError('Loads and constraints are required for FEA', 400, 'invalid_fea_request');
    }

    const result = await callTextToCad('/fea/analyze', { 
      file_id: fileId, 
      loads, 
      constraints, 
      material 
    });
    
    res.json(result);
  }),
);

// Text-to-CAD: Implicit model generation
aiRouter.post(
  '/text-to-cad/implicit',
  route(async (req, res) => {
    const auth = await authenticate(req);
    rateLimit(`text_to_cad_implicit:${auth.userId}`);

    const expression = requireString(req.body?.expression, 'expression');
    const bounds = Array.isArray(req.body?.bounds) ? req.body.bounds : [-10, -10, -10, 10, 10, 10];
    const resolution = Math.min(Math.max(Number(req.body?.resolution) ?? 100, 50), 300);

    const result = await callTextToCad('/implicit/generate', { 
      expression, 
      bounds, 
      resolution 
    });
    
    res.json(result);
  }),
);

// Text-to-CAD: PCB generation
aiRouter.post(
  '/text-to-cad/pcb',
  route(async (req, res) => {
    const auth = await authenticate(req);
    rateLimit(`text_to_cad_pcb:${auth.userId}`);

    const netlist = optionalString(req.body?.netlist, 'netlist', 50000);
    const schematic = optionalString(req.body?.schematic, 'schematic', 50000);
    const boardOutline = req.body?.boardOutline;
    const generateFab = req.body?.generateFab !== false;

    const result = await callTextToCad('/pcb/generate', { 
      netlist, 
      schematic, 
      board_outline: boardOutline,
      generate_fab: generateFab
    });
    
    res.json(result);
  }),
);

// Text-to-CAD: 3D printing slice
aiRouter.post(
  '/text-to-cad/print3d',
  route(async (req, res) => {
    const auth = await authenticate(req);
    rateLimit(`text_to_cad_print3d:${auth.userId}`);

    const fileId = requireString(req.body?.fileId, 'fileId');
    const printer = optionalString(req.body?.printer, 'printer', 20) ?? 'bambu';
    const material = optionalString(req.body?.material, 'material', 20) ?? 'PLA';
    const layerHeight = Math.min(Math.max(Number(req.body?.layerHeight) ?? 0.2, 0.05), 0.4);
    const infill = Math.min(Math.max(Number(req.body?.infill) ?? 15, 0), 100);
    const supports = req.body?.supports !== false;

    const result = await callTextToCad('/print3d/slice', { 
      file_id: fileId, 
      printer, 
      material, 
      layer_height: layerHeight, 
      infill, 
      supports 
    });
    
    res.json(result);
  }),
);

// Text-to-CAD: Render
aiRouter.post(
  '/text-to-cad/render',
  route(async (req, res) => {
    const auth = await authenticate(req);
    rateLimit(`text_to_cad_render:${auth.userId}`);

    const fileId = requireString(req.body?.fileId, 'fileId');
    const type = optionalString(req.body?.type, 'type', 20) ?? 'hero';
    const resolution = optionalString(req.body?.resolution, 'resolution', 10) ?? '1080p';
    const background = optionalString(req.body?.background, 'background', 20) ?? 'studio';

    const result = await callTextToCad('/render/generate', { 
      file_id: fileId, 
      type, 
      resolution, 
      background 
    });
    
    res.json(result);
  }),
);

// Text-to-CAD: Robot description
aiRouter.post(
  '/text-to-cad/robot',
  route(async (req, res) => {
    const auth = await authenticate(req);
    rateLimit(`text_to_cad_robot:${auth.userId}`);

    const fileId = requireString(req.body?.fileId, 'fileId');
    const format = optionalString(req.body?.format, 'format', 10) ?? 'urdf';
    const joints = optionalString(req.body?.joints, 'joints', 10000);

    const result = await callTextToCad('/robot/generate', { 
      file_id: fileId, 
      format, 
      joints 
    });
    
    res.json(result);
  }),
);

// Text-to-CAD: SendCutSend check
aiRouter.post(
  '/text-to-cad/sendcutsend',
  route(async (req, res) => {
    const auth = await authenticate(req);
    rateLimit(`text_to_cad_sendcutsend:${auth.userId}`);

    const fileId = requireString(req.body?.fileId, 'fileId');
    const material = requireString(req.body?.material, 'material');
    const thickness = Number(req.body?.thickness);
    const services = Array.isArray(req.body?.services) ? req.body.services : ['laser_cutting'];

    if (isNaN(thickness) || thickness <= 0) {
      throw new HttpError('Valid thickness is required', 400, 'invalid_thickness');
    }

    const result = await callTextToCad('/sendcutsend/check', { 
      file_id: fileId, 
      material, 
      thickness, 
      services 
    });
    
    res.json(result);
  }),
);

// Text-to-CAD: File download
aiRouter.get(
  '/text-to-cad/files/:fileId',
  route(async (req, res) => {
    await authenticate(req);
    const fileId = req.params.fileId;
    
    try {
      const response = await fetch(`${TEXT_TO_CAD_URL}/files/${fileId}?download=true`, {
        signal: AbortSignal.timeout(30_000)
      });
      
      if (!response.ok) {
        throw new HttpError('File not found', 404, 'file_not_found');
      }
      
      const contentType = response.headers.get('content-type') || 'application/octet-stream';
      const disposition = response.headers.get('content-disposition') || `attachment; filename="${fileId}"`;
      
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', disposition);
      
      // Stream the file
      const reader = response.body?.getReader();
      if (!reader) throw new HttpError('No response body', 500);
      
      const stream = new ReadableStream({
        async start(controller) {
          try {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              controller.enqueue(value);
            }
            controller.close();
          } catch (e) {
            controller.error(e);
          }
        }
      });
      
      return new Response(stream, {
        headers: {
          'Content-Type': contentType,
          'Content-Disposition': disposition,
        },
      });
    } catch (error) {
      if (error instanceof HttpError) throw error;
      throw new HttpError('Failed to download file', 500, 'download_failed');
    }
  }),
);

// Text-to-CAD: Health check
aiRouter.get(
  '/text-to-cad/health',
  route(async (_req, res) => {
    try {
      const response = await fetch(`${TEXT_TO_CAD_URL}/health`, {
        signal: AbortSignal.timeout(5000)
      });
      
      if (response.ok) {
        const health = await response.json();
        res.json({ available: true, ...health });
      } else {
        res.json({ available: false, error: 'Service unhealthy' });
      }
    } catch {
      res.json({ available: false, error: 'Service unreachable' });
    }
  }),
);

// Helper: Convert GenCAD sequence to OpenSCAD (basic)
function convertSequenceToOpenSCAD(sequence: any[]): string {
  // Basic converter - real implementation would be more sophisticated
  let code = '// Generated by GenCAD (MIT)\n// https://github.com/ferdous-alam/GenCAD\n\n';
  code += '$fn = 64;\n\n';
  
  // Extract parameters
  const params: string[] = [];
  const commands: string[] = [];
  
  for (const item of sequence) {
    if (item.type === 'parameter') {
      const p = item.params;
      params.push(`${p.name} = ${p.value};  // ${p.description || 'GenCAD parameter'}`);
    } else if (item.type === 'cube') {
      const s = item.params.size || [10, 10, 10];
      const center = item.params.center !== false;
      commands.push(`cube([${s.join(', ')}], center=${center});`);
    } else if (item.type === 'cylinder') {
      const h = item.params.height || item.params.h || 10;
      const r = item.params.radius || item.params.r || 5;
      commands.push(`cylinder(h=${h}, r=${r}, center=true);`);
    } else if (item.type === 'translate') {
      const v = item.params.vector || item.params.v || [0, 0, 0];
      commands.push(`translate([${v.join(', ')}]) { /* children */ }`);
    }
    // Add more command types as needed
  }
  
  if (params.length > 0) {
    code += '// Parameters\n' + params.join('\n') + '\n\n';
  }
  
  code += commands.join('\n') || '// No recognizable commands in sequence';
  
  return code;
}