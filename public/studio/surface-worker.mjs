// Local inference. External requests fetch only public model/runtime assets.
let lib,model,processor,semanticNet,semanticProcessor
let loading,semanticLoading,runtimeLoading,lastScene
const semanticModel="Xenova/detr-resnet-50-panoptic"
async function runtime(){
 const local=await fetch('/studio/ml/ready.json',{cache:'no-store'}).then(async r=>r.ok&&r.headers.get('content-type')?.includes('json')&&(await r.json()).semantic==='ea24b2d').catch(()=>false)
 const path=local?'/studio/ml/runtime/transformers.min.js':'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.2/dist/transformers.min.js'
 lib=await import(path)
 lib.env.allowLocalModels=!!local;lib.env.allowRemoteModels=!local;lib.env.localModelPath='/studio/ml/models/';lib.env.backends.onnx.wasm.numThreads=1
 if(local)lib.env.backends.onnx.wasm.wasmPaths='/studio/ml/runtime/'
}
async function load(){
 await (runtimeLoading??=runtime().catch(e=>{runtimeLoading=null;throw e}))
 ;[model,processor]=await Promise.all([lib.SamModel.from_pretrained('Xenova/slimsam-77-uniform',{device:'wasm',dtype:'q8',revision:'5850ab4'}),lib.AutoProcessor.from_pretrained('Xenova/slimsam-77-uniform',{revision:'5850ab4'})])
}
self.onmessage=async({data:{id,width,height,rgba,x,y,prior,target}})=>{
 try{
  if(target){
   self.postMessage({id,status:'Loading local room classification model…'})
   await (runtimeLoading??=runtime().catch(e=>{runtimeLoading=null;throw e}))
   await (semanticLoading??=Promise.all([
    lib.DetrForSegmentation.from_pretrained(semanticModel,{device:'wasm',dtype:'q8',revision:'ea24b2d'}),
    lib.AutoProcessor.from_pretrained(semanticModel,{revision:'ea24b2d'})
   ]).then(([net,proc])=>{semanticNet=net;semanticProcessor=proc;const ip=proc.image_processor??proc;if(ip?.size?.shortest_edge)ip.size={shortest_edge:480,longest_edge:640}}).catch(e=>{semanticLoading=null;throw e}))
  }else if(!model){self.postMessage({id,status:'Loading free local model…'});await (loading??=load().catch(e=>{loading=null;throw e}))}
  self.postMessage({id,status:'Selecting surface on-device…'})
  const rgb=new Uint8ClampedArray(width*height*3)
  for(let i=0;i<width*height;i++)rgb.set(rgba.subarray(i*4,i*4+3),i*3)
  if(target){
   if(!lastScene||lastScene.width!==width||lastScene.height!==height||!rgb.every((value,i)=>value===lastScene.rgb[i])){
    const inputs=await semanticProcessor(new lib.RawImage(rgb,width,height,3))
    const output=await semanticNet(inputs)
    const logits=output.logits,masks=output.pred_masks
    const [,queries,classes]=logits.dims, [,maskQueries,mh,mw]=masks.dims
    if(queries!==maskQueries||!mw||!mh)throw Error('Unexpected semantic output dimensions')
    const active=[]
    for(let q=0;q<queries;q++){
     const base=q*classes;let best=0
     for(let c=1;c<classes;c++)if(logits.data[base+c]>logits.data[base+best])best=c
     if(best===classes-1)continue
     const max=logits.data[base+best];let sum=0
     for(let c=0;c<classes;c++)sum+=Math.exp(logits.data[base+c]-max)
     const confidence=1/sum
     if(confidence>=.25)active.push({query:q,confidence,label:String(semanticNet.config.id2label[best]??'').toLowerCase().split('-')[0]})
    }
    const codes=new Uint8Array(mw*mh),category={floor:1,wall:2,ceiling:3}
    for(let i=0;i<codes.length;i++){
     let best=0
     for(const a of active){
      const prob=1/(1+Math.exp(-masks.data[a.query*codes.length+i])),score=a.confidence*prob
      if(prob>.5&&score>best){best=score;codes[i]=category[a.label]??0}
     }
    }
    lastScene={width,height,rgb,codes,mw,mh}
   }
   const {codes,mw,mh}=lastScene,code={floor:1,wall:2,ceiling:3}[target]
   const alpha=new Uint8ClampedArray(width*height*4);let count=0,minY=height,maxY=0
   for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const sy=Math.min(mh-1,Math.floor(y*mh/height)),sx=Math.min(mw-1,Math.floor(x*mw/width))
    if(codes[sy*mw+sx]===code){alpha[(y*width+x)*4+3]=255;count++;minY=Math.min(minY,y);maxY=Math.max(maxY,y)}
   }
   if(count<Math.max(24,width*height*.005))throw Error('Requested surface not reliably found')
   self.postMessage({id,alpha,width,height,semantic:true,bounds:[minY/height,(maxY+1)/height]},[alpha.buffer]);return
  }
  const inputs=await processor(new lib.RawImage(rgb,width,height,3),{input_points:[[[x,y]]]})
  const result=await model(inputs)
  const masks=(await processor.post_process_masks(result.pred_masks,inputs.original_sizes,inputs.reshaped_input_sizes))[0]
  const scores=result.iou_scores.data
  const metrics=Array.from(scores,(_,i)=>{if(!prior)return Number(scores[i]);let inside=0,foreign=0,area=0;for(let y=0;y<height;y++)for(let x=0;x<width;x++){const nx=x/width,ny=y/height,t=prior[0][1]+(prior[1][1]-prior[0][1])*nx,b=prior[3][1]+(prior[2][1]-prior[3][1])*nx,hit=masks.data[i*width*height+y*width+x];if(ny>=t&&ny<=b){area++;if(hit)inside++}else if(hit)foreign++}return 0.35*scores[i]+0.65*inside/Math.max(1,area+foreign)})
  const best=metrics.reduce((a,b,i)=>b>metrics[a]?i:a,0)
  const alpha=new Uint8ClampedArray(width*height*4);let count=0
  for(let i=0;i<width*height;i++)if(masks.data[best*width*height+i]){if(prior){const x=i%width/width,y=Math.floor(i/width)/height,t=prior[0][1]+(prior[1][1]-prior[0][1])*x,b=prior[3][1]+(prior[2][1]-prior[3][1])*x;if(y<t||y>b)continue}alpha[i*4+3]=255;count++}
  if(!count)throw Error('Empty mask')
  self.postMessage({id,alpha,width,height},[alpha.buffer])
 }catch(error){console.warn('Local segmentation failed:',String(error),error?.stack??'');self.postMessage({id,error:'Smart selection unavailable. Use colour or manual selection.'})}
}