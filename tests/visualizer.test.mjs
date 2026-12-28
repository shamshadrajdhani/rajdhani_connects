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
