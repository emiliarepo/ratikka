import {hameentieWindow,graniteApron,pavilionWindows,wellLength} from './pavilion.js'
import {SIZE,type Tile} from '../../../town/ground/spatial.js'
import {footprint} from '../../parts/access/footprint.js'
import {add,sample,section,type Passage,type Plan,type Quad,type Section} from '../../parts/access/passage.js'
import {cutStreetShell} from '../../parts/access/shell-opening.js'
import type {kurviPassages} from './kurvi.js'

const key='4_-11'
function apron([a,b]:Section,dir:Plan):Quad{
  return [add(a,dir,-.38),add(b,dir,-.38),add(b,dir,.42),add(a,dir,.42)]
}
function run(s:Passage,len:number):Quad{
  return [s.poly[0],s.poly[1],sample(s,len/s.len,1),sample(s,len/s.len,0)]
}
function equal(a:ArrayLike<number>|undefined,b:ArrayLike<number>|undefined){
  if(!a||!b)return a===b
  return a.length===b.length&&Array.prototype.every.call(a,(v:number,i:number)=>v===b[i])
}
function sameFacade(raw:Tile,input:Tile,id:string){
  const before=raw.buildings.filter(b=>b.id===id),after=input.buildings.filter(b=>b.id===id)
  return before.length===1&&after.length===1&&equal(before[0].renderTri,after[0].renderTri)&&
    equal(before[0].renderSource,after[0].renderSource)
}

export function kurviOpenings(main:Passage[],east:ReturnType<typeof kurviPassages>,raw:Tile){
  const [outside,vestibule,steps]=main
  const {sections:s,entrances:[b,c,d,e]}=east
  const shaft:Quad=[...b.rim(0),east.doorB[1],east.doorB[0]]
  const stairs=run(steps,wellLength),kiosk=run(s[6],7.65)
  const slabEdge=(d:number)=>section(add(steps.start,steps.axis,d),steps.axis,2.67)
  const [left,right]=slabEdge(wellLength+.12)
  const slab:Quad=[...slabEdge(-.61),right,left]
  const well=(o:typeof d):Quad=>[...o.rim(0),o.rim(8.05)[1],o.rim(8.05)[0]]
  const openings=footprint([graniteApron(outside,.025),vestibule.poly,stairs,shaft,s[5].poly,kiosk,
    ...east.entrances.map(o=>graniteApron(o.street,.025)),well(d),well(e)],19,20.55,.002)
  const sea=footprint([main.at(-1)!.poly],-.5,.6)
  const doorA=apron([vestibule.poly[0],vestibule.poly[1]],vestibule.axis)
  const doorY=[19.53,22.47] as const
  const cut=async(t:Tile)=>{
    const west=await cutStreetShell(t,{tile:key,owner:'b763474',sourceFaces:12,
      sourceSha256:'d8e95b7039aa8410138fac9fb2b2c1ab135b91b5bd4bde7e5ef3401eb0533522',
      faceIds:[0,1,2,3,4,5,6,7,8,9],prisms:[pavilionWindows(vestibule),
        {vertices:doorA,y:doorY},{vertices:apron(b.rim(0),b.axis),y:doorY},
        {vertices:shaft,y:[19.61,19.92]},{vertices:slab,y:[19.61,19.92]}]})
    return cutStreetShell(west,{tile:key,owner:'b741943',sourceFaces:229,
      sourceSha256:'cc5246df5cfea5f60661bd14c7704428d2f555d6e9ea0ec51b92bf4126c51bee',
      faceIds:[13,14,201,202,198,199,200,...Array.from({length:18},(_,i)=>84+i)],
      prisms:[hameentieWindow.cut,{vertices:apron(c.rim(0),c.axis),y:doorY},{vertices:kiosk,y:[18.60,18.99]}]})
  }
  return cut(raw).then(tile=>({
    tile,cutsTerrain:openings.contains,seaCut:sea.water,
    terrainCut:(x?:number)=>x===undefined?openings.terrain():'',
    nearTerrainFragment:(x:number,z:number,size:number)=>x===4*SIZE&&z===-11*SIZE&&size===SIZE?openings.terrain(x,z,size):'',
    async fitTile(input:Tile){
      if(input.key!==key)return input
      if(input===raw||input===tile)return tile
      if(input.version!==raw.version||input.factor!==raw.factor||input.dim!==raw.dim||input.x!==raw.x||input.z!==raw.z||
         !equal(input.h,raw.h)||!equal(input.ground,raw.ground)||!equal(input.blocked,raw.blocked)||
         !sameFacade(raw,input,'b763474')||!sameFacade(raw,input,'b741943'))
        throw Error('Sörnäinen needs the original Kurvi buildings and paving')
      return cut(input)
    },
  }))
}
