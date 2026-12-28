'use client'
import {useEffect,useState,useRef} from 'react'
export function ARPreview({src,width,height}:{src:string;width:number;height:number}){
  const [available,setAvailable]=useState(false),[message,setMessage]=useState('')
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
      if(active.current===session)await preview(session,src,width,height)
    }catch{await active.current?.end().catch(()=>{});setMessage('Unable to start AR. Try My Room Photo.')}
  }
  return <div className="text-xs">{available?<><button className="rounded-lg border p-2 font-semibold" onClick={launch}>View tile in AR</button> Aim at a flat surface and tap to place or move a 3 × 3 sample. {message}</>: 'AR needs a compatible WebXR phone. You can also try My Room Photo.'}</div>
}