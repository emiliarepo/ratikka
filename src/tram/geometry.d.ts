import type {Group,Material,Vector3Tuple} from 'three'

// Surface used by the cab kit. Batch emits one indexed mesh per finish.
export interface Batch {
  box(color:number,x:number,y:number,z:number,w:number,h:number,d:number,type?:string,pitch?:number):void
  rod(color:number,a:Vector3Tuple,b:Vector3Tuple,r:number,type?:string,n?:number):void
  strip(color:number,lower:Vector3Tuple[],upper:Vector3Tuple[],type?:string,uv?:number[]):void
  surface(id:number):void
  finish():void
}
export function batch(parent:Group,materials:Record<string,Material>):Batch
