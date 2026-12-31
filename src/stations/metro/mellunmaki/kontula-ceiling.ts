import {bandRed} from '../../parts/platforms/symbols.js'
import type {Batch,Point} from '../../parts/platforms/frame.js'

/** Kontula hangs brushed metal plates over its island, with ribs and thin lamps across them. The name runs along both edges on one lit band.
 * Beside a stair only the slanted plates are there: `whole` says which stretches have all of it. */
export function metalCeiling(solid:Batch,ranges:readonly (readonly [number,number,boolean])[],half:number,y:number,length:number,name:(a:Point,b:Point,h:number)=>void){
  const metal=0x67696e,joint=0x3c3e43,flat=half-1.35,edge=half-.32
  const plate=(a:number,b:number,z:number,w:number,h:number,k:number,color:number,light:number[])=>
    solid.quad([a,h,z],[b,h,z],[b,k,w],[a,k,w],color,light)
  for(const [from,to,whole] of ranges){
    if(to-from<.05)continue
    const bays=Math.max(1,Math.round((to-from)/2.5)),step=(to-from)/bays,across=Math.max(4,Math.round(flat*2/.9)),wide=flat*2/across
    for(let i=0;i<bays;i++){
      const a=from+i*step,b=a+step
      if(whole)for(let j=0;j<across;j++){
        const z=-flat+j*wide,luck=((i*7+j*13)%5-2)*.022,l=.86+luck
        // The lamps below each rib shine on the ends of the plates.
        plate(a,(a+b)/2,z+.006,z+wide-.006,y,y,metal,[l*1.32,l*.84,l*.84,l*1.32])
        plate((a+b)/2,b,z+.006,z+wide-.006,y,y,metal,[l*.84,l*1.32,l*1.32,l*.84])
        if(j)plate(a,b,z-.006,z+.006,y,y,joint,[.8,.8,.8,.8])
      }
      for(const s of [-1,1]){
        // Slanted plates from the flat part down to the band over the edge of the platform.
        plate(a+.006,b-.006,s*flat,s*edge,y,3.62,metal,[1.08,1.08,.62,.62])
        plate(a,b,s*edge,s*(edge+.5),3.62,3.7,0x55585e,[.6,.6,.5,.5])
        // A lamp for each half, in a thin case.
        if(!whole)continue
        const u=a+.13,z=s*flat*.42
        solid.box(u,y-.17,z,.075,.05,1.32,0xc9cccf)
        solid.quad([u-.032,y-.176,z-.62],[u+.032,y-.176,z-.62],[u+.032,y-.176,z+.62],[u-.032,y-.176,z+.62],0xfffaf0,[2,2,2,2])
      }
      if(!whole)continue
      solid.box(a,y-.1,0,.11,.1,flat*2+.3,0x9fa2a7)
      solid.quad([a-.055,y-.104,-flat],[a+.055,y-.104,-flat],[a+.055,y-.104,flat],[a-.055,y-.104,flat],0xa6a9ae,[1.1,1.1,1.1,1.1])
    }
  }
  for(const s of [-1,1]){
    const z=s*edge,face=(at:number,low:number,high:number,color:number,l:number)=>solid.quad([0,low,at],[length,low,at],[length,high,at],[0,high,at],color,[l,l,l,l])
    solid.box(length/2,2.96,z+s*.07,length,.68,.1,0xd9dbdc)
    face(z,3.3,3.63,bandRed,1)
    face(z,2.96,3.3,0xdfe7f0,1.02)
    solid.quad([0,2.95,z],[length,2.95,z],[length,2.95,z+s*.12],[0,2.95,z+s*.12],0xfffaf0,[1.8,1.8,1.8,1.8])
    for(let x=6;x<length-5;x+=16)name([x+s*1.7,3.31,z-s*.012],[x-s*1.7,3.31,z-s*.012],.31)
  }
}
