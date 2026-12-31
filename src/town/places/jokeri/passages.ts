import {MeshBasicMaterial,type Object3D} from 'three'
import {list,numbers,record} from '../../../core/rc.js'
import {crossingRows,rows,rim,vertex} from '../../bridges/raised/packed.js'
import {Batch,lerp3,paint,type Point,type Vertex} from '../../../render/mesh.js'
import {onMains} from '../../../render/dress.js'

function below(p:Vertex,h:number):Point{
  return [p[0],p[1]-h,p[2]]
}

/** The upper edges on the left and the right of a lined tunnel, or nothing for a plain bridge. */
function liningOf(d:unknown){
  if(!record(d)||d.lining===undefined)return
  if(!rows(d.lining,rim)||d.lining.length!==2||
     d.lining[0].length<2||d.lining[0].length!==d.lining[1].length){
    throw new Error('Bad passage lining')
  }
  return {d,left:d.lining[0],right:d.lining[1]}
}
/** How high the roof of these tunnels is above the rails, about. */
const ROOM=6.6
/** The middle of the way through every lined tunnel. */
export const linedTunnels=(paths:unknown)=>crossingRows(paths).flatMap(row=>{
  const lining=liningOf(row)
  return lining?[lining.left.map((p,i)=>below(lerp3(p,lining.right[i],.5),ROOM))]:[]
})

// Luminaires use an unlit material. The baked gradient avoids adding a
// per-pixel light to every scene material for each fixture in the bore.
export function addPassageLights(root:Object3D,paths:unknown){
  const shade=paint(),lamp=onMains(new MeshBasicMaterial({vertexColors:true}))
  for(const row of crossingRows(paths)){
    const lining=liningOf(row)
    if(!lining)continue
    const {d,left,right}=lining
    // At Huopalahti the roof steps down over the stop. The tile band stays
    // 90 cm above the platform (17.27 m), even under the lower ceiling.
    const band=(p:Vertex):Point=>d.way==='w1302561872'?[p[0],18.17,p[2]]:below(p,5.88)
    const openings=d.openings??[]
    if(!rows(openings,numbers))throw Error('Bad passage openings')
    const shell=new Batch(),lamps=new Batch()
    const lights=d.stairLights??[]
    if(!list(lights))throw Error('Bad stair lights')
    for(const light of lights){
      if(!list(light)||typeof light[0]!=='string'||!vertex(light[1])||!vertex(light[2]))
        throw Error('Bad stair light')
      const [,a,b]=light
      shell.beam(a,b,.09,.08,0x353c3c)
      lamps.beam(below(lerp3(a,b,.3),.08),below(lerp3(a,b,.7),.08),.18,.08,0xffefd2)
    }
    for(let i=1;i<left.length;i++){
      const end=Math.min(i-1,left.length-1-i)
      const a=left[i-1],b=left[i],c=right[i],e=right[i-1]
      shell.quad(a,b,c,e,end<2?0xa9a89f:end<5?0x777977:0x505453)
      if(i===1)shell.beam(a,e,.55,.44,0xa7a69d)
      if(i===left.length-1)shell.beam(b,c,.55,.44,0xa7a69d)
      for(const [p,q,u,v] of [[a,b,e,c],[e,c,a,b]]){
        const start=lerp3(p,u,.065),finish=lerp3(q,v,.065)
        shell.beam(p,below(start,.4),.09,.09,0x535953)
        shell.beam(below(start,.4),below(finish,.4),.31,.16,0x353c3c)
        if(end<4||i%3===0){
          lamps.beam(below(lerp3(start,finish,.12),.5),
            below(lerp3(start,finish,.88),.5),.21,.06,0xffefd2)
        }
        const side=p===a?0:1
        if(!openings.some(([face,index])=>face===side&&index===i-1))
          shell.beam(band(p),band(q),.12,.18,0x28655f)
      }
    }
    shell.add(root,shade,'Tunnel lining')
    lamps.add(root,lamp,'Tunnel lights')
  }
}
