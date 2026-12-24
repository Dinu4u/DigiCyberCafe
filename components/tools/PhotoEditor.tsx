"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDownToLine, ArrowUpRight, Brush, Circle, Crop, Eraser, Eye, EyeOff,
  FlipHorizontal2, FlipVertical2, Hash, Heart, ImagePlus, Layers3, Lock,
  LockOpen, Maximize2, Paintbrush, Plus, Redo2, RotateCcw, RotateCw, Save,
  Slash, SlidersHorizontal, Sparkles, Square, Star, Type, Undo2, ChevronUp,
  ChevronDown, Minus, MoreHorizontal, Copy, Trash2, WandSparkles,
} from "lucide-react";
import { applyDenoiseImageData, applyFilmGrain } from "@/lib/image/noiseFilter";
import { applyAutoEnhancePortrait } from "@/lib/image/autoEnhance";
import { luminanceHistogram, applyAutoLevels, applyDehaze, applyUnsharpMask, grayWorldWhiteBalance } from "@/lib/image/fixPhoto";
import { compositeLayersToCanvas } from "@/lib/image/compositeLayers";

type Tool = "select"|"crop"|"adjust"|"filters"|"fix"|"text"|"rect"|"ellipse"|"arrow"|"line"|"brush"|"eraser"|"frame"|"layers";
type BlendMode="Normal"|"Multiply"|"Screen"|"Overlay";
type Layer = { id:number; name:string; kind:"text"|"image"|"shape"|"brush"; visible:boolean; locked:boolean; x:number; y:number; width:number; height:number; rotation:number; opacity:number; blend:BlendMode; text?:string; data?:string };
type Adjustments = { exposure:number; brightness:number; contrast:number; highlights:number; shadows:number; saturation:number; vibrance:number; temperature:number; tint:number; sharpness:number; blur:number; denoise:number; vignette:number; grain:number; addNoise:number; wbR:number; wbG:number; wbB:number };

const initialAdjustments: Adjustments = { exposure:0,brightness:0,contrast:0,highlights:0,shadows:0,saturation:0,vibrance:0,temperature:0,tint:0,sharpness:0,blur:0,denoise:0,vignette:0,grain:0,addNoise:0,wbR:1,wbG:1,wbB:1 };
const tools: {id:Tool; label:string; icon:typeof SlidersHorizontal}[] = [
  {id:"select",label:"Select / Move",icon:ArrowUpRight},{id:"crop",label:"Crop & Transform",icon:Crop},{id:"adjust",label:"Adjustments",icon:SlidersHorizontal},{id:"filters",label:"Filters",icon:Sparkles},{id:"fix",label:"Fix Photo",icon:WandSparkles},{id:"text",label:"Text",icon:Type},{id:"rect",label:"Rectangle",icon:Square},{id:"ellipse",label:"Ellipse",icon:Circle},{id:"arrow",label:"Arrow",icon:ArrowUpRight},{id:"line",label:"Line",icon:Slash},{id:"brush",label:"Brush",icon:Paintbrush},{id:"eraser",label:"Eraser",icon:Eraser},{id:"frame",label:"Frame & Border",icon:Hash},{id:"layers",label:"Layers",icon:Layers3},
];
const filters = ["Original","Cinematic","Warm","Cool","Vintage","Noir","Fade","Dramatic","Mono","Sepia","Film","Matte"];

export function PhotoEditor() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const retouchRef=useRef<HTMLCanvasElement|null>(null);
  const cloneStrokeStartRef=useRef<{x:number;y:number}|null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement|null>(null);
  const previewSizeRef=useRef({width:1,height:1});
  const fileInputRef = useRef<HTMLInputElement>(null);
  const layerInputRef = useRef<HTMLInputElement>(null);
  const layerAssetsRef=useRef<Map<number,ImageBitmap|HTMLImageElement>>(new Map());
  const [sourceUrl,setSourceUrl]=useState("");
  const [sourceImage,setSourceImage]=useState<HTMLImageElement|null>(null);
  const [imageVersion,setImageVersion]=useState(0);
  const [renderDiagnostic,setRenderDiagnostic]=useState("");
  const [fileName,setFileName]=useState("photo");
  const [tool,setTool]=useState<Tool>("select");
  const [zoom,setZoom]=useState(50);
  const [adjust,setAdjust]=useState(initialAdjustments);
  const [past,setPast]=useState<Adjustments[]>([]);
  const [future,setFuture]=useState<Adjustments[]>([]);
  const [layers,setLayers]=useState<Layer[]>([]);
  const [selectedLayer,setSelectedLayer]=useState<number|null>(null);
  const [favorite,setFavorite]=useState(false);
  const [filter,setFilter]=useState("Original");
  const [straighten,setStraighten]=useState(0);
  const [rotationTurns,setRotationTurns]=useState(0);
  const [flipH,setFlipH]=useState(false);
  const [flipV,setFlipV]=useState(false);
  const [skewX,setSkewX]=useState(0);
  const [skewY,setSkewY]=useState(0);
  const [borderMode,setBorderMode]=useState<"None"|"Border"|"Polaroid">("None");
  const [borderWidth,setBorderWidth]=useState(4);
  const [borderRadius,setBorderRadius]=useState(0);
  const [borderColor,setBorderColor]=useState("#FFFFFF");
  const [exportOpen,setExportOpen]=useState(false);
  const [format,setFormat]=useState("image/png");
  const [quality,setQuality]=useState(90);
  const [brushColor,setBrushColor]=useState("#FFD43B");
  const [brushSize,setBrushSize]=useState(16);
  const [isSpace,setIsSpace]=useState(false);
  const [pan,setPan]=useState({x:0,y:0});
  const [originalSize,setOriginalSize]=useState({w:0,h:0});
  const [outputSize,setOutputSize]=useState({w:0,h:0});
  const [activePreset,setActivePreset]=useState("Original");
  const [inspectorOpen,setInspectorOpen]=useState(false);
  const histogramRef=useRef<HTMLCanvasElement|null>(null);
  const [fixSettings,setFixSettings]=useState({dehaze:0,removeNoise:0,highlights:0,shadows:0,amount:0,radius:1.2,threshold:4});
  const [hslHue,setHslHue]=useState("Orange (Skin)");
  const [hslSaturation,setHslSaturation]=useState(0);
  const [hslLuminance,setHslLuminance]=useState(0);
  const [retouchMode,setRetouchMode]=useState<"none"|"heal"|"clone">("none");
  const [retouchSize,setRetouchSize]=useState(32);
  const [retouchHardness,setRetouchHardness]=useState(60);
  const [cloneSource,setCloneSource]=useState<{x:number;y:number}|null>(null);
  const [mobilePickSource,setMobilePickSource]=useState(false);
  const [cloneOpacity,setCloneOpacity]=useState(100);
  const [cloneFeather,setCloneFeather]=useState(30);
  const [compareFix,setCompareFix]=useState(false);
  const [monochromeNoise,setMonochromeNoise]=useState(true);
  const [captionText,setCaptionText]=useState("");
  const [captionColor,setCaptionColor]=useState("#222222");
  const [captionFont,setCaptionFont]=useState<"Sans"|"Serif"|"Handwritten">("Sans");
  const [captionSize,setCaptionSize]=useState(3);
  const [cropPreset,setCropPreset]=useState("Free");
  const [cropBox,setCropBox]=useState({x:0.08,y:0.08,w:0.84,h:0.84});
  const [cropCommitted,setCropCommitted]=useState(false);
  const [retouchVersion,setRetouchVersion]=useState(0);
  const cropFrameRef=useRef<HTMLDivElement|null>(null);
  const cropDragRef=useRef<{handle:string;x:number;y:number;box:{x:number;y:number;w:number;h:number}}|null>(null);
  const cropRafRef=useRef<number|null>(null);
  const imageLayerDragRef=useRef<{kind:"move"|"resize";id:number;x:number;y:number;layer:Layer}|null>(null);
  const [cropFrameSize,setCropFrameSize]=useState({w:0,h:0});
  const [textColor,setTextColor]=useState("#FFFFFF");
  const [strokeColor,setStrokeColor]=useState("#FF4D4F");
  const [strokeWidth,setStrokeWidth]=useState(3);
  const [shapeOpacity,setShapeOpacity]=useState(100);
  const drawingRef = useRef(false);
  const shapeStartRef = useRef<{x:number;y:number}|null>(null);
  const denoiseWorkerRef = useRef<Worker|null>(null);
  const unsharpWorkerRef=useRef<Worker|null>(null);
  const unsharpRequestRef=useRef(0);
  const retouchHistoryRef=useRef<ImageData[]>([]);
  const retouchFutureRef=useRef<ImageData[]>([]);
  const [eyedropper,setEyedropper]=useState(false);
  const [uploadError,setUploadError]=useState("");
  const [saveNotice,setSaveNotice]=useState("");

  useEffect(()=>{
    const paste=(e:ClipboardEvent)=>{const file=Array.from(e.clipboardData?.files||[]).find(f=>f.type.startsWith("image/"));if(file)loadImageFile(file)};
    window.addEventListener("paste",paste);return()=>window.removeEventListener("paste",paste);
  },[]);
  useEffect(()=>{
    const rawDraft=localStorage.getItem("photo-editor-draft");
    if(!rawDraft)return;
    try{
      const draft=JSON.parse(rawDraft) as {sourceUrl?:string;fileName?:string;adjustments?:Adjustments};
      if(!draft.sourceUrl?.startsWith("data:image/"))return;
      setSourceUrl(draft.sourceUrl);
      setFileName(draft.fileName||"photo");
      if(draft.adjustments)setAdjust(draft.adjustments);
      const image=new Image();
      image.onload=()=>{
        imageRef.current=image;
        setSourceImage(image);
        setImageVersion(v=>v+1);
        setOriginalSize({w:image.naturalWidth,h:image.naturalHeight});
        setOutputSize({w:image.naturalWidth,h:image.naturalHeight});
      };
      image.src=draft.sourceUrl;
      setSaveNotice("Draft restored.");
      window.setTimeout(()=>setSaveNotice(""),2200);
    }catch{}
  },[]);
  useEffect(()=>{
    try {
      denoiseWorkerRef.current=new Worker(new URL("@/lib/workers/photoFilter.worker.ts",import.meta.url),{type:"module"});
      unsharpWorkerRef.current=new Worker(new URL("@/lib/workers/photoFilter.worker.ts",import.meta.url),{type:"module"});
      denoiseWorkerRef.current.onerror=()=>{denoiseWorkerRef.current=null;setRenderDiagnostic("Photo filter worker unavailable; using main-thread processing.")};
      unsharpWorkerRef.current.onerror=()=>{unsharpWorkerRef.current=null;setRenderDiagnostic("Photo filter worker unavailable; using main-thread processing.")};
    } catch {
      denoiseWorkerRef.current=null;
      unsharpWorkerRef.current=null;
    }
    return()=>{denoiseWorkerRef.current?.terminate();denoiseWorkerRef.current=null;unsharpWorkerRef.current?.terminate();unsharpWorkerRef.current=null};
  },[]);
  useEffect(()=>{
    const canvas=histogramRef.current;
    const source=canvasRef.current;
    if(!canvas||!source)return;
    const ctx=source.getContext("2d",{willReadFrequently:true});if(!ctx)return;
    try {
      const pixels=ctx.getImageData(0,0,source.width,source.height);
      const histogram=luminanceHistogram(pixels,16);
      const out=canvas.getContext("2d");if(!out)return;
      canvas.width=260;canvas.height=80;out.clearRect(0,0,260,80);
      const max=Math.max(...histogram.luminance,1);
      out.fillStyle="#e5e7eb";out.fillRect(0,0,260,80);
      out.fillStyle="#64748b";
      histogram.luminance.forEach((count,index)=>{const h=count/max*72;out.fillRect(index/255*260,80-h,1,h)});
    } catch {}
  },[adjust,fixSettings,sourceUrl]);
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      const tag=(e.target as HTMLElement|null)?.tagName;
      if(tag==="INPUT"||tag==="TEXTAREA"||tag==="SELECT")return;
      if(e.code==="Space"){setIsSpace(true)}
      if(e.key.toLowerCase()==="v")setTool("select");
      if(e.key.toLowerCase()==="c")setTool("crop");
      if(e.key.toLowerCase()==="t")setTool("text");
      if(e.key.toLowerCase()==="b")setTool("brush");
      if(e.key.toLowerCase()==="e")setTool("eraser");
      if(e.key.toLowerCase()==="j"){setTool("brush");setRetouchMode("heal")}
      if(e.key.toLowerCase()==="s"){setTool("brush");setRetouchMode("clone")}
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"){
        e.preventDefault();
        if(e.shiftKey)redo(); else undo();
      }
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="y"){e.preventDefault();redo()}
    };
    const up=(e:KeyboardEvent)=>{if(e.code==="Space")setIsSpace(false)};
    window.addEventListener("keydown",key);window.addEventListener("keyup",up);
    return()=>{window.removeEventListener("keydown",key);window.removeEventListener("keyup",up)};
  },[past,future,adjust]);
  useEffect(()=>()=>{if(sourceUrl)URL.revokeObjectURL(sourceUrl)},[sourceUrl]);

  function saveDraft(){
    if(!sourceUrl){setSaveNotice("Open a photo before saving.");return}
    try{
      const draft={sourceUrl,fileName,adjustments:adjust,layers:layers.map(({id,name,kind,visible,locked,x,y,width,height,rotation,opacity,blend,text})=>({id,name,kind,visible,locked,x,y,width,height,rotation,opacity,blend,text}))};
      localStorage.setItem("photo-editor-draft",JSON.stringify(draft));
      setSaveNotice("Draft saved in this browser.");
      window.setTimeout(()=>setSaveNotice(""),2200);
    }catch{
      setSaveNotice("Draft could not be saved in this browser.");
    }
  }

  async function loadImageFile(file:File){
    setUploadError("");
    const allowed=/^(image\/(jpeg|png|webp|avif|gif|svg\+xml))$/i;
    const extension=/\.(jpe?g|png|webp|avif|gif|svg)$/i.test(file.name);
    if(!allowed.test(file.type)&&!extension){setUploadError("Choose a JPEG, PNG, WebP, AVIF, GIF or SVG image.");return;}
    try {
      let dataUrl:string;
      try { const bitmap=await createImageBitmap(file); bitmap.close?.(); } catch {}
      dataUrl=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>typeof reader.result==="string"?resolve(reader.result):reject(new Error("Could not read image."));reader.onerror=()=>reject(new Error("Could not read image."));reader.readAsDataURL(file)});
      const img=new Image();
      await new Promise<void>((resolve,reject)=>{img.onload=()=>resolve();img.onerror=()=>reject(new Error("This image could not be decoded."));img.src=dataUrl});
      imageRef.current=img;
      setSourceImage(img);
      setSourceUrl(dataUrl);
      setFileName(file.name.replace(/\.[^.]+$/,""));
      setOriginalSize({w:img.naturalWidth,h:img.naturalHeight});
      setOutputSize({w:img.naturalWidth,h:img.naturalHeight});
      setZoom(50);
      setImageVersion(v=>v+1);
    } catch(error) {
      setUploadError(error instanceof Error?error.message:"This image could not be decoded.");
    }
  }
  const applyDenoise = (canvas:HTMLCanvasElement,strength:number):Promise<void> => new Promise(resolve=>{
    const worker=denoiseWorkerRef.current;
    const ctx=canvas.getContext("2d");
    if(!worker||!ctx||strength<=0){resolve();return;}
    const imageData=ctx.getImageData(0,0,canvas.width,canvas.height);
    const copyBuffer=imageData.data.buffer.slice(0) as ArrayBuffer;
    worker.onmessage=(event:MessageEvent<{buffer:ArrayBuffer;width:number;height:number}>)=>{
      ctx.putImageData(new ImageData(new Uint8ClampedArray(event.data.buffer),event.data.width,event.data.height),0,0);
      resolve();
    };
    worker.onerror=()=>resolve();
    worker.postMessage({type:"denoise",buffer:copyBuffer,width:canvas.width,height:canvas.height,strength},[copyBuffer]);
  });

  function applyUnsharpWorker(canvas:HTMLCanvasElement,amount:number,radius:number,threshold:number):Promise<void>{
    return new Promise(resolve=>{
      const worker=unsharpWorkerRef.current,ctx=canvas.getContext("2d");
      if(!worker||!ctx||amount<=0){resolve();return}
      const request=++unsharpRequestRef.current;
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
      const buffer=pixels.data.buffer.slice(0) as ArrayBuffer;
      worker.onmessage=(event:MessageEvent<{buffer:ArrayBuffer;width:number;height:number}>)=>{
        if(request!==unsharpRequestRef.current){resolve();return}
        ctx.putImageData(new ImageData(new Uint8ClampedArray(event.data.buffer),event.data.width,event.data.height),0,0);
        resolve();
      };
      worker.onerror=()=>resolve();
      worker.postMessage({type:"unsharp",buffer,width:canvas.width,height:canvas.height,amount,radius,threshold},[buffer]);
    });
  }

  function renderPreview(img:HTMLImageElement){
    const canvas=canvasRef.current;if(!canvas)return;
    const box=cropCommitted?cropBox:{x:0,y:0,w:1,h:1};
    const sx=Math.round(img.naturalWidth*box.x),sy=Math.round(img.naturalHeight*box.y);
    const sw=Math.max(1,Math.round(img.naturalWidth*box.w)),sh=Math.max(1,Math.round(img.naturalHeight*box.h));
    const cropScale=Math.min(1,1400/Math.max(sw,sh));
    const baseW=Math.max(1,Math.round(sw*cropScale)),baseH=Math.max(1,Math.round(sh*cropScale));
    const turns=((rotationTurns%4)+4)%4;
    const rotated=turns%2!==0;
    const contentW=rotated?baseH:baseW,contentH=rotated?baseW:baseH;
    const side=borderMode==="None"?0:Math.round(contentW*(borderWidth/100));
    const bottom=borderMode==="Polaroid"?Math.round(side*3):side;
    canvas.width=contentW+(borderMode==="None"?0:side*2);
    canvas.height=contentH+(borderMode==="None"?0:borderMode==="Polaroid"?side+bottom:side*2);
    previewSizeRef.current={width:canvas.width,height:canvas.height};
    const ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx){setRenderDiagnostic("Canvas 2D context unavailable.");return}
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle=borderMode==="None"?"#fff":borderColor;ctx.fillRect(0,0,canvas.width,canvas.height);
    const oriented=document.createElement("canvas");oriented.width=contentW;oriented.height=contentH;
    const orientedCtx=oriented.getContext("2d",{willReadFrequently:true});if(!orientedCtx){setRenderDiagnostic("Canvas 2D context unavailable.");return}
    orientedCtx.save();orientedCtx.translate(contentW/2,contentH/2);orientedCtx.rotate(turns*Math.PI/2);
    orientedCtx.scale(flipH?-1:1,flipV?-1:1);
    orientedCtx.drawImage(img,sx,sy,sw,sh,-baseW/2,-baseH/2,baseW,baseH);orientedCtx.restore();
    let pixels=orientedCtx.getImageData(0,0,contentW,contentH);
    applyPreviewAdjustments(pixels,adjust,filter,monochromeNoise);
    if(adjust.denoise>0) pixels=applyDenoiseImageData(pixels,adjust.denoise);
    if(fixSettings.amount>0) applyUnsharpMask(pixels,fixSettings.amount,fixSettings.radius,fixSettings.threshold);
    if(fixSettings.dehaze>0) applyDehaze(pixels,fixSettings.dehaze);
    if(fixSettings.removeNoise>0) applyDenoiseImageData(pixels,fixSettings.removeNoise);
    orientedCtx.putImageData(pixels,0,0);
    ctx.save();ctx.translate(borderMode==="None"?canvas.width/2:side+contentW/2,borderMode==="None"?canvas.height/2:side+contentH/2);
    ctx.rotate(straighten*Math.PI/180);
    ctx.transform(1,skewY/100,skewX/100,1,0,0);
    ctx.drawImage(oriented,-contentW/2,-contentH/2);
    ctx.restore();
    if(borderMode==="Polaroid"&&captionText.trim()){
      ctx.fillStyle=captionColor;
      const fontFamily=captionFont==="Serif"?"Georgia, serif":captionFont==="Handwritten"?"cursive":"Arial, sans-serif";
      ctx.font=`${Math.max(8,canvas.width*(captionSize/1000))}px ${fontFamily}`;
      ctx.textAlign="center";ctx.textBaseline="middle";
      ctx.fillText(captionText.trim(),canvas.width/2,contentH+side+(bottom/2));
    }
    compositeLayersToCanvas(ctx,layers,layerAssetsRef.current,1,retouchRef.current);
    setRenderDiagnostic("");
    const rotatedOutputW=rotated?Math.round(sw*baseH/baseW):Math.round(sw*cropScale);
    const rotatedOutputH=rotated?Math.round(sh*baseW/baseH):Math.round(sh*cropScale);
    setOutputSize({w:rotatedOutputW,h:rotatedOutputH});
    if(overlayRef.current){overlayRef.current.width=canvas.width;overlayRef.current.height=canvas.height}
    if(retouchRef.current&&(retouchRef.current.width!==canvas.width||retouchRef.current.height!==canvas.height)){retouchRef.current.width=canvas.width;retouchRef.current.height=canvas.height}
  }

  function applyPreviewAdjustments(pixels:ImageData, values:Adjustments, filterName:string, monochrome:boolean){
    applyHighlightSafeTone(pixels,values);
    const data=pixels.data;
    const contrast=1+values.contrast/100;
    const saturation=1+values.saturation/100;
    for(let i=0;i<data.length;i+=4){
      let r=data[i],g=data[i+1],b=data[i+2];
      r=(r-128)*contrast+128;g=(g-128)*contrast+128;b=(b-128)*contrast+128;
      const lum=.2126*r+.7152*g+.0722*b;
      r=lum+(r-lum)*saturation;g=lum+(g-lum)*saturation;b=lum+(b-lum)*saturation;
      r+=values.temperature*.35+values.tint*.05;
      g+=values.tint*.25;
      b-=values.temperature*.35;
      r*=values.wbR;g*=values.wbG;b*=values.wbB;
      if(values.vibrance!==0){
        const max=Math.max(r,g,b),min=Math.min(r,g,b),v=(max-min)/255;
        const boost=values.vibrance/100*(1-v);
        r=lum+(r-lum)*(1+boost);g=lum+(g-lum)*(1+boost);b=lum+(b-lum)*(1+boost);
      }
      if(values.vignette>0){
        const x=(i/4)%pixels.width,y=Math.floor(i/4/pixels.width);
        const distance=Math.hypot(x-pixels.width/2,y-pixels.height/2)/Math.hypot(pixels.width/2,pixels.height/2);
        const vignette=Math.max(0,distance-.35)*values.vignette*.55;
        r*=1-vignette;g*=1-vignette;b*=1-vignette;
      }
      data[i]=Math.max(0,Math.min(255,r));data[i+1]=Math.max(0,Math.min(255,g));data[i+2]=Math.max(0,Math.min(255,b));
    }
    if(values.grain>0) applyFilmGrain(pixels,values.grain,monochrome);
    if(values.addNoise>0) applyFilmGrain(pixels,values.addNoise,monochrome);
    if(filterName==="Noir"||filterName==="Mono"){
      for(let i=0;i<data.length;i+=4){const y=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2];data[i]=data[i+1]=data[i+2]=y}
    }else if(filterName==="Sepia"){
      for(let i=0;i<data.length;i+=4){const r=data[i],g=data[i+1],b=data[i+2];data[i]=Math.min(255,r*.393+g*.769+b*.189);data[i+1]=Math.min(255,r*.349+g*.686+b*.168);data[i+2]=Math.min(255,r*.272+g*.534+b*.131)}
    }
  }

  function applyHighlightSafeTone(pixels:ImageData, values:Adjustments) {
    const data=pixels.data;
    const amount=Math.max(-1,Math.min(1,(values.brightness/100)+(values.exposure/100)));
    for(let i=0;i<data.length;i+=4){
      const lum=.2126*(data[i]/255)+.7152*(data[i+1]/255)+.0722*(data[i+2]/255);
      for(let channel=0;channel<3;channel+=1){
        let x=data[i+channel]/255;
        x=x+amount*(1-x*x);
        if(lum>.55){
          const h=(Math.max(0,lum-.55)/.45);
          x-= (values.highlights/100)*h*h*.18;
        } else if(lum<.45){
          x+=(values.shadows/100)*(1-lum)*.18;
        }
        data[i+channel]=Math.round(Math.max(0,Math.min(1,x))*255);
      }
    }
  }

  useEffect(()=>{
    if(!sourceImage){setRenderDiagnostic("Waiting for image canvas.");return}
    renderPreview(sourceImage);
  },[
    imageVersion,sourceImage,cropCommitted,cropBox,rotationTurns,straighten,flipH,flipV,skewX,skewY,
    adjust,filter,activePreset,fixSettings,hslHue,hslSaturation,hslLuminance,
    borderMode,borderWidth,borderRadius,borderColor,captionText,captionFont,captionSize,
    layers,retouchVersion,monochromeNoise
  ]);

  function commit(next:Adjustments){setPast(p=>[...p.slice(-29),adjust]);setFuture([]);setAdjust(next)}
  function undo(){
    const retouch=retouchRef.current;
    if(retouch&&retouchHistoryRef.current.length){
      const previous=retouchHistoryRef.current.pop()!;const current=retouch.getContext("2d")?.getImageData(0,0,retouch.width,retouch.height);if(current)retouchFutureRef.current.push(current);retouch.getContext("2d")?.putImageData(previous,0,0);return;
    }
    if(!past.length)return;const previous=past[past.length-1];setFuture(f=>[adjust,...f]);setPast(p=>p.slice(0,-1));setAdjust(previous)
  }
  function redo(){
    const retouch=retouchRef.current;
    if(retouch&&retouchFutureRef.current.length){const next=retouchFutureRef.current.pop()!;const current=retouch.getContext("2d")?.getImageData(0,0,retouch.width,retouch.height);if(current)retouchHistoryRef.current.push(current);retouch.getContext("2d")?.putImageData(next,0,0);return}
    if(!future.length)return;const next=future[0];setPast(p=>[...p,adjust]);setFuture(f=>f.slice(1));setAdjust(next)
  }
  function resetAdjust(){commit(initialAdjustments)}
  function setAdjustment(key:keyof Adjustments,value:number){setAdjust(a=>({...a,[key]:value}))}
  function applyFilter(name:string){setActivePreset(name);setFilter(name);const presets:Record<string,Partial<Adjustments>>={Cinematic:{contrast:18,saturation:-8,vignette:18},Warm:{temperature:24,saturation:8},Cool:{temperature:-24,saturation:4},Vintage:{grain:18,vignette:22},Noir:{saturation:-100,contrast:24},Fade:{contrast:-12,brightness:8,saturation:-10},Dramatic:{contrast:30,highlights:-12,shadows:18},Mono:{saturation:-100},Sepia:{temperature:18,saturation:-35},Film:{grain:12,contrast:10,vignette:12},Matte:{contrast:-8,shadows:18,saturation:-8}};commit({...initialAdjustments,...presets[name]});}

  function applyFixPreset(name:"portrait"|"restore"|"document"){
    if(name==="portrait") commit({...adjust,brightness:8,contrast:12,highlights:-18,shadows:22,denoise:12,sharpness:8});
    if(name==="restore") commit({...adjust,contrast:14,highlights:-20,denoise:30,sharpness:45});
    if(name==="document"){commit({...adjust,contrast:28,brightness:8,temperature:-4,saturation:-18,denoise:18,sharpness:35});setFixSettings(s=>({...s,dehaze:25,removeNoise:30,highlights:20,amount:45,radius:1.2,threshold:4}))}
  }
  function applyAutoWhiteBalance(){const canvas=canvasRef.current;if(!canvas)return;const ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)return;try{const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);ctx.putImageData(grayWorldWhiteBalance(pixels),0,0)}catch{}}
  function activateEyedropper(){setEyedropper(true)}
  function eyedropperSample(event:React.PointerEvent<HTMLCanvasElement>,canvas:HTMLCanvasElement){
    const rect=canvas.getBoundingClientRect();
    const x=Math.floor((event.clientX-rect.left)*(canvas.width/rect.width));
    const y=Math.floor((event.clientY-rect.top)*(canvas.height/rect.height));
    if(x<2||y<2||x>=canvas.width-2||y>=canvas.height-2)return;
    const ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)return;
    try{
      const pixels=ctx.getImageData(x-2,y-2,5,5).data;
      let r=0,g=0,b=0,count=0;
      for(let i=0;i<pixels.length;i+=4){r+=pixels[i];g+=pixels[i+1];b+=pixels[i+2];count++}
      r/=count;g/=count;b/=count;const avg=(r+g+b)/3;
      const gains=[avg/Math.max(1,r),avg/Math.max(1,g),avg/Math.max(1,b)].map(v=>Math.max(.6,Math.min(1.5,v)));
      setAdjust(a=>({...a,wbR:gains[0],wbG:gains[1],wbB:gains[2]}));setEyedropper(false);
    }catch{}
  }
  function autoLevels(){const canvas=canvasRef.current;if(!canvas)return;const ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)return;try{const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);ctx.putImageData(applyAutoLevels(pixels),0,0)}catch{}}

  function rotatePreview(degrees:number){setRotationTurns(value=>value+(degrees>0?1:-1))}
  function resetTransform(){setStraighten(0);setRotationTurns(0);setFlipH(false);setFlipV(false);setSkewX(0);setSkewY(0)}
  function commitCrop(){setCropCommitted(true);setOutputSize({w:Math.round(originalSize.w*cropBox.w),h:Math.round(originalSize.h*cropBox.h)})}

  async function addImageLayer(file?:File){
    if(!file)return;
    const id=Date.now();
    let asset:ImageBitmap|HTMLImageElement;
    try{
      asset=await createImageBitmap(file);
    }catch{
      const dataUrl=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>typeof reader.result==="string"?resolve(reader.result):reject(new Error("Could not read image"));reader.onerror=()=>reject(new Error("Could not read image"));reader.readAsDataURL(file)});
      asset=await new Promise<HTMLImageElement>((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error("Could not decode image"));image.src=dataUrl});
    }
    const width="width" in asset?asset.width:(asset as HTMLImageElement).naturalWidth;
    const height="height" in asset?asset.height:(asset as HTMLImageElement).naturalHeight;
    const base=canvasRef.current;
    const maxWidth=(base?.width??originalSize.w)*.35;
    const maxHeight=(base?.height??originalSize.h)*.35;
    const scale=Math.min(maxWidth/width,maxHeight/height,1);
    const layerWidth=Math.max(1,width*scale),layerHeight=Math.max(1,height*scale);
    const centerX=(base?.width??originalSize.w)/2,centerY=(base?.height??originalSize.h)/2;
    layerAssetsRef.current.set(id,asset);
    setLayers(l=>[...l,{id,name:file.name,kind:"image",visible:true,locked:false,x:centerX-layerWidth/2,y:centerY-layerHeight/2,width:layerWidth,height:layerHeight,rotation:0,opacity:100,blend:"Normal"}]);
    setSelectedLayer(id);
  }
  function addLayer(kind:Layer["kind"],name:string){const id=Date.now();setLayers(l=>[...l,{id,name,kind,visible:true,locked:false,x:50,y:50,width:120,height:60,rotation:0,opacity:100,blend:"Normal"}]);setSelectedLayer(id)}
  function reorder(id:number,direction:-1|1){setLayers(items=>{const i=items.findIndex(x=>x.id===id);const j=i+direction;if(j<0||j>=items.length)return items;const copy=[...items];[copy[i],copy[j]]=[copy[j],copy[i]];return copy})}
  function deleteLayer(id:number){
    const asset=layerAssetsRef.current.get(id);
    if(asset&&"close" in asset) asset.close();
    layerAssetsRef.current.delete(id);
    setLayers(items=>items.filter(item=>item.id!==id));
    setSelectedLayer(current=>current===id?null:current);
  }
  useEffect(()=>()=>{for(const asset of layerAssetsRef.current.values())if("close" in asset)asset.close();layerAssetsRef.current.clear()},[]);

  function presetRatio(preset:string) {
    const ratios:Record<string,[number,number]>={"1:1":[1,1],"4:3":[4,3],"3:2":[3,2],"16:9":[16,9],"4:5":[4,5],"9:16":[9,16]};
    if(preset==="Free") return null;
    if(preset==="Original"&&originalSize.w&&originalSize.h) return [originalSize.w,originalSize.h];
    return ratios[preset]??null;
  }
  function startCrop(event:React.PointerEvent,handle:string){
    event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId);
    cropDragRef.current={handle,x:event.clientX,y:event.clientY,box:{...cropBox}};
  }
  function moveCrop(event:React.PointerEvent){
    if(!cropDragRef.current||!cropFrameRef.current)return;
    const drag=cropDragRef.current;
    const rect=cropFrameRef.current.getBoundingClientRect();
    const dx=(event.clientX-drag.x)/rect.width;
    const dy=(event.clientY-drag.y)/rect.height;
    if(cropRafRef.current!==null)return;
    cropRafRef.current=requestAnimationFrame(()=>{
      cropRafRef.current=null;
      let box={...drag.box};
      const minW=40/rect.width,minH=40/rect.height;
      if(handleIncludes(drag.handle,"w")){box.w=Math.max(minW,box.w-dx);box.x=drag.box.x+drag.box.w-box.w}
      if(handleIncludes(drag.handle,"e")) box.w=Math.max(minW,box.w+dx);
      if(handleIncludes(drag.handle,"n")){box.h=Math.max(minH,box.h-dy);box.y=drag.box.y+drag.box.h-box.h}
      if(handleIncludes(drag.handle,"s")) box.h=Math.max(minH,box.h+dy);
      if(drag.handle==="move"){box.x=drag.box.x+dx;box.y=drag.box.y+dy}
      box.x=Math.max(0,Math.min(1-box.w,box.x));box.y=Math.max(0,Math.min(1-box.h,box.y));box.w=Math.min(box.w,1-box.x);box.h=Math.min(box.h,1-box.y);
      const ratio=presetRatio(cropPreset);
      if(ratio){
        const target=ratio[0]/ratio[1];
        if(box.w/box.h>target) box.w=box.h*target; else box.h=box.w/target;
      }
      setCropBox(box);
      setCropFrameSize({w:Math.round(originalSize.w*box.w),h:Math.round(originalSize.h*box.h)});
    });
  }
  function endCrop(){if(cropRafRef.current!==null){cancelAnimationFrame(cropRafRef.current);cropRafRef.current=null}cropDragRef.current=null}
  function handleIncludes(handle:string,letter:string){return handle==="move"?false:handle.startsWith(letter)||handle.endsWith(letter)}

  function startImageLayerTransform(event:React.PointerEvent,layer:Layer,kind:"move"|"resize"){
    event.preventDefault();event.stopPropagation();event.currentTarget.setPointerCapture(event.pointerId);
    imageLayerDragRef.current={kind,id:layer.id,x:event.clientX,y:event.clientY,layer:{...layer}};
  }
  function moveImageLayerTransform(event:React.PointerEvent){
    const drag=imageLayerDragRef.current,canvas=canvasRef.current,frame=cropFrameRef.current;
    if(!drag||!canvas||!frame)return;
    const rect=frame.getBoundingClientRect();
    const dx=(event.clientX-drag.x)*canvas.width/rect.width;
    const dy=(event.clientY-drag.y)*canvas.height/rect.height;
    setLayers(items=>items.map(layer=>{
      if(layer.id!==drag.id)return layer;
      if(drag.kind==="move")return {...layer,x:Math.max(0,Math.min(canvas.width-drag.layer.width,drag.layer.x+dx)),y:Math.max(0,Math.min(canvas.height-drag.layer.height,drag.layer.y+dy))};
      const ratio=drag.layer.width/drag.layer.height;
      const width=Math.max(24,Math.min(canvas.width-drag.layer.x,drag.layer.width+dx));
      const height=Math.max(24,width/ratio);
      return {...layer,width,height};
    }));
  }
  function endImageLayerTransform(){imageLayerDragRef.current=null}

  function paintRetouch(point:{x:number;y:number}) {
    const base=canvasRef.current,retouch=retouchRef.current;if(!base||!retouch)return;
    const ctx=retouch.getContext("2d");if(!ctx)return;
    if(retouch.width!==base.width||retouch.height!==base.height){retouch.width=base.width;retouch.height=base.height}
    if(retouchMode==="heal"){
      const baseCtx=base.getContext("2d",{willReadFrequently:true});if(!baseCtx)return;
      try{
        const pixels=baseCtx.getImageData(0,0,base.width,base.height);
        let r=0,g=0,b=0,count=0,radius=retouchSize;
        for(let y=Math.max(0,Math.floor(point.y-radius));y<Math.min(base.height,Math.ceil(point.y+radius));y++){
          for(let x=Math.max(0,Math.floor(point.x-radius));x<Math.min(base.width,Math.ceil(point.x+radius));x++){
            const distance=Math.hypot(x-point.x,y-point.y);
            if(distance>radius*.72&&distance<radius*1.15){const i=(y*base.width+x)*4;r+=pixels.data[i];g+=pixels.data[i+1];b+=pixels.data[i+2];count++}
          }
        }
        if(!count)return;
        ctx.save();ctx.fillStyle=`rgb(${r/count},${g/count},${b/count})`;ctx.globalAlpha=.35+retouchHardness/200;
        ctx.beginPath();ctx.arc(point.x,point.y,radius,0,Math.PI*2);ctx.fill();ctx.restore();
      }catch{return}
    } else if(cloneSource){
      const strokeStart=cloneStrokeStartRef.current??point;
      const offset={x:point.x-strokeStart.x,y:point.y-strokeStart.y};
      const source={x:cloneSource.x+offset.x,y:cloneSource.y+offset.y};
      const size=retouchSize;
      ctx.save();ctx.globalAlpha=cloneOpacity/100;
      ctx.beginPath();ctx.arc(point.x,point.y,size/2,0,Math.PI*2);ctx.clip();
      ctx.drawImage(base,source.x-size/2,source.y-size/2,size,size,point.x-size/2,point.y-size/2,size,size);
      ctx.restore();
    }
    setRetouchVersion(v=>v+1);
  }

  function overlayPoint(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas=overlayRef.current;if(!canvas)return null;
    const rect=canvas.getBoundingClientRect();
    return {x:(event.clientX-rect.left)*(canvas.width/rect.width),y:(event.clientY-rect.top)*(canvas.height/rect.height)};
  }
  function startOverlay(event: React.PointerEvent<HTMLCanvasElement>) {
    if(eyedropper){
      const canvas=canvasRef.current;
      if(canvas) eyedropperSample(event,canvas);
      event.preventDefault();
      return;
    }
    if(retouchMode==="heal"||retouchMode==="clone"){
      const canvas=canvasRef.current,retouch=retouchRef.current;if(!canvas||!retouch)return;
      const rect=canvas.getBoundingClientRect();
      const point={x:(event.clientX-rect.left)*(canvas.width/rect.width),y:(event.clientY-rect.top)*(canvas.height/rect.height)};
      if(retouchMode==="clone"&&(event.altKey||mobilePickSource)){
        setCloneSource(point);setMobilePickSource(false);return;
      }
      if(retouchMode==="clone"&&!cloneSource)return;
      event.currentTarget.setPointerCapture(event.pointerId);
      cloneStrokeStartRef.current=point;
      drawingRef.current=true;
      const snapshot=retouch.getContext("2d")?.getImageData(0,0,retouch.width,retouch.height);
      if(snapshot){retouchHistoryRef.current=[...retouchHistoryRef.current.slice(-19),snapshot];retouchFutureRef.current=[]}
      paintRetouch(point);
      return;
    }
    if(tool==="text"){const point=overlayPoint(event);const text=window.prompt("Text");const ctx=overlayRef.current?.getContext("2d");if(point&&text&&ctx){ctx.fillStyle=textColor;ctx.font="bold 32px sans-serif";ctx.fillText(text,point.x,point.y);addLayer("text",text)}return;}
    const point=overlayPoint(event);if(!point)return;drawingRef.current=true;shapeStartRef.current=point;event.currentTarget.setPointerCapture(event.pointerId);
  }
  function moveOverlay(event: React.PointerEvent<HTMLCanvasElement>) {
    if(drawingRef.current&&(retouchMode==="heal"||retouchMode==="clone")){
      const point=overlayPoint(event);if(point)paintRetouch(point);return;
    }
    if(!drawingRef.current)return;const point=overlayPoint(event);const ctx=overlayRef.current?.getContext("2d");if(!point||!ctx)return;
    if(tool==="brush"||tool==="eraser"){ctx.save();ctx.globalCompositeOperation=tool==="eraser"?"destination-out":"source-over";ctx.strokeStyle=brushColor;ctx.lineWidth=brushSize;ctx.lineCap="round";ctx.beginPath();ctx.moveTo(shapeStartRef.current?.x||point.x,shapeStartRef.current?.y||point.y);ctx.lineTo(point.x,point.y);ctx.stroke();ctx.restore();shapeStartRef.current=point;}
  }
  function endOverlay(event: React.PointerEvent<HTMLCanvasElement>) {
    if(drawingRef.current&&(retouchMode==="heal"||retouchMode==="clone")){drawingRef.current=false;cloneStrokeStartRef.current=null;return}
    if(!drawingRef.current)return;const point=overlayPoint(event);const start=shapeStartRef.current;const ctx=overlayRef.current?.getContext("2d");
    if(point&&start&&ctx&&["rect","ellipse","arrow","line"].includes(tool)){ctx.globalAlpha=shapeOpacity/100;ctx.strokeStyle=strokeColor;ctx.lineWidth=strokeWidth;ctx.beginPath();if(tool==="rect")ctx.rect(start.x,start.y,point.x-start.x,point.y-start.y);if(tool==="ellipse")ctx.ellipse((start.x+point.x)/2,(start.y+point.y)/2,Math.abs(point.x-start.x)/2,Math.abs(point.y-start.y)/2,0,0,Math.PI*2);if(tool==="line") {ctx.moveTo(start.x,start.y);ctx.lineTo(point.x,point.y)}if(tool==="arrow"){ctx.moveTo(start.x,start.y);ctx.lineTo(point.x,point.y);const angle=Math.atan2(point.y-start.y,point.x-start.x);ctx.moveTo(point.x,point.y);ctx.lineTo(point.x-14*Math.cos(angle-Math.PI/6),point.y-14*Math.sin(angle-Math.PI/6));ctx.moveTo(point.x,point.y);ctx.lineTo(point.x-14*Math.cos(angle+Math.PI/6),point.y-14*Math.sin(angle+Math.PI/6));}ctx.stroke();ctx.globalAlpha=1;addLayer(tool==="rect"?"shape":"shape",`${tool} shape`);}
    drawingRef.current=false;shapeStartRef.current=null;
  }

  async function exportImage(){
    const img=imageRef.current;if(!img)return;const canvas=document.createElement("canvas");const border=borderMode==="None"?0:Math.round(img.naturalWidth*(borderWidth/100));canvas.width=img.naturalWidth+border*2;canvas.height=img.naturalHeight+(borderMode==="Polaroid"?border*4:border*2);
    const ctx=canvas.getContext("2d");if(!ctx)return;    ctx.fillStyle=borderMode==="None"? "#fff":borderColor;ctx.fillRect(0,0,canvas.width,canvas.height);ctx.filter=`brightness(${100+adjust.brightness+adjust.exposure*8}% ) contrast(${100+adjust.contrast}% ) saturate(${100+adjust.saturation}% )`;ctx.drawImage(img,border,border,img.naturalWidth,img.naturalHeight);ctx.filter="none";
    try {
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
      applyHighlightSafeTone(pixels,adjust);
      ctx.putImageData(pixels,0,0);
    } catch {}
    if(fixSettings.amount>0) await applyUnsharpWorker(canvas,fixSettings.amount,fixSettings.radius,fixSettings.threshold);
    let overlayComposited=false;
    const previewScale=(previewSizeRef.current.width>0?img.naturalWidth/previewSizeRef.current.width:1);
    compositeLayersToCanvas(ctx,layers,layerAssetsRef.current,previewScale,retouchRef.current,border,border);
    ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";
    if(borderMode==="Polaroid"&&captionText.trim()){
      const fontFamily=captionFont==="Serif"?"Georgia, serif":captionFont==="Handwritten"?"cursive":"Arial, sans-serif";
      ctx.fillStyle=captionColor;ctx.font=`${Math.max(8,canvas.width*(captionSize/1000))}px ${fontFamily}`;ctx.textAlign="center";ctx.textBaseline="middle";
      ctx.fillText(captionText.trim(),canvas.width/2,img.naturalHeight+border+(border*3/2));
    }
    const mime=format;const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,mime,quality/100));if(!blob)return;const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=`${fileName}.${mime==="image/jpeg"?"jpg":mime==="image/webp"?"webp":"png"}`;a.click();URL.revokeObjectURL(url);setExportOpen(false);
  }

  const slider=(label:string,key:keyof Adjustments,min=-100,max=100)=>(
    <label className="grid gap-1.5 text-xs text-slate-600" key={key}>
      <span className="flex justify-between" onDoubleClick={()=>setAdjustment(key,0)}><span>{label}</span><span className="tabular-nums">{adjust[key]}</span></span>
      <input type="range" min={min} max={key==="denoise"||key==="addNoise"||key==="grain"||key==="shadows"||key==="highlights"?100:max} value={adjust[key]} onChange={e=>setAdjustment(key,Number(e.target.value))} onPointerUp={()=>commit(adjust)} />
    </label>
  );
  const outputW=outputSize.w+(borderMode==="None"?0:Math.round(outputSize.w*(borderWidth/50)));
  const outputH=outputSize.h+(borderMode==="None"?0:Math.round(outputSize.h*(borderWidth*(borderMode==="Polaroid"?75:50)/100)));

  return (
    <main className="h-[calc(100dvh-66px)] min-h-[560px] overflow-hidden bg-white text-slate-900">
      <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-2 sm:px-3">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-100 text-emerald-800"><Sparkles size={18}/></div>
          <div><p className="text-[10px] text-slate-400">Images / Photo Editor</p><h1 className="text-sm font-semibold">Photo Editor</h1></div>
          <button onClick={()=>setFavorite(v=>!v)} className={`ml-2 ${favorite?"text-amber-500":"text-slate-400"}`} aria-label="Favorite"><Star size={17} fill={favorite?"currentColor":"none"}/></button>
          <Link href="/tools" className="hidden text-xs text-slate-500 hover:text-emerald-700 md:block">Related</Link>
        </div>
        <div className="flex items-center gap-0.5 sm:gap-1">
          <button onClick={undo} disabled={!past.length} className="hidden rounded p-2 text-slate-600 disabled:opacity-30 sm:block" title="Undo"><Undo2 size={18}/></button>
          <button onClick={redo} disabled={!future.length} className="hidden rounded p-2 text-slate-600 disabled:opacity-30 sm:block" title="Redo"><Redo2 size={18}/></button>
          <button onClick={()=>setInspectorOpen(true)} className="rounded p-2 text-slate-600 lg:hidden" title="Open inspector"><SlidersHorizontal size={18}/></button>
          <button onClick={saveDraft} disabled={!sourceUrl} className="hidden items-center gap-1 rounded-md border border-[#254b38] px-3 py-2 text-xs font-semibold text-[#254b38] disabled:cursor-not-allowed disabled:opacity-40 sm:inline-flex"><Save size={15}/>Save</button>
          <button onClick={()=>setExportOpen(true)} disabled={!sourceUrl} className="inline-flex items-center gap-1 rounded-md bg-[#254b38] px-2.5 py-2 text-xs font-semibold text-white disabled:opacity-40 hover:bg-[#20362b] sm:px-3"><ArrowDownToLine size={15}/>Export</button>
          <span className="ml-1 hidden items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 sm:inline-flex"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500"/>Local</span>
        </div>
      </header>
      {saveNotice && <p className="absolute right-3 top-16 z-[60] rounded-md bg-[#254b38] px-3 py-2 text-xs text-white shadow-lg" role="status">{saveNotice}</p>}

      <div className="grid h-[calc(100%-56px-27px)] min-w-0 grid-cols-1 sm:grid-cols-[52px_minmax(0,1fr)] lg:grid-cols-[52px_minmax(420px,1fr)_292px]">
        <nav className="hidden flex-col items-center gap-1 overflow-y-auto border-r border-slate-200 bg-white py-2 lg:flex" aria-label="Photo tools">
          {tools.map(({id,label,icon:Icon})=><button key={id} title={label} onClick={()=>{setTool(id);setInspectorOpen(true)}} className={`grid h-9 w-9 place-items-center rounded-lg ${tool===id?"bg-indigo-100 text-indigo-700":"text-slate-500 hover:bg-slate-100"}`}><Icon size={17}/></button>)}
        </nav>
        <nav className="hidden flex-col items-center gap-1 overflow-y-auto border-r border-slate-200 bg-white py-2 sm:flex lg:hidden" aria-label="Tablet photo tools">
          {tools.map(({id,label,icon:Icon})=><button key={id} title={label} onClick={()=>setTool(id)} className={`grid h-9 w-9 place-items-center rounded-lg ${tool===id?"bg-indigo-100 text-indigo-700":"text-slate-500 hover:bg-slate-100"}`}><Icon size={17}/></button>)}
        </nav>
        <nav className="fixed inset-x-0 bottom-[27px] z-40 flex h-12 items-center gap-1 overflow-x-auto border-t border-slate-200 bg-white px-2 sm:hidden" aria-label="Mobile photo tools">
          {tools.map(({id,label,icon:Icon})=><button key={id} title={label} onClick={()=>{setTool(id);setInspectorOpen(true)}} className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${tool===id?"bg-indigo-100 text-indigo-700":"text-slate-500"}`}><Icon size={17}/></button>)}
        </nav>

        <section ref={stageRef} className="relative min-w-0 grid overflow-hidden bg-[#f1f2f5] p-3 pb-4 place-items-center sm:p-5 sm:pb-6">
          {!sourceUrl ? (
            <div className="flex w-full max-w-[560px] flex-col items-center gap-6 px-2">
              <div onDrop={e=>{e.preventDefault();e.dataTransfer.files?.[0]&&void loadImageFile(e.dataTransfer.files[0])}} onDragOver={e=>e.preventDefault()} className="w-full">
                <label className="grid h-56 w-full cursor-pointer place-items-center rounded-xl border-2 border-dashed border-slate-300 bg-white text-center sm:h-64">
                  <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif,image/svg+xml,.jpg,.jpeg,.png,.webp,.avif,.gif,.svg" className="hidden" onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)void loadImageFile(file)}}/>
                  <span><ImagePlus className="mx-auto text-slate-400"/><strong className="mt-3 block">Open or paste a photo</strong><span className="mt-1 block text-xs text-slate-500">Ctrl/Cmd + V, browse or drop</span></span>
                </label>
                {uploadError&&<p className="mt-3 text-center text-sm text-red-600" role="alert">{uploadError}</p>}
              </div>
              <div className="flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-1.5 shadow-lg">
                <button onClick={()=>setZoom(z=>Math.max(25,z-25))}><Minus size={15}/></button><span className="hidden px-1 text-xs text-slate-500 sm:inline">25</span><span className="hidden px-1 text-xs text-slate-500 sm:inline">50</span><span className="hidden px-1 text-xs text-slate-500 sm:inline">100</span><span className="hidden px-1 text-xs text-slate-500 sm:inline">200</span><button onClick={()=>setZoom(z=>Math.min(200,z+25))}><Plus size={15}/></button><button onClick={()=>setZoom(50)} className="border-l pl-2"><Maximize2 size={15}/></button><span className="rounded bg-slate-100 px-2 py-1 text-xs">{zoom}%</span>
              </div>
            </div>
          ) : (
            <>
              <div ref={cropFrameRef} className="relative origin-center transition-transform" style={{transform:`translate(${pan.x}px,${pan.y}px) scale(${zoom/100})`}}>
                <canvas ref={canvasRef} className="max-h-[70vh] max-w-[75vw] shadow-[0_8px_30px_rgba(15,23,42,.18)]"/>
                {renderDiagnostic&&<p className="absolute left-1/2 top-2 -translate-x-1/2 rounded bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">{renderDiagnostic}</p>}
                {sourceUrl&&<canvas ref={overlayRef} onPointerDown={startOverlay} onPointerMove={moveOverlay} onPointerUp={endOverlay} onPointerCancel={()=>{drawingRef.current=false}} style={{mixBlendMode:(["Multiply","Screen","Overlay"] as BlendMode[]).includes(layers.find(l=>l.id===selectedLayer)?.blend??"Normal" as BlendMode)?({Multiply:"multiply",Screen:"screen",Overlay:"overlay"} as const)[layers.find(l=>l.id===selectedLayer)?.blend as "Multiply"|"Screen"|"Overlay"]: "normal"}} className="absolute inset-0 h-full w-full touch-none"/>}
                {sourceUrl&&<canvas ref={retouchRef} className="pointer-events-none absolute inset-0 h-full w-full"/>}
                {canvasRef.current&&layers.filter(l=>l.kind==="image"&&l.visible).map(layer=>{
                  const canvas=canvasRef.current;
                  if(!canvas)return null;
                  return <div key={layer.id} onPointerDown={e=>{setSelectedLayer(layer.id);startImageLayerTransform(e,layer,"move")}} onPointerMove={moveImageLayerTransform} onPointerUp={endImageLayerTransform} onPointerCancel={endImageLayerTransform} className={`absolute border ${selectedLayer===layer.id?"border-indigo-500":"border-transparent"} touch-none`} style={{left:`${layer.x/canvas.width*100}%`,top:`${layer.y/canvas.height*100}%`,width:`${layer.width/canvas.width*100}%`,height:`${layer.height/canvas.height*100}%`,transform:`rotate(${layer.rotation}deg)`}}>
                    {selectedLayer===layer.id&&<button type="button" aria-label="Resize image layer" onPointerDown={e=>startImageLayerTransform(e,layer,"resize")} onPointerMove={moveImageLayerTransform} onPointerUp={endImageLayerTransform} className="absolute -bottom-2 -right-2 h-5 w-5 touch-none rounded-full border-2 border-white bg-indigo-500 shadow"/>}
                  </div>
                })}
                {tool==="crop"&&sourceUrl&&<CropOverlay box={cropBox} onStart={startCrop} onMove={moveCrop} onEnd={endCrop} size={cropFrameSize}/>}
              </div>
              <div className="absolute bottom-16 left-1/2 flex max-w-[calc(100%-16px)] -translate-x-1/2 items-center gap-1 overflow-x-auto rounded-full border border-slate-200 bg-white px-2 py-1.5 shadow-lg sm:bottom-24">
                <button onClick={()=>setZoom(z=>Math.max(25,z-25))}><Minus size={15}/></button><span className="hidden px-1 text-xs text-slate-500 sm:inline">25</span><span className="hidden px-1 text-xs text-slate-500 sm:inline">50</span><span className="hidden px-1 text-xs text-slate-500 sm:inline">100</span><span className="hidden px-1 text-xs text-slate-500 sm:inline">200</span><button onClick={()=>setZoom(z=>Math.min(200,z+25))}><Plus size={15}/></button><button onClick={()=>setZoom(50)} className="border-l pl-2"><Maximize2 size={15}/></button><span className="rounded bg-slate-100 px-2 py-1 text-xs">{zoom}%</span>
              </div>
            </>
          )}
        </section>

        <aside className="hidden overflow-y-auto border-l border-slate-200 bg-white lg:block">
          <div className="border-b border-slate-100 p-4">
            <h2 className="text-sm font-semibold">{tools.find(t=>t.id===tool)?.label}</h2>
            {tool==="crop"&&<div className="mt-4 space-y-4">
              <div className="grid grid-cols-4 gap-1">{["Free","Original","1:1","4:3","3:2","16:9","4:5","9:16"].map(x=><button onClick={()=>setCropPreset(x)} key={x} className={`rounded border px-1 py-2 text-[11px] ${cropPreset===x?"border-indigo-500 bg-indigo-50":"border-slate-200"}`}>{x}</button>)}</div>
              <p className="text-xs font-semibold">Rotate & flip</p><div className="flex gap-2"><button onClick={()=>rotatePreview(-90)} className="border p-2"><RotateCcw size={16}/></button><button onClick={()=>rotatePreview(90)} className="border p-2"><RotateCw size={16}/></button><button onClick={()=>setFlipV(v=>!v)} className="border p-2"><FlipVertical2 size={16}/></button><button onClick={()=>setFlipH(v=>!v)} className="border p-2"><FlipHorizontal2 size={16}/></button></div>
              <Range label="Straighten" value={straighten} min={-45} max={45} onChange={setStraighten}/>
              <Range label="Perspective vertical" value={skewY} min={-30} max={30} onChange={setSkewY}/>
              <Range label="Perspective horizontal" value={skewX} min={-30} max={30} onChange={setSkewX}/>
              <p className="text-xs text-slate-500">Drag handles to crop. Hold Space to pan.</p>
              <div className="grid grid-cols-2 gap-2"><button onClick={resetTransform} className="rounded border py-2 text-xs">Reset</button><button onClick={commitCrop} className="rounded bg-slate-900 py-2 text-xs text-white">Done</button></div>
            </div>}
            {tool==="adjust"&&<div className="mt-4 space-y-5">
              <Group label="Light"><Range label="Exposure" value={adjust.exposure} min={-30} max={30} onChange={v=>setAdjustment("exposure",v)} /><Range label="Brightness" value={adjust.brightness} min={-50} max={50} onChange={v=>setAdjustment("brightness",v)} /><Range label="Contrast" value={adjust.contrast} min={-50} max={50} onChange={v=>setAdjustment("contrast",v)} /><Range label="Highlights" value={adjust.highlights} min={-100} max={100} onChange={v=>setAdjustment("highlights",v)} /><Range label="Shadows" value={adjust.shadows} min={-100} max={100} onChange={v=>setAdjustment("shadows",v)} /></Group>
              <Group label="Color"><Range label="Saturation" value={adjust.saturation} min={-100} max={100} onChange={v=>setAdjustment("saturation",v)} /><Range label="Vibrance" value={adjust.vibrance} min={-100} max={100} onChange={v=>setAdjustment("vibrance",v)} /><Range label="Temperature" value={adjust.temperature} min={-50} max={50} onChange={v=>setAdjustment("temperature",v)} /><Range label="Tint" value={adjust.tint} min={-50} max={50} onChange={v=>setAdjustment("tint",v)} /></Group>
              <Group label="Detail"><Range label="Sharpness" value={adjust.sharpness} min={0} max={100} onChange={v=>setAdjustment("sharpness",v)} /><Range label="Blur" value={adjust.blur} min={0} max={100} onChange={v=>setAdjustment("blur",v)} /><Range label="Remove Noise" value={adjust.denoise} min={0} max={100} onChange={v=>setAdjustment("denoise",v)} /></Group>
              <Group label="Effects"><Range label="Vignette" value={adjust.vignette} min={0} max={100} onChange={v=>setAdjustment("vignette",v)} /><Range label="Grain" value={adjust.grain} min={0} max={100} onChange={v=>setAdjustment("grain",v)} /><Range label="Add Noise" value={adjust.addNoise} min={0} max={100} onChange={v=>setAdjustment("addNoise",v)} /></Group>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={monochromeNoise} onChange={e=>setMonochromeNoise(e.target.checked)}/>Monochrome noise</label>
              <button onClick={resetAdjust} className="w-full rounded border border-slate-300 py-2 text-xs">Reset Adjustments</button>
              <p className="text-[11px] text-slate-400">Double-click a label to reset it. Edits are non-destructive.</p>
            </div>}
            {tool==="fix"&&<div className="mt-4 space-y-4">
              <div className="grid gap-2"><p className="text-xs font-semibold">One-click presets</p><button onClick={()=>applyFixPreset("portrait")} className="rounded-md border border-slate-200 px-2 py-2 text-xs">Auto Enhance Portrait</button><button onClick={()=>applyFixPreset("restore")} className="rounded-md border border-slate-200 px-2 py-2 text-xs">Restore / Fix Blur</button><button onClick={()=>applyFixPreset("document")} className="rounded-md border border-slate-200 px-2 py-2 text-xs">Crisp Scanned Document</button><button onClick={()=>{resetAdjust();setFixSettings({dehaze:0,removeNoise:0,highlights:0,shadows:0,amount:0,radius:1.2,threshold:4})}} className="rounded-md border border-slate-300 py-2 text-xs">Reset Fix Photo</button></div>
              <div><div className="mb-2 flex items-center justify-between"><p className="text-xs font-semibold">Histogram + Auto Levels</p><button onClick={autoLevels} className="rounded border px-2 py-1 text-[10px]">Auto</button></div><canvas ref={histogramRef} className="h-20 w-full rounded bg-slate-100"/><div className="mt-2 flex items-center gap-2 text-[10px] text-slate-500"><input type="range" className="w-1/3"/><input type="range" className="w-1/3"/><input type="range" className="w-1/3"/></div></div>
              <div className="space-y-3"><Range label="Dehaze" value={fixSettings.dehaze} min={0} max={100} onChange={v=>setFixSettings(s=>({...s,dehaze:v}))}/><Range label="Remove Noise" value={fixSettings.removeNoise} min={0} max={100} onChange={v=>setFixSettings(s=>({...s,removeNoise:v}))}/><Range label="Highlight Recovery" value={fixSettings.highlights} min={0} max={100} onChange={v=>setFixSettings(s=>({...s,highlights:v}))}/><Range label="Shadow Lift" value={fixSettings.shadows} min={0} max={100} onChange={v=>setFixSettings(s=>({...s,shadows:v}))}/></div>
              <div className="space-y-3"><p className="text-xs font-semibold">Unsharp Mask</p><Range label="Amount" value={fixSettings.amount} min={0} max={150} onChange={v=>setFixSettings(s=>({...s,amount:v}))}/><Range label="Radius" value={Math.round(fixSettings.radius*10)} min={5} max={30} onChange={v=>setFixSettings(s=>({...s,radius:v/10}))}/><Range label="Threshold" value={fixSettings.threshold} min={0} max={30} onChange={v=>setFixSettings(s=>({...s,threshold:v}))}/></div>
              <div><p className="mb-2 text-xs font-semibold">Selective color</p><div className="flex flex-wrap gap-1">{["Red","Orange (Skin)","Yellow","Green","Blue"].map(h=><button onClick={()=>setHslHue(h)} key={h} className={`rounded-full border px-2 py-1 text-[10px] ${hslHue===h?"border-indigo-500 bg-indigo-50":"border-slate-200"}`}>{h}</button>)}</div><Range label="Saturation" value={hslSaturation} min={-100} max={100} onChange={setHslSaturation}/><Range label="Luminance" value={hslLuminance} min={-100} max={100} onChange={setHslLuminance}/></div>
              <div className="space-y-2"><p className="text-xs font-semibold">Retouch / White Balance</p><div className="grid grid-cols-2 gap-2"><button onClick={applyAutoWhiteBalance} className="rounded border px-2 py-2 text-xs">Auto WB</button><button onClick={()=>{activateEyedropper();setRetouchMode("none")}} className={`rounded border px-2 py-2 text-xs ${eyedropper?"border-indigo-500 bg-indigo-50":"border-slate-200"}`}>Eyedropper</button></div><div className="grid grid-cols-2 gap-2"><button onClick={()=>setRetouchMode("heal")} className={`rounded border py-2 text-xs ${retouchMode==="heal"?"border-indigo-500 bg-indigo-50":"border-slate-200"}`}>Spot Healing (J)</button><button onClick={()=>setRetouchMode("clone")} className={`rounded border py-2 text-xs ${retouchMode==="clone"?"border-indigo-500 bg-indigo-50":"border-slate-200"}`}>Clone Stamp (S)</button></div><Range label="Retouch size" value={retouchSize} min={8} max={100} onChange={setRetouchSize}/><Range label="Hardness" value={retouchHardness} min={0} max={100} onChange={setRetouchHardness}/><button onClick={()=>setMobilePickSource(v=>!v)} className="rounded border px-2 py-2 text-xs">{mobilePickSource?"Painting":"Pick source"} / Paint</button></div>
              <button onPointerDown={()=>setCompareFix(true)} onPointerUp={()=>setCompareFix(false)} onPointerLeave={()=>setCompareFix(false)} className="w-full rounded border py-2 text-xs">Hold Before / After</button>
            </div>}
            {tool==="filters"&&<div className="mt-4 grid grid-cols-3 gap-2">{filters.map(name=><button onClick={()=>applyFilter(name)} key={name} className={`text-center ${activePreset===name?"text-indigo-700":""}`}><span className={`block h-14 rounded-md border-2 ${activePreset===name?"border-indigo-500":"border-slate-200"} bg-gradient-to-br from-slate-200 via-amber-100 to-emerald-200`}/><span className="mt-1 block text-[10px]">{name}</span></button>)}</div>}
            {tool==="frame"&&<div className="mt-4 space-y-4"><button onClick={()=>{setBorderMode("None");setBorderWidth(0)}} className="ml-auto block text-xs text-slate-500">Reset</button><div className="grid grid-cols-3 gap-1">{(["None","Border","Polaroid"] as const).map(x=><button onClick={()=>setBorderMode(x)} className={`rounded border py-2 text-xs ${borderMode===x?"border-indigo-500 bg-indigo-50":"border-slate-200"}`} key={x}>{x}</button>)}</div><label className="block text-xs">Color<input type="color" value={borderColor} onChange={e=>setBorderColor(e.target.value)} className="ml-2"/></label><Range label="Width" value={borderWidth} min={0} max={30} onChange={setBorderWidth}/><Range label="Corner radius" value={borderRadius} min={0} max={50} onChange={setBorderRadius}/></div>}
            {tool==="frame"&&borderMode==="Polaroid"&&<div className="mt-4 space-y-3 border-t border-slate-200 pt-4"><label className="grid gap-1.5 text-xs">Caption text<input value={captionText} onChange={e=>setCaptionText(e.target.value)} placeholder="e.g., Patna, Dec 2026" className="rounded border border-slate-300 px-2 py-2"/></label><label className="block text-xs">Caption color<input type="color" value={captionColor} onChange={e=>setCaptionColor(e.target.value)} className="ml-2"/></label><label className="grid gap-1 text-xs">Font<select value={captionFont} onChange={e=>setCaptionFont(e.target.value as "Sans"|"Serif"|"Handwritten")} className="rounded border p-2"><option>Sans</option><option>Serif</option><option>Handwritten</option></select></label><Range label="Caption size" value={captionSize} min={1} max={8} onChange={setCaptionSize}/></div>}
            {tool==="brush"&&<div className="mt-4 space-y-4"><label className="block text-xs">Brush color<input type="color" value={brushColor} onChange={e=>setBrushColor(e.target.value)} className="ml-2"/></label><Range label="Brush size" value={brushSize} min={1} max={60} onChange={setBrushSize}/><p className="text-xs text-slate-500">The eraser removes brush strokes only; your photo is never altered.</p></div>}
            {tool==="eraser"&&<p className="mt-4 text-xs text-slate-500">The eraser removes brush strokes only; your photo is never altered.</p>}
            {["text","rect","ellipse","arrow","line"].includes(tool)&&<ToolInspector tool={tool} strokeColor={strokeColor} setStrokeColor={setStrokeColor} strokeWidth={strokeWidth} setStrokeWidth={setStrokeWidth} opacity={shapeOpacity} setOpacity={setShapeOpacity} textColor={textColor} setTextColor={setTextColor}/>}
          </div>

          <div className="border-t border-slate-200 p-3">
            <div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-semibold">Layers ({layers.length})</h3><button onClick={()=>layerInputRef.current?.click()} title="Add image layer"><Plus size={16}/></button></div>
            <input ref={layerInputRef} type="file" accept="image/*" className="hidden" onChange={e=>addImageLayer(e.target.files?.[0])}/>
            {!layers.length?<p className="rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-500">Add text, shapes, arrows, drawings or images. They appear here as layers above the photo.</p>:<div className="space-y-1">{layers.map(l=><div onClick={()=>setSelectedLayer(l.id)} className={`flex items-center gap-1 rounded border p-2 ${selectedLayer===l.id?"border-indigo-400 bg-indigo-50":"border-slate-200"}`} key={l.id}><button onClick={()=>setLayers(items=>items.map(x=>x.id===l.id?{...x,visible:!x.visible}:x))}>{l.visible?<Eye size={14}/>:<EyeOff size={14}/>}</button><span className="min-w-0 flex-1 truncate text-xs">{l.name}</span><button onClick={()=>reorder(l.id,-1)}><ChevronUp size={13}/></button><button onClick={()=>reorder(l.id,1)}><ChevronDown size={13}/></button><button onClick={()=>setLayers(items=>items.map(x=>x.id===l.id?{...x,locked:!x.locked}:x))}>{l.locked?<Lock size={13}/>:<LockOpen size={13}/>}</button></div>)}</div>}
            {selectedLayer&&<div className="mt-3 space-y-2">
              <label className="grid gap-1 text-xs">Blend mode<select value={layers.find(l=>l.id===selectedLayer)?.blend??"Normal"} onChange={e=>setLayers(items=>items.map(l=>l.id===selectedLayer?{...l,blend:e.target.value as BlendMode}:l))} className="rounded border p-1.5"><option>Normal</option><option>Multiply</option><option>Screen</option><option>Overlay</option></select></label>
              <label className="grid gap-1 text-xs">Opacity<input type="range" min={0} max={100} value={layers.find(l=>l.id===selectedLayer)?.opacity??100} onChange={e=>setLayers(items=>items.map(l=>l.id===selectedLayer?{...l,opacity:Number(e.target.value)}:l))}/></label>
              <button onClick={()=>setLayers(items=>items.map(l=>l.id===selectedLayer?{...l,rotation:(l.rotation+90)%360}:l))} className="w-full rounded border py-1.5 text-xs">Rotate 90°</button>
              <div className="flex gap-1"><button onClick={()=>{const source=layers.find(l=>l.id===selectedLayer);if(!source)return;const id=Date.now();setLayers(items=>[...items,{...source,id,name:`${source.name} copy`,x:source.x+20,y:source.y+20}]);setSelectedLayer(id)}} className="flex-1 border p-1.5"><Copy size={13} className="mx-auto"/></button><button onClick={()=>deleteLayer(selectedLayer)} className="flex-1 border border-red-200 p-1.5 text-red-600"><Trash2 size={13} className="mx-auto"/></button><button onClick={()=>{const name=window.prompt("Layer name",layers.find(l=>l.id===selectedLayer)?.name);if(name)setLayers(items=>items.map(l=>l.id===selectedLayer?{...l,name}:l))}} className="flex-1 border p-1.5 text-[10px]">Rename</button></div>
            </div>}
          </div>
        </aside>
      </div>

      <footer className="flex h-[27px] items-center justify-between border-t border-slate-200 bg-white px-3 text-[10px] text-slate-500">
        <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-500"/>{originalSize.w||"—"} × {originalSize.h||"—"} → {outputW||"—"} × {outputH||"—"} · {zoom}%</span>
        <span className="hidden sm:inline">Runs in this browser · nothing uploaded</span>
      </footer>

      {inspectorOpen && <div className="fixed inset-x-0 bottom-[39px] z-50 max-h-[58vh] overflow-y-auto rounded-t-2xl border-t border-slate-200 bg-white p-4 shadow-[0_-12px_35px_rgba(15,23,42,.18)] lg:hidden">
        <div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">{tools.find(t=>t.id===tool)?.label}</h2><button type="button" onClick={()=>setInspectorOpen(false)} className="rounded-full border px-2.5 py-1 text-sm">Close</button></div>
        {tool==="adjust" && <div className="grid gap-5 sm:grid-cols-2">
          <Group label="Light"><Range label="Exposure" value={adjust.exposure} min={-30} max={30} onChange={v=>setAdjustment("exposure",v)} /><Range label="Brightness" value={adjust.brightness} min={-50} max={50} onChange={v=>setAdjustment("brightness",v)} /><Range label="Contrast" value={adjust.contrast} min={-50} max={50} onChange={v=>setAdjustment("contrast",v)} /><Range label="Highlights" value={adjust.highlights} min={-100} max={100} onChange={v=>setAdjustment("highlights",v)} /><Range label="Shadows" value={adjust.shadows} min={-100} max={100} onChange={v=>setAdjustment("shadows",v)} /></Group>
          <Group label="Color"><Range label="Saturation" value={adjust.saturation} min={-100} max={100} onChange={v=>setAdjustment("saturation",v)} /><Range label="Vibrance" value={adjust.vibrance} min={-100} max={100} onChange={v=>setAdjustment("vibrance",v)} /><Range label="Temperature" value={adjust.temperature} min={-50} max={50} onChange={v=>setAdjustment("temperature",v)} /><Range label="Tint" value={adjust.tint} min={-50} max={50} onChange={v=>setAdjustment("tint",v)} /></Group>
          <Group label="Detail"><Range label="Sharpness" value={adjust.sharpness} min={0} max={100} onChange={v=>setAdjustment("sharpness",v)} /><Range label="Blur" value={adjust.blur} min={0} max={100} onChange={v=>setAdjustment("blur",v)} /><Range label="Remove Noise" value={adjust.denoise} min={0} max={100} onChange={v=>setAdjustment("denoise",v)} /></Group>
          <Group label="Effects"><Range label="Vignette" value={adjust.vignette} min={0} max={100} onChange={v=>setAdjustment("vignette",v)} /><Range label="Grain" value={adjust.grain} min={0} max={100} onChange={v=>setAdjustment("grain",v)} /><Range label="Add Noise" value={adjust.addNoise} min={0} max={100} onChange={v=>setAdjustment("addNoise",v)} /><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={monochromeNoise} onChange={e=>setMonochromeNoise(e.target.checked)}/>Monochrome noise</label></Group>
          <button onClick={resetAdjust} className="col-span-full rounded border border-slate-300 py-2 text-xs">Reset Adjustments</button>
        </div>}
        {tool==="filters"&&<div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{filters.map(name=><button onClick={()=>applyFilter(name)} key={name} className={`text-center ${activePreset===name?"text-indigo-700":""}`}><span className={`block h-14 rounded-md border-2 ${activePreset===name?"border-indigo-500":"border-slate-200"} bg-gradient-to-br from-slate-200 via-amber-100 to-emerald-200`}/><span className="mt-1 block text-[10px]">{name}</span></button>)}</div>}
        {tool==="crop"&&<div className="space-y-4"><div className="grid grid-cols-4 gap-1">{["Free","Original","1:1","4:3","3:2","16:9","4:5","9:16"].map(x=><button onClick={()=>setCropPreset(x)} key={x} className={`rounded border py-2 text-[11px] ${cropPreset===x?"border-indigo-500 bg-indigo-50":"border-slate-200"}`}>{x}</button>)}</div><Range label="Straighten" value={straighten} min={-45} max={45} onChange={setStraighten}/><Range label="Perspective vertical" value={skewY} min={-30} max={30} onChange={setSkewY}/><Range label="Perspective horizontal" value={skewX} min={-30} max={30} onChange={setSkewX}/><button onClick={commitCrop} className="w-full rounded bg-slate-900 py-2 text-xs text-white">Done</button></div>}
        {tool==="frame"&&<div className="space-y-4"><div className="grid grid-cols-3 gap-1">{(["None","Border","Polaroid"] as const).map(x=><button onClick={()=>setBorderMode(x)} className={`rounded border py-2 text-xs ${borderMode===x?"border-indigo-500 bg-indigo-50":"border-slate-200"}`} key={x}>{x}</button>)}</div><label className="block text-xs">Color<input type="color" value={borderColor} onChange={e=>setBorderColor(e.target.value)} className="ml-2"/></label><Range label="Width" value={borderWidth} min={0} max={30} onChange={setBorderWidth}/><Range label="Corner radius" value={borderRadius} min={0} max={50} onChange={setBorderRadius}/></div>}
        {tool==="frame"&&borderMode==="Polaroid"&&<div className="mt-4 space-y-3 border-t border-slate-200 pt-4"><label className="grid gap-1 text-xs">Caption text<input value={captionText} onChange={e=>setCaptionText(e.target.value)} placeholder="e.g., Patna, Dec 2026" className="rounded border px-2 py-2"/></label><label className="block text-xs">Caption color<input type="color" value={captionColor} onChange={e=>setCaptionColor(e.target.value)} className="ml-2"/></label><label className="grid gap-1 text-xs">Font<select value={captionFont} onChange={e=>setCaptionFont(e.target.value as "Sans"|"Serif"|"Handwritten")} className="rounded border p-2"><option>Sans</option><option>Serif</option><option>Handwritten</option></select></label><Range label="Caption size" value={captionSize} min={1} max={8} onChange={setCaptionSize}/></div>}
        {tool==="brush"&&<div className="space-y-4"><label className="block text-xs">Brush color<input type="color" value={brushColor} onChange={e=>setBrushColor(e.target.value)} className="ml-2"/></label><Range label="Brush size" value={brushSize} min={1} max={60} onChange={setBrushSize}/><p className="text-xs text-slate-500">The eraser removes brush strokes only.</p></div>}
        {tool==="eraser"&&<p className="text-sm text-slate-600">The eraser removes brush strokes only; your photo is never altered.</p>}
        {["text","rect","ellipse","arrow","line"].includes(tool)&&<ToolInspector tool={tool} strokeColor={strokeColor} setStrokeColor={setStrokeColor} strokeWidth={strokeWidth} setStrokeWidth={setStrokeWidth} opacity={shapeOpacity} setOpacity={setShapeOpacity} textColor={textColor} setTextColor={setTextColor}/>}
        {tool==="layers"&&<div><p className="text-xs text-slate-500">Layers ({layers.length})</p><button onClick={()=>layerInputRef.current?.click()} className="mt-3 rounded border px-3 py-2 text-xs">Add image layer</button></div>}
      </div>}

      {exportOpen&&<div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4"><div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl"><div className="flex items-center justify-between"><h2 className="font-semibold">Export photo</h2><button onClick={()=>setExportOpen(false)}>×</button></div><label className="mt-4 grid gap-2 text-sm">Format<select value={format} onChange={e=>setFormat(e.target.value)} className="rounded border p-2"><option value="image/png">PNG</option><option value="image/jpeg">JPEG</option><option value="image/webp">WebP</option><option value="image/avif">AVIF (if supported)</option></select></label>{format==="image/jpeg"&&<p className="mt-2 text-xs text-slate-500">Transparent areas turn white when exporting JPEG.</p>}<Range label="Quality" value={quality} min={10} max={100} onChange={setQuality}/><p className="text-xs text-slate-500">{originalSize.w||"—"} × {originalSize.h||"—"} px</p><Link href="/tools/target-kb-file-resizer" className="mt-3 block text-sm font-semibold text-emerald-700 underline">Compress to target KB</Link><button onClick={exportImage} className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 py-3 text-sm font-semibold text-white"><ArrowDownToLine size={16}/>Download</button></div></div>}
    </main>
  );
}

function Range({label,value,min,max,onChange}:{label:string;value:number;min:number;max:number;onChange:(n:number)=>void}){return <label className="grid gap-1.5 text-xs text-slate-600"><span className="flex justify-between" onDoubleClick={()=>onChange(0)}><span>{label}</span><span>{value}{label==="Straighten"?"°":""}</span></span><input type="range" min={min} max={max} value={value} onChange={e=>onChange(Number(e.target.value))}/></label>}
function Group({label,children}:{label:string;children:React.ReactNode}){return <div className="space-y-3"><p className="text-xs font-semibold text-slate-900">{label}</p>{children}</div>}
function ToolInspector({tool,strokeColor,setStrokeColor,strokeWidth,setStrokeWidth,opacity,setOpacity,textColor,setTextColor}:{tool:string;strokeColor:string;setStrokeColor:(v:string)=>void;strokeWidth:number;setStrokeWidth:(v:number)=>void;opacity:number;setOpacity:(v:number)=>void;textColor:string;setTextColor:(v:string)=>void}){return <div className="mt-4 space-y-3 text-xs text-slate-600"><p>Draw or place {tool} on the canvas.</p>{tool==="text"?<label className="block">Text color<input type="color" value={textColor} onChange={e=>setTextColor(e.target.value)} className="ml-2"/></label>:<label className="block">Color or stroke<input type="color" value={strokeColor} onChange={e=>setStrokeColor(e.target.value)} className="ml-2"/></label>}<Range label="Stroke width" value={strokeWidth} min={1} max={30} onChange={setStrokeWidth}/><Range label="Opacity" value={opacity} min={0} max={100} onChange={setOpacity}/></div>}

function CropOverlay({box,onStart,onMove,onEnd,size}:{box:{x:number;y:number;w:number;h:number};onStart:(event:React.PointerEvent,handle:string)=>void;onMove:(event:React.PointerEvent)=>void;onEnd:()=>void;size:{w:number;h:number}}){
  const style={left:`${box.x*100}%`,top:`${box.y*100}%`,width:`${box.w*100}%`,height:`${box.h*100}%`};
  const handles=[
    ["nw","-left-3 -top-3 cursor-nwse-resize"],["n","left-1/2 -top-3 -translate-x-1/2 cursor-ns-resize"],["ne","-right-3 -top-3 cursor-nesw-resize"],
    ["e","-right-3 top-1/2 -translate-y-1/2 cursor-ew-resize"],["se","-right-3 -bottom-3 cursor-nwse-resize"],["s","left-1/2 -bottom-3 -translate-x-1/2 cursor-ns-resize"],
    ["sw","-left-3 -bottom-3 cursor-nesw-resize"],["w","-left-3 top-1/2 -translate-y-1/2 cursor-ew-resize"],
  ];
  return <div className="absolute touch-none" style={style} onPointerDown={e=>onStart(e,"move")} onPointerMove={onMove} onPointerUp={onEnd} onPointerCancel={onEnd}>
    <div className="pointer-events-none absolute inset-0 border border-white shadow-[0_0_0_9999px_rgba(15,23,42,.28)]">
      <div className="absolute inset-y-0 left-1/3 w-px bg-white/70"/><div className="absolute inset-y-0 left-2/3 w-px bg-white/70"/><div className="absolute inset-x-0 top-1/3 h-px bg-white/70"/><div className="absolute inset-x-0 top-2/3 h-px bg-white/70"/>
    </div>
    {handles.map(([handle,position])=><button type="button" aria-label={`${handle} crop handle`} key={handle} onPointerDown={e=>{e.stopPropagation();onStart(e,handle)}} onPointerMove={onMove} onPointerUp={onEnd} onPointerCancel={onEnd} className={`absolute z-10 h-8 w-8 touch-none bg-transparent ${position}`}>
      <span className={`absolute block bg-white ${handle==="n"||handle==="s"?"h-1 w-5 left-1.5 top-3.5":handle==="e"||handle==="w"?"h-5 w-1 left-3.5 top-1.5":handle==="nw"||handle==="se"?"h-5 w-1.5 left-1.5 top-1.5":"h-5 w-1.5 right-1.5 top-1.5"}`}/>
    </button>)}
    <div className="pointer-events-none absolute left-1/2 top-full mt-2 -translate-x-1/2 whitespace-nowrap rounded bg-slate-950/80 px-2 py-1 text-xs text-white">{size.w||"—"} × {size.h||"—"}</div>
  </div>
}
