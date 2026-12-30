
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { planLotSale, slabQuantity } from '../lib/retail/lots'
test('batch assignment planning never mixes shades or creates stock',()=>{
  assert.deepEqual(planLotSale(100,20,[{id:1,remainingQty:30},{id:2,remainingQty:40}]),{ok:true,lotId:null})
  assert.deepEqual(planLotSale(100,35,[{id:1,remainingQty:30},{id:2,remainingQty:40}]),{ok:true,lotId:2})
  assert.equal(planLotSale(100,50,[{id:1,remainingQty:30},{id:2,remainingQty:40}]).ok,false)
  assert.equal(planLotSale(30,1,[{id:1,remainingQty:31}]).ok,false)
  assert.equal(planLotSale(3,0,[{id:1,remainingQty:3}]).ok,false)
  assert.equal(planLotSale(3,4,[{id:1,remainingQty:3}]).ok,false)
})
test('slab dimensions calculate area with decimal precision and reject incompatible units',()=>{
  assert.equal(slabQuantity(8,4,'sqft'),32)
  assert.equal(slabQuantity(8,4,'sqm'),2.973)
  assert.equal(slabQuantity(8,4,'slab'),1)
  assert.throws(()=>slabQuantity(0,3,'sqft'))
  assert.throws(()=>slabQuantity(8,4,'box'))
})
test('single batch planning honors FIFO only when a single physical lot covers the order',()=>{
  assert.deepEqual(planLotSale(60,20,[{id:9,remainingQty:20},{id:3,remainingQty:20},{id:5,remainingQty:20}]),{ok:true,lotId:3})
  assert.equal(planLotSale(60,21,[{id:9,remainingQty:20},{id:3,remainingQty:20},{id:5,remainingQty:20}]).ok,false)
})


test('explicit batch selection respects product lot quantity',()=>{
 assert.deepEqual(planLotSale(20,4,[{id:1,remainingQty:10},{id:2,remainingQty:6}],2),{ok:true,lotId:2})
 assert.equal(planLotSale(20,7,[{id:1,remainingQty:10},{id:2,remainingQty:6}],2).ok,false)
 assert.equal(planLotSale(20,1,[{id:1,remainingQty:10}],99).ok,false)
})
