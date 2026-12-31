import {initialLevel} from '../../render/levels.js'
import {BufferGeometry,Float32BufferAttribute,Mesh,MeshBasicMaterial,type Group} from 'three'
import {hanging} from '../adverts/choice.js'
import {cell,posterSheet} from '../adverts/sheet.js'
import {shelterBack,shelterFront} from './footprint.js'
import {onMains} from '../../render/dress.js'

/** The lit case in the end wall of a shelter: its middle, measured in from the platform edge, and its width. A narrow end keeps its glass. */
export function advertCase(width:number){
  const back=shelterBack(width)-.31,front=shelterFront(width,false)+.14
  return back-front<1.1?undefined:{x:(front+back)/2,w:Math.min(1.31,back-front)}
}

interface Board {sheet:ReturnType<typeof posterSheet>;material:MeshBasicMaterial;count:number;users:number;ready:boolean;waiting:Set<()=>void>}
/** Every shelter hangs from this sheet. It goes with the last of them. */
let shared:Board|undefined
function board(){
  if(!shared){
    const names=hanging('0',Date.now()),sheet=posterSheet(names,initialLevel.compact?.5:.75)
    const own:Board=shared={sheet,material:onMains(new MeshBasicMaterial({map:sheet.map,toneMapped:false,color:0xf2f2f2})),
      count:names.length,users:0,ready:false,waiting:new Set()}
    sheet.ready(()=>{
      own.ready=true
      for(const hang of own.waiting)hang()
      own.waiting.clear()
    })
  }
  return shared
}

/** Two posters at the far end of a shelter. Returns what takes them down again. */
export function stopPosters(group:Group,code:string,width:number,side:number){
  const place=advertCase(width)
  if(!place)return
  const {x,w}=place,own=board(),first=Number(code.replace(/\D/g,''))||0
  own.users++
  const p:number[]=[],uv:number[]=[],index:number[]=[],a=w/2-.055,b=a*1.5
  for(const [i,face] of [-1,1].entries()){
    const [left,bottom,right,top]=cell((first+i*3)%own.count),z=-side*4.15+face*.0665
    p.push(x-face*a,1.29-b,z,x+face*a,1.29-b,z,x+face*a,1.29+b,z,x-face*a,1.29+b,z)
    uv.push(left,bottom,right,bottom,right,top,left,top)
    index.push(...[0,1,2,0,2,3].map(n=>n+i*4))
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(p,3))
  g.setAttribute('uv',new Float32BufferAttribute(uv,2))
  g.setIndex(index)
  const mesh=new Mesh(g,own.material)
  mesh.name='adverts'
  const hang=()=>{
    group.add(mesh)
    mesh.updateMatrixWorld(true)
    mesh.matrixAutoUpdate=false
  }
  if(own.ready)hang()
  else own.waiting.add(hang)
  return ()=>{
    own.waiting.delete(hang)
    g.dispose()
    if(--own.users)return
    own.sheet.dispose()
    own.material.dispose()
    if(shared===own)shared=undefined
  }
}
