/** True in the static GitHub Pages build, which has no API server. */
export const DEMO = import.meta.env.VITE_DEMO === 'true';

export const DEMO_MESSAGE =
  'This is the online demo: AI generation and saving are off. Try the templates, sliders and exports, or run ModelForge locally.';
