import {BufferGeometry,Float32BufferAttribute,Group,Mesh,MeshStandardMaterial,DoubleSide} from 'three'
import {makeHelmaSurface, type Face} from './helma-surface.js'
import {hFaces} from './h-deck-faces.js'
import {createHelmaApproach} from './h-approach-mesh.js'
import {helmakujaFront} from './h-architecture.js'
import type {Deck} from '../../../town/ground/spatial.js'
import type {Point} from '../../parts/platforms/frame.js'

const edge=-526.58 // measured end of the bounded verification trace, not another entrance
function clipFaces(){
  const output:Face[]=[]
  for(const f of hFaces){
    const p:Point[]=[]
    for(let i=0;i<3;i++){
      const a=f[i],b=f[(i+1)%3]
      if(a[2]<=edge)p.push(a)
      if((a[2]<edge&&b[2]>edge)||(b[2]<edge&&a[2]>edge)){
        const q=(edge-a[2])/(b[2]-a[2])
        p.push([a[0]+q*(b[0]-a[0]),a[1]+q*(b[1]-a[1]),edge])
      }
    }
    for(let i=1;i+1<p.length;i++)output.push([p[0],p[i],p[i+1]])
  }
  return output
}

export function helmakujaDeck(connectPublic=false,hasApproachTile=()=>true){
  const faces=clipFaces(),rules=makeHelmaSurface(faces),group=new Group()
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(faces.flat(2),3))
  geo.computeVertexNormals()
  const mat=new MeshStandardMaterial({color:0xbec5ba,side:DoubleSide,roughness:.88})
  const mesh=new Mesh(geo,mat)
  group.add(mesh)
  const front=connectPublic?undefined:helmakujaFront(true)
  if(front)group.add(front.group)
  const approach=connectPublic?createHelmaApproach():undefined
  if(approach)group.add(approach.group)
  const object={surface(x:number,z:number,y:number):Deck|null{
    const fitted=hasApproachTile()&&approach?.surface(x,z,y)
    if(fitted)return fitted
    if(!Number.isFinite(y)||x< -7850||x>-7827||z< -566||z>edge)return null
    const h=rules.contact([x,y,z])
    return h===undefined?null:{x,y:h,z,id:6,kind:'helmakuja',blocked:false,object,source:'helmakuja-h'}
  }}
  return {...object,group,approach,showFront(show:boolean){if(front)front.group.visible=show},dispose(){approach?.dispose();front?.dispose();geo.dispose();mat.dispose();group.removeFromParent()}}
}
