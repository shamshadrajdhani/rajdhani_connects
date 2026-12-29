import type {Room,Surface} from './data.mjs'
export function shapeArea(r:Room,s:Surface):number
export function openings(r:Room,s:Surface):number
export function layoutPlan(r:Room[]):Room[]
export function estimate(...args:number[]):{tiles:number;boxes:number;bags:number;kg:number;total:number}|null
