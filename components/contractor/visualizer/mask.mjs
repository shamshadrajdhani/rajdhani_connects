// Four-connected region. Compare against the seed to avoid drifting across gradients.
export function isolate(rgb,w,h,x,y,tolerance){
  const seed=Math.min(h-1,Math.max(0,Math.floor(y)))*w+Math.min(w-1,Math.max(0,Math.floor(x)))
  const queue=new Int32Array(w*h),seen=new Uint8Array(w*h),alpha=new Uint8ClampedArray(4*w*h)
  let head=0,end=0
  function offer(i){
    if(seen[i])return
    seen[i]=1
    for(let k=0;k<3;k++)if(Math.abs(rgb[i*4+k]-rgb[seed*4+k])>tolerance)return
    alpha[4*i+3]=255;queue[end++]=i
  }
  offer(seed)
  while(head<end){
    const i=queue[head++]
    if(i%w)offer(i-1)
    if(i%w<w-1)offer(i+1)
    if(i>=w)offer(i-w)
    if(i<w*(h-1))offer(i+w)
  }
  return alpha
}