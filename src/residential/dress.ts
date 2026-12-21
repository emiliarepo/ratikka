import {pitch,readCap,type Occupied,type PitchedRoof} from '../solid/pitched.js'
import {stand} from '../solid/plant.js'
import {resolveLook,roofStands,type BuildingType,type Plain,type Tint} from './typology.js'

export interface Extrusion extends Plain {
  readonly id:string
  readonly tri:Int16Array|Int32Array
  readonly postwar?:boolean
}
export interface Finish {tint?:Tint;type?:BuildingType;bay?:number}

// Give one flat extrusion its type, colours and roof. The near tile and the
// skyline both call this, so a building keeps its shape as it changes detail.
// x and z locate the tile centre in metres.
export function dress<B extends Extrusion>(b:B,x:number,z:number,occupied?:Occupied,economy=false):
{finish:B&Finish;roof?:PitchedRoof;plant?:Int32Array<ArrayBuffer>}|undefined{
  const cap=readCap(b.tri,occupied)
  if(!cap)return
  const at=cap.edges[0],look=resolveLook(b,cap,x+at.x/100,z+at.z/100,economy)
  if(!look)return
  const {shape,...style}=look,finish={...b,...style}
  // Light and mobile keep a bare roof.
  const plant=economy?undefined:stand(b.tri,cap,roofStands(look.type,b,cap,!!shape))
  if(!shape)return {finish,plant}
  const pitched=pitch(b.tri,cap,shape),roof=economy?{...pitched,fascia:new Int32Array()}:pitched
  return {finish:{...finish,tri:roof.walls,top:b.top-shape.rise/100},roof,plant}
}

type Ring=readonly (readonly [number,number])[]
interface Outline {id:string;ring:Ring;box:[number,number,number,number]}

// Find shared walls between the separate footprints of one tile. Coordinates
// come back in the tile-local centimetres of the packed mesh.
export function neighbours(rows:Iterable<{id:string;ring:Ring}>,x:number,z:number){
  const outlines:Outline[]=[]
  for(const {id,ring} of rows){
    const box:Outline['box']=[Infinity,-Infinity,Infinity,-Infinity]
    for(const [a,c] of ring){
      box[0]=Math.min(box[0],a);box[1]=Math.max(box[1],a);box[2]=Math.min(box[2],c);box[3]=Math.max(box[3],c)
    }
    outlines.push({id,ring,box})
  }
  return (id:string):Occupied=>(u,v)=>{
    const a=u/100+x,c=v/100+z
    return outlines.some(({id:other,ring,box})=>{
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
