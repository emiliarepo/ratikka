import {along,outline,ringArea,simplify,type Occupied,type Outline,type Ring} from '../solid/outline.js'
import {pitch,readCap,type PitchedRoof} from '../solid/pitched.js'
import {stand} from '../solid/plant.js'
import {resolveLook,roofStands,type BuildingType,type Plain,type Tint} from './typology.js'

export interface Extrusion extends Plain {
  readonly id:string
  readonly tri:Int16Array|Int32Array
  readonly postwar?:boolean
}
export interface Finish {tint?:Tint;type?:BuildingType;bay?:number}

// Give one flat extrusion its type, colours and roof. The near tile and the
// skyline both call this with the outline that the skyline stores, so a
// building keeps its shape as it changes detail. x and z locate the tile
// centre in metres. Small buildings without an outline use their own cap.
export function dress<B extends Extrusion>(b:B,x:number,z:number,shape?:Outline,occupied?:Occupied,economy=false):
{finish:B&Finish;roof?:PitchedRoof;plant?:Int32Array<ArrayBuffer>}|undefined{
  const cap=readCap(b.tri,occupied)
  if(!cap)return
  const plan=shape??cap,at=plan.edges[0],heights=shape?coarse(b,cap.sill):b
  const look=resolveLook(heights,plan,x+at.x/100,z+at.z/100,economy)
  if(!look)return
  const {shape:slopes,body,...style}=look,finish={...b,...style}
  const base=body??(shape?along(cap.edges,cap,shape):cap)
  // Light and mobile keep a bare roof.
  const plant=economy?undefined:stand(b.tri,cap,roofStands(look.type,heights,base,cap.top,!!slopes),base)
  if(!slopes)return {finish,plant}
  const pitched=pitch(b.tri,cap,slopes,base),roof=economy?{...pitched,fascia:new Int32Array()}:pitched
  return {finish:{...finish,tri:roof.walls,top:b.top-slopes.rise/100},roof,plant}
}

const tenth=(v:number)=>Math.round(v*10)/10
// The skyline keeps heights to 10 cm, with a foot at least 1.8 m down.
const coarse=<B extends Extrusion>(b:B,sill:number):B=>
  ({...b,base:tenth(Math.min(b.base-1.8,sill/100))+1.8,top:tenth(b.top)})

interface Packed {
  readonly id:string;readonly base?:unknown;readonly top?:unknown;readonly mesh?:unknown
  readonly rings:readonly (readonly Ring[])[]
}
export interface Row {readonly id:string;readonly ring:Ring}

// The outlines that the skyline holds for one near tile.
export function skylineRows(buildings:Iterable<Packed>){
  const rows:Row[]=[]
  for(const {id,base,top,mesh,rings} of buildings){
    if(Number(top)-Number(base)<6&&rings.reduce((sum,[ring])=>sum+ringArea(ring),0)<150)continue
    for(const [ring] of rings){
      const simple=simplify(ring)
      if(simple.length<3||ringArea(simple)<36)continue
      rows.push({id,ring:simple})
      if(mesh)break
    }
  }
  return rows
}

// Read each skyline outline with the shared walls around it.
export function outlines(rows:readonly Row[],x:number,z:number){
  const near=neighbours(rows,x,z),known=new Map<string,Ring[]>()
  for(const {id,ring} of rows)known.set(id,[...known.get(id)??[],ring])
  return (id:string):Outline|undefined=>{
    const found=known.get(id)
    return found&&{...outline(found[0],x,z,near(id)),parts:found.length>1}
  }
}

interface Footprint {id:string;ring:Ring;box:[number,number,number,number]}

// Find shared walls between the separate footprints of one tile. Coordinates
// come back in the tile-local centimetres of the packed mesh.
export function neighbours(rows:Iterable<Row>,x:number,z:number){
  const footprints:Footprint[]=[]
  for(const {id,ring} of rows){
    const box:Footprint['box']=[Infinity,-Infinity,Infinity,-Infinity]
    for(const [a,c] of ring){
      box[0]=Math.min(box[0],a);box[1]=Math.max(box[1],a);box[2]=Math.min(box[2],c);box[3]=Math.max(box[3],c)
    }
    footprints.push({id,ring,box})
  }
  return (id:string):Occupied=>(u,v)=>{
    const a=u/100+x,c=v/100+z
    return footprints.some(({id:other,ring,box})=>{
      if(other===id||a<box[0]||a>box[1]||c<box[2]||c>box[3])return false
      let hit=false
      for(let i=0,j=ring.length-1;i<ring.length;j=i++){
        const [p,q]=ring[i],[r,s]=ring[j]
        if((q>c)!==(s>c)&&a<(r-p)*(c-q)/(s-q)+p)hit=!hit
      }
      return hit
    })
  }
}
