import type {Room,Designs} from './data.mjs'
import type {Product} from '@/lib/types'
export function overlaps(a:Room,b:Room):boolean
export function projectQuote(r:Room[],d:Designs,p:Product[],w:number,rates:number[]):{items:{id:string;name:string;area:number;tiles:number|null;boxes:number|null;cost:number|null}[];missing:string[];tiled:number;paint:number;bags:number;kg:number;material:number;total:number}