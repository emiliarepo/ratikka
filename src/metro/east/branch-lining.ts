import {BufferGeometry,DoubleSide,Float32BufferAttribute,Group,Mesh,MeshLambertMaterial} from 'three'
import {finite,list,record} from '../../core/rc.js'

const layers=['roof','bed','walls'] as const
const tints={roof:0x85827b,bed:0x55514f,walls:0x726c67}
type Layer=typeof layers[number]
type Piece=Record<Layer,number[]>

export function readBranchLining(v:unknown,serviceSha:string,fitSha:string):Piece[]{
  if(!record(v)||v.schema!=='ratikka:itis-opaque-branch-lining-study:v1'||
     v.approvedForProduction!==false||v.loadStudySha!==serviceSha||v.fitSha!==fitSha||
     !list(v.parts)||v.parts.length!==2)throw Error('Missing matching private Itäkeskus lining')
  if(v.parts.some((p,d)=>!record(p)||p.direction!==d||p.remoteEndsOpaque!==true||p.allBelowExistingSurface!==true||
       !finite(p.lateralBodyMargin)||p.lateralBodyMargin<.25||!finite(p.trainTests)||p.trainTests<2000))
    throw Error('Unqualified physical Itäkeskus branch envelope')
  return readLiningParts(v.parts)
}

export function readReleasedLining(v:unknown,fitSha:string):Piece[]{
  if(!record(v)||v.fitSha256!==fitSha||!list(v.parts)||v.parts.length!==2)
    throw Error('Wrong released Itäkeskus branches')
  return readLiningParts(v.parts)
}

function readLiningParts(parts:unknown[]):Piece[]{
  return parts.map((p,d)=>{
    if(!record(p)||p.direction!==d)throw Error('Incorrect Itäkeskus lining direction')
    const pieces:Piece={roof:[],bed:[],walls:[]}
    for(const k of layers){
      const triangles=p[k]
      if(!list(triangles)||triangles.length<200||triangles.length>10000)throw Error('Invalid branch lining density')
      for(const t of triangles){
        if(!list(t)||t.length!==3)throw Error('Invalid branch face')
        for(const xyz of t){
          if(!list(xyz)||xyz.length!==3||!xyz.every(finite))throw Error('Non-finite branch scenery')
          const [x,y,z]=xyz
          if(x<7350||x>7650||z< -4740||z> -4480||y<3.8||y>13.4)
            throw Error('Itäkeskus lining escaped the reviewed physical corridor')
          pieces[k].push(x,y,z)
        }
      }
    }
    return pieces
  })
}

/** Only visible opaque roof/walls/railbed where witnessed. Never a blind
 * sprite, depth-screen, clipping plane, passenger floor or playable path. */
export function createBranchLining(pieces:readonly Piece[]){
  const group=new Group(),material=layers.map(key=>new MeshLambertMaterial({color:tints[key],side:DoubleSide}))
  group.name='Itäkeskus fitted terminal structure'
  for(const [d,part] of pieces.entries())for(const [i,key] of layers.entries()){
    const geometry=new BufferGeometry()
    geometry.setAttribute('position',new Float32BufferAttribute(part[key],3))
    geometry.computeVertexNormals();geometry.computeBoundingSphere()
    const mesh=new Mesh(geometry,material[i])
    mesh.name='Itäkeskus '+d+' '+key
    mesh.receiveShadow=true
    group.add(mesh)
  }
  return {group,update({x,y,z}:{x:number;y:number;z:number}){
    group.visible=Math.abs(y-6)<42&&Math.hypot(x-7490,z+4595)<610
  },dispose(){
    group.removeFromParent()
    for(const child of group.children)if(child instanceof Mesh)child.geometry.dispose()
    for(const m of material)m.dispose()
    group.clear()
  }}
}
