export const RETAIL_ACCESS = ['full','cashier','stock','cashier_stock'] as const
export type RetailAccess = typeof RETAIL_ACCESS[number]
export type StaffCapability = 'sell' | 'stock'
export function retailAccess(value:unknown):RetailAccess { return RETAIL_ACCESS.includes(value as RetailAccess)?value as RetailAccess:'stock' }
export function staffCan(access:RetailAccess, capability:StaffCapability):boolean {
  return access==='full'||access==='cashier_stock'||(access==='cashier'&&capability==='sell')||(access==='stock'&&capability==='stock')
}
export function staffHome(access:RetailAccess):string {return access==='stock'?'/admin/staff-stock':'/admin/staff-counter'}
