import type {Object3D,Scene} from 'three'
import {hydrate,localSurface,SIZE,type Tile} from '../../core/spatial.js'
import {alignment} from '../bore/alignment.js'
import {decodeEastAsset} from '../east-access/contract.js'
import type {VerifiedLocalCorridor} from '../access/signed-local-corridor.js'
import {findManualPassengerOwner,manualSpanInventory} from '../access/manual-span-inventory.js'
import {westKulosaariOwnerStudy} from '../access/west-kulosaari-rail-owner.js'

// Render-only candidate: original westbound H0028 ballasted shelf, not the
// old tunnel, bridge, lead-outs, east track or the adopted underpass entrance.
export const westBallastBand=Object.freeze([4904.58,5032.12] as const)
export const westBallastWidth=1.28 // Existing bed is ±1.42 m, sleepers ±1.22 m.
const low=-.137,high=.54
const tileKeys=['18_-12','17_-12','17_-11'] as const
const apron=.00042 // Covers 32-bit shader precision at the two shared strip edges.
const meters=(m:number)=>m.toFixed(7)

type Options=Parameters<typeof westKulosaariOwnerStudy>[1]
type Pos={x:number;z:number}
type Pose=Pos&{s:number;y:number;tx:number;tz:number}
type Face=Pos&{nx:number;nz:number}
type Strip={a:Pose;tx:number;tz:number;run:number;rise:number;faces:readonly Face[];
  minX:number;minZ:number;maxX:number;maxZ:number}

const loose=(id:number)=>id===0||id===15
function protectedNear(tile:Tile,x:number,z:number){
  const local=localSurface(tile,x,z)
  if(!loose(local.id))return true
  const u=1+Math.floor((x-tile.x)*tile.factor),v=1+Math.floor((z-tile.z)*tile.factor)
  for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)
    if(!loose(tile.ground[(v+dz)*tile.dim+u+dx]))return true
  return false
}
const offset=(p:Pose,v:number):Pos=>({x:p.x-p.tz*v,z:p.z+p.tx*v})
function ribbon(a:Pose,b:Pose):Strip{
  const dx=b.x-a.x,dz=b.z-a.z,run=Math.hypot(dx,dz)
  if(!(run>.001&&dx<0))throw Error('Unexpected westbound ballast heading')
  const bounds=[offset(a,westBallastWidth),offset(b,westBallastWidth),
    offset(b,-westBallastWidth),offset(a,-westBallastWidth)]
  const center={x:(a.x+b.x)/2,z:(a.z+b.z)/2}
  const faces=bounds.map((p,i)=>{
    const q=bounds[(i+1)%4],dx=q.x-p.x,dz=q.z-p.z,l=Math.hypot(dx,dz)
    if(!l)throw Error('Collapsed ballast strip')
    const invert=((center.x-p.x)*-dz+(center.z-p.z)*dx)<0?-1:1
    return {...p,nx:-dz/l*invert,nz:dx/l*invert}
  })
  // Each end is sheared to the signed alignment's section normal. Adjacent
  // strips share their measured section, avoiding a stepped or open seam.
  return {a,tx:dx/run,tz:dz/run,run,rise:(b.y-a.y)/run,faces,
    minX:Math.min(...bounds.map(p=>p.x)),minZ:Math.min(...bounds.map(p=>p.z)),
    maxX:Math.max(...bounds.map(p=>p.x)),maxZ:Math.max(...bounds.map(p=>p.z))}
}
function fits({a,tx,tz,run,rise,faces,minX,minZ,maxX,maxZ}:Strip,x:number,y:number,z:number){
  if(x<minX-apron||x>maxX+apron||z<minZ-apron||z>maxZ+apron)return false
  const h=y-a.y-Math.max(0,Math.min(run,(x-a.x)*tx+(z-a.z)*tz))*rise
  return h>low&&h<high&&faces.every(p=>(x-p.x)*p.nx+(z-p.z)*p.nz>=-apron)
}
const box=(a:Strip,t:Tile)=>a.maxX>t.x-apron&&a.minX<t.x+SIZE+apron&&a.maxZ>t.z-apron&&a.minZ<t.z+SIZE+apron
function shaderFor(tile:Tile,spans:readonly Strip[]){
  if(!spans.length)return ''
  const vec=(x:number,z:number)=>'vec2('+meters(x)+','+meters(z)+')'
  const polygon=(f:Face)=>'dot(worldPos.xz-'+vec(f.x,f.z)+','+vec(f.nx,f.nz)+')>=-'+meters(apron)
  const section=(m:Strip)=>'if('+m.faces.map(polygon).join('&&')+'){float wp=clamp(dot(worldPos.xz-'+vec(m.a.x,m.a.z)+','+
    vec(m.tx,m.tz)+'),0.,'+meters(m.run)+');float wb=worldPos.y-'+meters(m.a.y)+'-wp*('+meters(m.rise)+');'+
    'if(wb>('+meters(low)+')&&wb<'+meters(high)+')discard;}'
  const minX=Math.min(...spans.map(s=>s.minX))-apron,maxX=Math.max(...spans.map(s=>s.maxX))+apron
  const minZ=Math.min(...spans.map(s=>s.minZ))-apron,maxZ=Math.max(...spans.map(s=>s.maxZ))+apron
  return `{
    if(worldPos.x>=${meters(Math.max(tile.x,minX))}&&worldPos.x<${meters(Math.min(tile.x+SIZE,maxX))}&&
       worldPos.z>=${meters(Math.max(tile.z,minZ))}&&worldPos.z<${meters(Math.min(tile.z+SIZE,maxZ))}){
      ivec2 wc=ivec2(floor((worldPos.xz-rcOrigin.xy)*rcOrigin.z))+ivec2(1);
      ivec2 wall=textureSize(rcLand,0)-ivec2(1);
      bool looseRailBed=true;
      for(int wz=-1;wz<=1;wz++)for(int wx=-1;wx<=1;wx++){
        float wi=floor(texelFetch(rcLand,clamp(wc+ivec2(wx,wz),ivec2(0),wall),0).r*255.+.5);
        if(wi!=0.&&wi!=15.)looseRailBed=false;
      }
      if(looseRailBed){${spans.map(section).join('')}}
    }
  }`
}

const equal=(a:ArrayLike<number>,b:ArrayLike<number>)=>{
  if(a.length!==b.length)return false
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false
  return true
}
const sameSurface=(a:Tile,b:Tile)=>a.version===b.version&&a.key===b.key&&a.x===b.x&&a.z===b.z&&
  a.i===b.i&&a.k===b.k&&a.dim===b.dim&&a.factor===b.factor&&
  equal(a.ground,b.ground)&&equal(a.h,b.h)&&equal(a.blocked,b.blocked)

/** Private near-tile finish only. No Ground, packed tiles, rails, camera,
 * Manual lease, or outer geometry is changed. The baseline fixture remains
 * separate and this still carries no rendered or release approval. */
export async function westKulosaariBallastFragment(proof:VerifiedLocalCorridor,q:Options){
  const owner=await westKulosaariOwnerStudy(proof,q)
  if(!owner)return
  const d=q.data.directions[1],pose=alignment(d,q.data.stations).pose
  const stop=d.stops.find(s=>s.station==='1000108')
  if(stop?.code!=='H0028'||stop.s!==4988.85611||stop.side!=='left'||pose(stop.s).y!==12.155)return
  const inventory=manualSpanInventory(q.data,q.approaches),span=findManualPassengerOwner(inventory,1,stop.s)
  if(!span)return
  const berth=stop.s,ownerSpan=span
  const current=()=>owner.originals(ownerSpan,berth)
  const installed=current()
  if(!installed)return
  const [first,last]=westBallastBand
  const anchors=[first,...d.points.filter(row=>row[0]>first&&row[0]<last).map(row=>row[0]),last]
  const rows=anchors.map(s=>{
    const p=pose(s),a=pose(s-.5),b=pose(s+.5),dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)
    if(len<.02)throw Error('Missing westbound ballast tangent')
    return {s,...p,tx:dx/len,tz:dz/len}
  })
  const strips=rows.slice(1).map((b,i)=>ribbon(rows[i],b))
  let terrain:Tile[]
  try{terrain=await Promise.all(tileKeys.map(async k=>hydrate(await decodeEastAsset(await proof.original.checked('tiles/'+k+'.rc')))))}
  catch{return}
  if(terrain.some((t,i)=>t.key!==tileKeys[i]))return
  const held=terrain.map(tile=>{
    const selected=strips.filter(a=>box(a,tile))
    return {tile,selected,shader:shaderFor(tile,selected)}
  })
  // Recheck the branded original+duplicate guard at material creation.
  // On draw, the three static originals must still occupy their precise
  // parents and be in the same Scene, not a detached or reparented skyline.
  const directions=q.data.directions,stations=q.data.stations
  const retains=(scene:Scene)=>{
    if(scene!==q.scene||q.data.directions!==directions||q.data.stations!==stations||
       !installed[0].visible||installed.some(p=>p.parent!==q.root))return false
    for(let p:Object3D|null=q.root;p;p=p.parent){
      if(!p.visible)return false
      if(p===scene)return true
    }
    return false
  }
  return Object.freeze({renderQualified:false as const,publicationApproved:false as const,
    hasTile(key:string){return held.some(s=>s.tile.key===key)},
    forTile(tile:Tile){
      const candidate=held.find(s=>s.tile.key===tile.key)
      if(!candidate?.shader||!sameSurface(tile,candidate.tile)||current()!==installed)return
      return Object.freeze({fragment:candidate.shader,activeIn:retains})
    },
    shader(x:number,z:number,size:number){
      if(size!==SIZE)return ''
      const candidate=held.find(s=>s.tile.x===x&&s.tile.z===z)
      return candidate&&current()===installed?candidate.shader:''
    },
    wouldCut(x:number,y:number,z:number){
      if(![x,y,z].every(Number.isFinite))return false
      const found=held.find(({tile:t})=>x>=t.x&&x<t.x+SIZE&&z>=t.z&&z<t.z+SIZE)
      return !!found&&current()===installed&&!protectedNear(found.tile,x,z)&&found.selected.some(a=>fits(a,x,y,z))
    }
  })
}
