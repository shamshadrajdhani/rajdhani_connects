
'use server'
import { revalidatePath } from 'next/cache'
import { requireAdmin } from '@/lib/server/auth'
import { assignInventoryLot,recordInventoryLoss,releaseInventoryLot } from '@/lib/server/retail-lots'

export async function assignLotAction(input:unknown){
  const admin=await requireAdmin()
  const result=await assignInventoryLot(admin,input)
  if(result.ok){revalidatePath('/admin/inventory/lots');revalidatePath('/admin/inventory')}
  return result
}
export async function recordLossAction(input:unknown){
  const admin=await requireAdmin()
  const result=await recordInventoryLoss(admin,input)
  if(result.ok){revalidatePath('/admin/inventory/lots');revalidatePath('/admin/inventory');revalidatePath('/admin/reports')}
  return result
}
export async function releaseLotAction(input:unknown){
  const admin=await requireAdmin()
  const result=await releaseInventoryLot(admin,input)
  if(result.ok){revalidatePath('/admin/inventory/lots');revalidatePath('/admin/inventory')}
  return result
}

