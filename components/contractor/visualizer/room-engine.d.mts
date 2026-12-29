import type { Product } from '@/lib/types';
import type { Room, Surface, Designs } from './data.mjs';
export interface RoomEngine {
 style(mode:string,dark:boolean):void;cancelFilm():void;film(seconds?:number,project?:boolean):Promise<Blob>;build(rooms:Room[]):void;setView(roomId:string,whole?:boolean,mode?:'orbit'|'interior'):void;
 applyDesigns(designs:Designs,items:Product[],original?:boolean):void;markSelected(roomId:string,id:Surface):void;
 setFurniture(value:boolean):void;setRoof(value:boolean):void;setLighting(value:number):void;zoom(factor:number):void;move(forward:number,right:number):void;snapshot():string;dispose():void;
}
export function createRoomEngine(host:HTMLElement,callbacks:{select:(roomId:string,surface:Surface)=>void;error:(message:string)=>void}):RoomEngine;
