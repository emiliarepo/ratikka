import {GREY,SAWN} from '../../ground/stones.js'
import {standing} from '../../ground/edges/runs.js'
import {initialLevel} from '../../../render/levels.js'
import type {Batch,Vertex} from '../../../render/mesh.js'
import type {Tile} from '../../ground/spatial.js'
import {CUT_LANES,CUT_LEFT,CUT_RIGHT,DECK,LINK,ONEWAY,ground,open,readBarriers,readStreets,
  type Barrier,type Section,type Street} from './record.js'
import {dashes,edgeLines,kerbed,lanes,marked,motorway} from './layout.js'

type RoadTile=Pick<Tile,'x'|'z'|'h'|'ground'|'dim'|'factor'> & {streets?:unknown;barriers?:unknown;kerbRuns?:unknown;cycleDashes?:unknown;tracks?:Float32Array}
type Sink=Pick<Batch,'quad'>
const white=0xe2dfd1,kerb=0xb9b3a8,zinc=0x9aa3a6,post=0x737c80,panel=0x8a8f7f,frame=0x5f665f
const paved=new Set([7,22,25])
const lift=.022,NONE=new Float32Array()

function surface(tile:RoadTile,x:number,z:number){
  const cell=(v:number)=>Math.max(0,Math.min(192*tile.factor-1,Math.floor(v*tile.factor)))
  return tile.ground[(1+cell(z))*tile.dim+cell(x)+1]
}

// Follow the terrain along a line, halving a piece until it lies on the ground.
function ribbon(tile:RoadTile,street:Street,batch:Sink,from:number,to:number,offset:(p:Section)=>number,
  width:number,step:number){
  const point=(s:number)=>{
    const p=street.at(s),d=offset(p)
    const edge=(q:number):Vertex=>{
      const x=p.x+p.nx*q,z=p.z+p.nz*q
      return [x+tile.x,(p.y??ground(tile,x,z))+lift,z+tile.z]
    }
    return {on:p.y!==undefined||paved.has(surface(tile,p.x+p.nx*d,p.z+p.nz*d)),l:edge(d-width/2),r:edge(d+width/2)}
  }
  type End=ReturnType<typeof point>
  const span=(a:number,b:number,p:End,q:End)=>{
    const m=(a+b)/2,mid=b-a>1.5||step>1.5?point(m):undefined
    if(mid&&b-a>1.5&&(p.on!==q.on||mid.on!==p.on||
      Math.abs(mid.l[1]-(p.l[1]+q.l[1])/2)>.014||Math.abs(mid.r[1]-(p.r[1]+q.r[1])/2)>.014||
      Math.hypot(mid.l[0]-(p.l[0]+q.l[0])/2,mid.l[2]-(p.l[2]+q.l[2])/2)>.03)){
      span(a,m,p,mid)
      span(m,b,mid,q)
    }else if(p.on&&q.on&&mid?.on!==false)batch.quad(p.l,p.r,q.r,q.l,white)
  }
  const n=Math.max(1,Math.ceil((to-from)/step))
  let a=from,p=point(from)
  for(let i=1;i<=n;i++){
    const b=from+(to-from)*i/n,q=point(b)
    span(a,b,p,q)
    a=b
    p=q
  }
}

function dashed(tile:RoadTile,street:Street,batch:Sink,offset:(p:Section)=>number,width:number,
  [paint,gap]:readonly [number,number],solid:readonly (readonly [number,number])[]){
  const period=paint+gap
  for(const [a,b] of open(street,CUT_LANES)){
    // The pattern runs on from tile to tile.
    for(let s=Math.floor((a+street.start)/period)*period-street.start;s<b;s+=period){
      const from=Math.max(a,s),to=Math.min(b,s+paint)
      if(to-from>.3&&!solid.some(([p,q])=>to>p&&from<q))ribbon(tile,street,batch,from,to,offset,width,3)
    }
    for(const [p,q] of solid)if(Math.min(b,q)-Math.max(a,p)>.3)
      ribbon(tile,street,batch,Math.max(a,p),Math.min(b,q),offset,width,8)
  }
}

function across(tile:RoadTile,street:Street,batch:Sink,s:number,from:number,to:number,along:number){
  const p=street.at(s),tx=p.nz,tz=-p.nx
  const n=Math.max(1,Math.ceil((to-from)/1.5))
  const at=(d:number,k:number):Vertex=>{
    const x=p.x+p.nx*d+tx*k,z=p.z+p.nz*d+tz*k
    return [x+tile.x,(p.y??ground(tile,x,z))+lift,z+tile.z]
  }
  for(let i=0;i<n;i++){
    const a=from+(to-from)*i/n,b=from+(to-from)*(i+1)/n,m=(a+b)/2
    if(p.y===undefined&&!paved.has(surface(tile,p.x+p.nx*m,p.z+p.nz*m)))continue
    batch.quad(at(a,-along/2),at(b,-along/2),at(b,along/2),at(a,along/2),white)
  }
}

// Shapes in metres along and across one 5 m lane arrow.
const stem=[[0,-.075],[0,.075],[3,.075],[3,-.075]] as const
const head=[[3,-.35],[3,.35],[5,0],[5,0]] as const
const bend=[[1.7,.02],[2.2,.02],[3.2,.75],[2.6,.75]] as const
const tip=[[2.1,.7],[3.7,.7],[2.95,1.55],[2.95,1.55]] as const
function arrow(tile:RoadTile,street:Street,batch:Sink,s:number,offset:number,code:number){
  const p=street.at(s),tx=p.nz,tz=-p.nx
  const draw=(shape:readonly (readonly [number,number])[],flip:number)=>{
    const q=shape.map(([u,v]):Vertex=>{
      const d=offset+v*flip,k=u-2.5,x=p.x+p.nx*d+tx*k,z=p.z+p.nz*d+tz*k
      return [x+tile.x,(p.y??ground(tile,x,z))+lift,z+tile.z]
    })
    batch.quad(q[0],q[1],q[2],q[3],white)
  }
  if(p.y===undefined&&!paved.has(surface(tile,p.x+p.nx*offset,p.z+p.nz*offset)))return
  draw(stem,1)
  if(code&2)draw(head,1)
  if(code&(4|16)){draw(bend,1);draw(tip,1)}
  if(code&(1|8)){draw(bend,-1);draw(tip,-1)}
}

function paintStreet(tile:RoadTile,street:Street,level:number,batch:Sink){
  if(!marked(street)||level>1&&!motorway(street))return
  const link=!!(street.flags&LINK),both=!(street.flags&ONEWAY)
  const plan=lanes(street,street.at(street.length/2)),n=plan.lines.length-1
  const line=(i:number)=>(p:Section)=>lanes(street,p).lines[i]
  if(edgeLines(street)){
    const wide=street.rank===8?.2:.12
    for(const [bit,i] of [[CUT_LEFT,0],[CUT_RIGHT,n]] as const)
      for(const [a,b] of open(street,bit))ribbon(tile,street,batch,a,b,line(i),wide,level?16:8)
  }
  if(level>1||both&&at(street)<5.6)return
  const stops=street.marks.filter(m=>m[0]<2)
  for(let i=1;i<n;i++){
    const middle=i===plan.centre
    // Lane changes end about 20 m before a stop line.
    const solid=stops.flatMap(([,s,sign]):[number,number][]=>
      middle||both&&(sign>0)!==(i>(plan.centre??0))?[]:[sign>0?[s-20,s]:[s,s+20]])
    dashed(tile,street,batch,line(i),link||street.rank<7?.1:.15,dashes(street),solid)
  }
  if(level)return
  for(const [kind,s,sign] of street.marks){
    if(s<0||s>street.length)continue
    const {lines}=lanes(street,street.at(s)),c=plan.centre===undefined?both?(lines[0]+lines[n])/2:lines[0]:lines[plan.centre]
    const [a,b]=both?sign>0?[c+.1,lines[n]]:[lines[0],c-.1]:[lines[0],lines[n]]
    if(kind<2)across(tile,street,batch,s,a+.1,b-.1,.5)
    else{
      // Give-way teeth point at the approaching driver.
      const p=street.at(s),tx=p.nz*sign,tz=-p.nx*sign,count=Math.floor((b-a)/.75)
      if(p.y===undefined&&!paved.has(surface(tile,p.x+p.nx*(a+b)/2,p.z+p.nz*(a+b)/2)))continue
      for(let i=0;i<count;i++){
        const m=(a+b)/2+(i-(count-1)/2)*.75
        const q=([[-.25,.3],[.25,.3],[0,-.4]] as const).map(([v,k]):Vertex=>{
          const x=p.x+p.nx*(m+v)+tx*k,z=p.z+p.nz*(m+v)+tz*k
          return [x+tile.x,(p.y??ground(tile,x,z))+lift,z+tile.z]
        })
        batch.quad(q[0],q[1],q[2],q[2],white)
      }
    }
  }
  for(const [end,length,...codes] of street.turns)for(const back of [9,36]){
    const s=end-back
    if(back>length-4||s<3||s>street.length-3||street.cuts.some(([a,b,bits])=>bits&CUT_LANES&&a<s+3&&b>s-3))continue
    const {lines}=lanes(street,street.at(s))
    codes.forEach((code,i)=>{if(code&&i<n)arrow(tile,street,batch,s,(lines[i]+lines[i+1])/2,code)})
  }
}
const at=(street:Street)=>{const p=street.at(street.length/2);return p.left+p.right}

/** Whether trams run where a kerb along the way `tx`, `tz` would lie. One beside their track stays, and one across it is left out as wide as their bed. */
function railed({x,z,tracks=NONE}:RoadTile,u:number,v:number,tx:number,tz:number){
  for(let i=0;i<tracks.length;i+=4){
    const ox=x+u-tracks[i],oz=z+v-tracks[i+1],dx=tracks[i+2],dz=tracks[i+3]
    if(Math.abs(ox*dx+oz*dz)<1&&Math.abs(ox*dz-oz*dx)<(Math.abs(dx*tx+dz*tz)<.7?3.2:1.4))return true
  }
  return false
}
function kerbs(tile:RoadTile,street:Street,batch:Sink){
  for(const [bit,sign] of [[CUT_LEFT,-1],[CUT_RIGHT,1]] as const)for(const [a,b] of open(street,bit)){
    const n=Math.max(1,Math.ceil((b-a)/1.8))
    const profile=(s:number)=>{
      const p=street.at(s),d=sign<0?-p.left:p.right
      const v=(q:number,h:number):Vertex=>{
        const x=p.x+p.nx*q,z=p.z+p.nz*q
        return [x+tile.x,(p.y??ground(tile,x,z))+h,z+tile.z]
      }
      const inside=surface(tile,p.x+p.nx*(d-sign*.8),p.z+p.nz*(d-sign*.8))
      const outside=surface(tile,p.x+p.nx*(d+sign*.8),p.z+p.nz*(d+sign*.8))
      const level=(q:number)=>ground(tile,p.x+p.nx*q,p.z+p.nz*q)
      // Mapped pavements already have a kerb in the ground, and a wall beside the street needs none.
      return {on:p.y===undefined&&paved.has(inside)&&(outside<4||outside===14)&&
        Math.abs(level(d+sign*.23)-level(d-sign*.8))<.4&&!railed(tile,p.x+p.nx*(d+sign*.1),p.z+p.nz*(d+sign*.1),p.nz,-p.nx),
        a:v(d-sign*.02,-.02),lip:v(d,.086),b:v(d+sign*.024,.11),c:v(d+sign*.2,.11),d:v(d+sign*.23,-.02)}
    }
    // Phone lamplight reads the mesh normal, even on a double-sided
    // material. On the left reverse the winding around the same diagonal.
    const face=(u:Vertex,v:Vertex,w:Vertex,t:Vertex,colour:number)=>
      sign<0?batch.quad(u,t,w,v,colour):batch.quad(u,v,w,t,colour)
    let p=profile(a)
    for(let i=1;i<=n;i++){
      const q=profile(a+(b-a)*i/n)
      if(p.on&&q.on){
        const stone=[kerb,0xb0aca3,0xbcbab1,0xb6b0a7][i%4]
        face(p.a,p.lip,q.lip,q.a,stone)
        face(p.lip,p.b,q.b,q.lip,0xd1cdc4)
        face(p.b,p.c,q.c,q.b,stone)
        face(p.c,p.d,q.d,q.c,kerb)
      }
      p=q
    }
  }
}

// One bay of a noise wall. Its ends stand upright whatever the ground does.
function bay(a:Vertex,b:Vertex,height:number,first:boolean,last:boolean,batch:Pick<Batch,'quad'>){
  const dx=b[0]-a[0],dz=b[2]-a[2],f=.06/(Math.hypot(dx,dz)||1)
  const at=(p:Vertex,side:number,h:number):Vertex=>[p[0]-dz*f*side,p[1]+h,p[2]+dx*f*side]
  const [A,B,C,D]=[at(a,-1,-.2),at(a,1,-.2),at(a,1,height),at(a,-1,height)]
  const [E,F,G,H]=[at(b,-1,-.2),at(b,1,-.2),at(b,1,height),at(b,-1,height)]
  batch.quad(B,F,G,C,panel)
  batch.quad(D,H,E,A,panel)
  batch.quad(C,G,H,D,panel)
  if(first)batch.quad(A,B,C,D,panel)
  if(last)batch.quad(E,H,G,F,panel)
}

/** The section of a guard rail from its foot up: metres out from its posts, and above its lower edge. */
const WAVES=[[.05,0],[.09,.035],[.09,.09],[.05,.13],[.05,.18],[.09,.22],[.09,.275],[.05,.31],[-.045,.31]] as const

function barrier(tile:RoadTile,row:Barrier,level:number,batch:Pick<Batch,'quad'|'beam'>){
  const world=([x,z,y]:Barrier['points'][number],h:number):Vertex=>[x+tile.x,(y??ground(tile,x,z))+h,z+tile.z]
  const every=row.kind?6:level?16:4
  for(let i=1;i<row.points.length;i++){
    const a=row.points[i-1],b=row.points[i],n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/every))
    const mix=(t:number):Barrier['points'][number]=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,
      a[2]===undefined||b[2]===undefined?undefined:a[2]+(b[2]-a[2])*t]
    for(let j=0;j<n;j++){
      const p=mix(j/n),q=mix((j+1)/n)
      if(row.kind){
        const first=i===1&&!j,last=i===row.points.length-1&&j===n-1
        bay(world(p,0),world(q,0),row.height,first,last,batch)
        if(level<2)for(const end of last?[p,q]:[p])
          batch.beam(world(end,-.2),world(end,row.height+.08),.2,.2,frame)
      }else{
        const top=row.height,low=top-.31
        if(level)batch.quad(world(p,low),world(p,top),world(q,top),world(q,low),zinc)
        else{
          // Rolled steel: two waves with a hollow between them, and an edge on top that snow can lie on.
          const long=Math.hypot(q[0]-p[0],q[1]-p[1])||1,x=(p[1]-q[1])/long,z=(q[0]-p[0])/long
          const fold=(at:Barrier['points'][number],[out,h]:readonly [number,number]):Vertex=>{const v=world(at,low+h);return [v[0]+x*out,v[1],v[2]+z*out]}
          for(let k=1;k<WAVES.length;k++)batch.quad(fold(p,WAVES[k-1]),fold(p,WAVES[k]),fold(q,WAVES[k]),fold(q,WAVES[k-1]),zinc)
        }
        if(!level)batch.beam(world(p,-.1),world(p,top-.05),.09,.09,post)
      }
    }
  }
}

// Follow road chainage across tiles. Only the mapped concrete bed gets
// a saw cut. Stop short of the painted lane edge and any junction.
function castings(tile:RoadTile,street:Street,paint:Sink){
  if(street.flags&DECK||street.rank<2||street.rank>6)return
  const on=(x:number,z:number)=>x>=0&&z>=0&&x<192&&z<192
  for(const [a,b] of open(street,CUT_LANES)){
    for(let i=Math.ceil((a+street.start)/4.5);i*4.5-street.start<b;i++){
      const s=i*4.5-street.start,p=street.at(s)
      if(!on(p.x,p.z))continue
      const point=(d:number,t:number):Vertex=>{
        const x=p.x+p.nx*d+p.nz*t,z=p.z+p.nz*d-p.nx*t
        return [x+tile.x,ground(tile,x,z)+.009,z+tile.z]
      }
      const bed=(d:number)=>surface(tile,p.x+p.nx*d,p.z+p.nz*d)===25
      for(let d=-p.left+.14;d+.38<p.right;d+=.38){
        if(!bed(d)||!bed(d+.38))continue
        paint.quad(point(d,-.019),point(d+.38,-.019),point(d+.38,.019),point(d,.019),0x474440)
      }
      // A recessed iron lid and its bedding ring, off the wheel paths.
      // On Ultra the ground itself holds the lids. See ground/repairs.ts.
      if(initialLevel.passes===3||i%7!==3||s-a<1||b-s<1)continue
      const {lines}=lanes(street,p),j=i%2?0:lines.length-2
      const offset=(lines[j]+lines[j+1])*.5,x=p.x+p.nx*offset,z=p.z+p.nz*offset
      if(!on(x,z)||[.47,-.47].some(r=>[.47,-.47].some(t=>surface(tile,x+r,z+t)!==7))||surface(tile,x,z)!==7)continue
      const ring=(angle:number,r:number)=>point(offset+Math.cos(angle)*r,Math.sin(angle)*r)
      for(let k=0;k<16;k++){
        const a=k*Math.PI/8,b=(k+1)*Math.PI/8
        paint.quad(ring(a,.39),ring(b,.39),ring(b,.32),ring(a,.32),0x282729)
        paint.quad(ring(a,.32),ring(b,.32),ring(b,.29),ring(a,.29),0x93908a)
        paint.quad(ring(a,.29),ring(b,.29),ring(b,.24),ring(a,.24),0x302d2b)
        paint.quad(ring(a,.24),ring(b,.24),point(offset,0),point(offset,0),0x57524c)
      }
    }
  }
}

const granite=(tone:number)=>({r:GREY[0]*SAWN*tone,g:GREY[1]*SAWN*tone,b:GREY[2]*SAWN*tone})
const stones=[1,.94,1.08,.97].map(granite),edge=granite(1.14),back=granite(.75)

// A run follows the pavement side of the bay. Each triple advances x, z and
// the height above the local ground, all in centimetres.
function surveyedKerbs(tile:RoadTile,solid:Sink){
  // On Ultra they are stones with joints. See stone.ts.
  if(initialLevel.passes===3)return
  for(const points of standing(tile)){
    let previous:Vertex[]|undefined
    for(const [i,[u,v,height]] of points.entries()){
      const a=points[i-1]??points[i],b=points[i+1]??points[i]
      const length=Math.hypot(b[0]-a[0],b[1]-a[1])
      if(!length)break
      const at=(d:number,lift:number):Vertex=>{
        const x=u+d*(a[1]-b[1])/length,z=v+d*(b[0]-a[0])/length
        return [tile.x+x,ground(tile,x,z)+lift,tile.z+z]
      }
      const next=[at(-.02,-.02),at(0,height*.78),at(.024,height),at(.2,height),at(.23,-.02)]
      if(previous){
        const stone=stones[i%stones.length],north=Math.max(0,(b[0]-a[0])/length)
        // The sun never reaches a front that looks north. The light there is so blue that grey stone turned navy.
        const shaded={r:stone.r*(1+.9*north),g:stone.g*(1+.55*north),b:stone.b*(1+.25*north)}
        const tones=[shaded,edge,stone,back]
        for(let j=0;j<4;j++)solid.quad(previous[j],previous[j+1],next[j+1],next[j],tones[j])
      }
      previous=next
    }
  }
}

// A painted dash is level with the cycle lane, even where it meets a raised kerb.
function cycleDashes(tile:RoadTile,paint:Sink){
  if(!Array.isArray(tile.cycleDashes))return
  for(const row of tile.cycleDashes){
    if(!Array.isArray(row)||row.length<6||row.length%3||!row.every(Number.isSafeInteger))continue
    let x=row[0],z=row[1]
    for(let i=3;i<row.length;i+=3){
      const dx=row[i],dz=row[i+1],length=Math.hypot(dx,dz)
      if(!length||Math.min(x,z,x+dx,z+dz)<0||Math.max(x,z,x+dx,z+dz)>19200)break
      const at=(d:number):Vertex=>{
        const u=x*.01-dz*d/length,v=z*.01+dx*d/length
        return [tile.x+u,ground(tile,u,v)+.024,tile.z+v]
      }
      const a=at(-.05),b=at(.05)
      x+=dx;z+=dz
      paint.quad(a,b,at(.05),at(-.05),white)
    }
  }
}

export function roads(tile:RoadTile,level:number,paint:Sink,solid:Pick<Batch,'quad'|'beam'>){
  if(level<2){surveyedKerbs(tile,solid);cycleDashes(tile,paint)}
  for(const street of readStreets(tile.streets)){
    paintStreet(tile,street,level,paint)
    if(level<2)castings(tile,street,paint)
    if(!level&&kerbed(street))kerbs(tile,street,solid)
  }
  for(const row of readBarriers(tile.barriers))if(level<2||row.kind)barrier(tile,row,level,solid)
}
