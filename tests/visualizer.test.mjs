import test from 'node:test';
import assert from 'node:assert/strict';
import { ROOMS, SURFACES, surfaceSize, estimateTiles, finishFor, FT } from '../components/contractor/visualizer/data.mjs';

test('six furnished room definitions have positive dimensions and unique IDs',()=>{
  assert.equal(ROOMS.length,6);assert.equal(new Set(ROOMS.map(r=>r.id)).size,6);assert.equal(SURFACES.length,6);
  for(const r of ROOMS)for(const s of SURFACES)assert.ok(surfaceSize(r,s.id).every(n=>n>0));
});
test('wall dimensions, rectangular tile quantities, waste & boxes',()=>{
  const r={width:12,depth:10,height:8};
  assert.deepEqual(surfaceSize(r,'floor'),[12,10]);assert.deepEqual(surfaceSize(r,'left'),[10,8]);assert.deepEqual(surfaceSize(r,'back'),[12,8]);
  const result=estimateTiles(r,'floor',2*FT*1000,FT*1000,10,4);
  assert.deepEqual(result,{area:120,tiles:66,boxes:17,waste:10,perBox:4});
});
test('deduct door/window openings and round up to whole cartons',()=>{
  const r={width:10,depth:8,height:10};
  assert.deepEqual(estimateTiles(r,'back',FT*1000,FT*1000,0,6,10),{area:90,tiles:90,boxes:15,waste:0,perBox:6});
  assert.equal(estimateTiles(r,'floor',0,600,10,4),null);
  assert.equal(estimateTiles(r,'floor',600,600,10,0),null);
  assert.equal(estimateTiles(r,'floor',600,600,100,4),null);
  assert.equal(estimateTiles(r,'floor',600,600,10,4,999).tiles,0);
});
test('each surface has independent defaults',()=>{
  assert.notEqual(finishFor('floor').color,finishFor('ceiling').color);
  const a=finishFor('floor',{color:'#123456',layout:'staggered'});
  assert.equal(a.color,'#123456');assert.equal(a.layout,'staggered');assert.notEqual(finishFor('floor').color,a.color);
});

import {estimate,layoutPlan,shapeArea,openings} from '../components/contractor/visualizer/plan.mjs'
import {isolate} from '../components/contractor/visualizer/mask.mjs'
test('L area, placement, openings and installed cost',()=>{
  assert.equal(shapeArea({...ROOMS[0],shape:'L',width:10,depth:10},'floor'),84)
  assert.equal(openings({...ROOMS[0],door:3},'right').toFixed(1),'20.4')
  assert.equal(openings(ROOMS[5],'back'),0)
  const rooms=layoutPlan(ROOMS)
  assert.ok(rooms[3].z>rooms[0].z)
  const v=estimate(100,600,600,4,10,500,10,4,.3,200,300,100)
  assert.deepEqual(v,{tiles:29,boxes:8,bags:2,kg:2.8,total:6080})
  assert.equal(estimate(100,0,600,4,10,500,10,4,.3,200,300,100),null)
})
test('mask stays connected without wrapping or crossing furniture',()=>{
 const rgb=Uint8ClampedArray.from([90,92,0,90,0,90].flatMap(n=>[n,n,n,255]))
 assert.deepEqual([...isolate(rgb,3,2,0,0,10)].filter((_,i)=>i%4===3),[255,255,0,255,0,0])
})

import {overlaps,projectQuote} from '../components/contractor/visualizer/project.mjs'
test('floor-aware overlap and pooled project cartons',()=>{
 const a={...ROOMS[0],x:3,z:3,width:10,depth:10},b={...a,id:'b',level:1}
 assert.equal(overlaps(a,b),false);assert.equal(overlaps(a,{...b,level:0}),true)
 const product={id:'1',name:'Tile',tileSizeMm:{width:600,height:600},studio:{pack:4,price:500}}
 const finish=finishFor('floor',{mode:'tile',productId:'1',layout:'checker',accent:'1'})
 const q=projectQuote([a,b],{[a.id]:{floor:finish},b:{floor:finish}},[product],0,[0,0,0,0,0,0])
 assert.equal(q.items[0].area,200);assert.equal(q.items[0].boxes,13);assert.equal(q.total,6500)
})

import {detectSurface,maskQuality} from '../components/contractor/visualizer/surface-detect.mjs'
test('local plane classifier detects ceiling, wall and floor across three room geometries',()=>{
 const w=160,h=120
 for(const slope of [-.12,0,.12]){
  const rgba=new Uint8ClampedArray(w*h*4)
  const floorMask=new Uint8Array(w*h)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const top=h*(.22+slope*(x/w-.5)),low=h*(.66+slope*(x/w-.5))
   const obstruction=x>w*.38&&x<w*.58&&y>h*.40&&y<h*.74
   const c=obstruction?[45,60,65]:y<top?[230,230,224]:y<low?[150,175,180]:[90,70,50]
   rgba.set([...c,255],(y*w+x)*4);floorMask[y*w+x]=y>=low&&!obstruction?1:0
  }
  for(const target of ['floor','wall','ceiling'])assert.ok(detectSurface(rgba,w,h,target),target)
  const floor=detectSurface(rgba,w,h,'floor');assert.ok(Math.abs((floor.points[0][1]+floor.points[1][1])/2-.66)<.1)
  const q=maskQuality(floorMask,0,w,h,floor.points);assert.ok(q.coverage>.75&&q.leakage<.18)
 }
})
