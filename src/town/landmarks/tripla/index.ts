import {complete} from '../../../core/works.js'
import {nodeId,construction,forecourtDetails,plazaBlocks} from '../pasila-tower/index.js'
import * as T from 'three'
import {atelier,noise,PI} from '../asema/atelier.js'
import {PASILA_DOORS,PASILA_SOUTH,pasilaSouth} from './stairs.js'
import {sign} from './sign.js'
import {west,cut,underpass,lowerBlocks} from './west.js'
import {light} from './glass.js'
import {eastWallBlocks,officeBay,officeShell,ratapihantie} from './ratapihantie.js'

export const replacedIds=[nodeId,'b873086','b873087','b873089','b873090','b873091',
  'b794482','b872768','b794760','b794761','b874932']

const angle=.233,cos=Math.cos(angle),sin=Math.sin(angle)
const chalk=0xdedbd2,metal=0xa9bbc0,ink=0x20303b,gold=0xc99c62
const parasols=[[-21,-35],[-11,-31],[1,-37],[1,-47],[7,-51],[1.5,-57]]
// [west,east,north,south,base,roof,storeys,front bays,side bays]
type Tower = [west: number,east: number,north: number,south: number,base: number,roof: number,storeys: number,frontBays: number,sideBays: number]
type Atelier = ReturnType<typeof atelier>
type ForecourtRows = Parameters<typeof forecourtDetails>[1]
const towers: Tower[]=[
  [-29.1,-11.5,-141,-41,37,78,11,5,26],[59.9,77.3,-141,-41,37,78,11,5,26],
  ...[-143.6,-90].flatMap<Tower>(x=>[[x,x+47,-56.6,-41,43.4,93,14,12,4],
    [x,x+47,-141,-121,43.4,93.15,14,12,5]]),
  [-260.6,-246,-141.6,-41.3,42.6,72.6,9,4,27],[-175,-160.4,-141.3,-41,42.6,72.4,9,4,27]
]

function tower(g: Atelier,[l,r,n,s,y,h,rows,nx,nz]: Tower,id: number){
  const {wall,block,panel}=g,w=r-l,d=s-n,c=(l+r)/2
  if(id===1)officeShell(g)
  wall(c,s)
  if(id!==1)block(0,w,y,h,0,-d,id<2?chalk:0xd3cfc6,true)
  block(0,w+.26,h-.31,h+.12,.13,-d-.13,metal,true)
  block(0,w*.67,h+.12,h+1.68,-d*.22,-d*.79,0x84949c,true)
  for(const [x,z,a,width,count] of [[c,s,0,w,nx],[c,n,PI,w,nx],[l,(s+n)/2,PI/2,d,nz],[r,(s+n)/2,-PI/2,d,nz]]){
    if(id===1&&a===-PI/2)continue
    wall(x,z,a)
    const pitch=width/count,step=(h-y-.32)/rows
    for(let i=0;i<count;i++)for(let j=0;j<rows;j++){
      const u=(i+.5)*pitch-width/2,b=y+j*step+.36,t=b+step-.68
      if(id===1&&a===PI){
        officeBay(g,u,pitch,j,i+37*j)
        continue
      }
      const v=noise(id*123+i*35+j+17*a)
      const tint=v>.87?0x96a6a8:v>.52?0x50758a:v>.19?0x345975:0x213f56
      panel(u,pitch-.48,b-.1,t+.08,.047,ink)
      panel(u,pitch-.62,b+.055,t,.092,tint,'window',.55,1.27)
      if(a===0||id<2)panel(u+.08,.057,b+.05,t,.118,metal)
      if(id>=6&&i%4===2)panel(u,pitch-.5,b,b+1.18,.165,0x819cae,'window',.6,1)
    }
  }
}

const fasciaDepth=.4

function shops(g: Atelier,w: number,y: number,h: number,count: number,doors:number[]=[]){
  const {block,panel,bar,ring}=g,step=w/count
  for(let i=0;i<count;i++){
    const u=(i+.5)*step-w/2
    if(doors.some(x=>Math.abs(u-x)<3.2))continue
    panel(u,step-.07,y,h,.075,i%5===0?0x839692:0x446776,'window',.4,1.18)
    panel(u,step-.1,y+2.84,y+3.01,.12,ink)
    if(h-y>7)panel(u,step-.07,y+5.23,y+5.4,.11,ink)
    if(i%3!==0)panel(u,step*.82,y+2.62,y+2.69,.13,0xffddb4,'lamp')
  }
  // Silhouettes, counters and reflected ceiling strips sit just inside
  // the public shop windows. No characters or decals in the walking area.
  for(let i=1;i<count-1;i+=3){
    const u=(i+.5)*step-w/2
    if(doors.some(x=>Math.abs(u-x)<3.2))continue
    panel(u,step*.94,y+.12,y+2.42,.09,i%2?0xa78f72:0x85999b,'window',.32,1.08)
    panel(u,step*.91,y+2.32,y+2.37,.11,0xf6ce94,'lamp')
    panel(u,step*.88,y+.2,y+.65,.119,ink)
    for(let j=0;j<1+Math.round(noise(i));j++){
      const x=u+(j-.5)*.8+.29*noise(i*7),b=y+.79+noise(i+j)*.26
      bar(x-.04,b-.36,x,b+.48,.35,.135,ink)
      bar(x-.28,b+.06,x-.11,b+.4,.12,.138,ink)
      bar(x+.12,b+.42,x+.29,b-.05,.12,.138,ink)
      ring(x,b+.69,0,.147,.14,.14,ink,8)
    }
  }
  block(0,w,h-.3,h,fasciaDepth,-.01,ink)
}

function entrance(g: Atelier,x: number,y: number,w: number,label: string,open=false){
  const {panel,block,bar}=g
  block(x,w+.9,open?y+3.26:y-.12,y+4.57,.51,.1,ink)
  for(let i=0;i<8;i++){
    if(open&&i>=3&&i<=4)continue
    const u=x+w*((i+.5)/8-.5)
    panel(u,w/8-.075,y,y+3.29,.57,i%3?0x557683:0xbda577,'window',.4,1.1)
    panel(u,w/8-.12,y+1.31,y+1.38,.6,chalk)
    panel(u,.055,y,y+3.26,.595,metal)
    panel(u,w/8-.2,y+2.62,y+2.68,.61,0xffddb4,'lamp')
    panel(u,.054,y+.78,y+1.12,.62,metal)
  }
  block(x,w+1.25,y+3.31,y+3.51,2.38,.4,ink)
  panel(x,w,y+3.36,y+3.43,2.41,0xffe6c6,'lamp')
  if(label)sign(g,label,x,y+3.77,.6,.54,label==='TRIPLA')
  // An inner segmental arch is visible behind the straight outer transom.
  for(let i=0;i<24;i++){
    const p=(j: number): [number,number]=>[x+w*.48*Math.cos(j*PI/24),y+4.54+1.38*Math.sin(j*PI/24)]
    const [a,b]=p(i),[c,d]=p(i+1)
    g.face(0x42647a,[a,y+4.53,.19],[c,y+4.53,.19],[c,d,.19],[a,b,.19],'window')
    if(i%2===1)bar(a,y+4.54,a,b,.065,.22,metal)
    bar(...p(i),...p(i+1),.19,.25,metal)
    bar(...p(i),...p(i+1),.065,.28,0xffdb9e,'lamp')
  }
}

function hall(g: Atelier,open:boolean){
  const {wall,block,panel,face,bar}=g,[west,east]=PASILA_DOORS.map(u=>u-24.2)
  wall(24.2,-62)
  block(0,71.4,open?48.2:30.05,54.8,0,-55,ink,true)
  for(const [z,a] of [[-62,0],[-117,PI]]){
    wall(24.2,z,a)
    if(!open||!a)shops(g,71.4,31.85,38,34,open?[west,east]:[])
    for(let i=0;i<34;i++){
      const x=(i-17)*2.1
      for(const side of [-1,1]){
        const u=x+1.05,v=u+side*1.05
        face(side===1?0xadc2cc:0x7897ad,[u,38,1.38,.54],[v,38,.16,.66],
          [v,55.55,.16,1.22],[u,55.55,1.38,1.03],'fold')
        face(metal,[u,55.55,1.38],[v,55.55,.16],[u,54.8,0])
      }
      for(let j=1;j<=3;j++){
        const y=38+4.38*j
        bar(x,y,x+1.05,y,.042,1.42,metal)
        bar(x+1.05,y,x+2.1,y,.042,1.42,metal)
      }
      panel(x+1.05,.076,37.92,55.58,1.41,chalk)
      block(x+1.05,.105,37.69,37.86,1.45,.08,ink)
    }
    block(0,71.4,54.7,55.54,.16,-.32,metal,true)
    if(a===PI){
      if(open)continue
      // A gallery over the railway, with no invented street doors at the north end.
      block(0,71.4,31.21,32.78,.41,0,metal)
      for(let i=-8;i<=8;i++){
        const x=i*4.2
        bar(x-2.05,32.81,x+2.05,37.68,.21,.53,chalk)
        bar(x+2.05,32.81,x-2.05,37.68,.21,.53,chalk)
      }
      continue
    }
    for(const x of [-23,21]){
      for(let j=-1;j<=1;j++)panel(x+j*4,.08,55.51,56.31,.31,ink)
    }
    sign(g,'PASILA  BÖLE',-23,56,.39,1.48)
    sign(g,'TRIPLA',21,56,.39,1.73,true)
    entrance(g,west,31.94,11.6,'TRIPLA',open)
    entrance(g,east,31.94,11.6,'RAUTATIEASEMA',open)
    // Colour-block lightboxes in place of retail advertising.
    for(let i=0;i<6;i++)for(let j=0;j<2;j++){
      const x=(i-2.5)*2.1,y=32.15+j*2.6
      panel(x,2.02,y,y+2.51,.21,[0xc5684d,0xe2a447,0x356764,0xe7d5b9][(i+j*3)%4])
      if((i+j)%2)g.ring(x,y+1.23,.38,.76,.25,.25,0xf5dbc0,20)
      else bar(x-.93,y+.14,x+.93,y+2.37,.35,.245,0xf5dbc0)
    }
  }
  wall(24.2,-62)
  for(let i=-3;i<=3;i++){
    const x=i*8.7
    block(x,6.65,54.8,55.1,-5,-49,metal,true)
    for(const side of [-1,1])face(0x6a8a99,[x,56.39,-5],[x,56.39,-49],
      [x+side*3.32,55.1,-49],[x+side*3.32,55.1,-5],'window')
  }
}

function podium(g: Atelier,l: number,r: number,n: number,s: number,b: number,h: number,level: number,reveal=0,niche?: readonly [number,number,number]){
  const {wall,block}=g,c=(l+r)/2,w=r-l
  wall(c,s)
  if(niche){
    // The stairs of the station take a corner of the building, out of sight behind the walls of its hall.
    const [a,z,v]=niche
    block(-reveal/2,w-reveal,b,h,0,v-s,ink,true)
    for(const [from,to] of [[l,a],[z,r-reveal]])if(to-from>.5)block((from+to)/2-c,to-from,b,h,v-s,n-s,ink,true)
  }else block(-reveal/2,w-reveal,b,h,0,n-s,ink,true)
  if(reveal)block(w/2-reveal/2,reveal,b,h,-29.6,-48.4,ink,true)
  for(const [x,z,a,d] of [[c,s,0,w],[c,n,PI,w],[l,(s+n)/2,PI/2,s-n],[r,(s+n)/2,-PI/2,s-n]]){
    if(reveal&&(a===-PI/2||a===PI)||niche&&a===PI)continue
    wall(x,z,a)
    shops(g,d,level,h,Math.round(d/2.5))
    const count=Math.ceil(d/8)
    for(let i=0;i<=count;i++){
      const x=(i/count-.5)*(d-.55),l=x-.23,r=x+.23,y=level-.32,z=.45
      g.panel(x,.46,y,h,z,chalk)
      g.face(chalk,[l,y,0,.56],[l,y,z],[l,h,z],[l,h,0,.56])
      g.face(chalk,[r,y,z],[r,y,0,.56],[r,h,0,.56],[r,h,z])
      // The continuous fascia owns the cap behind the projecting chalk lip.
      g.face(chalk,[l,h,z],[r,h,z],[r,h,fasciaDepth],[l,h,fasciaDepth])
      g.face(chalk,[l,y,0,.58],[r,y,0,.58],[r,y,z,.82],[l,y,z,.82])
    }
  }
}

function mall(g: Atelier){
  const {wall,block,panel,bar}=g
  podium(g,-143.6,-43,-136.3,-45.6,29.3,43.4,32.24)
  wall(-93.3,-45.6)
  block(-32,36.6,26.8,29.3,0,-90.7,ink,true)
  for(let i=-6;i<=6;i++){
    if(i===3)continue
    block(i*7.7,.64,31.93,43.31,4.14,3.33,0xb7aa93,true)
    panel(i*7.7,.11,32.6,42.8,4.18,gold,'lamp')
  }
  block(0,6.7,43.4,92.9,-.15,-11.04,gold,true)
  block(0,6.7,43.4,92.9,-75.4,-90.62,gold,true)
  entrance(g,23.1,32.3,13,'')
  block(23.1,14.4,36.98,38.94,4.1,.55,ink,true)
  sign(g,'TRIPLA',23.1,37.46,4.19,.99,true)
  for(let i=-5;i<=5;i++)panel(i*.55,.14,43.45,92.9,-.08,0x876037)
  for(let j=0;j<14;j++)panel(0,6.6,43.49+j*3.51,43.62+j*3.51,-.04,ink)
  wall(-36.05,-72)
  block(0,13.9,30,44,0,-26,ink,true)
  shops(g,13.9,32,44,6)
  // Lower western court and the two apartment bars.
  podium(g,-260.6,-246,-141.3,-41.3,27.1,42.6,27.23)
  podium(g,-175,-160.4,-141.3,-41.3,24.7,42.6,27.23)
  west(g)
  cut(g)
  underpass(g)
  podium(g,-246,-175,-141.3,-71,24.7,42.6,27.23)
  podium(g,-208,-188.8,-70,-47,24.7,37.9,27.23)
  wall(-198.4,-47)
  for(let i=-9;i<=9;i++)block(i,.21,30.74,38,.51,.12,0x97887b)
  wall(-210.5,-71)
  entrance(g,-9.6,27.3,15,'TRIPLA')
  for(const k of [-1,1]){
    for(let j=0;j<2;j++){
      const y=27.4+j*5.25
      bar(k*27,y,k*11,y+5.25,1.36,1.45,metal)
      bar(k*27,y+.48,k*11,y+5.73,.093,1.48,0xffd69a,'lamp')
    }
  }
}

export function createTripla(rows?: ForecourtRows,mode:'render'|'solids'='render',open=false){return complete(triplaSteps(rows,mode,open))}
export function* triplaSteps(rows?: ForecourtRows,mode:'render'|'solids'='render',open=false){
  const group=new T.Group()
  group.name='Pasila · Böle'
  group.position.set(-700,0,-3133)
  group.rotation.y=angle
  const g=atelier(group)
  construction(g)
  yield
  if(rows)forecourtDetails(g,rows)
  yield
  hall(g,open)
  for(const [id,[l,r,n,s]] of towers.slice(0,2).entries()){
    podium(g,l,r,open?-104:n,s,30,37,31.85,id===1 ? .32 : 0,open?[pasilaSouth[id*4].u-1.4,pasilaSouth[id*4].u+1.4,-96.2]:undefined)
  }
  mall(g)
  for(const [i,t] of towers.entries()){yield;tower(g,t,i)}
  g.wall(0,0)
  for(const [x,z] of parasols){
    const rows=[[30.9,.34],[35.8,.29],[36.64,.52],[37.22,1.14],[37.61,2.22],[37.91,4.1],[38,4.88],[38.16,4.88],[38.28,0]]
    g.loft(rows.map(([h,r])=>[x,h,z,r]),0xf3f0e5,24)
    g.loft([[x,37.52,z,2.1],[x,37.81,z,3.97]],0xffe7c2,24,'lamp')
    g.loft([[x,36.16,z,.42],[x,36.38,z,.48]],0xffdb9d,20,'lamp')
  }
  ratapihantie(g,open)
  yield
  const update=light(yield* g.finishing(mode))
  for(const mesh of group.children)mesh.name=mesh.name.replace('Asema','Tripla')
  update()
  function dispose(){
    for(const mesh of group.children){
      if(!(mesh instanceof T.Mesh))continue
      const geometry:unknown=mesh.geometry,material:unknown=mesh.material
      if(geometry instanceof T.BufferGeometry)geometry.dispose()
      if(material instanceof T.Material)material.dispose()
    }
  }
  return {group,update,dispose,blocks:(x: number,z: number,y=32)=>triplaBlocks(x,z,y,rows,open)}
}

export function triplaBlocks(x: number,z: number,y: number,rows?: ForecourtRows,open=false){
  const u=(x+700)*cos-(z+3133)*sin,v=(x+700)*sin+(z+3133)*cos
  if(eastWallBlocks(u,v,y))return true
  if(rows&&plazaBlocks(u,v,y))return true
  if(lowerBlocks(u,v,y))return true
  if(v> -14||v< -142||u< -261||u>78)return false
  if(open&&y<37&&v>=PASILA_SOUTH.head-.7&&v<=PASILA_SOUTH.foot&&pasilaSouth.some(q=>Math.abs(u-q.u)<1.3))return false
  if(open&&y>=31.5&&y<37&&v< -104.6&&v>=-141&&u>=-29.1&&u<=77.3&&(v< -117||u<-11.5||u>59.9))return false
  if(open&&y>=31.5&&y<45.6&&u>=-11.5&&u<=59.9&&v>=-117&&v<=-62)return false
  if(y>=29.9&&y<55.55&&u>=-11.5&&u<=59.9&&v>=-117&&v<=-62)return true
  if(y>=(u<=-107?26.8:29.3)&&y<43.4&&u>=-143.6&&u<=-43&&v>=-136.3&&v<=-45.6)return true
  if(y>=30&&y<44&&u>=-43&&u<=-29.1&&v>=-98&&v<=-72)return true
  if(y>=24.7&&y<42.6&&u>=-246&&u<=-175&&v>=-141.3&&v<=-71)return true
  if(y>=24.7&&y<37.9&&u>=-208&&u<=-188.8&&v>=-70&&v<=-47)return true
  if(y>=31.93&&y<43.31&&v>=-42.27&&v<=-41.46){
    const i=Math.round((u+93.3)/7.7)
    if(Math.abs(i)<=6&&i!==3&&Math.abs(u+93.3-i*7.7)<.32)return true
  }
  for(const [l,r,n,s,b,h] of towers){
    const base=l===-260.6?27.1:b===37?30:b===42.6?24.7:b
    if(y>=base&&y<h&&u>=l&&u<=r&&v>=n&&v<=s)return true
  }
  if(y>=30.9&&y<38)for(const [a,b] of parasols)if((u-a)**2+(v-b)**2<.34**2)return true
  return false
}
