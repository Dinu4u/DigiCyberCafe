export function featherSpotHeal(context: CanvasRenderingContext2D, source: ImageData, centerX: number, centerY: number, radius: number, hardness: number) {
  const x0 = Math.max(0, Math.floor(centerX - radius));
  const y0 = Math.max(0, Math.floor(centerY - radius));
  const x1 = Math.min(source.width, Math.ceil(centerX + radius));
  const y1 = Math.min(source.height, Math.ceil(centerY + radius));
  const ringSamples: number[] = [];
  for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) {
    const distance = Math.hypot(x - centerX, y - centerY);
    if (distance > radius * .72 && distance < radius * 1.15) ringSamples.push((y * source.width + x) * 4);
  }
  if (!ringSamples.length) return;
  let r = 0, g = 0, b = 0;
  ringSamples.forEach(i => { r += source.data[i]; g += source.data[i + 1]; b += source.data[i + 2]; });
  r /= ringSamples.length; g /= ringSamples.length; b /= ringSamples.length;
  context.fillStyle = `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},.75)`;
  context.beginPath(); context.arc(centerX, centerY, radius, 0, Math.PI * 2); context.fill();
}

export function paintClone(context: CanvasRenderingContext2D, sourceCanvas: HTMLCanvasElement, destination: {x:number;y:number}, source: {x:number;y:number}, size:number, feather:number, opacity:number) {
  context.save(); context.globalAlpha = opacity / 100;
  context.beginPath(); context.arc(destination.x,destination.y,size/2,0,Math.PI*2); context.clip();
  context.drawImage(sourceCanvas,source.x-size/2,source.y-size/2,size,size,destination.x-size/2,destination.y-size/2,size,size);
  context.restore();
}
