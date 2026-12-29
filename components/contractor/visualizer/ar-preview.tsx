'use client'
import {useEffect,useState,useRef} from 'react'
import { CameraPreview } from './camera-preview'
export function ARPreview({src,width,height,surfaceWidth,surfaceHeight}:{src:string;width:number;height:number;surfaceWidth:number;surfaceHeight:number}){
  const [available,setAvailable]=useState(false),[message,setMessage]=useState('')
  const [full,setFull]=useState(false)
  const active=useRef<any>(null)
  useEffect(()=>{
    const xr=(navigator as any).xr
    if(xr)xr.isSessionSupported('immersive-ar').then(setAvailable).catch(()=>setAvailable(false))
    return ()=>{active.current?.end().catch(()=>{})}
  },[])
  async function launch(){
    if(active.current)return
    setMessage('Opening camera…')
    try{
      const session=await (navigator as any).xr.requestSession('immersive-ar',{requiredFeatures:['hit-test','local']})
      active.current=session
      session.addEventListener('end',()=>{active.current=null;setMessage('')},{once:true})
      const {preview}=await import('./ar.mjs')
      if(active.current===session)await preview(session,src,width,height,full?surfaceWidth*.3048:width*.003,full?surfaceHeight*.3048:height*.003)
    }catch{await active.current?.end().catch(()=>{});setMessage('Unable to start AR. Try My Room Photo.')}
  }
  return <div className="text-xs">{available?<><button className="rounded-lg border p-2 font-semibold" onClick={launch}>View tile in AR</button> <label className="ml-2"><input type="checkbox" checked={full} onChange={e=>setFull(e.target.checked)}/> Full measured surface</label><p>Aim at a flat surface, then tap its centre. Check alignment and occlusion.</p> {message}</>: 'Tracked AR needs a compatible WebXR phone.'}<CameraPreview src={src}/></div>
}