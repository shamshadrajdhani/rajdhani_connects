import {shapeArea,openings,estimate} from './plan.mjs'
import {SURFACES,surfaceSize,FT} from './data.mjs'
export function overlaps(a,b){return (a.level??0)===(b.level??0)&&Math.abs(a.x-b.x)<(a.width+b.width)*FT/2-.015&&Math.abs(a.z-b.z)<(a.depth+b.depth)*FT/2-.015}
export function projectQuote(rooms,designs,products,waste,rates){
 const map=new Map(),missing=new Set();let tiled=0,paint=0
 for(const r of rooms)for(const {id:s} of SURFACES){
  const f=designs[r.id]?.[s];if(f?.mode!=='tile'||(r.kind==='terrace'&&s==='ceiling'))continue
  const area=Math.max(0,shapeArea(r,s)-openings(r,s)),[w,h]=surfaceSize(r,s),edge=.06*Math.min(w,h)
  const zone=f.zone==='half'?.5:f.zone==='band'?.36:f.zone==='skirting'?Math.min(1,.4/h):f.zone==='border'?1-(w-2*edge)*(h-2*edge)/(w*h):0
  const p=(1-zone)*(f.layout==='checker'?.5:1)
  for(const [id,part,primary] of [[f.productId,area*p,true],[f.accent,area*(1-p),false]]){
   if(part<1e-6)continue
   if(!id){if(primary)missing.add('Unselected tile');else paint+=part;continue}
   const product=products.find(x=>x.id===id);if(!product){missing.add('Unavailable SKU '+id);continue}
   const line=map.get(id)??{id,product,area:0};line.area+=part;map.set(id,line);tiled+=part
  }
 }
 let material=0
 const items=[...map.values()].map(({id,product,area})=>{
  const size=product.tileSizeMm,pack=product.studio?.pack,price=product.studio?.price
  const q=size&&pack?estimate(area,size.width,size.height,pack,waste,price??0,0,0,0,0,0,0):null
  if(!q||price==null)missing.add(product.name+' · Missing size, pack or price')
  if(q&&price!=null)material+=q.total
  if(q&&product.studio?.stock!=null&&q.boxes>product.studio.stock)missing.add(product.name+' · Insufficient stock')
  return {id,name:product.name,area,tiles:q?.tiles??null,boxes:q?.boxes??null,cost:q&&price!=null?q.total:null}
 })
 const install=estimate(tiled,600,600,1,0,0,...rates.map((v,i)=>i===3&&tiled===0?0:v))
 return {items,missing:[...missing],tiled,paint,bags:install?.bags??0,kg:install?.kg??0,material,total:material+(install?.total??0)}
}