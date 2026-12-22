export interface DenoiseRequest { type:"denoise"; buffer:ArrayBuffer; width:number; height:number; strength:number }
export interface UnsharpRequest { type:"unsharp"; buffer:ArrayBuffer; width:number; height:number; amount:number; radius:number; threshold:number }
type Request = DenoiseRequest | UnsharpRequest;

self.onmessage=(event:MessageEvent<Request>)=>{
  const request=event.data;
  if(request.type==="denoise"){
    const {buffer,width,height,strength}=request;
    if(strength<=0){self.postMessage({buffer,width,height},[buffer]);return}
    const src=new Uint8ClampedArray(buffer),out=new Uint8ClampedArray(src.length);
    const radius=strength>55?2:1,colorSigma=12+strength*.48,colorSigmaSq2=2*colorSigma*colorSigma;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const i=(y*width+x)*4,r0=src[i],g0=src[i+1],b0=src[i+2];let rs=0,gs=0,bs=0,ws=0;
      for(let dy=-radius;dy<=radius;dy++){const ny=y+dy;if(ny<0||ny>=height)continue;for(let dx=-radius;dx<=radius;dx++){const nx=x+dx;if(nx<0||nx>=width)continue;const ni=(ny*width+nx)*4,dr=src[ni]-r0,dg=src[ni+1]-g0,db=src[ni+2]-b0,w=Math.exp(-(dr*dr+dg*dg+db*db)/colorSigmaSq2);rs+=src[ni]*w;gs+=src[ni+1]*w;bs+=src[ni+2]*w;ws+=w}}
      out[i]=rs/ws;out[i+1]=gs/ws;out[i+2]=bs/ws;out[i+3]=src[i+3];
    }
    self.postMessage({buffer:out.buffer,width,height},[out.buffer]);return;
  }
  const {buffer,width,height,amount,radius,threshold}=request;
  if(amount<=0){self.postMessage({buffer,width,height},[buffer]);return}
  const src=new Uint8ClampedArray(buffer),out=new Uint8ClampedArray(src);
  const radiusPx=Math.max(.5,radius),kernel=Math.max(1,Math.round(radiusPx));
  const horizontal=new Float32Array(src.length);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){for(let c=0;c<3;c++){let sum=0,count=0;for(let k=-kernel;k<=kernel;k++){const xx=x+k;if(xx<0||xx>=width)continue;sum+=src[(y*width+xx)*4+c];count++}horizontal[(y*width+x)*4+c]=sum/count}}
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)for(let c=0;c<3;c++){let sum=0,count=0;for(let k=-kernel;k<=kernel;k++){const yy=y+k;if(yy<0||yy>=height)continue;sum+=horizontal[(yy*width+x)*4+c];count++}const blurred=sum/count,original=src[(y*width+x)*4+c],difference=original-blurred;out[(y*width+x)*4+c]=Math.abs(difference)>=threshold?Math.max(0,Math.min(255,original+difference*(amount/100))):original}
  self.postMessage({buffer:out.buffer,width,height},[out.buffer]);
};
