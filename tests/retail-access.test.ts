import { test } from 'node:test'
import assert from 'node:assert/strict'
import { staffCan, staffHome, retailAccess } from '../lib/retail/access'
test('cashier can sell, stock viewer cannot sell, full admin keeps all access',()=>{
 assert.equal(staffCan('cashier','sell'),true);assert.equal(staffCan('cashier','stock'),false)
 assert.equal(staffCan('stock','sell'),false);assert.equal(staffCan('stock','stock'),true)
 assert.equal(staffCan('cashier_stock','sell'),true);assert.equal(staffCan('cashier_stock','stock'),true)
 assert.equal(staffCan('full','sell'),true);assert.equal(staffCan('full','stock'),true)
 assert.equal(staffHome('stock'),'/admin/staff-stock');assert.equal(retailAccess('unexpected'),'stock')
})
