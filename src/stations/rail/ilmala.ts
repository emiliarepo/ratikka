import {platformPaint} from '../../render/platform-light.js'
import type {Group} from 'three'
import {Batch,group,lerp3,xyz,type LinePose,type Point} from '../../render/mesh.js'
import {accessDeck,deckAt,type Walk} from './access.js'
import {cutAround,type Cut} from './ground-cuts.js'
import {platformBoard} from './platform-boards.js'
import {trackBands} from './platform-edge.js'
import {layFloor,slabs} from './slabs.js'
import {glowing} from './station-batch.js'
import type {StationLift} from './station-lifts.js'

/** Along the platform towards Helsinki from the lift, with tracks 3 and 4 to the west and the east. */
const p:LinePose={x:-1383.35,y:0,z:-4221.3,tx:.695,tz:Math.sqrt(1-.695**2)}
const along=(x:number,z:number)=>(x-p.x)*p.tx+(z-p.z)*p.tz
const across=(x:number,z:number)=>(z-p.z)*p.tx-(x-p.x)*p.tz
const steel=0x46525b,bright=0xa9afb2,concrete=0xb6b8b4,white=0xd9dcda,mesh=0x1b2226,pane=0x9fc4c9
const street=35.05,island=25.6,road=19.96
/** The middle of the stairs over and under each other, and half of the space between their walls. */
const STAIR=-.3,WALL=1.56
/** The lower flight passes through the end wall of the railway bridge. */
export const lowerStair={id:'w724036619',width:2.8,steps:33,covered:false,
  points:[xyz(p,STAIR,road,5),xyz(p,STAIR,25.58,25.8)]}
/** Where the upper stair starts, and where people walk below it to the lower one. */
const FOOT=35.6,DOOR=[25.75,28.4] as const
/** The road bridge at the northern stair, and the landing halfway up. */
const bridge=33.84,half=30.34
const platforms=['w479861045','w724036616']
/** The shelter of the northern stair, which the map draws as a house, twice. */
export const ilmalaHouses=['bw1555932131','b837226']

interface Deck {ids:string[],points:Point[],faces?:number[][],plain?:readonly number[]}
export const atIlmala=({ids}:Pick<Deck,'ids'>)=>ids.some(id=>platforms.includes(id))
/** The height of the upper stair. */
const climb=(s:number)=>street+(island-street)*(s-5.3)/(FOOT-5.3)

/** White slabs along the edge and a dark strip with studs. The real platform has no yellow line. */
const bands=[[0,.72,0xdedcd4],[.72,1.02,0x6b6e70]] as const

/** Steel frames with braces and dark wire mesh on both sides of a stair, below a roof of glass. */
function cage(m:Batch,glass:Batch,a:Point,b:Point,width:number,below:(u:number)=>number){
  const n=Math.max(2,Math.round(Math.hypot(b[0]-a[0],b[2]-a[2])/3)),high=2.75
  const side=(e:number,u:number,h:number)=>{const [x,y,z]=lerp3(a,b,u);return xyz(p,x+e*width/2,y+h,z)}
  for(const e of [-1,1]){
    for(let i=0;i<=n;i++)m.beam(side(e,i/n,below(i/n)),side(e,i/n,high),.12,.12,steel)
    for(let i=0;i<n;i++){
      const [u,v]=[i/n,(i+1)/n]
      m.beam(side(e,u,.1),side(e,v,high-.1),.07,.07,steel)
      glass.quad(side(e,u,.15),side(e,v,.15),side(e,v,high),side(e,u,high),mesh)
    }
    for(const h of [.06,high])m.beam(side(e,0,h),side(e,1,h),.15,h<1?.42:.17,steel)
  }
  for(let i=0;i<=n;i++)m.beam(side(-1,i/n,high+.06),side(1,i/n,high+.06),.09,.11,steel)
  const roof=(u:number,e:number)=>side(e,u,high+.16)
  for(let i=0;i<n;i++){
    glass.quad(roof(i/n,-1),roof(i/n,1),roof((i+1)/n,1),roof((i+1)/n,-1),pane)
    if(i%2)m.beam(side(0,(i+.3)/n,high-.06),side(0,(i+.7)/n,high-.06),.14,.05,glowing)
  }
}

export function ilmala(islands:readonly Deck[],m:Batch,glass:Batch,paving:Batch,root:Group){
  const decks=islands.filter(atIlmala)
  if(decks.length!==platforms.length)return
  const paths:Walk[]=[],stairs:typeof paths=[],cuts:Cut[]=[],lifts:StationLift[]=[]
  function path(id:string,width:number,steps:number,...points:Point[]){
    (steps?stairs:paths).push(accessDeck({id,width,steps,covered:false,points:points.map(([r,y,s])=>xyz(p,r,y,s))},m))
  }
  // Paving over the parts of the openings where no stair goes down.
  const floors:{r:[number,number],s:[number,number],y:[number,number]}[]=[]
  function floor(r:[number,number],s:[number,number],y:[number,number]){
    floors.push({r,s,y})
    const at=(r:number,y:number,s:number)=>xyz(p,r,y,s)
    paving.quad(at(r[0],y[0],s[0]),at(r[1],y[1],s[0]),at(r[1],y[1],s[1]),at(r[0],y[0],s[1]),0xffffff)
    m.axis(p,(r[0]+r[1])/2,(y[0]+y[1])/2-.24,(s[0]+s[1])/2,r[1]-r[0],.34,s[1]-s[0],0x8f918e)
  }
  for(const deck of decks)trackBands(deck,m,bands)

  // Hakamäentie and Ilmalanrinne open northwest, tracks 3–4 southeast.
  lifts.push({id:'4609883451',center:[p.x,p.z],direction:[-p.tx,-p.tz],levels:[street,road],
    destinations:['Hakamäentie','Ilmalanrinne'],sameSide:true,
    intermediate:{y:25.53,names:['Hakamäentie','Ilmalanrinne','tracks 3–4']}})
  // A glass shaft between four steel posts.
  for(const r of [-1.14,1.14]){
    for(const s of [-1.31,1.31])m.axis(p,r,28.9,s,.16,18,.16,steel)
    for(let y=20.05;y<38;y+=2.2)m.axis(p,r,y,0,.12,.1,2.6,steel)
    glass.quad(xyz(p,r,20,-1.3),xyz(p,r,20,1.3),xyz(p,r,37.8,1.3),xyz(p,r,37.8,-1.3),pane)
  }
  m.axis(p,0,37.95,0,2.6,.22,2.96,steel)
  floor([-2.4,1.98],[1.26,5.9],[25.46,25.57])
  floor([-2.35,-1.2],[-1.1,1.26],[25.44,25.45])
  floor([1.2,2.05],[-1.1,1.26],[25.53,25.55])

  // Down to Ilmalanrinne, and up over the same steps to Hakamäentie.
  path('w466101184',2.52,0,[0,street,-1.24],[0,street,-2.7])
  path('Ilmalanrinne',5.56,0,[-1.37,road,-12.8],[-1.37,road,-1.24])
  path('Ilmala lower landing',2.93,0,[-2.68,road,-1.24],[-2.68,road,5])
  path('Ilmala stair landing',2.59,0,[.08,road,1.24],[.08,road,5])
  stairs.push(accessDeck(lowerStair,m))
  path('w160401171',2.96,53,[STAIR,island,FOOT],[STAIR,street,5.3])
  path('w466101182',2.9,0,[STAIR,street,5.3],[-2.6,street,2.6])
  cuts.push(cutAround(p,-1.38,-3.9,5.7,17.8),cutAround(p,-.25,15.4,4.5,41))
  floor([-2.68,1.95],[25.78,35.2],[25.61,25.61])
  for(const [a,b] of [[-2.45,STAIR-WALL+.08],[STAIR+WALL-.08,1.95]] as const)floor([a,b],[5.9,25.78],a<0?[25.54,25.55]:[25.6,25.6])
  for(const side of [-1,1]){
    const r=STAIR+side*WALL
    m.axis(p,r,22.7,15.4,.15,5.7,21,concrete)
    // Mesh between the platform and the stair above it, open where people turn to the stair down.
    for(const [a,b] of [[5.95,DOOR[0]],[DOOR[1],34.4]] as const){
      const n=Math.round((b-a)/2.6),s=(i:number)=>a+(b-a)*i/n
      for(let i=0;i<=n;i++)m.beam(xyz(p,r,island-.1,s(i)),xyz(p,r,climb(s(i)),s(i)),.12,.12,steel)
      for(let i=0;i<n;i++){
        const [u,v]=[s(i),s(i+1)],top=(s:number)=>Math.min(climb(s),island+3)
        glass.quad(xyz(p,r,island+.08,u),xyz(p,r,island+.08,v),xyz(p,r,top(v),v),xyz(p,r,top(u),u),mesh)
        if(top(v)>island+1.6)m.beam(xyz(p,r,top(u),u),xyz(p,r,top(v),v),.07,.09,steel)
      }
      m.axis(p,r,island+.09,(a+b)/2,.16,.2,b-a,concrete)
      if(a<10)for(const h of [1.05])m.axis(p,r,island+h,(a+b)/2,.07,.07,b-a,steel)
    }
    // Low concrete walls and a rail that bends to the floor at the foot.
    m.axis(p,r,island+.2,35.2,.34,.5,1.7,0xcac9c2)
    m.beam(xyz(p,r-side*.13,island+.95,FOOT-.1),xyz(p,r-side*.13,street+.95,5.3),.05,.05,bright)
    m.beam(xyz(p,r-side*.13,island+.95,FOOT-.1),xyz(p,r-side*.13,island+.02,FOOT+.35),.05,.05,bright)
  }
  for(const h of [.12,.6,1.1])m.axis(p,STAIR,island-.07+h,5.92,2*WALL,.05,.06,steel)
  m.axis(p,STAIR,island+.02,FOOT+.55,2.9,.012,.75,0x4b4e50)
  cage(m,glass,[STAIR,street,5.3],[STAIR,island,FOOT],2*WALL,u=>u?-.1:-.5)
  platformBoard(root,m,p,STAIR,28.05,35.66,'↑','Hakamäentie','Skogsbackavägen')
  // Walls and lights of the way under the tracks.
  m.axis(p,-1.35,22.53,4.92,5.6,.18,.18,steel)
  m.axis(p,-2.98,22.56,4.94,2.38,5.32,.2,concrete)
  m.axis(p,0,22.56,1.28,2.45,5.32,.1,steel)
  for(const r of [-4.16,1.43]){
    m.axis(p,r,22.64,-3.94,.18,5.55,17.92,concrete)
    m.axis(p,r,20.18,-3.94,.24,.44,17.92,steel)
    for(let s=-12;s<5;s+=2)m.axis(p,r,21.7,s,.196,3.58,.04,steel)
  }
  m.axis(p,-1.35,23.48,-7.12,5.65,.18,11.1,steel)
  for(const r of [-2.7,.3])m.axis(p,r,23.35,-7.12,.14,.08,10.96,glowing)

  // Ilmalanrinne runs under Hakamäentie, where the map has filled the street with earth.
  const [west,east]=[-14.9,14.4],[far,kerb,near]=[-25,-16.6,-12.8]
  cuts.push({p,s:[far,near],r:[west,east]})
  path('w25361757',kerb-far,0,[west,18,(far+kerb)/2],[east,18.2,(far+kerb)/2])
  path('w38326181',near-kerb,0,[west,18.02,(kerb+near)/2],[-4.3,road,(kerb+near)/2],[1.6,road,(kerb+near)/2],[east,18.32,(kerb+near)/2])
  m.quad(xyz(p,west,18.012,far),xyz(p,east,18.212,far),xyz(p,east,18.212,kerb-.1),xyz(p,west,18.012,kerb-.1),0x58595b)
  // The walls end inside the railway bridge. East of it they hold the bank.
  for(const [a,b,s,top] of [[west,-4.25,near-.1,24],[1.52,10.4,near-.1,24],[10.4,east,near-.1,24.6],
    [west,10.4,far+.1,24],[10.4,east,far+.1,24.6]] as const)m.axis(p,(a+b)/2,(17.8+top)/2,s,b-a,top-17.8,.2,concrete)
  // A wall with a handrail along the footway, which climbs to the station in the middle.
  for(const [a,b] of [[[west,18.02],[-4.3,road]],[[-4.3,road],[1.6,road]],[[1.6,road],[east,18.32]]] as const){
    const n=Math.ceil((b[0]-a[0])/2),at=(i:number,h:number)=>xyz(p,a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n+h,kerb-.02)
    m.quad(at(0,.12),at(n,.12),xyz(p,b[0],17.9,kerb-.02),xyz(p,a[0],17.9,kerb-.02),concrete)
    for(let i=0;i<=n;i++)m.beam(at(i,0),at(i,1.05),.05,.05,steel)
    for(const h of [.55,1.05])m.beam(at(0,h),at(n,h),.05,.05,steel)
  }
  for(let r=west+2.5;r<10;r+=5)m.axis(p,r,23.32,near-.4,2.2,.12,.1,glowing)
  // A lintel carries both faces outside the end of the passage ceiling.
  m.axis(p,-1.37,23.16,-12.895,5.6,.18,.28,steel)
  platformBoard(root,m,{...p,tx:-p.tx,tz:-p.tz},1.37,22.72,12.95,'↑','Ilmala','Raiteet 3–4 · Hakamäentie')
  platformBoard(root,m,p,-1.37,22.72,-12.84,'↔','Ilmalanrinne','Ulos · Ut')

  // Rantaradan varsiraitti spans the railway from Televisiokatu and runs down beside the tracks.
  const [lane,end,top,turn]=[-32.3,58.6,33,31.2]
  path('w28520540',2.82,61,[-2.38,25.13,125.3],[-2.19,top,152.05])
  path('w1190817224',3,0,[-2.19,top,152.05],[-2.18,top,155.37])
  path('w1443966365',4.4,0,[-30.6,turn,153.8],[-2.18,top,155.37],[12.3,33.62,155.5])
  path('Varsiraitti landing',4.4,0,[-34.1,turn,153.8],[-30.6,turn,153.8])
  path('w23309343',2.9,0,[lane,turn,151.8],[lane,23.88,end])
  cuts.push(cutAround(p,-2.2,144,4,37))
  cage(m,glass,[-2.38,25.13,125.3],[-2.19,top,152.05],3.02,()=>-.3)
  platformBoard(root,m,p,-2.38,27.75,125.24,'↑','Televisiokatu','Televisionsgatan')
  /** Posts, three rails and an edge beam between two points. */
  const railing=(a:Point,b:Point)=>{
    const n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[2]-a[2])/1.5)),at=(u:number,h:number)=>{
      const [r,y,s]=lerp3(a,b,u)
      return xyz(p,r,y+h,s)
    }
    for(let i=0;i<=n;i++)m.post(at(i/n,0),.04,1.14,steel)
    for(const h of [.4,.74,1.12])m.beam(at(0,h),at(1,h),.058,.058,steel)
    m.beam(at(0,-.31),at(1,-.31),.2,.6,steel)
  }
  const west4=(r:number,side:number):Point=>{const u=(r+30.6)/28.42;return [r,turn+(top-turn)*u,153.8+1.57*u+side*2.12]}
  const east4=(r:number,side:number):Point=>[r,top+.62*(r+2.18)/14.48,155.4+side*2.12]
  railing([-34.1,turn,155.92],west4(-30.6,1))
  railing(west4(-30.6,1),west4(-2.18,1))
  railing(east4(-2.18,1),east4(11.6,1))
  railing([-34.1,turn,155.92],[-34.1,turn,151.8])
  railing([-34.1,turn,151.8],[lane-1.38,turn,151.8])
  railing([lane+1.38,turn,151.8],west4(-30.6,-1))
  railing(west4(-30.6,-1),west4(-3.75,-1))
  railing(east4(-.62,-1),east4(11.6,-1))
  for(const side of [-1.38,1.38])railing([lane+side,turn,151.8],[lane+side,23.88,end])
  for(let s=146;s>90;s-=14){
    const y=23.88+(turn-23.88)*(s-end)/(151.8-end)-.35
    m.axis(p,lane,(y+22.6)/2,s,.55,y-22.6,.55,concrete)
  }

  // The northern stair turns once in a concrete tower and meets the pavement of the road bridge.
  floor([-1.45,3.8],[-118.2,-107.5],[24.71,24.83])
  path('w28520542',2.3,42,[2.5,24.83,-107.7],[2.5,half,-116.5])
  path('Ilmala half landing',2.1,0,[-1.3,half,-117.55],[3.7,half,-117.55])
  path('w28520542 up',2.3,27,[-.05,half,-116.5],[-.05,bridge,-111.2])
  path('w28520543',2.1,0,[-1.3,bridge,-110.15],[2.3,bridge,-110.15])
  cuts.push(cutAround(p,1.2,-112.85,5.3,10.7))
  // The space under the lower steps is closed.
  for(const r of [1.32,3.68])m.quad(xyz(p,r,24.8,-107.75),xyz(p,r,24.8,-116.5),xyz(p,r,half-.2,-116.5),xyz(p,r,24.8,-107.75),concrete)
  m.axis(p,2.5,27.4,-116.6,2.52,5.3,.2,concrete)
  for(const [r,s,top] of [[-1.15,-118.4,half],[3.6,-118.4,half],[-1.25,-109.15,bridge],[1.15,-109.15,bridge]])m.axis(p,r,(24.7+top)/2-.1,s,.42,top-24.9,.42,0xa39e94)
  const roof=bridge+2.75
  const frame=(a:Point,b:Point,low:[number,number])=>{
    const n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[2]-a[2])/1.9)),at=(u:number,h?:number)=>{
      const [r,,s]=lerp3(a,b,u)
      return xyz(p,r,h??low[0]+(low[1]-low[0])*u,s)
    }
    for(let i=0;i<=n;i++)m.beam(at(i/n),at(i/n,roof),.11,.11,white)
    m.beam(at(0),at(1),.09,.5,white)
    for(const h of [bridge+1.1,roof-.05])if(h>Math.max(...low)+.3)m.beam(at(0,h),at(1,h),.08,.09,white)
    glass.quad(at(0),at(1),at(1,roof),at(0,roof),mesh)
  }
  frame([-1.42,0,-118.65],[-1.42,0,-116.5],[half,half])
  frame([-1.42,0,-116.5],[-1.42,0,-111.2],[half,bridge])
  frame([-1.42,0,-111.2],[-1.42,0,-109.02],[bridge,bridge])
  frame([-1.42,0,-118.65],[3.78,0,-118.65],[half,half])
  frame([3.78,0,-118.65],[3.78,0,-116.4],[half,half])
  frame([1.22,0,-116.4],[1.22,0,-111.2],[half,bridge])
  frame([1.22,0,-111.2],[2.3,0,-111.2],[bridge,bridge])
  frame([-1.42,0,-109.02],[2.3,0,-109.02],[bridge,bridge])
  m.axis(p,.45,roof+.09,-113.85,4.1,.18,9.9,0x5b666c)
  m.axis(p,3.1,roof+.09,-117.6,1.4,.18,2.4,0x5b666c)
  for(const s of [-117.5,-112.8])m.axis(p,-.05,roof-.04,s,1.4,.06,.14,glowing)
  platformBoard(root,m,p,2.5,28.1,-107.62,'↑','Hakamäentie','Skogsbackavägen')

  const stones=slabs('#77746c',(i,j)=>150+(i*7+j*3)%5*5,true),setts=platformPaint({map:stones}),ground=group('Ilmala')
  const laid=paving.add(ground,setts,'Laiturikiveys')
  if(laid)layFloor(laid,p.tx,p.tz,3.4)
  root.add(ground)
  const clear=ground.userData.dispose
  ground.userData.dispose=()=>{clear();stones.dispose();setts.dispose()}

  function surface(x:number,z:number,y:number){
    const s=along(x,z)
    if(s<-150||s>190||Math.abs(across(x,z))>40)return null
    const hit=deckAt(stairs,x,z,y)??deckAt(paths,x,z,y)
    if(hit)return hit
    const r=across(x,z),off=Math.abs(r-STAIR),no={x,z,y,blocked:true,kind:'steps',id:'Ilmala'}
    if(s>5.8&&s<FOOT&&off<WALL+.12){
      const under=y<climb(s)-.7
      // The way to the lower stair stays open. Elsewhere there is mesh, and too little room below the steps.
      if(!(under&&s>DOOR[0]&&s<DOOR[1])&&(off>WALL-.14||under&&(s<6||s>DOOR[1])))return no
    }
    if(y<27&&r>1.2&&r<3.8&&s>-116.7&&s<-107.75)return no
    for(const f of floors)if(r>=f.r[0]&&r<=f.r[1]&&s>=f.s[0]&&s<=f.s[1]){
      const h=f.y[0]+(f.y[1]-f.y[0])*(r-f.r[0])/(f.r[1]-f.r[0])
      if(Math.abs(h-y)<.62)return {x,z,y:h,blocked:false,kind:'platform',id:decks[0].ids[0]}
    }
    return null
  }
  return {surface,cuts,lifts}
}
