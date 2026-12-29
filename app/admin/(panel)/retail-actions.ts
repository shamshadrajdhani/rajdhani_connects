'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireAdmin } from '@/lib/server/auth'
import { isUploadedFile, saveImageUpload } from '@/lib/server/media'
import {
  adjustStock,
  categoryInputSchema,
  productInputSchema,
  saveCategory,
  saveProduct,
  saveProductImages,
  saveVariant,
  stockInputSchema,
  variantInputSchema,
} from '@/lib/server/retail-products'
import { customerInputSchema, paymentInputSchema, recordPayment, saveCustomer } from '@/lib/server/customers'
import { cancelInvoice, createInvoice, deleteBillDraft, returnInvoiceItems, saveBillDraft } from '@/lib/server/billing'
import { convertProjectToInvoice, houseProjectInputSchema, saveHouseProject } from '@/lib/server/estimator'
import { saveRetailSettings } from '@/lib/server/retail-settings'
import { writeAudit } from '@/lib/server/audit'
import { answerCustomerBalance, answerShopQuestion } from '@/lib/server/shop-answers'

type ActionResult = ({ ok: true } & Record<string, unknown>) | { ok: false; error: string }

function fail(error: unknown, fallback: string): { ok: false; error: string } {
  console.error('[v0] retail action failed:', error)
  return { ok: false, error: fallback }
}

function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'जानकारी ठीक नहीं'
}

function revalidateShop() {
  revalidatePath('/admin', 'layout')
}

function asRecord(payload: unknown): Record<string, unknown> {
  return payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {}
}

function asId(value: unknown): number | null {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : null
}

export async function uploadRetailImageAction(formData: FormData): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const admin = await requireAdmin()
  try {
    const file = formData.get('file')
    if (!isUploadedFile(file)) return { ok: false, error: 'फोटो चुनें' }
    const result = await saveImageUpload(file, admin.adminId)
    return result.ok ? { ok: true, url: result.url } : { ok: false, error: result.error }
  } catch (error) {
    return fail(error, 'फोटो सेव नहीं हो सकी — दोबारा कोशिश करें')
  }
}

export async function saveProductAction(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin()
  try {
    const raw = asRecord(payload)
    const parsed = productInputSchema.safeParse(raw)
    if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) }
    const result = await saveProduct(admin, asId(raw.id), parsed.data)
    if (result.ok) revalidateShop()
    return result
  } catch (error) {
    return fail(error, 'प्रोडक्ट सेव नहीं हो सका')
  }
}

export async function saveVariantAction(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin()
  try {
    const raw = asRecord(payload)
    const productId = asId(raw.productId)
    if (!productId) return { ok: false, error: 'प्रोडक्ट चुनें' }
    const parsed = variantInputSchema.safeParse(raw)
    if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) }
    const result = await saveVariant(admin, productId, asId(raw.id), parsed.data)
    if (result.ok) revalidateShop()
    return result
  } catch (error) {
    return fail(error, 'वेरिएंट सेव नहीं हो सका')
  }
}

export async function saveCategoryAction(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin()
  try {
    const raw = asRecord(payload)
    const parsed = categoryInputSchema.safeParse(raw)
    if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) }
    const result = await saveCategory(admin, asId(raw.id), parsed.data)
    if (result.ok) revalidateShop()
    return result
  } catch (error) {
    return fail(error, 'श्रेणी सेव नहीं हो सकी')
  }
}

export async function adjustStockAction(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin()
  try {
    const parsed = stockInputSchema.safeParse(payload)
    if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) }
    const result = await adjustStock(admin, parsed.data)
    if (result.ok) revalidateShop()
    return result
  } catch (error) {
    return fail(error, 'स्टॉक सेव नहीं हो सका')
  }
}

export async function saveCustomerAction(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin()
  try {
    const raw = asRecord(payload)
    const parsed = customerInputSchema.safeParse(raw)
    if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) }
    const result = await saveCustomer(admin, asId(raw.id), parsed.data)
    if (result.ok) revalidateShop()
    return result
  } catch (error) {
    return fail(error, 'ग्राहक सेव नहीं हो सका')
  }
}

export async function recordPaymentAction(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin()
  try {
    const parsed = paymentInputSchema.safeParse(payload)
    if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) }
    const result = await recordPayment(admin, parsed.data)
    if (result.ok) revalidateShop()
    return result
  } catch (error) {
    return fail(error, 'भुगतान दर्ज नहीं हो सका')
  }
}

export async function createInvoiceAction(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin()
  try {
    const result = await createInvoice(admin, payload)
    if (result.ok) revalidateShop()
    return result
  } catch (error) {
    return fail(error, 'बिल नहीं बन सका')
  }
}

export async function returnInvoiceItemsAction(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin()
  try {
    const result = await returnInvoiceItems(admin, payload)
    if (result.ok) revalidateShop()
    return result
  } catch (error) {
    return fail(error, 'वापसी दर्ज नहीं हो सकी')
  }
}

export async function saveBillDraftAction(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin()
  try {
    const result = await saveBillDraft(admin, payload)
    if (result.ok) revalidatePath('/admin/billing')
    return result
  } catch (error) {
    return fail(error, 'बिल सेव नहीं हो सका')
  }
}

export async function deleteBillDraftAction(draftKey: string): Promise<ActionResult> {
  await requireAdmin()
  try {
    await deleteBillDraft(String(draftKey))
    revalidatePath('/admin/billing')
    return { ok: true }
  } catch (error) {
    return fail(error, 'अधूरा बिल नहीं हटा')
  }
}

export async function saveProductImagesAction(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin()
  try {
    const raw = asRecord(payload)
    const productId = asId(raw.productId)
    if (!productId || !Array.isArray(raw.urls)) return { ok: false, error: 'प्रोडक्ट चुनें' }
    const result = await saveProductImages(admin, productId, raw.urls)
    if (result.ok) revalidateShop()
    return result
  } catch (error) {
    return fail(error, 'फोटो सेव नहीं हो सकी')
  }
}

export async function cancelInvoiceAction(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin()
  try {
    const raw = asRecord(payload)
    const id = asId(raw.id)
    if (!id) return { ok: false, error: 'बिल नहीं मिला' }
    const reason = typeof raw.reason === 'string' ? raw.reason : ''
    const result = await cancelInvoice(admin, id, reason)
    if (result.ok) revalidateShop()
    return result
  } catch (error) {
    return fail(error, 'बिल रद्द नहीं हो सका')
  }
}

export async function saveHouseProjectAction(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin()
  try {
    const parsed = houseProjectInputSchema.safeParse(payload)
    if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) }
    const result = await saveHouseProject(admin, payload)
    if (result.ok) revalidateShop()
    return result
  } catch (error) {
    return fail(error, 'हिसाब सेव नहीं हो सका')
  }
}

export async function convertProjectAction(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin()
  try {
    const raw = asRecord(payload)
    const id = asId(raw.id)
    if (!id) return { ok: false, error: 'प्रोजेक्ट नहीं मिला' }
    const discountValue = Number(raw.discountAmount) || 0
    const result = await convertProjectToInvoice(admin, id, {
      received: Number(raw.received) || 0,
      paymentMethod: typeof raw.paymentMethod === 'string' ? raw.paymentMethod : 'cash',
      discount: discountValue > 0 ? { type: 'amount', value: discountValue } : null,
      expectedTotalPaise: Number.isInteger(raw.expectedTotalPaise) ? (raw.expectedTotalPaise as number) : null,
    })
    if (result.ok) revalidateShop()
    return result
  } catch (error) {
    return fail(error, 'कोटेशन से बिल नहीं बन सका')
  }
}

const SETTING_FIELDS = [
  'shopName', 'shopAddress', 'shopPhone', 'shopGstin', 'shopLogoUrl', 'invoiceFooter', 'taxEnabled', 'defaultTaxRatePct',
  'wastagePct', 'adhesiveBagCoverageSqft', 'adhesiveBedMm', 'adhesiveBagKg', 'adhesiveProductId', 'groutKgPerSqft', 'groutJointMm', 'groutDensity', 'groutPackKg', 'groutProductId',
] as const

export async function saveSettingsAction(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin()
  try {
    const raw = asRecord(payload)
    const patch: Record<string, string | number | boolean | null> = {}
    for (const key of SETTING_FIELDS) {
      if (!(key in raw)) continue
      const value = raw[key]
      if (typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string' || value === null) patch[key] = value
    }
    const count = await saveRetailSettings(patch)
    await writeAudit({ actorType: 'admin', actorId: admin.adminId, action: 'retail.settings', entityType: 'retail_settings', summary: `Shop settings updated (${count})` })
    revalidateShop()
    return { ok: true, count }
  } catch (error) {
    return fail(error, 'सेटिंग सेव नहीं हो सकी')
  }
}

const shopQuestionSchema = z.union([
  z.object({ customerId: z.number().int().positive() }),
  z.object({ question: z.enum(['sales', 'received', 'outstanding', 'low_stock', 'top_product', 'profit']), period: z.enum(['today', 'week', 'month', 'year']) }),
])

/** Answers a spoken question about the shop. Reads only. */
export async function askShopAction(payload: unknown): Promise<{ ok: true; say: string; href: string } | { ok: false; error: string }> {
  await requireAdmin()
  try {
    const parsed = shopQuestionSchema.safeParse(payload)
    if (!parsed.success) return { ok: false, error: 'सवाल समझ नहीं आया' }
    const answer = 'customerId' in parsed.data ? await answerCustomerBalance(parsed.data.customerId) : await answerShopQuestion(parsed.data.question, parsed.data.period)
    return answer ? { ok: true, ...answer } : { ok: false, error: 'ग्राहक नहीं मिला' }
  } catch (error) {
    return fail(error, 'हिसाब नहीं मिल सका, फिर कोशिश करें')
  }
}
