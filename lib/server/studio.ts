import 'server-only'
import { execute,query } from './db'
import { z } from 'zod'

export const template=z.object({
  label:z.string().trim().min(2).max(45),kind:z.enum(['living','kitchen','bedroom','dining','bathroom','terrace']),
  width:z.number().min(8).max(40),depth:z.number().min(8).max(40),height:z.number().min(8).max(16),
  level:z.number().int().min(0).max(2).optional(),planX:z.number().min(0).max(200).optional(),planZ:z.number().min(0).max(200).optional(),furnX:z.number().min(-3).max(3).optional(),furnZ:z.number().min(-3).max(3).optional(),furnAngle:z.number().min(-180).max(180).optional(),shape:z.enum(['L','rectangle']).default('rectangle'),steps:z.boolean().default(false),
  window:z.number().min(1).max(7).optional(),door:z.number().min(2).max(4).optional(),
  windowPos:z.number().min(0).max(1).optional(),doorPos:z.number().min(0).max(1).optional()
})
let ready:Promise<void>|undefined
export function tables(){
  return ready??=(async()=>{
    await execute("CREATE TABLE IF NOT EXISTS rc_studio_settings (kind VARCHAR(16) NOT NULL, item_id BIGINT UNSIGNED NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(kind,item_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4")
    await execute("CREATE TABLE IF NOT EXISTS rc_studio_designs (contractor_id BIGINT UNSIGNED NOT NULL, room VARCHAR(20) NOT NULL, payload TEXT NOT NULL, updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, PRIMARY KEY(contractor_id,room), FOREIGN KEY(contractor_id) REFERENCES contractors(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4")
  })().catch(err=>{ready=undefined;throw err})
}
export type Spec={price:number|null;stock:number|null;pack:number;thickness:number;finish:string;use:string;faces:string[]}
export async function settings(){
  await tables()
  const rows=await query<{kind:string;item_id:number;payload:string}>('SELECT * FROM rc_studio_settings')
  const specs:Record<string,Spec>={},templates:ReturnType<typeof template.parse>[]=[]
  for(const r of rows){
    const val=JSON.parse(r.payload)
    if(r.kind==='sku')specs[String(r.item_id)]=val
    if(r.kind==='preset')templates.push(template.parse(val))
  }
  return {specs,templates}
}
export async function shared(contractor?:number){
  await tables()
  const rows=await query<{contractor_id:number;room:string;payload:string;updated:string}>('SELECT contractor_id,room,payload,CAST(updated AS CHAR) updated FROM rc_studio_designs '+(contractor?'WHERE contractor_id=? ':'')+'ORDER BY updated DESC LIMIT 250',contractor?[contractor]:[])
  return rows.map(({payload,...row})=>({...row,plan:JSON.parse(payload)}))
}
