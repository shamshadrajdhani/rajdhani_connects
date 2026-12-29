// Download version-pinned PUBLIC assets to serve inference fully from our own origin.
// Run before deployment when offline-first/private-origin inference is required.
import {mkdir,writeFile,readFile,stat} from 'node:fs/promises'
import path from 'node:path'
const root=path.resolve('public/studio/ml')
const runtime='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.2/dist/'
const model='https://huggingface.co/Xenova/slimsam-77-uniform/resolve/5850ab4/'
const entries=['transformers.min.js','ort-wasm-simd-threaded.jsep.mjs','ort-wasm-simd-threaded.jsep.wasm'].map(f=>[runtime+f,'runtime/'+f]).concat(['config.json','preprocessor_config.json','onnx/vision_encoder_quantized.onnx','onnx/prompt_encoder_mask_decoder_quantized.onnx'].map(f=>[model+f,'models/Xenova/slimsam-77-uniform/'+f]))
const semantic='https://huggingface.co/Xenova/detr-resnet-50-panoptic/resolve/ea24b2d/'
entries.push(...['config.json','preprocessor_config.json','onnx/model_quantized.onnx'].map(f=>[semantic+f,'models/Xenova/detr-resnet-50-panoptic/'+f]))
for(const [url,file] of entries){
 const dest=path.join(root,file)
 await mkdir(path.dirname(dest),{recursive:true})
 if((await stat(dest).catch(()=>null))?.size>100)continue
 let data
 for(let attempt=0;attempt<3;attempt++){
  try{const res=await fetch(url,{signal:AbortSignal.timeout(100000),redirect:'follow'});if(!res.ok)throw Error('HTTP '+res.status);data=Buffer.from(await res.arrayBuffer());if(data.length<100)throw Error('Empty asset');break}catch(e){if(attempt===2)throw e;await new Promise(r=>setTimeout(r,1500))}
 }
 await writeFile(dest,data);console.log(file,data.length)
}
await writeFile(path.join(root,'ready.json'),JSON.stringify({runtime:'3.5.2',model:'5850ab4',semantic:'ea24b2d',files:entries.length}))
