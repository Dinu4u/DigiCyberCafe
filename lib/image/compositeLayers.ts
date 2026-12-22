export type CompositableLayer = {
  id:number;
  kind:"text"|"image"|"shape"|"brush";
  visible:boolean;
  x:number;
  y:number;
  width:number;
  height:number;
  rotation:number;
  opacity:number;
  blend:"Normal"|"Multiply"|"Screen"|"Overlay";
  text?:string;
};

export type LayerAsset = ImageBitmap | HTMLImageElement;

const multiplyAssetCache=new WeakMap<LayerAsset, HTMLCanvasElement>();

function multiplyAsset(asset:LayerAsset) {
  const cached=multiplyAssetCache.get(asset);
  if(cached)return cached;
  const width="width" in asset?asset.width:(asset as HTMLImageElement).naturalWidth;
  const height="height" in asset?asset.height:(asset as HTMLImageElement).naturalHeight;
  const canvas=document.createElement("canvas");
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  if(!ctx)return null;
  ctx.drawImage(asset,0,0,width,height);
  const pixels=ctx.getImageData(0,0,width,height);
  for(let i=0;i<pixels.data.length;i+=4){
    const r=pixels.data[i],g=pixels.data[i+1],b=pixels.data[i+2];
    const max=Math.max(r,g,b),min=Math.min(r,g,b);
    if(min>225&&max-min<35)pixels.data[i+3]=0;
  }
  ctx.putImageData(pixels,0,0);
  multiplyAssetCache.set(asset,canvas);
  return canvas;
}

export function blendModeOperation(mode:CompositableLayer["blend"]):GlobalCompositeOperation {
  if(mode==="Multiply")return "multiply";
  if(mode==="Screen")return "screen";
  if(mode==="Overlay")return "overlay";
  return "source-over";
}

export function compositeLayersToCanvas(
  context:CanvasRenderingContext2D,
  layers:CompositableLayer[],
  assets:Map<number,LayerAsset>,
  scale:number,
  retouch?:CanvasImageSource|null,
  offsetX=0,
  offsetY=0,
) {
  for(const layer of layers){
    if(!layer.visible)continue;
    context.save();
    context.globalAlpha=layer.opacity/100;
    context.globalCompositeOperation=blendModeOperation(layer.blend);
    context.translate(offsetX+layer.x*scale+layer.width*scale/2,offsetY+layer.y*scale+layer.height*scale/2);
    context.rotate(layer.rotation*Math.PI/180);
    if(layer.kind==="image"){
      const asset=assets.get(layer.id);
      if(asset){
        const source=layer.blend==="Multiply"?multiplyAsset(asset)??asset:asset;
        context.drawImage(source,-layer.width*scale/2,-layer.height*scale/2,layer.width*scale,layer.height*scale);
      }
    }else if(layer.kind==="text"){
      context.fillStyle="#222222";
      context.font=`${Math.max(12,layer.height*scale*.7)}px sans-serif`;
      context.textAlign="center";context.textBaseline="middle";
      context.fillText(layer.text??"",0,0);
    } else if(layer.kind==="brush"&&retouch) {
      context.drawImage(retouch,-layer.width*scale/2,-layer.height*scale/2,layer.width*scale,layer.height*scale);
    }
    context.restore();
  }
  context.globalAlpha=1;
  context.globalCompositeOperation="source-over";
}
