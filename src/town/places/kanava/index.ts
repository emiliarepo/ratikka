import {DoubleSide,type Object3D} from 'three'
import {Batch,paint,type Point} from '../../../render/mesh.js'

interface Tower {
  foot:Point
  top:Point
  ties:[Point,Point][]
}
type Edge=[x:number,y:number,z:number,inlandX:number,inlandZ:number]
interface Crossing {
  towers?:Tower[]
  coping?:Edge[][]
}

export function addKanava(root:Object3D,paths:{crossings?:Crossing[]}){
  const material=paint({side:DoubleSide})
  for(const deck of paths.crossings??[]){
    if(!deck.coping)continue
    const m=new Batch()
    for(const {foot,top,ties} of deck.towers??[]){
      m.beam(foot,top,1.08,1.58,0x596c78)
      for(const [a,b] of ties){
        m.beam(a,b,.138,.138,0xb6b8b4)
        const shoe:Point=[b[0]+(a[0]-b[0])*.045,b[1]+(a[1]-b[1])*.045,b[2]+(a[2]-b[2])*.045]
        m.beam(b,shoe,.34,.34,0x405666)
      }
    }
    const inland=(p:Edge):Point=>[p[3],p[1],p[4]]
    const base=(p:Edge):Point=>[p[0],-.45,p[2]]
    for(const edge of deck.coping)for(let i=1;i<edge.length;i++){
      const a=edge[i-1],b=edge[i]
      m.quad(a,b,base(b),base(a),i%3===0?0x817d76:0x87837b)
      m.quad(a,b,inland(b),inland(a),0xa9a399)
      m.beam(a,b,.19,.15,0xaaa79f)
    }
    m.add(root,material,'Kanava',true)
  }
}
