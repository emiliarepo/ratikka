import type {Group} from 'three'
import {xyz,type Batch} from '../view/mesh.js'
import {accessDeck} from './access.js'
import {platformBoard} from './platform-boards.js'
import type {StationLift} from './station-lifts.js'

const c=Math.cos(.052),s=Math.sin(.052),floor=.37,top=4.1
const yard={x:-200,y:0,z:-100,tx:-s,tz:-c}
const point=(x:number,z:number,y=floor)=>xyz(yard,x,y,-z)
const islands=[
  {x:-31.1,stair:-31.1,z:-241.1,end:-261.9,tracks:'5–6',id:'w16960360'},
  {x:-47.1,stair:-49.17,z:-237.7,end:-262.1,tracks:'7–8',id:'w16960321'},
  {x:-62.9,stair:-65.18,z:-234.6,end:-253.3,tracks:'9–10',id:'w1176578922'}
]
const exits=[
  {x:-3.4,z:-241.7,to:-11.6,id:'w470004897'},
  {x:-101.8,z:-195.55,to:-90,id:'w1148057158'}
]
const cars=[...islands,{x:-95,z:-185,tracks:'Elielinaukio'}]
const width=2.4,islandWidth=2
export const centralWells=[
  ...islands.map(({stair,z,end})=>({l:stair-islandWidth/2,r:stair+islandWidth/2,n:end,b:z-7.5})),
  ...exits.map(({x,z,to})=>({l:Math.min(x,to),r:Math.max(x,to),n:z-width/2,b:z+width/2})),
  ...cars.map(({x,z})=>({l:x-1,r:x+1,n:z-1.24,b:z+1.24}))
]

export function centralOpening(u:number,v:number){
  return centralWells.some(({l,r,n,b})=>u>=l&&u<=r&&v>=n&&v<=b)
}

export function centralPassage(root:Group,m:Batch){
  const walks:ReturnType<typeof accessDeck>[]=[],lifts:StationLift[]=[]
  const wall=0xc6c0b3,ink=0x284c62,steel=0x43525b
  const box=(x:number,z:number,h:number,w:number,d:number,t:number,colour:number)=>
    m.axis(yard,x,h,-z,w,t,d,colour)
  for(const {x,z,tracks} of cars){
    const [cx,,cz]=point(x,z)
    lifts.push({center:[cx,cz],id:'Helsinki '+tracks,hint:'Helsinki · Helsingfors',
      levels:[top,floor],direction:[s,c],destinations:[tracks,'Laituritunneli']})
  }
  for(const {stair,z,end,id} of islands)
    walks.push(accessDeck({id,points:[point(stair,z-7.5),point(stair,end,top)],width:islandWidth,steps:25,covered:false},m))
  for(const {x,z,to,id} of exits)
    walks.push(accessDeck({id,points:[point(to,z),point(x,z,top)],width,steps:25,covered:false},m))
  for(const {l,r,b,n} of centralWells.slice(0,islands.length+exits.length)){
    const horizontal=r-l>b-n
    const back=horizontal?(l< -50?r:l):b
    box(horizontal?back:(l+r)/2,horizontal?(n+b)/2:back,3.94,horizontal?.11:r-l,horizontal?b-n:.11,2.38,ink)
    for(const side of [-1,1]){
      const x=(l+r)/2+(horizontal?0:side*((r-l)/2+.05)),z=(n+b)/2+(horizontal?side*1.25:0)
      box(x,z,2.1,horizontal?r-l:.1,horizontal?.1:b-n,4,wall)
      box(x,z,4.59,horizontal?r-l:.12,horizontal?.12:b-n,.98,ink)
      box(x,z,5.12,horizontal?r-l:.16,horizontal?.16:b-n,.08,steel)
    }
  }
  // Passenger tunnel below tracks 4–11. The landings step south towards Eliel.
  const rooms=[
    [-23,-11.6,-244.8,-240.5],[-39,-23,-248.6,-242.34],
    [-55,-39,-245.2,-238.94],[-71,-55,-242.1,-235.84],
    [-90,-85,-199,-192],[-97,-90,-194,-186.24]
  ]
  function room(l:number,r:number,n:number,b:number){
    const x=(l+r)/2,z=(n+b)/2
    box(x,z,floor-.13,r-l,b-n,.26,0xa39e96)
    box(x,z,2.86,r-l,b-n,.22,wall)
    for(let i=l+1;i<r;i+=3)box(i,z,2.7,.16,b-n-.45,.08,0xfff0cc)
  }
  for(const [l,r,n,b] of rooms)room(l,r,n,b)
  function panel(l:number,r:number,n:number,b:number){
    box((l+r)/2,(b+n)/2,1.46,r-l,b-n,2.6,wall)
    box((l+r)/2,(b+n)/2,1.57,r-l+.025,b-n+.025,.23,ink)
  }
  for(const [i,{x,stair,z,tracks}] of islands.entries()){
    const [l,r,n,b]=rooms[i+1]
    for(const side of [-1,1]){
      const [a,d]=side<0?[l,stair-islandWidth/2]:[stair+islandWidth/2,r]
      panel(a,d,n-.09,n)
      if(side<0)panel(i===2?-67:l,x-1,b,b+.09)
      else panel(x+1,r,b,b+.09)
    }
    platformBoard(root,m,yard,stair,2.34,-z+7,tracks,'Raiteet','Spår')
    platformBoard(root,m,yard,stair,4.59,-z+7.61,'↓','Laituritunneli','Perrongtunnel')
    platformBoard(root,m,yard,x,2.34,-z+1.6,tracks,'Hissi','Hiss')
  }
  for(let i=1;i<4;i++){
    const [l,r,n,b]=rooms[i],previous=rooms[i-1]
    panel(r,r+.1,n,previous[2])
    panel(r-.1,r,previous[3],b)
    if(i===3)panel(l-.1,l,n,b)
  }
  panel(-11.6,-11.5,-244.8,-242.9)
  panel(-90.1,-90,-199,-196.75)
  panel(-90.1,-90,-194.35,-194)
  panel(-85,-84.9,-199,-192)
  panel(-90,-85,-192,-191.9)
  panel(-97,-90,-194.1,-194)
  panel(-93.94,-90,-186.24,-186.14)
  panel(-97,-96.06,-186.24,-186.14)
  panel(-90,-89.5,-199.1,-199)
  panel(-85.5,-85,-199.1,-199)
  const north=-235.84,south=-199
  const axis=(v:number)=>-69-18.5*(v-north)/(south-north)
  for(const [h,colour] of [[floor,0xa39e96],[2.75,wall]]){
    m.quad(point(-71,north,h),point(-67,north,h),point(-85.5,south,h),point(-89.5,south,h),colour)
  }
  for(const side of [-1,1]){
    const a=point(-69+side*2,north,1.46),b=point(-87.5+side*2,south,1.46)
    m.beam(a,b,.14,2.62,wall)
    m.beam([a[0],1.6,a[2]],[b[0],1.6,b[2]],.18,.23,ink)
    m.beam(point(-69+side*.96,north,2.7),point(-87.5+side*.96,south,2.7),.12,.06,0xfff0cc)
  }
  panel(-97.1,-97,-194,-186.24)
  panel(-90,-89.9,-192,-186.24)
  panel(-23,-11.6,-240.5,-240.4)
  panel(-23,-11.6,-244.9,-244.8)
  const east={...yard,tx:c,tz:-s}
  for(const {to,z,x} of exits){
    const [u,,v]=point(to+Math.sign(x-to)*.11,z)
    platformBoard(root,m,{...east,x:u,z:v},0,4.59,0,'↓','Laituritunneli','Perrongtunnel')
  }
  for(const [x,z,title,sv] of [[-16,-242.6,'Kaisaniemi','Kajsaniemi'],[-88,-195.55,'Elielinaukio','Elielplatsen']] as const){
    const [u,,v]=point(x,z)
    platformBoard(root,m,{...east,x:u,z:v},0,2.34,0,'↑',title,sv)
  }
  function surface(x:number,z:number,y:number){
    if(x< -325||x> -200||z< -370||z> -270||!Number.isFinite(y))return null
    for(const walk of walks){
      const hit=walk(x,z,y)
      if(hit)return hit
    }
    if(Math.abs(y-floor)>.52)return null
    const u=(x+200)*c-(z+100)*s,v=(x+200)*s+(z+100)*c
    if(v>=north&&v<=south&&Math.abs(u-axis(v))<1.88||rooms.some(([l,r,n,b])=>u>=l&&u<=r&&v>=n&&v<=b))
      return {x,z,y:floor,kind:'passage',id:'w16759161',blocked:false,object:yard}
    return null
  }
  function cut(x?:number,z?:number,size=0){
    if(x!==undefined&&z!==undefined&&(x> -200||x+size< -325||z> -270||z+size< -370))return ''
    return `{vec2 d=worldPos.xz+vec2(200.,100.);
      float u=dot(d,vec2(${c},-${s})),v=dot(d,vec2(${s},${c}));
      if(${centralWells.map(({l,r,n,b})=>`(u>${l.toFixed(3)}&&u<${r.toFixed(3)}&&v>${n.toFixed(3)}&&v<${b.toFixed(3)})`).join('||')})discard;}`
  }
  return {surface,cut,lifts}
}
