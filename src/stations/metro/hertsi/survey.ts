import type {Point} from '../../parts/platforms/frame.js'
import {horizontalFrame} from '../../parts/platforms/projection.js'

type PortalName='A'|'B'|'C1'|'C2'
// World uses ETRS-GK25 local X/Z; metres, N2000. Both ticket halls are at
// street level. The pair of C door leaves are one named exit, not C and D.
export const HERTSI_PORTALS={
  A:{id:'n418089230',label:'A',position:[4724.831,11.85,-2784.315],street:'Bussit / Bussar'},
  B:{id:'n418089231',label:'B',position:[4711.811,11.72,-2797.869],street:'Hiihtomäentie / Skidbacksvägen'},
  C1:{id:'n11665735058',label:'C',position:[4640.203,11.83,-2711.188],street:'Hertta'},
  C2:{id:'n11665735059',label:'C',position:[4635.835,11.85,-2716.222],street:'Hertta'},
} satisfies Record<PortalName,{id:string;label:string;position:Point;street:string}>

export const HERTSI_LEVELS={platform:6.9,hall:11.78} as const
const z0=-2791.092,x0=4718.321
export const hertsiBearing=Math.atan2(-.692,.722)
const c=Math.cos(hertsiBearing),s=Math.sin(hertsiBearing)
export const hertsiWorld=horizontalFrame(x0,z0,c,s)
export function hertsiLocal([x,y,z]:Point):Point{return [(x-x0)*c+(z-z0)*s,y,-(x-x0)*s+(z-z0)*c]}

export const HERTSI_HALLS={
  AB:{x1:-22.88,x2:20.96,z1:-9.40,z2:9.40,ceiling:15.66},
  C:{x1:-115.9,x2:-108.6,z1:-3.024,z2:3.633,ceiling:14.89},
} as const

type LaneShape='stairs'|'escalator'
type Lane={z:number;width:number;shape:LaneShape}
type Bank={
  id:'AB-west'|'AB-east'|'C';upper:number;lower:number;lanes:readonly Lane[]
  cut:[number,number,number,number];source:readonly number[]
}
export const HERTSI_BANKS:readonly Bank[]=[
  {id:'AB-west',upper:-7.30,lower:-15.68,
    lanes:[{z:-.72,width:1.55,shape:'stairs'},{z:1.19,width:1.20,shape:'escalator'}],
    cut:[-16.05,-6.91,-1.69,2.03],source:[1254942155,1254942156]},
  // The mapped points of the east flight are only 4.9 m apart in plan:
  // impossible for a conventional escalator descending 4.9 m vertically.
  // Lengthen *within the photographed hall* and aim at the actual positions.
  {id:'AB-east',upper:.52,lower:9.05,
    lanes:[{z:-.45,width:1.20,shape:'escalator'},{z:.94,width:1.40,shape:'stairs'}],
    cut:[.18,9.43,-1.31,1.88],source:[1254942158,1254942159]},
  {id:'C',upper:-110.78,lower:-102.24,
    lanes:[{z:-1.07,width:1.23,shape:'stairs'},{z:2.07,width:1.23,shape:'stairs'}],
    cut:[-111.15,-101.86,-1.82,2.86],source:[1443425612,1443425613]},
] as const

export const HERTSI_LIFTS={
  AB:{x:-3.77,z:-.15,id:'n3215374585',width:.88,depth:1.06,door:.58},
  C:{x:-109.91,z:.50,id:'n3215374584',width:.69,depth:.87,door:.48},
} as const
export const HERTSI_SHAFTS=Object.values(HERTSI_LIFTS).map(({x,z,depth,width})=>
  [x-depth,x+depth,z-width,z+width] as const)

export const HERTSI_PLATFORM_ART={west:-115.2,east:20.2} as const
// Boarding planes supplied by the offline alignment prototype, approximately
// 128 m in each direction. These are not a validated track through the city.
const reviewedEdges:readonly (readonly [Point,Point])[]=[
  [[4635.2238,HERTSI_LEVELS.platform,-2717.9482],[4727.3584,HERTSI_LEVELS.platform,-2806.8032]],
  [[4642.5382,HERTSI_LEVELS.platform,-2710.4858],[4735.2222,HERTSI_LEVELS.platform,-2798.7675]],
]
const boardEdges=reviewedEdges.map(edge=>edge.map(hertsiLocal))
export function hertsiArtEdge(x:number,side:number){
  const [[a,,lo],[b,,hi]]=boardEdges[Number(side>0)]
  return lo+(hi-lo)*Math.max(0,Math.min(1,(x-a)/(b-a)))
}

// Upper slab cut intervals are local to the shaped architecture. Keep
// transport/road collision patches separate: this function edits no tile.
export function hertsiFloorTiles(bounds:readonly [number,number,number,number],cut:readonly (readonly [number,number,number,number])[]){
  const [a,b,c,d]=bounds
  const axis=(p:number,q:number,i:number)=>[...new Set([p,q,...cut.flatMap(v=>[v[i],v[i+1]]).filter(x=>x>p&&x<q)])].sort((a,b)=>a-b)
  const xx=axis(a,b,0),zz=axis(c,d,2)
  const tiles:[number,number,number,number][]=[]
  for(let i=1;i<xx.length;i++)for(let j=1;j<zz.length;j++){
    const [x0,x1,z0,z1]=[xx[i-1],xx[i],zz[j-1],zz[j]]
    if(!cut.some(([a,b,c,d])=>a<(x0+x1)/2&&(x0+x1)/2<b&&c<(z0+z1)/2&&(z0+z1)/2<d))tiles.push([x0,x1,z0,z1])
  }
  return tiles
}
