'use server'
import { requireAdmin } from '@/lib/server/auth'
import { createInvoice, invoiceInputSchema } from '@/lib/server/billing'
import { isPaymentMethod } from '@/lib/retail/types'
export async function createStaffInvoiceAction(raw:unknown) {
 const admin=await requireAdmin({staffCapability:'sell'})
 const parsed=invoiceInputSchema.safeParse(raw)
 if(!parsed.success)return {ok:false as const,error:'बिल की जानकारी ठीक नहीं है।'}
 const v=parsed.data
 if(v.customerId||v.customerName||v.customerMobile||v.discount||v.payments||v.notes||v.sourceProjectId||v.source!=='direct'||!v.expectedTotalPaise||v.received!==v.expectedTotalPaise/100||!isPaymentMethod(v.paymentMethod)||!/^[-a-f0-9]{36}$/i.test(v.idempotencyKey))return {ok:false as const,error:'स्टाफ केवल पूरे भुगतान वाला सीधा बिल बना सकता है।'}
 return createInvoice(admin,{...v,idempotencyKey:'staff-'+admin.adminId+'-'+v.idempotencyKey})
}
