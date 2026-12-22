import {V,type Part} from '../life/kit.js'

/** A plain ten-litre bucket that hangs from the middle of its handle. */
export const bucketPart=(part:Part,count:number)=>part(count,({rod,tube})=>{
  rod(0x2f9e5b,new V(0,-.33,0),new V(0,-.09,0),.1,.14,14)
  rod(0x1f6f40,new V(0,-.1,0),new V(0,-.085,0),.128,.128,14)
  for(const s of [-1,1]){
    rod(0xb9c3ca,new V(s*.14,-.1,0),new V(s*.1,-.02,0),.006)
    rod(0xb9c3ca,new V(s*.1,-.02,0),new V(0,0,0),.006)
  }
  tube(0x2f9e5b,0,-.09,0,.14,.01,14)
})
