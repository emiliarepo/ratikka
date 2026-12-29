import type {Tile} from '../../ground/spatial.js'
import {Batch,paint,xyz} from '../../../render/mesh.js'

export function createSteps(){
  const mat=paint()
  return {
    makeTile(tile:Tile,level:number){
      if(!tile.flights||level===2)return null
      const m=new Batch()
      for(const f of tile.flights){
        const {count,rise,run,width,landing}=f
        const depth=landing ? .5 : .32
        if(landing){
          m.axis(f,0,-depth/2,-landing/2,width,depth,landing,0x93928d)
          m.axis(f,0,count*rise-depth/2,count*run+landing/2,width,depth,landing,0x93928d)
        }
        for(let j=0;j<count;j++){
          const y=(j+1)*rise,body=f.source[0].startsWith("w")?y+depth:depth
          m.axis(f,0,y-body/2,(j+.5)*run,width,body,run,0x93928d)
          m.axis(f,0,y-.020,j*run+.025,width+.008,.046,.057,0xcac8bb)
        }
        for(const side of [-1,1]){
          const x=side*(width/2-.14)
          const at=(s:number,h:number)=>xyz(f,x,s*rise+h,s*run)
          const spans=Math.ceil(count*run/1.6)
          for(let j=0;j<=spans;j++)m.post(at(j*count/spans,0),.035,1.04,0x454947)
          for(const h of [.59,1.04])m.beam(at(0,h),at(count,h),.055,.055,0x454947)
        }
      }
      return m.mesh(mat,'Portaat',true)
    },
    update(){},
    dispose(){mat.dispose()}
  }
}
