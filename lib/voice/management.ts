import { normalizeVoiceText } from './text'
import { classifyVoiceTokens, extractNumbers } from './numbers'
import type { PaymentMethod } from '../retail/types'

export const EXPENSE_CATEGORIES = ['किराया','बिजली','मजदूरी','परिवहन','मरम्मत','अन्य'] as const
export type ExpenseCategory = typeof EXPENSE_CATEGORIES[number]
export type VoiceProduct = { id:number; variantId:number|null; name:string; hindiName:string|null; aliases:string|null; variantLabel?:string|null; pricingUnit:string; purchasePrice:number }
export type VoiceSupplier = {id:number; name:string}
export type ManagementVoiceDraft = {
  kind:'purchase'|'expense'; supplierId:string; productKey:string; quantity:string; rate:string; damaged:string; paid:string; amount:string; category:string; method:PaymentMethod|''; batch:string
}

const normalize = (s:string) => normalizeVoiceText(s.replace(/[०-९]/g,d=>String('०१२३४५६७८९'.indexOf(d))).replace(/(\d),(?=\d{2,3}\b)/g,'$1'))
const contains = (text:string,word:string) => (' '+text+' ').includes(' '+normalize(word)+' ')
function pick<T>(items: {value:T; words:string[]}[],text:string):T|undefined {
  const hits=items.filter(i=>i.words.some(w=>contains(text,w)))
  return hits.length===1?hits[0].value:undefined
}
const categories:{value:ExpenseCategory;words:string[]}[]=[
  {value:'किराया',words:['किराया','kiraya','rent']},
  {value:'बिजली',words:['बिजली','bijli','electricity','electric']},
  {value:'मजदूरी',words:['मजदूरी','मज़दूरी','labour','labor','majdoori','mazdoori']},
  {value:'परिवहन',words:['परिवहन','भाड़ा','भाडा','transport','freight','bhada']},
  {value:'मरम्मत',words:['मरम्मत','repair','marammat']},
  {value:'अन्य',words:['अन्य','other','miscellaneous']},
]
const methods:{value:PaymentMethod;words:string[]}[]=[
  {value:'cash',words:['नकद','कैश','cash','nakad']},
  {value:'upi',words:['upi','यूपीआई','यूपी आई','यू पी आई','फोनपे','गूगल पे','phonepe','gpay']},
  {value:'bank',words:['बैंक','bank','transfer','ट्रांसफर']},
  {value:'card',words:['कार्ड','card']},
  {value:'other',words:['other','अन्य तरीका']},
]

// Named values only: product codes (05, 600x600) must never become quantity or money.
function amountAfter(text:string,labels:string[]):string {
  const tokens=classifyVoiceTokens(text)
  const positions=labels.flatMap(label=>{
    const parts=classifyVoiceTokens(label).tokens
    return tokens.tokens.flatMap((_,i)=>parts.every((p,j)=>tokens.tokens[i+j]===p)?[i+parts.length]:[])
  })
  const nums=extractNumbers(tokens)
  const values=positions.map(start=>{const n=nums.find(n=>n.start===start);return n&&!nums.some(next=>next.start===n.end+1)?n.value:undefined}).filter((v):v is number=>v!==undefined)
  return values.length===1?String(values[0]):''
}

function exactName<T>(items:{value:T;names:string[]}[],text:string):T|undefined{
  // Prefer longest matching label, but never choose between equal labels.
  const compactCode=(s:string)=>normalize(s).replace(/([a-z\u0900-\u097f])\s+(?=\d)/g,'$1')
  const matches=items.flatMap(i=>i.names.filter(n=>n&&(contains(text,n)||contains(compactCode(text),compactCode(n)))).map(n=>({value:i.value,length:normalize(n).length})))
  if(!matches.length)return
  const max=Math.max(...matches.map(m=>m.length))
  const values=[...new Set(matches.filter(m=>m.length===max).map(m=>m.value))]
  return values.length===1?values[0]:undefined
}

export function parseManagementVoice(raw:string,suppliers:VoiceSupplier[],products:VoiceProduct[]):ManagementVoiceDraft|null {
  const text=normalize(raw)
  const purchase=['खरीद','माल आया','purchase','kharid','maal aaya','प्राप्ति'].some(p=>contains(text,p))
  const expense=['खर्च','expense','kharcha','kharch'].some(p=>contains(text,p))
  if(purchase===expense)return null
  // Negative numeric input is not a legitimate financial posting.
  if(/(?:^|\s)[-−]\s*[0-9०-९]/.test(raw)||contains(text,'माइनस')||contains(text,'minus'))return null
  const productKey=exactName(products.map(p=>({value:p.id+':'+(p.variantId??0)+':'+p.pricingUnit,names:[p.name,p.hindiName??'',...(p.aliases??'').split(/[,|;]/),p.variantLabel? p.name+' '+p.variantLabel:'']})),text)
  const product=products.find(p=>p.id+':'+(p.variantId??0)+':'+p.pricingUnit===productKey)
  const supplier=exactName(suppliers.map(s=>({value:String(s.id),names:[s.name]})),text)
  const rateLabels=['भाव','रेट','rate','bhav','price'], damagedLabels=['खराब','टूटा','damaged','damage'], paidLabels=['भुगतान','जमा','paid','pay','payment','दिए']
  const fieldValue=(labels:string[],fallback:string)=>amountAfter(text,labels)||(labels.some(l=>contains(text,l))?'':fallback)
  const expenseAmount=amountAfter(text,['राशि','amount','में','खर्च','expense','kharcha','kharch'])
  const fallback=expense && !expenseAmount ? extractNumbers(classifyVoiceTokens(text)): []
  return {
    kind:purchase?'purchase':'expense',
    supplierId:supplier??'',
    productKey:productKey??'',
    quantity:amountAfter(text,['मात्रा','quantity','qty','matra']),
    // Explicitly spoken value overrides the catalogue purchase price.
    rate:fieldValue(rateLabels,product&&product.purchasePrice>0?String(product.purchasePrice):''),
    damaged:fieldValue(damagedLabels,'0'),
    paid:fieldValue(paidLabels,purchase?'0':''),
    amount:expenseAmount||(fallback.length===1?String(fallback[0].value):''),
    category:pick(categories,text)??'',
    method:pick(methods,text)??'',
    batch:'',
  }
}

