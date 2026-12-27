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
  const near=pads.filter(({outline:[[x,z]]})=>
    x>tile.x-120&&x<tile.x+312&&z>tile.z-120&&z<tile.z+312)
  if(!near.length)return tile
  const bank=(x:number,z:number)=>Math.max(...near.map(p=>p.height-p.slope*distance(p.outline,x,z)))
  const h=tile.h.slice()
  // Even the lowest dry sample cannot be raised beyond this margin from the paving.
  for(const {height,slope,outline} of near){
    const reach=slope>0?Math.max(0,(height-dry)/slope):Infinity
    const xs=outline.map(([x])=>x-tile.x),zs=outline.map(([,z])=>z-tile.z)
    const left=Math.max(0,Math.floor(Math.min(...xs)-reach)),right=Math.min(192,Math.ceil(Math.max(...xs)+reach))
    const top=Math.max(0,Math.floor(Math.min(...zs)-reach)),bottom=Math.min(192,Math.ceil(Math.max(...zs)+reach))
    for(let k=top;k<=bottom;k++)for(let i=left;i<=right;i++){
      const at=k*193+i
      if(tile.h[at]<dry*100||slope>=0&&h[at]>=height*100)continue
      const grade=height-slope*distance(outline,tile.x+i,tile.z+k)
      h[at]=Math.max(h[at],Math.round(100*grade))
    }
  }
  // Trees and lamps stand on the new surface.
  return {...tile,h,
    plants:tile.plants.map(([x,y,z,...rest]):Tile['plants'][number]=>[x,Math.max(y,bank(x,z)),z,...rest]),
    props:tile.props.map(([kind,x,y,z,...rest]):Tile['props'][number]=>[kind,x,Math.max(y,bank(x,z)),z,...rest])}
}
