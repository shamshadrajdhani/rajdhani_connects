'use client'
import {useEffect,useRef,useState} from 'react'
import {drawWarped,orderCorners,type Pt,type Quad} from './warp'
export function CameraPreview({src}:{src:string}){
 const video=useRef<HTMLVideoElement>(null),canvas=useRef<HTMLCanvasElement>(null),stream=useRef<MediaStream|null>(null)
 const [opened,setOpened]=useState(false),[error,setError]=useState(''),[points,setPoints]=useState<Pt[]>([]),[opacity,setOpacity]=useState(.85),[count,setCount]=useState(5)
 const epoch=useRef(0),[loaded,setLoaded]=useState(false)
 function stop(){epoch.current++;stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;setOpened(false);setPoints([]);setLoaded(false)}
 useEffect(()=>()=>{epoch.current++;stream.current?.getTracks().forEach(t=>t.stop())},[])
 async function start(){
   setError('');setOpened(true);const token=++epoch.current
   try{
    const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false})
    if(token!==epoch.current){media.getTracks().forEach(t=>t.stop());return}
    stream.current=media
    if(video.current){video.current.srcObject=media;await video.current.play();setLoaded(true)}
   }catch{if(token===epoch.current){stop();setError('Camera unavailable or permission denied. Use My Room Photo.')}}
 }
 useEffect(()=>{
  if(!opened||!loaded)return
  const img=new Image();img.crossOrigin='anonymous';img.src=src
  const pattern=document.createElement('canvas');pattern.width=pattern.height=768
  let frame=0,dirty=true
  img.onload=()=>{dirty=true}
  function draw(){
   const v=video.current,c=canvas.current
   if(!v||!c)return
   if(v.videoWidth&&v.videoHeight&&(c.width!==v.videoWidth||c.height!==v.videoHeight)){c.width=v.videoWidth;c.height=v.videoHeight;dirty=true}
   const ctx=c.getContext('2d')!;ctx.clearRect(0,0,c.width,c.height)
   if(points.length===4&&img.complete&&img.naturalWidth){
    if(dirty){const p=pattern.getContext('2d')!;p.fillStyle='#d1ccc2';p.fillRect(0,0,768,768);const size=768/count;for(let y=0;y<count;y++)for(let x=0;x<count;x++)p.drawImage(img,x*size+1,y*size+1,size-2,size-2);dirty=false}
    const q=orderCorners(points.map(p=>({x:p.x*c.width,y:p.y*c.height}))) as Quad
    ctx.globalAlpha=opacity;drawWarped(ctx,pattern,768,768,q,10);ctx.globalAlpha=1
   }
   ctx.fillStyle='#fff';ctx.strokeStyle='#0f766e';ctx.lineWidth=3
   for(const p of points){ctx.beginPath();ctx.arc(p.x*c.width,p.y*c.height,7,0,Math.PI*2);ctx.fill();ctx.stroke()}
   frame=requestAnimationFrame(draw)
  }
  draw();return()=>cancelAnimationFrame(frame)
 },[opened,loaded,src,points,opacity,count])
 return <div className="mt-2 rounded-lg border p-2 text-xs">
 {!opened?<button type="button" className="rounded-lg border px-3 py-2 font-semibold" onClick={start}>Live camera preview</button>:<>
 <div className="relative overflow-hidden rounded-lg bg-black"><video ref={video} playsInline muted autoPlay className="block w-full"/><canvas ref={canvas} aria-label="Select four live camera corners" className="absolute inset-0 h-full w-full touch-none" onPointerDown={e=>{if(!loaded)return;const b=e.currentTarget.getBoundingClientRect();const p={x:(e.clientX-b.left)/b.width,y:(e.clientY-b.top)/b.height};setPoints(old=>old.length===4?[p]:[...old,p])}}/></div>
 <p role="status">{loaded?points.length===4?'Preview placed. Keep phone steady or reset corners.':'Tap four surface corners ('+points.length+'/4).':'Opening camera…'}</p>
 <div className="flex flex-wrap gap-2"><button className="rounded border p-2" onClick={()=>setPoints([])}>Reset corners</button><button className="rounded border p-2" onClick={stop}>Close camera</button></div>
 <label>Opacity <input type="range" min=".2" max="1" step=".05" value={opacity} onChange={e=>setOpacity(+e.target.value)}/></label>
 <label>Tile repeats <input type="range" min="2" max="12" value={count} onChange={e=>setCount(+e.target.value)}/></label>
 </>}
 <p className="mt-1 text-ink-muted">Works with standard phone cameras. This screen-aligned preview does not track the room as the camera moves; WebXR tracked placement is available on supported phones.</p>{error&&<p role="alert">{error}</p>}</div>
}