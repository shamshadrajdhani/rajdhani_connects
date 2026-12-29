// Geometric room-plane priors in image coordinates. Scores express edge support, not model probability.
export function detectSurface(rgba,w,h,target){
 if(w<24||h<24)return null
 const lum=(x,y)=>{const k=(Math.max(0,Math.min(h-1,y))*w+Math.max(0,Math.min(w-1,x)))*4;return [rgba[k],rgba[k+1],rgba[k+2]]}
 function boundary(min,max,preferred){
  let best=null
  for(let mid=Math.floor(min*h);mid<max*h;mid+=2)for(let tilt=-.28;tilt<=.281;tilt+=.056){
   let sum=0,support=0,n=0
   for(let x=5;x<w-5;x+=3){
    const y=Math.round(mid+tilt*h/w*(x-w/2));if(y<3||y>=h-3)continue
    const a=lum(x,y-2),b=lum(x,y+2),v=Math.hypot(...a.map((v,i)=>v-b[i]))/Math.sqrt(3)
    sum+=Math.min(80,v);if(v>12)support++;n++
   }
   if(!n||support/n<.42)continue
   const score=sum/n*(1-.45*Math.abs(mid/h-preferred))
   if(!best||score>best.score)best={score,support:support/n,left:(mid-tilt*h*.5)/h,right:(mid+tilt*h*.5)/h}
  }
  return best&&best.score>18?best:null
 }
 const lower=boundary(.39,.88,.64),upper=boundary(.09,.43,.24)
 const clamp=v=>Math.min(.95,Math.max(.05,v))
 const low=lower?[clamp(lower.left),clamp(lower.right)]:[.64,.64],high=upper?[clamp(upper.left),clamp(upper.right)]:[.13,.13]
 let points,targetEdge
 if(target==='floor'){points=[[0,low[0]],[1,low[1]],[1,1],[0,1]];targetEdge=lower}
 else if(target==='ceiling'){points=[[0,0],[1,0],[1,high[1]],[0,high[0]]];targetEdge=upper}
 else {points=[[0,high[0]],[1,high[1]],[1,low[1]],[0,low[0]]];targetEdge=lower}
 if(!targetEdge)return null
 // Choose a stable patch in the plane, away from occlusion edges and the border.
 let seed=null
 for(const x of [.22,.38,.5,.62,.78]){
  const t=points[0][1]+(points[1][1]-points[0][1])*x,b=points[3][1]+(points[2][1]-points[3][1])*x
  if(b-t<.09)continue
  for(const v of [.38,.55,.72]){
   const y=t+(b-t)*v,px=Math.round(x*(w-1)),py=Math.round(y*(h-1)),rgb=lum(px,py)
   let variance=0
   for(let yy=-3;yy<=3;yy+=3)for(let xx=-3;xx<=3;xx+=3){const c=lum(px+xx,py+yy);variance+=Math.hypot(...c.map((v,i)=>v-rgb[i]))}
   const score=variance+Math.abs(x-.5)*15+Math.abs(v-.55)*8
   if(!seed||score<seed.score)seed={x,y,score}
  }
 }
 return seed?{points,seed:{x:seed.x,y:seed.y},confidence:Math.min(1,targetEdge.support*targetEdge.score/35)}:null
}
export function maskQuality(data,offset,w,h,quad){
 let inside=0,outside=0,total=0
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const nx=x/w,ny=y/h,t=quad[0][1]+(quad[1][1]-quad[0][1])*nx,b=quad[3][1]+(quad[2][1]-quad[3][1])*nx
  if(ny>=t&&ny<=b){total++;if(data[offset+y*w+x])inside++}
  else if(data[offset+y*w+x])outside++
 }
 return {coverage:inside/Math.max(1,total),leakage:outside/Math.max(1,inside+outside),score:inside/Math.max(1,total+outside)}
}