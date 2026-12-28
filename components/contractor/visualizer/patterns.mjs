// Stamp secondary material zones in surface coordinates after the primary UV transform.
export function zoneMap(T,texture,accent,finish,size,product){
  const [w,h]=size
  const c=document.createElement('canvas')
  c.width=Math.max(128,Math.round(1536*w/Math.max(w,h)))
  c.height=Math.max(128,Math.round(1536*h/Math.max(w,h)))
  const ctx=c.getContext('2d'),pat=ctx.createPattern(texture.image,'repeat')
  const [a,b,,d,e]=texture.matrix.elements
  pat.setTransform(new DOMMatrix([a*texture.image.width/c.width,-b*texture.image.height/c.width,-d*texture.image.width/c.height,e*texture.image.height/c.height,0,0]).inverse())
  ctx.fillStyle=pat;ctx.fillRect(0,0,c.width,c.height)
  if(accent){
    const fill=ctx.createPattern(accent,'repeat')
    const tw=(product.tileSizeMm?.width||600)/304.8*c.width/w,th=(product.tileSizeMm?.height||600)/304.8*c.height/h
    fill.setTransform(new DOMMatrix().scale(tw/accent.width,th/accent.height))
    ctx.fillStyle=fill
  }else ctx.fillStyle=finish.color
  const W=c.width,H=c.height
  if(finish.zone==='half')ctx.fillRect(0,0,W,H/2)
  if(finish.zone==='band')ctx.fillRect(W*.32,0,W*.36,H)
  if(finish.zone==='skirting')ctx.fillRect(0,H-H*.4/h,W,H*.4/h)
  if(finish.zone==='border'){
    const t=Math.min(W,H)*.06
    ctx.fillRect(0,0,W,t);ctx.fillRect(0,H-t,W,t);ctx.fillRect(0,t,t,H-2*t);ctx.fillRect(W-t,t,t,H-2*t)
  }
  texture.dispose()
  const result=new T.CanvasTexture(c);result.colorSpace=T.SRGBColorSpace;result.anisotropy=4
  return result
}
export function special(ctx,img,other,finish,tw,th){
  const S=ctx.canvas.width,h=S/2
  ctx.fillStyle=finish.grout;ctx.fillRect(0,0,S,S)
  const gap=Math.min(h*.15,finish.groutMm*h/Math.max(tw,th))
  function stamp(face,x,y,w,d,angle=0,flip=false){
    ctx.save();ctx.translate(x+w/2,y+d/2);ctx.rotate(angle);if(flip)ctx.scale(-1,1)
    if(angle)[w,d]=[d,w]
    ctx.drawImage(face,(-w+gap)/2,(-d+gap)/2,w-gap,d-gap);ctx.restore()
  }
  for(let i=0;i<2;i++)for(let j=0;j<2;j++){
    const odd=(i+j)%2,x=i*h,y=j*h
    switch(finish.layout){
      case 'bookmatch':ctx.save();ctx.translate(i*S,j*S);ctx.scale(i?-1:1,j?-1:1);stamp(img,0,0,h,h);ctx.restore();break
      case 'checker':if(odd&&!other){ctx.fillStyle=finish.color;ctx.fillRect(x+gap/2,y+gap/2,h-gap,h-gap)}else stamp(odd?other:img,x,y,h,h);break
      case 'basket':{
        const n=Math.round(Math.max(tw,th)/Math.min(tw,th))
        for(let k=0;k<n;k++)stamp(img,odd?x+k*h/n:x,odd?y:y+k*h/n,odd?h/n:h,odd?h:h/n,Boolean(odd)===(tw>th)?Math.PI/2:0)
        break
      }
      case 'chevron':{
        ctx.save();ctx.beginPath();ctx.rect(x,y,h,h);ctx.clip()
        ctx.translate(x,y);ctx.transform(1,i?-1:1,0,1,0,i?h:0)
        for(let k=-1;k<2;k++)stamp(img,0,k*h,h,h)
        ctx.restore();break
      }
    }
  }
}
