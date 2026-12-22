export type DenoiseOptions = {
  strength: number;
};

export function applyDenoiseImageData(image: ImageData, strength: number): ImageData {
  if (strength <= 0) return image;
  const amount = Math.max(0, Math.min(100, strength)) / 100;
  const radius = amount > 0.6 ? 2 : 1;
  const source = image.data;
  const output = new Uint8ClampedArray(source.length);
  const { width, height } = image;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const centerR = source[index];
      const centerG = source[index + 1];
      const centerB = source[index + 2];
      let weightSum = 0;
      let red = 0;
      let green = 0;
      let blue = 0;
      for (let dy = -radius; dy <= radius; dy += 1) {
        const sampleY = y + dy;
        if (sampleY < 0 || sampleY >= height) continue;
        for (let dx = -radius; dx <= radius; dx += 1) {
          const sampleX = x + dx;
          if (sampleX < 0 || sampleX >= width) continue;
          const sampleIndex = (sampleY * width + sampleX) * 4;
          const dr = source[sampleIndex] - centerR;
          const dg = source[sampleIndex + 1] - centerG;
          const db = source[sampleIndex + 2] - centerB;
          const colorDistance = (dr * dr + dg * dg + db * db) / (255 * 255);
          const spatialDistance = dx * dx + dy * dy;
          const weight = Math.exp(-colorDistance * 7 - spatialDistance * 0.35);
          weightSum += weight;
          red += source[sampleIndex] * weight;
          green += source[sampleIndex + 1] * weight;
          blue += source[sampleIndex + 2] * weight;
        }
      }
      const mix = amount * 0.78;
      output[index] = centerR * (1 - mix) + (red / weightSum) * mix;
      output[index + 1] = centerG * (1 - mix) + (green / weightSum) * mix;
      output[index + 2] = centerB * (1 - mix) + (blue / weightSum) * mix;
      output[index + 3] = source[index + 3];
    }
  }
  return new ImageData(output, width, height);
}

export function applyFilmGrain(image: ImageData, amount: number, monochrome: boolean, seed = 1) {
  if (amount <= 0) return image;
  const data = image.data;
  let randomState = seed >>> 0;
  const random = () => {
    randomState = (randomState * 1664525 + 1013904223) >>> 0;
    return randomState / 4294967296;
  };
  const strength = amount * 0.55;
  for (let index = 0; index < data.length; index += 4) {
    const grain = (random() - 0.5) * strength * 2;
    if (monochrome) {
      data[index] = data[index] + grain;
      data[index + 1] = data[index + 1] + grain;
      data[index + 2] = data[index + 2] + grain;
    } else {
      data[index] = data[index] + grain * (0.8 + random() * 0.4);
      data[index + 1] = data[index + 1] + grain * (0.8 + random() * 0.4);
      data[index + 2] = data[index + 2] + grain * (0.8 + random() * 0.4);
    }
  }
  return image;
}
