// Local inference. External requests fetch only public model/runtime assets.
let lib,model,processor
self.onmessage=async({data:{id,width,height,rgba,x,y}})=>{
 try{
  if(!lib){lib=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.2');lib.env.allowLocalModels=false;lib.env.backends.onnx.wasm.numThreads=1}
  if(!model){self.postMessage({id,status:'Downloading free model files…'});[model,processor]=await Promise.all([lib.SamModel.from_pretrained('Xenova/slimsam-77-uniform',{device:'wasm',dtype:'q8',revision:'5850ab4'}),lib.AutoProcessor.from_pretrained('Xenova/slimsam-77-uniform',{revision:'5850ab4'})])}
  self.postMessage({id,status:'Selecting surface on-device…'})
  const rgb=new Uint8ClampedArray(width*height*3)
  for(let i=0;i<width*height;i++)rgb.set(rgba.subarray(i*4,i*4+3),i*3)
  const inputs=await processor(new lib.RawImage(rgb,width,height,3),{input_points:[[[x,y]]]})
  const result=await model(inputs)
  const masks=(await processor.post_process_masks(result.pred_masks,inputs.original_sizes,inputs.reshaped_input_sizes))[0]
  const scores=result.iou_scores.data,best=Array.from(scores).reduce((a,b,i)=>b>scores[a]?i:a,0)
  const alpha=new Uint8ClampedArray(width*height*4);let count=0
  for(let i=0;i<width*height;i++)if(masks.data[best*width*height+i]){alpha[i*4+3]=255;count++}
  if(!count)throw Error('Empty mask')
  self.postMessage({id,alpha,width,height},[alpha.buffer])
 }catch{self.postMessage({id,error:'Smart selection unavailable. Use colour or manual selection.'})}
}