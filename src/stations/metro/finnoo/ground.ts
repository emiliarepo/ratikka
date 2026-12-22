import type {Tile} from '../../../town/ground/spatial.js'

type Plan=readonly [number,number]
export interface Pad {
  /** World XZ outline of the finished paving. */
  outline:readonly Plan[]
  height:number
  /** Fall per metre outside the paving. */
  slope:number
}

function distance(outline:readonly Plan[],x:number,z:number){
  let inside=false,near=Infinity
  outline.forEach(([a,b],i)=>{
    const [c,d]=outline[(i+1)%outline.length]
    if((b>z)!==(d>z)&&x<a+(z-b)*(c-a)/(d-b))inside=!inside
    const t=Math.max(0,Math.min(1,((x-a)*(c-a)+(z-b)*(d-b))/((c-a)**2+(d-b)**2)))
    near=Math.min(near,Math.hypot(x-a-t*(c-a),z-b-t*(d-b)))
  })
  return inside?0:near
}

/**
 * Bank the packed ground up to paving that stands above it. The tile keeps its
 * own grass, paths and collision, so nobody meets a ledge. Only raises dry
 * ground: river banks and open cuts below `dry` stay as surveyed.
 */
export function gradeGround(tile:Tile,pads:readonly Pad[],dry=.5):Tile{
  const h=tile.h.slice(),near=pads.filter(({outline:[[x,z]]})=>
    x>tile.x-120&&x<tile.x+312&&z>tile.z-120&&z<tile.z+312)
  if(!near.length)return tile
  const bank=(x:number,z:number)=>Math.max(...near.map(p=>p.height-p.slope*distance(p.outline,x,z)))
  for(let k=0;k<193;k++)for(let i=0;i<193;i++){
    const at=k*193+i,old=tile.h[at]
    if(old<dry*100)continue
    h[at]=Math.max(old,Math.round(100*bank(tile.x+i,tile.z+k)))
  }
  // Trees and lamps stand on the new surface.
  return {...tile,h,
    plants:tile.plants.map(([x,y,z,...rest]):Tile['plants'][number]=>[x,Math.max(y,bank(x,z)),z,...rest]),
    props:tile.props.map(([kind,x,y,z,...rest]):Tile['props'][number]=>[kind,x,Math.max(y,bank(x,z)),z,...rest])}
}
