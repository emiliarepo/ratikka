import {BufferGeometry,DoubleSide,Float32BufferAttribute,Group,Mesh,MeshLambertMaterial} from 'three'
import {finite,list,record} from '../../../core/rc.js'
import type {Direction} from '../../tunnel/alignment.js'

const layers=['roof','bed','walls'] as const
const tints={roof:0x85827b,bed:0x55514f,walls:0x726c67}
type Layer=typeof layers[number]
type Piece=Record<Layer,number[]>

/** The structure was measured for the old end of the line and runs on past it. There the tunnels of the branches
 * follow the real tracks, which soon lie lower. */
export function readReleasedLining(v:unknown,fitSha:string,directions:readonly Pick<Direction,'id'|'points'>[]):Piece[]{
  if(!record(v)||v.fitSha256!==fitSha||!list(v.parts)||v.parts.length!==2)
    throw Error('Wrong released Itäkeskus branches')
  return readLiningParts(v.parts).map((piece,id)=>{
    const {points}=directions.find(d=>d.id===id)!,[[,x,,z],[,u,,w]]=id?points:[points.at(-1)!,points.at(-2)!]
    const inside=(t:readonly number[])=>((t[0]+t[3]+t[6])/3-x)*(u-x)+((t[2]+t[5]+t[8])/3-z)*(w-z)>0
    const cut=(rows:readonly number[])=>rows.flatMap((_,i)=>{
      const t=i%9?[]:rows.slice(i,i+9)
      return t.length&&inside(t)?t:[]
    })
    return {roof:cut(piece.roof),bed:cut(piece.bed),walls:cut(piece.walls)}
  })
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
