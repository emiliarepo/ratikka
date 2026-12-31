import {audience,sculptures} from './lux.js'
import {jouluikkuna} from '../../town/landmarks/stocka/index.js'
import {site,Wall} from '../../town/landmarks/stocka/site.js'
import {Batch} from '../../render/mesh.js'
import {lightsUp,worksOfLight,type Day} from '../../core/calendar.js'
import {transform,type Part} from '../people/kit.js'
import type {Ground} from '../../town/ground/spatial.js'
import type {Anchor} from './figures.js'

const {center,normal,width,height}=jouluikkuna
const gold=0xffc45a,snow=0xfff7df,ink=0x102343
// Keep the full relief behind the bronze centre bar and ahead of the stock display.
const pane=transform(null,center[0]-.065*normal[0],center[1],center[2]-.065*normal[2],
  0,Math.atan2(normal[0],normal[2]),0,1,1,.55)
const walls=[0,1,3].map(i=>{
  const w=new Wall(new Batch(),new Batch(),site[i],site[i+1])
  const p=w.point(w.length/2,18,.21)
  return {p,length:w.length-3,base:transform(null,...p,0,Math.atan2(w.pose.tx,w.pose.tz))}
})

// OSM grass island 43365328, beyond Puistola's southern underpass.
const island={x:4946.8,z:-11762.55}

/** Lights without an audience of their own. */
export const displays=[
  {name:'tree',x:island.x,z:island.z,reach:175},
  ...walls.map(({p},i)=>({name:'feathers-'+(i+1),x:p[0],y:p[1],z:p[2],reach:96}))
] as const

function christmasTree(part:Part){
  const trunk=part(1,({loft})=>loft(0x513a2c,[[-.25,.21,.21],[1,.17,.17],[10,.025,.025]]))
  // Each whorl reuses one tapered bough with staggered sprays on either side.
  const bough=part(200,({loft})=>{
    loft(0x224c37,[[-.17,.23,.49],[.05,.26,.54],[.38,.025,.1]],7,0,0,.46,.27)
    for(const side of [-1,1])for(let i=0;i<5;i++){
      const f=i/5,w=.19-.11*f
      loft([0x316449,0x457354,0x295940][i%3],
        [[-.18,w*.4,.04],[0,w,.23],[.25,.015,.025]],6,side*w,-.24*f,.24+.17*i,.35,side*.68)
    }
  })
  const bulb=part(160,({ball})=>ball(0xffe6ad,0,0,0,.116,.124,.116),'lamp')
  const base=transform(null)
  const lights:{x:number;y:number;z:number}[]=[]
  for(let tier=0;tier<9;tier++){
    const r=3.64-tier*.422,n=28-3*tier
    for(let i=0;i<n;i++){
      const angle=i*2*Math.PI/n+tier*.83
      lights.push({x:r*Math.sin(angle),z:r*Math.cos(angle),y:1.24+tier*1.06+.17*Math.cos(angle*5+tier)})
    }
  }
  const tips=part(160,({loft})=>loft(0x986c32,[[-.23,.04,.05],[0,.2,.29],[.14,.015,.04]],5),'lamp')
  return (y:number,hour:number)=>{
    base.makeTranslation(island.x,y,island.z)
    trunk(base)
    for(let row=0;row<20;row++){
      const r=3.43-row*.166,n=13-Math.floor(row*.4)
      for(let j=0;j<n;j++){
        const a=row*2.4+j*2*Math.PI/n
        const reach=r*(1+.07*Math.sin(a*7+row))
        bough(base,0xffffff,0,1.48+row*.444,0,0,a,0,reach,1.4,reach)
      }
    }
    const tint=hour>=8&&hour<16?0x9c967d:0xffffff
    for(const p of lights){
      bulb(base,tint,p.x,p.y,p.z)
      if(tint===0xffffff)tips(base,0xffffff,p.x*.92,p.y-.15,p.z*.92,0,Math.atan2(p.x,p.z))
    }
  }
}

/** Two more groups, at the window and across the street from the ribbons. */
export const watchers=[
  {name:'window',x:center[0],y:center[1]-2.3,z:center[2],yaw:Math.atan2(normal[0],normal[2]),depth:1.55},
  {name:'ribbons',x:-204,y:4.5,z:126,yaw:-3.096,depth:2.4}
] as const

export function winterLights(part:Part){
  let tree:ReturnType<typeof christmasTree>|undefined
  const lux=sculptures(part)
  const town=part(1,({box,ball})=>{
    box(ink,0,0,-.139,width,height,.012)
    for(const s of [-1,1]){
      box(gold,s*2.08,0,-.118,.046,height,.012)
      box(gold,0,s*1.67,-.118,width,.046,.012)
    }
    ball(0xffedb5,1.22,1.03,-.12,.39,.39,.008)
    for(let i=0;i<11;i++){
      const x=(i-5)*.367,y=-.44+.16*Math.cos(i*2.7)
      box([0xb94f41,0xe29d56,0x457786][i%3],x,y-.44,-.108,.35,.88,.012)
      box(snow,x,y,-.101,.36,.065,.01)
      for(const s of [-1,1])for(let j=1;j<=3;j++)
        box((i+j+s)%4?gold:ink,x+s*.079,y-.18*j,-.095,.079,.114,.008)
    }
    // A cut-paper cathedral, with the little corner domes in front.
    for(const i of [-1,0,1]){
      const x=-.64+i*.48,r=i?.16:.34,y=i?.19:.68
      box(snow,x,y-.56,-.082,r*2,1.12,.014)
      ball(0x47ac9c,x,y,-.079,r,r,.016)
      box(gold,x,y+r,-.072,.036,.32,.01)
      box(gold,x,y+r+.077,-.071,.16,.03,.01)
      for(const s of [-1,1])box(0x497e97,x+s*r*.47,y-r-.16,-.069,.055,.22,.006)
    }
    for(let i=0;i<5;i++){
      const x=.46+i*.34,h=.36+.33*Math.sin(i*2)**2
      ball(0x116456,x,h/2-.78,-.079,.176,h/2+.15,.012)
      ball(gold,x,h-.63,-.058,.047,.047,.018)
    }
    box(snow,0,-1.23,-.048,4.11,.79,.016)
    box(0x52859e,0,-1.4,-.031,4.1,.37,.012)
    for(const y of [-1.29,-1.43,-1.56])box(0xbde9eb,-.35,y,-.019,2.4,.032,.006)
  },'lamp')
  const car=part(1,({box,ball})=>{
    box(0x006755,0,0,.014,1.03,.39,.036)
    box(gold,0,.179,.039,1.04,.061,.014)
    for(let i=-3;i<=3;i++)box(snow,i*.139,.044,.04,.108,.14,.012)
    for(const s of [-1,1]){
      ball(ink,s*.31,-.2,.026,.072,.072,.02)
      box(ink,s*.084,.287,.025,.025,.25,.02,0,0,s*.77)
      box(gold,s*.464,-.097,.04,.059,.055,.012)
    }
    box(ink,0,.38,.03,.41,.026,.012)
  },'lamp')
  const flake=part(28,({box})=>{
    for(let i=0;i<3;i++)box(snow,0,0,0,.014,.078,.008,0,0,i*Math.PI/3)
  },'lamp')
  const feather=part(216,({ball})=>ball(0xffffff,0,0,0,.5,.5,.5),'lamp')
  return (eye:Pick<Anchor,'x'|'y'|'z'>,ground:Pick<Ground,'surface'>,hour:number,t:number,watch:(a:Anchor)=>void,day?:Day)=>{
    // The tree and the window of the store go after Epiphany.
    const festive=!day||lightsUp(day)
    const near=(x:number,z:number)=>Math.hypot(eye.x-x,eye.z-z)<96&&Math.abs(eye.y-center[1])<22
    let visible=false
    if(festive&&Math.hypot(eye.x-island.x,eye.z-island.z)<175){
      const hit=ground.surface(island.x,island.z)
      if(!hit.blocked&&Number.isFinite(hit.y)){
        tree??=christmasTree(part)
        tree(hit.y,hour)
        visible=true
      }
    }
    if(festive&&near(center[0],center[2])){
      visible=true
      town(pane)
      car(pane,0xffffff,1.48*Math.sin(t*.62),-.96,0)
      for(let i=0;i<28;i++){
        const f=(t*(.09+.01*(i%4))+i*.618)%1,size=Math.sin(f*Math.PI)
        flake(pane,snow,1.91*Math.sin(i*7)+.09*Math.sin(t+i),1.6-2.37*f,.069,0,0,t+i,size,size,1)
      }
      audience(watchers[0],watchers[0].depth,ground,watch,.15*Math.sin(t*.62))
    }
    if(hour>=8&&hour<16||day&&!worksOfLight(day))return visible
    if(lux(eye,ground,t,watch))visible=true
    if(near(-204,124))audience(watchers[1],watchers[1].depth,ground,watch,.18*Math.sin(t*.53))
    // Three schools of light fold and unfold around a travelling crest.
    for(const [k,{p,length,base}] of walls.entries()){
      if(!near(p[0],p[2]))continue
      visible=true
      for(let j=0;j<24;j++)for(let row=0;row<3;row++){
        const u=(j+.5)/24,a=6.28*u-t*(.44+k*.1)+k
        const y=2.7*Math.sin(a)+(row-1)*(1.75+1.23*Math.cos(2*a))
        const size=.68+.28*Math.sin(a+row)
        feather(base,[0x57f9eb,0xd3c2ff,0xff937d][row],length*(u-.5),y,row*.04,0,0,
          .94*Math.cos(a)+.32*(row-1),length/28,size,.024)
      }
    }
    return visible
  }
}
