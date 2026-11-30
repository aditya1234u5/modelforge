/** Captures the live WebGL viewport as a compact JPEG data URL for project cards. */
export function captureViewport(width = 360, height = 225): string | null {
  const source = document.querySelector<HTMLCanvasElement>('[data-viewport] canvas');
  if (!source || source.width === 0) return null;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return null;

    context.fillStyle = '#0c0f12';
    context.fillRect(0, 0, width, height);

    // cover-fit the source canvas into the card aspect
    const scale = Math.max(width / source.width, height / source.height);
    const drawWidth = source.width * scale;
    const drawHeight = source.height * scale;
    context.drawImage(source, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);

    const data = canvas.toDataURL('image/jpeg', 0.72);
    return data.length <= 380_000 ? data : null;
  } catch {
    return null;
  }
}
