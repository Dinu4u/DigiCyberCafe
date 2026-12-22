export type Histogram = { red: number[]; green: number[]; blue: number[]; luminance: number[] };

export function luminanceHistogram(imageData: ImageData, step = 16): Histogram {
  const histogram: Histogram = { red: Array(256).fill(0), green: Array(256).fill(0), blue: Array(256).fill(0), luminance: Array(256).fill(0) };
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4 * step) {
    histogram.red[data[i]] += 1;
    histogram.green[data[i + 1]] += 1;
    histogram.blue[data[i + 2]] += 1;
    const luminance = Math.round(.2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2]);
    histogram.luminance[Math.max(0, Math.min(255, luminance))] += 1;
  }
  return histogram;
}

export function applyAutoLevels(imageData: ImageData): ImageData {
  const data = imageData.data;
  const luminances: number[] = [];
  for (let i = 0; i < data.length; i += 64) luminances.push(.2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2]);
  luminances.sort((a, b) => a - b);
  const low = luminances[Math.floor(luminances.length * .005)] ?? 0;
  const high = luminances[Math.floor(luminances.length * .995)] ?? 255;
  const range = Math.max(1, high - low);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = Math.max(0, Math.min(255, (data[i] - low) * 255 / range));
    data[i + 1] = Math.max(0, Math.min(255, (data[i + 1] - low) * 255 / range));
    data[i + 2] = Math.max(0, Math.min(255, (data[i + 2] - low) * 255 / range));
  }
  return imageData;
}

export function applyDehaze(imageData: ImageData, amount: number): ImageData {
  if (amount <= 0) return imageData;
  const data = imageData.data;
  const dark: number[] = [];
  for (let i = 0; i < data.length; i += 64) dark.push(Math.min(data[i], data[i + 1], data[i + 2]));
  dark.sort((a, b) => a - b);
  const floor = Math.min(80, dark[Math.floor(dark.length * .02)] ?? 0);
  const strength = amount / 100;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = (data[i] - floor) * (1 + strength * .55) + floor * (1 - strength);
    data[i + 1] = (data[i + 1] - floor) * (1 + strength * .55) + floor * (1 - strength);
    data[i + 2] = (data[i + 2] - floor) * (1 + strength * .55) + floor * (1 - strength);
  }
  return imageData;
}

export function applyUnsharpMask(imageData: ImageData, amount: number, radius: number, threshold: number): ImageData {
  if (amount <= 0) return imageData;
  const data = imageData.data;
  const { width, height } = imageData;
  const copy = new Uint8ClampedArray(data);
  const kernelRadius = Math.max(1, Math.round(radius));
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        let sum = 0, count = 0;
        for (let dy = -kernelRadius; dy <= kernelRadius; dy += 1) {
          for (let dx = -kernelRadius; dx <= kernelRadius; dx += 1) {
            const xx = x + dx, yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= width || yy >= height) continue;
            sum += copy[(yy * width + xx) * 4 + channel];
            count += 1;
          }
        }
        const blurred = sum / count;
        const difference = copy[i + channel] - blurred;
        if (Math.abs(difference) >= threshold) data[i + channel] = Math.max(0, Math.min(255, copy[i + channel] + difference * amount / 100));
      }
    }
  }
  return imageData;
}

export function grayWorldWhiteBalance(imageData: ImageData): ImageData {
  const data = imageData.data;
  let r = 0, g = 0, b = 0, count = 0;
  for (let i = 0; i < data.length; i += 16) {
    r += data[i]; g += data[i + 1]; b += data[i + 2]; count += 1;
  }
  r /= count; g /= count; b /= count;
  const average = (r + g + b) / 3;
  const gains = [average / Math.max(1,r), average / Math.max(1,g), average / Math.max(1,b)].map(v => Math.max(.6, Math.min(1.5, v)));
  for (let i = 0; i < data.length; i += 4) {
    data[i] = Math.min(255, data[i] * gains[0]);
    data[i + 1] = Math.min(255, data[i + 1] * gains[1]);
    data[i + 2] = Math.min(255, data[i + 2] * gains[2]);
  }
  return imageData;
}
