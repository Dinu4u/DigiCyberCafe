export type AutoEnhanceOptions = { strength?: number; contrastBoost?: number };

export function applyAutoEnhancePortrait(imageData: ImageData, options: AutoEnhanceOptions = {}): ImageData {
  const { strength = 0.8, contrastBoost = 0.12 } = options;
  const data = imageData.data;
  let lumSum = 0;
  let sampleCount = 0;
  let highCount = 0;
  for (let i = 0; i < data.length; i += 16) {
    const lum = 0.2126 * (data[i] / 255) + 0.7152 * (data[i + 1] / 255) + 0.0722 * (data[i + 2] / 255);
    lumSum += lum;
    sampleCount += 1;
    if (lum > 0.75) highCount += 1;
  }
  const avgLum = lumSum / Math.max(1, sampleCount);
  const highRatio = highCount / Math.max(1, sampleCount);
  const shadowLift = Math.min(0.42, Math.max(0, 0.48 - avgLum) * 1.15 * strength);
  const highlightRecover = highRatio > 0.12 ? Math.min(0.18, highRatio * 0.5) : 0.05;
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v += 1) {
    let x = v / 255;
    x += shadowLift * x * (1 - x) * (1 - x) * 2.2;
    if (x > 0.55) {
      const h = (x - 0.55) / 0.45;
      x -= highlightRecover * h * h * 0.35;
    }
    const s = x * x * (3 - 2 * x);
    x = x * (1 - contrastBoost) + s * contrastBoost;
    lut[v] = Math.round(Math.max(0, Math.min(1, x)) * 255);
  }
  for (let i = 0; i < data.length; i += 4) {
    const lumIdx = Math.round(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]);
    const newLum = lut[lumIdx];
    if (lumIdx === 0) {
      data[i] = data[i + 1] = data[i + 2] = newLum;
      continue;
    }
    const scale = newLum / lumIdx;
    data[i] = Math.min(255, Math.round(data[i] * scale));
    data[i + 1] = Math.min(255, Math.round(data[i + 1] * scale));
    data[i + 2] = Math.min(255, Math.round(data[i + 2] * scale));
  }
  return imageData;
}
