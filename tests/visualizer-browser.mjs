import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath,pathToFileURL } from 'node:url';
import { readFile,mkdir } from 'node:fs/promises';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const { chromium }=await import(pathToFileURL(path.join(process.env.PW_CORE_DIR,'index.mjs')).href);
const fixture=`<!DOCTYPE html><html><head><meta charset="utf-8"><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script></head>
<body style="margin:0;background:#e4e5e2"><div id="viewport" style="width:960px;height:650px"></div>
<script type="module">
import { createRoomEngine } from '/components/contractor/visualizer/room-engine.mjs';
import { ROOMS,finishFor } from '/components/contractor/visualizer/data.mjs';
const errors=[];const results=[];
const engine=createRoomEngine(document.getElementById('viewport'),{select:(room,surface)=>results.push({room,surface}),error:m=>errors.push(m)});
const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d');ctx.fillStyle='#af784b';ctx.fillRect(0,0,128,128);
ctx.strokeStyle='#583b24';ctx.lineWidth=5;for(let y=12;y<128;y+=18){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(128,y+8);ctx.stroke();}
const tile={id:'fixture-wood',name:'Fixture wood',texture:c.toDataURL(),tileSizeMm:{width:600,height:200},category:'tiles',brand:'Test',unit:'box'};
engine.build(ROOMS);engine.setView('living');engine.markSelected('living','floor');
window.fixture={engine,errors,results,rooms:ROOMS,finishFor,tile};window.ready=true;
</script></body></html>`;
const server=http.createServer(async(req,res)=>{
  try{
    const pathname=new URL(req.url,'http://127.0.0.1').pathname;
    if(pathname==='/'){res.setHeader('Content-Type','text/html');res.end(fixture);return;}
    if(pathname==='/studio/surface-worker.mjs'){res.setHeader('Content-Type','text/javascript');res.end(await readFile(path.join(root,'public/studio/surface-worker.mjs')));return}
    if(['/studio/chair.glb','/studio/sofa.glb'].includes(pathname)){res.setHeader('Content-Type','model/gltf-binary');res.end(await readFile(path.join(root,'public'+pathname)));return}
    if(!pathname.startsWith('/components/contractor/visualizer/')&&!pathname.startsWith('/node_modules/three/')){res.writeHead(404).end();return;}
    const name=path.resolve(root,'.'+decodeURIComponent(pathname));
    if(!name.startsWith(root+path.sep)){res.writeHead(403).end();return;}
    const content=await readFile(name);res.setHeader('Content-Type','text/javascript');res.end(content);
  }catch{res.writeHead(404).end();}
});
let browser;
try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:960,height:650}});
  const pageErrors=[];
  page.on('pageerror',e=>pageErrors.push(String(e)));
  await page.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'networkidle'});
  await page.waitForFunction(()=>window.ready===true,{},{timeout:20000});
  const base=await page.evaluate(()=>window.fixture.engine.snapshot());
  assert.ok(base.startsWith('data:image/png;base64,')&&base.length>10000,'base 3D render is not empty');
  const changed=await page.evaluate(async()=>{
    const {engine,finishFor,tile}=window.fixture;
    engine.applyDesigns({living:{floor:finishFor('floor',{mode:'tile',productId:tile.id,layout:'herringbone'}),back:finishFor('back',{color:'#3f5468'})}},[tile]);
    await new Promise(resolve=>setTimeout(resolve,700));
    return engine.snapshot();
  });
  assert.notEqual(changed,base,'different finish must change the image');
  const pixels=await page.evaluate(async(data)=>{
    const img=new Image();img.src=data;await img.decode();
    const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
    const a=ctx.getImageData(0,0,c.width,c.height).data;const colors=new Set();
    for(let i=0;i<a.length;i+=256)colors.add((a[i]>>3)+','+(a[i+1]>>3)+','+(a[i+2]>>3));
    return colors.size;
  },changed);
  assert.ok(pixels>30,'3D image must contain varied rendered pixels');
  await mkdir('visualizer-test-output',{recursive:true});
  await page.screenshot({path:'visualizer-test-output/living.png'});
  const house=await page.evaluate(()=>{const {engine}=window.fixture;engine.setView('living',true);return engine.snapshot();});
  assert.notEqual(house,changed,'whole-house camera should change preview');
  await page.screenshot({path:'visualizer-test-output/house.png'});
  const interior=await page.evaluate(()=>{const {engine}=window.fixture;engine.setView('kitchen',false,'interior');const a=engine.snapshot();engine.move(1,0);engine.zoom(.9);return [a,engine.snapshot()];});
  assert.notEqual(interior[0],interior[1],'walkthrough controls should move camera');
  await page.screenshot({path:'visualizer-test-output/kitchen.png'});
  await page.evaluate(async()=>{
    const {engine,rooms,finishFor,tile}=window.fixture
    engine.build(rooms.map(r=>({...r,shape:'L',steps:true})))
    engine.setView('living');engine.style('lite',true)
    for(const layout of ['checker','basket','chevron','bookmatch']){
      engine.applyDesigns({living:{floor:finishFor('floor',{mode:'tile',productId:tile.id,accent:tile.id,zone:'border',layout})}},[tile])
      await new Promise(r=>setTimeout(r,100))
      engine.snapshot()
    }
  })
  await page.screenshot({path:'visualizer-test-output/night.png'})
  await page.setViewportSize({width:390,height:844})
  await page.evaluate(()=>{
    const el=document.getElementById('viewport');el.style.width='390px';el.style.height='300px'
    window.fixture.engine.style('balanced',false)
  })
  await page.waitForTimeout(350)
  assert.ok(await page.evaluate(()=>window.fixture.engine.snapshot().length>5000),'mobile renderer resized')
  await page.evaluate(()=>{const {engine,rooms}=window.fixture;engine.build(rooms.map((r,i)=>({...r,level:i%3,furnAngle:15})));engine.setView('living',true)})
  const upper=await page.evaluate(()=>window.fixture.engine.snapshot())
  assert.ok(upper.length>5000,'multistorey scene renders')
  if(process.env.STUDIO_TEST_MODEL==='1'){
    const result=await page.evaluate(async()=>{
      const worker=new Worker('/studio/surface-worker.mjs',{type:'module'})
      const width=192,height=144,rgba=new Uint8ClampedArray(width*height*4)
      for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=(y*width+x)*4,inside=x>35&&x<155&&y>24&&y<115;rgba.set(inside?[210,170,90,255]:[50,90,140,255],i)}
      try{return await new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(Error('Local model test timed out')),180000)
        worker.onmessage=({data})=>{if(data.status)return;clearTimeout(timeout);data.error?reject(Error(data.error)):resolve({length:data.alpha.length,selected:data.alpha.filter((v,i)=>i%4===3&&v===255).length})}
        worker.onerror=e=>reject(Error(e.message))
        worker.postMessage({id:1,width,height,rgba,x:90,y:70},[rgba.buffer])
      })}finally{worker.terminate()}
    })
    assert.equal(result.length,192*144*4);assert.ok(result.selected>0,'local mask returned nonempty pixels')
    console.log('SlimSAM browser inference passed')
  }
  const errors=await page.evaluate(()=>window.fixture.errors);
  assert.deepEqual(errors,[],'renderer reported texture/context errors');assert.deepEqual(pageErrors,[],'browser runtime errors');
  await page.evaluate(()=>window.fixture.engine.dispose());
  console.log('WebGL render, catalogue texture, herringbone, whole-house camera, walkthrough and image export passed.');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
