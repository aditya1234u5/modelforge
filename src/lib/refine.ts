import { compileScad } from '@/hooks/useCadCompiler';
import { api } from '@/lib/api';
import { renderViews } from '@/lib/renderViews';
import type { GenerateResult } from '@/types';

const MAX_REPAIRS = 2;

/**
 * Compile the generated model, send errors back for repair, then let the vision
 * model check the rendered shape once. Failures here never discard the model.
 */
export async function refineModel(
  initial: GenerateResult,
  request: string,
  onStage: (stage: string) => void,
): Promise<GenerateResult> {
  let result = initial;
  try {
    onStage('Compiling the model');
    let compiled = await compileScad(result.code, 'stl');

    for (let attempt = 1; !compiled.ok && attempt <= MAX_REPAIRS; attempt += 1) {
      onStage(`Fixing a compile error (try ${attempt} of ${MAX_REPAIRS})`);
      result = await api.repair(request, result.code, compiled.error);
      compiled = await compileScad(result.code, 'stl');
    }
    if (!compiled.ok) return result;

    const views = renderViews(compiled.output);
    if (!views) return result;

    onStage('Checking the shape');
    const review = await api.review(request, result.code, views);
    if (review.ok || !review.result) return result;

    // Only accept a visual correction that still compiles.
    const check = await compileScad(review.result.code, 'stl');
    return check.ok ? review.result : result;
  } catch {
    return result;
  }
}
