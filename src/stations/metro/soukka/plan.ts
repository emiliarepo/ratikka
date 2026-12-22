import {Box3,ShapeUtils,Triangle,Vector2,Vector3} from 'three'
import {cellKey,localSurface,SIZE,type Tile} from '../../../town/ground/spatial.js'
import {occupied} from '../../../town/buildings/walls.js'
import {cutStreetShell} from '../../parts/access/shell-opening.js'
import {footprint} from '../../parts/access/footprint.js'
import type {SoukkaOpenings} from '../../parts/platforms/ala.js'
import {stationFrame,type Station,type Point} from '../../parts/platforms/frame.js'
import type {HallFloor} from '../west/contact.js'

export const soukkaOpenings:SoukkaOpenings={west:[-5.1,4.7],east:[-3,5]}

type Pair=[number,number]
function axis([x,,z]:Point,dx:number,dz:number){
  const world=(u:number,y:number,v:number):Point=>[x+dx*u-dz*v,y,z+dz*u+dx*v]
  const local=(X:number,Z:number):Pair=>[(X-x)*dx+(Z-z)*dz,(Z-z)*dx-(X-x)*dz]
  return {world,local,dx,dz}
}

export function soukkaPlan(station:Station){
  if(station.id!=='2000109')throw Error('Expected Soukka')
  const frame=stationFrame(station)
  function end(x:number,sign:number){
    const origin=frame.world([x,0,0]),p=frame.world([x,0,sign])
    return axis(origin,p[2]-origin[2],origin[0]-p[0])
  }
  const west=end(0,-1),east=end(frame.length,1)
  const M=station.platform[0][1],V=M+5.8,A=31.72,B=28.19,C=25.59
  const run=Math.hypot(27.9,70.7)
  const long=axis([-15403.4,V,3084.3],-27.9/run,-70.7/run)
  // The glazed bays end at the hall returns. Glass deeper inside the shell is opaque.
  // The wider bronze skin follows the packed wall.
  const fronts={
    A:{left:-7.9,right:5.4,glassLeft:-5,glassRight:3.4,canopy:0,top:5.07,header:4.11},
    B:{left:-8,right:8,glassLeft:-1.35,glassRight:1.7,canopy:0,top:3.84,header:3.04},
    C:{left:-8.1,right:4.1,glassLeft:-6.05,glassRight:2.85,canopy:2.35,top:7,header:4.11},
  }
  // OSM footway 1116459378, plaza 577802575 and path 1109614255.
  // B has no path centreline. Follow the normal of building 41446253.
  function door(label:'A'|'B'|'C',entrance:string,streetName:string,hall:typeof east,
    point:Point,[x,z]:Pair,height:number){
    const dx=x-point[0],dz=z-point[2],length=Math.hypot(dx,dz)
    const approach=axis(point,dx/length,dz/length)
    const halfWidth=1.35,secondOffset=label==='C'?-4:undefined
    const lanes=secondOffset?[0,secondOffset]:[0]
    const apron=label==='B'?3.25:2.4,leftEdge=(secondOffset??0)-apron,depth=label==='B'?.65:1.55
    function at(d:number,v=0,h=0){
      return approach.world(d,point[1]+(height-point[1])*Math.max(0,d)/length+h,v)
    }
    function jamb(side:number){
      const [x,,z]=at(0,side*halfWidth+(side<0?(secondOffset??0):0))
      return hall.local(x,z)
    }
    return {label,front:fronts[label],entrance,streetName,approach,point,length,halfWidth,secondOffset,lanes,depth,apron,leftEdge,at,left:jamb(-1),right:jamb(1)}
  }
  const a=door('A','n10151373799','Soukantori',east,[-15301.837,A,3119.51],[-15311.45,3116.442],31.74)
  const b=door('B','n10151373800','Soukantie',east,[-15283.337,B,3130.019],[-15278.557,3131.486],28.15)
  const c=door('C','n10151373770','Yläkartanontie',long,[-15419.609,C,3002.635],[-15414.27,3000.456],25.53)
  const doors=[a,b,c]
  function pavement(x:number,z:number,y:number){
    for(const door of doors){
      const [d,v]=door.approach.local(x,z)
      if(d<-.001||d>door.length+.001||v<door.leftEdge||v>door.apron)continue
      if(d<.26&&!door.lanes.some(l=>Math.abs(v-l)<=door.halfWidth-.26))continue
      const h=door.at(d)[1]
      if(Math.abs(y-h)<.15)return h
    }
  }
  function toe(v:number){
    const [x,,z]=long.world(0,V,v)
    return west.local(x,z)
  }
  const flights=[
    {axis:west,start:1,run:11.5,low:M,rise:V-M,centre:-2},
    {axis:long,start:0,run,low:V,rise:C-V,centre:0},
  ]
  const floors:{axis:typeof west;floor:HallFloor;glass?:number[];mirror?:number}[]=[]
  function deck(axis:typeof west,y:number,plan:Pair[],open:number[],glass?:number[],mirror?:number){
    floors.push({axis,floor:{y,plan,open},glass,mirror})
  }
  // The short bank and lift lobby share a flush edge with the island.
  deck(west,M,[[0,-4.7],[1,-4.7],[1,.7],[10.3,.7],[10.3,5.1],[0,5.1]],[1,3,5])
  deck(west,V,[[12.5,-4.7],[23,-4.7],[23,4],toe(-2.7),toe(7.1),[12.5,12],[12.5,5.1]],[3,6])
  deck(long,C,[[run,-2.7],[run+12,-2.7],[run+12,15],c.left,c.right,[run+3,15],[run+3,7.1],[run,7.1]],[3,7],[2,4],1)
  // Ways 1119207184 through 1119207187 approach the south face on M. On A, 1109614272 and 1119207188 meet west of the bank.
  deck(east,M,[[0,5],[17,5],[17,1.1],[8.2,1.1],[8.2,-3],[0,-3]],[2,5])
  deck(east,A,[[-1,-9.6],[2,-9.6],[6.4,-9.6],[10,-9.6],[10,-8.6],[10,-6.2],
    [17,-6.2],[17,-1.1],[8.2,-1.1],[8.2,1.1],[17,1.1],[17,3.8],
    [5.9,3.8],[5.9,-1.1],[-1,-1.1],a.left,a.right],[1,4,7,9,15],[14,16],11)
  deck(east,B,[[1,-9.6],[2,-9.6],[6.4,-9.6],[9,-9.6],[9,-5],[17,-3.8],[19.4,-3.8],
    b.left,b.right,[20,-1.1],[1,-1.1]],[1,5,7],[6,8])
  const stairs=[
    {axis:axis(east.world(18.2,B,-3.8),east.dz,-east.dx),low:B,rise:.9,run:2.4,count:5},
    {axis:axis(east.world(17,B+.9,-7.4),-east.dx,-east.dz),low:B+.9,rise:A-B-.9,run:7,count:15},
  ]
  deck(east,B+.9,[[17,-8.6],[19.4,-8.6],[19.4,-6.2],[17,-6.2]],[2,3])
  return {west,east,long,M,V,A,B,C,run,flights,stairs,floors,doors,pavement}
}
export type SoukkaPlan=ReturnType<typeof soukkaPlan>

export const soukkaTileKeys=['-80_16','-81_15'] as const

const xz=([x,,z]:Point):Pair=>[x,z]

export interface SoukkaShell {
  label:'A'|'B'|'C'
  owner:string
  sourceFaces:number
  sourceSha256:string
}

const soukantori={owner:'bw41446253',sourceFaces:16,
  sourceSha256:'d95dc8b12986a48a3f086d216ebea308fa20ede2151c742d2c8eee320129de19'}
export const soukkaShells:readonly SoukkaShell[]=[
  {label:'A',...soukantori},{label:'B',...soukantori},
  {label:'C',owner:'bw897304227',sourceFaces:10,
    sourceSha256:'9db9eb53540849eb9bf75c660cc56b32c943bf47ef4355d22fb4fe0c3b67630b'},
]

// The packed Soukantie canopy is a closed prism. Keep its roof and fascia.
async function openCanopy(tile:Tile){
  const owner='bw1109614273'
  const opened=await cutStreetShell(tile,{tile:tile.key,owner,sourceFaces:10,
    sourceSha256:'48340ae678d06f8b4afbd51d9aed581985374710283e42ef4467990d95b059d4',
    boxes:[[[-15286,26,3117],[-15273,31.75,3139]]]})
  // The upper storey fills the same triangle. The packed prism ends one floor short.
  const roof=opened.buildings.find(b=>b.id===owner)
  for(let i=1;roof?.renderTri&&i<roof.renderTri.length;i+=3)if(roof.renderTri[i]===3205)roof.renderTri[i]=3681
  const canopy={walls:tile.walls?.filter(([id])=>id===owner)}
  const source=tile.buildings.find(b=>b.id===owner)
  if(canopy.walls?.length!==1||JSON.stringify(canopy.walls[0][1])!==JSON.stringify(source?.rings[0]))
    throw Error('Unexpected Soukantie canopy outline')
  const others={walls:tile.walls?.filter(([id])=>id!==owner)}
  const blocked=tile.blocked.slice()
  for(let x=-15286;x<=-15273;x++)for(let z=3117;z<=3139;z++){
    if(!occupied(canopy,x,z)||occupied(others,x,z))continue
    const n=x-tile.x+193*(z-tile.z)
    blocked[n>>3]&=~(1<<(n&7))
  }
  return {...opened,...others,blocked}
}

// Only a pinned facade may lose faces. Leave other floors and the original city tile intact.
export async function fitSoukkaShells(plan:SoukkaPlan,tile:Tile,shells:readonly SoukkaShell[]){
  if(tile.key===soukkaTileKeys[0]&&shells.some(s=>s.label==='B'&&s.owner===soukantori.owner))
    tile=await openCanopy(tile)
  for(const {label,...source} of shells){
    const door=plan.doors.find(d=>d.label===label)
    if(!door)throw Error('Unknown Soukka door')
    const {at,point:[x,y,z],lanes,halfWidth}=door
    if(cellKey(x,z)!==tile.key)continue
    const prisms=lanes.map(lane=>{
      const l=lane-halfWidth,r=lane+halfWidth
      const vertices=[at(-2.05,l),at(.55,l),at(.55,r),at(-2.05,r)].map(xz)
      return {vertices,y:[y-.08,y+2.6] as const}
    })
    if(soukkaShells.some(s=>s.label===label&&s.sourceSha256===source.sourceSha256)){
      const {glassLeft:l,glassRight:r,header}=door.front
      const vertices=[at(-.32,l),at(.32,l),at(.32,r),at(-.32,r)].map(xz)
      prisms.push({vertices,y:[y+.1,y+header]})
    }
    tile=await cutStreetShell(tile,{...source,tile:tile.key,prisms})
  }
  return tile
}

// A single fit covers all three exits. Never cut the city for a partial room.
export function soukkaFit(plan:SoukkaPlan,tiles:readonly Tile[]){
  const {doors,floors,east,long,run,C,A,stairs}=plan
  if(!tiles.length)return
  // Keep the island ends within a body width of the mapped transfer and ticket halls.
  const [wx,,wz]=plan.west.world(12.5,plan.V,0)
  if(!(Math.abs(plan.M+13.7)<=.2&&Math.hypot(wx+15400.095,wz-3092.829)<=.25&&
       Math.hypot(doors[0].left[0]+1,doors[0].left[1]+4.78)<=.25&&
       Math.hypot(doors[1].left[0]-19.86,doors[1].left[1]+4.16)<=.25))return
  function valid(tile:Tile){
    if(tile.version!==1||tile.key!==tile.i+'_'+tile.k||tile.x!==tile.i*SIZE||tile.z!==tile.k*SIZE||
       tile.h.length!==193**2||tile.blocked.length!==Math.ceil(193**2/8)||
       (tile.factor!==1&&tile.factor!==3)||tile.dim!==SIZE*tile.factor+2||tile.ground.length!==tile.dim**2)return false
    const cut=cuts.find(c=>c.key===tile.key)
    if(!cut||cut.samples.some(([x,z])=>!cut.contains([x,localSurface(tile,x,z).y,z])))return false
    for(const {point:[x,y,z],approach,apron,leftEdge,length,at,lanes,halfWidth,label} of doors){
      if(cellKey(x,z)!==tile.key)continue
      const rows=Math.ceil(length*3),cols=Math.ceil((apron-leftEdge)*3)
      for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
        const d=length*i/rows,v=leftEdge+(apron-leftEdge)*j/cols
        const [u,h,w]=at(d,v),ground=localSurface(tile,u,w)
        // B shares a grid cell with the rear wall. Nearest-metre rounding spans half a diagonal.
        if(cellKey(u,w)!==tile.key||!(Math.abs(ground.y-h)<=.18)||
          d>.55&&occupied(tile,u,w)||d>(label==='B'?Math.SQRT1_2:.55)&&ground.blocked)return false
      }
      const inWay=(u:number,w:number)=>{
        const [d,v]=approach.local(u,w)
        return d>-.5&&d<length+.5&&v>leftEdge-.5&&v<apron+.5
      }
      if(tile.props.some(([,u,,w])=>inWay(u,w))||tile.plants.some(([u,,w])=>inWay(u,w)))return false
      // Even an unblocked height field can hide a rendered wall across the sill.
      const boxes=lanes.map(lane=>new Box3(new Vector3(-2,y-.02,lane-halfWidth+.01),
        new Vector3(.54,y+2.55,lane+halfWidth-.01)))
      boxes.push(new Box3(new Vector3(.54,y-.02,leftEdge),new Vector3(length,y+2.55,apron)))
      // The deep landing sits above B. Limit each check to its own occupied height.
      const [back,l,r]=label==='C'?[-17,-5.5,2.4]:label==='B'?[-18,-6.8,1.3]:[-17,-8,3]
      boxes.push(new Box3(new Vector3(back,y+.03,l),new Vector3(-2,y+2.2,r)))
      const face=new Triangle()
      for(const building of tile.buildings){
        const mesh=building.renderTri??building.tri
        for(let i=0;i<mesh.length;i+=9){
          for(const [j,p] of [face.a,face.b,face.c].entries()){
            const n=i+3*j
            const [d,v]=approach.local(tile.x+96+mesh[n]*.01,tile.z+96+mesh[n+2]*.01)
            p.set(d,mesh[n+1]*.01,v)
          }
          if(boxes.some(box=>box.intersectsTriangle(face)))return false
        }
      }
    }
    return true
  }
  const rims:Pair[][]=doors.map(({at,length,apron,leftEdge})=>
    [at(0,leftEdge),at(length,leftEdge),at(length,apron),at(0,apron)].map(xz))
  for(const {axis,floor:{plan,y}} of floors){
    if(y<C)continue
    for(const tri of ShapeUtils.triangulateShape(plan.map(p=>new Vector2(...p)),[]))
      rims.push(tri.map(i=>xz(axis.world(plan[i][0],y,plan[i][1]))))
  }
  function rectangle(axis:SoukkaPlan['east'],a:number,b:number,l:number,r:number){
    rims.push([[a,l],[a,r],[b,r],[b,l]].map(([u,v])=>xz(axis.world(u,0,v))))
  }
  for(const stair of stairs)rectangle(stair.axis,0,stair.run,-1.2,1.2)
  rectangle(east,2,6.4,-11.8,-9.6)
  rectangle(east,8.2,17,-1.1,1.1)
  rectangle(long,run-12,run,-2.7,7.1)
  const cuts=soukkaTileKeys.map(key=>{
    const local=rims.filter(r=>cellKey(...r[0])===key)
    const cut=footprint(local,key==='-81_15'?C-1:plan.B-1,key==='-81_15'?C+1:A+1,.003)
    const points=local.flat(),xs=points.map(p=>p[0]),zs=points.map(p=>p[1])
    const samples:Pair[]=[]
    for(let x=Math.floor(Math.min(...xs));x<=Math.max(...xs);x++)
      for(let z=Math.floor(Math.min(...zs));z<=Math.max(...zs);z++)
        if(cut.contains([x,cut.low+.5,z]))samples.push([x,z])
    return {...cut,key,samples}
  })
  for(const key of soukkaTileKeys){
    const matches=tiles.filter(t=>t.key===key)
    if(matches.length!==1||!valid(matches[0]))return
  }
  return {terrainCut:(x?:number,z?:number,size?:number)=>cuts.map(c=>c.terrain(x,z,size)).join(''),
    cutsTerrain:(p:Point)=>cuts.some(c=>c.contains(p)),
    async fitTile(tile:Tile){
      if(soukkaTileKeys.some(k=>k===tile.key)&&!valid(tile))throw Error('Soukka street fit changed')
      return tile
    }}
}

// Corners of the packed overhang bw1109614273 above the Soukantie doors.
export const plazaRoof:readonly Pair[]=[[-15285.8,3138.23],[-15279.6,3117.95],[-15273.28,3133.01]]
