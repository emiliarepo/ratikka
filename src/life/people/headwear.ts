import {sides,V,type Row,type ShapeKit} from './kit.js'

/** A Finnish student cap. The band sits at y 0 and the peak points to negative z. */
export function studentCap({loft,ball,box}:ShapeKit,y=0){
  const rows=(list:readonly Row[])=>list.map(([h,w,d,z=0]):Row=>[y+h,w,d,z])
  loft(0x15171b,rows([[0,.104,.12,.01],[.045,.106,.122,.01]]),14)
  loft(0xfaf9f4,rows([[.045,.106,.122,.01],[.075,.15,.165,.01],[.095,.145,.16,.01],[.108,.08,.09,.01]]),14)
  ball(0x101216,0,y+.008,-.125,.088,.007,.06,.3)
  box(0xd9b13b,0,y+.028,-.114,.026,.026,.01)
}
/** Over the head and on both ears. */
export function headphones({rod}:ShapeKit){
  const arc=(n:number)=>{const a=n*Math.PI/6;return new V(.112*Math.cos(a),.125+.15*Math.sin(a),.005)}
  for(let i=0;i<6;i++)rod(0x23272e,arc(i),arc(i+1),.009,.009,6)
  for(const s of sides)rod(0x3a414b,new V(s*.092,.12,.005),new V(s*.124,.12,.005),.042,.038,12)
}
