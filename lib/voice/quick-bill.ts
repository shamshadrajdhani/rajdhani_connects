import type { PricingUnit, RetailProduct } from '../retail/types'
import { classifyVoiceTokens, extractNumbers } from './numbers'
import { normalizeVoiceText, splitDigitLetterRuns } from './text'

const numberWords: Record<string, string> = {
  zero:'0', oh:'0', shunya:'0', ek:'1', one:'1', do:'2', two:'2', teen:'3', tin:'3', three:'3', char:'4', chaar:'4', four:'4', paanch:'5', panch:'5', five:'5', six:'6', chhe:'6', che:'6', saat:'7', seven:'7', aath:'8', eight:'8', nau:'9', nine:'9', das:'10', ten:'10', bees:'20', twenty:'20', sau:'सौ', जीरो:'0', ज़ीरो:'0', वन:'1', टू:'2', थ्री:'3', फोर:'4', फाइव:'5', सिक्स:'6', सेवन:'7', एट:'8', नाइन:'9'
}
const unitWords: [PricingUnit, string[]][] = [
  ['sqft',['स्क्वायर फीट','स्क्वेयर फीट','स्क्वायर फिट','वर्ग फुट','वर्गफुट','square feet','square foot','sq ft','sqft','स्क्वायरफीट','स्क्वायर फुट','square fit','फीट','फिट','feet','foot','ft']],
  ['sqm',['स्क्वायर मीटर','वर्ग मीटर','square meter','square metre','sq m','sqm']],
  ['rft',['रनिंग फीट','रनिंग फुट','running feet','rft']],
  ['rm',['रनिंग मीटर','running meter','rm']],
  ['box',['बॉक्स','बोक्स','बाक्स','पेटी','box','boxes','peti']],
  ['piece',['पीस','पीसस','पिस','नग','टुकडे','pcs','pc','piece','pieces','nos']],
  ['slab',['स्लैब','slab','slabs']],
  ['kg',['किलो','किलोग्राम','kg','kilo','kilogram','kilograms']],
  ['bag',['बैग','बोरी','bag','bags','bori']],
]
const units = unitWords.flatMap(([unit, phrases]) => phrases.map(p => ({unit, parts: normalizeVoiceText(p).split(' ')}))).sort((a,b)=>b.parts.length-a.parts.length)
const filler = new Set('कृपया भैया भाई जरा मुझे देना दीजिए दीजिये चाहिए लेना लिया खरीदना जोड़ जोड जोड़ो जोडो डाल डालो लगाओ लगाना बिल बनाओ बनाना बना में का की के वाला वाली वाले को और add please put give me chahiye jodo dalo daalo lagao ka ki ke wala wali item items of the'.split(' ').map(normalizeVoiceText))
const translit: Record<string,string> = Object.fromEntries(Object.entries({
  'अ':'a','आ':'a','इ':'i','ई':'i','उ':'u','ऊ':'u','ऋ':'ri','ए':'e','ऐ':'ai','ओ':'o','औ':'au',
  'क':'k','ख':'kh','ग':'g','घ':'gh','ङ':'n','च':'ch','छ':'ch','ज':'j','झ':'jh','ञ':'n','ट':'t','ठ':'th','ड':'d','ढ':'dh','ण':'n','त':'t','थ':'th','द':'d','ध':'dh','न':'n','प':'p','फ':'f','ब':'b','भ':'bh','म':'m','य':'y','र':'r','ल':'l','व':'v','श':'sh','ष':'sh','स':'s','ह':'h','ळ':'l',
  'ा':'a','ि':'i','ी':'i','ु':'u','ू':'u','ृ':'ri','े':'e','ै':'ai','ो':'o','ौ':'au','ॉ':'o','ं':'n','ँ':'n','ः':'h','्':'','़':''
}))
const normalizedWords = (text: string) => splitDigitLetterRuns(normalizeVoiceText(text.replace(/[×*]/g,' x '))).split(' ').filter(Boolean).map(w => numberWords[w] ?? w)
function sound(word: string): string {
  const latin = Array.from(word).map(c=>translit[c] ?? c).join('').replace(/^tiles$/,'tile').replace(/wh/g,'w').replace(/vh/g,'v')
  const consonants = latin.replace(/ph/g,'f').replace(/ck/g,'k').replace(/c(?=[eiy])/g,'s').replace(/c/g,'k').replace(/q/g,'k').replace(/x/g,'ks').replace(/sh/g,'s').replace(/w/g,'v').replace(/z/g,'j').replace(/([a-z])\1+/g,'$1').replace(/[aeiouy]/g,'').replace(/[^a-z]/g,'')
  return consonants || latin.replace(/[^a-z]/g,'')
}
function identity(text: string) {
  const words = normalizedWords(text).filter(w=>!filler.has(w))
  const classified = classifyVoiceTokens(words.join(' '))
  const numbers = extractNumbers(classified)
  const numberAt = new Map(numbers.map(n=>[n.start,n]))
  const result: string[] = []
  for(let i=0;i<words.length;i++){
    const n=numberAt.get(i)
    if(n){result.push(String(n.value));i=n.end;continue}
    const token=sound(words[i]);if(token)result.push(token)
  }
  // SKU digits read separately (zero five) are a single code, not a quantity.
  const merged: string[]=[]
  for(const token of result){
    if(/^\d+$/.test(token) && /^\d+$/.test(merged.at(-1) ?? '')) merged[merged.length-1]+=token
    else merged.push(token)
  }
  return merged.map(t=>/^\d+$/.test(t)?String(Number(t)):t)
}
const key = (p:RetailProduct) => String(p.id)+':'+String(p.variantId??0)
function names(p:RetailProduct) {
  const alias=(p.aliases??'').split(/[,|;]/).filter(Boolean)
  return [p.name, p.hindiName??'', ...alias, p.variantLabel ? p.name+' '+p.variantLabel : '', p.brand ? p.brand+' '+p.name : ''].filter(Boolean)
}
function distance(a:string,b:string){
  if(a===b)return 0
  if(Math.abs(a.length-b.length)>1)return 2
  let i=0,j=0,d=0
  while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue}if(++d>1)return d;if(a.length>=b.length)i++;if(b.length>=a.length)j++}
  return d+(i<a.length||j<b.length?1:0)
}
/** Strict on codes, conservative on fuzzy descriptions; never select between tied SKUs. */
export function matchQuickProduct(query:string, products:RetailProduct[]): {product:RetailProduct|null; candidates:RetailProduct[]} {
  const q=identity(query)
  if(!q.length)return {product:null,candidates:[]}
  const qCodes=q.filter(t=>/^\d/.test(t)).join('|')
  const scores: {p:RetailProduct;score:number}[]=[]
  for(const p of products){
    if(p.status!=='active')continue
    let best=0
    for(const name of names(p)){
      const n=identity(name)
      const nCodes=n.filter(t=>/^\d/.test(t)).join('|')
      if(qCodes && qCodes!==nCodes)continue
      if(q.join('|')===n.join('|')){best=Math.max(best,100);continue}
      if(q.join('')===n.join('') && qCodes===nCodes){best=Math.max(best,98);continue}
      const used=new Set<number>()
      let fuzzy=0,valid=true
      for(const t of q){
        let j=n.findIndex((x,i)=>!used.has(i)&&x===t)
        if(j<0 && !/^\d/.test(t) && t.length>=3){j=n.findIndex((x,i)=>!used.has(i)&&!/\d/.test(x)&&x.length>=3&&distance(t,x)<=1);if(j>=0)fuzzy++}
        if(j<0){valid=false;break}
        used.add(j)
      }
      if(valid)best=Math.max(best, 80-fuzzy*9-(n.length-q.length)*4)
    }
    if(best) scores.push({p,score:best})
  }
  scores.sort((a,b)=>b.score-a.score||key(a.p).localeCompare(key(b.p)))
  if(!scores.length)return {product:null,candidates:[]}
  const top=scores[0].score
  const candidates=scores.filter(s=>s.score>=top-9).slice(0,8).map(s=>s.p)
  return {product:candidates.length===1&&top>=70&&!(!qCodes&&names(candidates[0]).some(n=>identity(n).some(t=>/^\d/.test(t))))?candidates[0]:null,candidates}
}
export type QuickVoiceResult =
 | {kind:'add';product:RetailProduct;quantity:number;unit:PricingUnit}
 | {kind:'choose';candidates:RetailProduct[];quantity:number|null;unit:PricingUnit|null}
 | {kind:'unknown';message:string}
export function parseQuickBillItem(raw:string, products:RetailProduct[]):QuickVoiceResult{
  if (/(?:^|\s)-\s*\d/.test(raw)) return {kind:'unknown',message:'मात्रा 0 से ज़्यादा होनी चाहिए।'}
  const tokens=normalizedWords(raw)
  const numbers=extractNumbers(classifyVoiceTokens(tokens.join(' ')))
  const full=matchQuickProduct(tokens.join(' '),products)
  // A product code alone, e.g. Epoxy05, is not an instruction to sell five pieces.
  if(full.product || full.candidates.length)return {kind:'choose',candidates:full.product?[full.product]:full.candidates,quantity:null,unit:null}
  let best:QuickVoiceResult|null=null
  const attempts:{qty:number;unit:PricingUnit|null;query:string;rank:number}[]=[]
  for(const u of units){
    for(let i=0;i<=tokens.length-u.parts.length;i++){
      if(!u.parts.every((p,j)=>p===tokens[i+j]))continue
      const end=i+u.parts.length-1
      const adjacent=numbers.filter(n=>n.end===i-1||n.start===end+1)
      for(const num of adjacent){
        if(num.value<=0)continue
        const query=tokens.filter((_,j)=>!(j>=num.start&&j<=num.end)&&!(j>=i&&j<=end)).join(' ')
        attempts.push({qty:num.value,unit:u.unit,query,rank:100+u.parts.length})
      }
    }
  }
  if(!attempts.length){
    for(const n of numbers){
      if(n.value<=0 || (n.start!==0&&n.end!==tokens.length-1))continue
      attempts.push({qty:n.value,unit:null,query:tokens.filter((_,j)=>j<n.start||j>n.end).join(' '),rank:10})
    }
  }
  for(const attempt of attempts.sort((a,b)=>b.rank-a.rank)){
    let hit=matchQuickProduct(attempt.query,products)
    if(!hit.product&&!hit.candidates.length){
      const t=normalizedWords(attempt.query), ns=extractNumbers(classifyVoiceTokens(t.join(' ')))
      for(let i=0;i<ns.length-1;i++){
        const a=ns[i],b=ns[i+1]
        if(b.start!==a.end+2||!['x','by','बाई','बाय'].includes(t[a.end+1]))continue
        const ftUnit=['feet','foot','ft','फीट','फिट','फुट'].includes(t[b.end+1])
        const toFeet=(v:number)=>!ftUnit&&v>=100?v/304.8:v
        const near=(x:number,y:number)=>Math.abs(x-y)<=Math.max(0.04,y*0.06)
        const sized=products.filter(p=>{const width=p.sizeWidthFt??(p.tileWidthMm??0)/304.8,height=p.sizeHeightFt??(p.tileHeightMm??0)/304.8;return width>0&&height>0&&((near(width,toFeet(a.value))&&near(height,toFeet(b.value)))||(near(width,toFeet(b.value))&&near(height,toFeet(a.value))))})
        hit=matchQuickProduct(t.filter((_,j)=>j<a.start||j>b.end+(ftUnit?1:0)).join(' '),sized)
        break
      }
    }
    if(hit.product){const next:QuickVoiceResult={kind:'add',product:hit.product,quantity:attempt.qty,unit:attempt.unit??hit.product.pricingUnit}
      if(best?.kind==='add'&&(key(best.product)!==key(next.product)||best.quantity!==next.quantity||best.unit!==next.unit))return {kind:'unknown',message:'मात्रा या इकाई साफ नहीं है। फिर से पूरा बोलें।'}
      best=next
    }else if(hit.candidates.length&&!best)best={kind:'choose',candidates:hit.candidates,quantity:attempt.qty,unit:attempt.unit}
  }
  return best??{kind:'unknown',message:'सामान नहीं मिला। पूरा नाम और मात्रा बोलें या नीचे से तस्वीर चुनें।'}
}
