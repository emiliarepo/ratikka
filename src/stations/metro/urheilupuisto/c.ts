import {Plane,Vector3} from 'three'
import {cutStreetShell} from '../../parts/access/shell-opening.js'
import {localSurface,type Tile} from '../../../town/ground/spatial.js'
import {occupied} from '../../../town/buildings/walls.js'
import type {concourseSigns} from '../../parts/access/concourse-signs.js'
import {orientedLift} from '../../parts/access/lift-car.js'
import type {Batch,Point} from '../../parts/platforms/frame.js'

const deck=-20,transfer=.64,street=3.64
// OSM 7249487158 is an estimate along the east wall of the garage.
export const garageDoor={x:-9072.585,y:street,z:-535.092,side:1,letter:'C',id:'n7249487158',halfWidth:.825}
const {x:door,z:centreC,halfWidth}=garageDoor
const north=-541.1,south=-535.6,front=-9075.1
export const garageTile='-48_-3'
export function fitGarage(tile:Tile){
  return cutStreetShell(tile,{tile:garageTile,owner:'bw542621510',sourceFaces:46,
    sourceSha256:'45f766af58674ec8babe392e1c8a0e70f59219dabf448c6437b222630f1427f5',
    boxes:[[[door-.2,street-.1,centreC-halfWidth],[door+.2,street+2.27,centreC+halfWidth]]]})
}
export async function garageFits(tile:Tile){
  if(tile.key!==garageTile||!occupied(tile,door,centreC))return false
  // Follow 776937997 to its junction with Jousenpuistonpolku.
  for(let i=2;i<=12;i++)for(const offset of [-.6,0,.6]){
    const x=door+3.022*i/12,z=centreC+1.079*i/12+offset,p=localSurface(tile,x,z)
    if(occupied(tile,x,z)||p.id===255||Math.abs(p.y-street)>.12)return false
  }
  await fitGarage(tile)
  return true
}
const chord=(z:number)=>-9083.17035-(z+538.9518)*.8581/15.2192
const foot=-9079.1,head=-9074,rail=-534.32,outer=-532.51
const stair=(x:number)=>transfer+(street-transfer)*Math.max(0,Math.min(1,(x-foot)/(head-foot)))
const ink=0x262a31,steel=0xa2abae,blue=0x343381,white=0xf5f2ea,tile=0xb7b6b5

export function eastTerrainCut(x:number|undefined,z:number|undefined,size:number){
  if(x!==undefined&&z!==undefined&&(x>door||x+size<foot||z>outer||z+size< -536.2))return ''
  return `if(worldPos.x < ${door} && ((worldPos.x > ${foot} && worldPos.z > ${rail} && worldPos.z < ${outer})
    || (worldPos.x > ${front} && worldPos.z > -536.2 && worldPos.z <= ${rail})))discard;`
}

export function eastHall(art:Batch,glass:Batch,signs:ReturnType<typeof concourseSigns>,open:boolean){
  // The cut removes the mock landing and its signs, leaving the platform floor and bore trim.
  const openings=[[
    new Plane(new Vector3(-1,0,0),-9084),new Plane(new Vector3(1,0,0),9082),
    new Plane(new Vector3(0,-1,0),deck+.001),new Plane(new Vector3(0,1,0),-deck-3.18),
    new Plane(new Vector3(0,0,-1),north),new Plane(new Vector3(0,0,1),-south),
  ]]
  const lifts=([[-9074.26,-539.19],[-9074.29,-537.38],[-9074.35,-535.3]] as const).map(([x,z],i)=>{
    const short=i===2
    return orientedLift({
      cx:0,cz:0,width:.79,depth:x-front,door:.58,levels:short?[street,transfer]:[transfer,deck],
      upperSide:short?1:-1,sameSide:!short,atBottom:true,travel:short?4:15,
      name:'Urheilupuisto · C · '+(i+1),cab:'Hissikori',
      destinations:short?['C · Jousenpuistonpolku','Metro · Hissit']:['C · Vaihto / Byte','Metro'],
    },[x,z],[1,0])
  })
  const apron=(x:number,z:number)=>open&&x>=door-.25&&x<door+1.8&&Math.abs(z-centreC)<=halfWidth-.22
  const contains=([x,y,z]:Point)=>x>chord(z)-.7&&x<door&&z>north-.5&&z<outer||
    Math.abs(y-street)<.15&&apron(x,z)
  function floor(y:number,x:number,z:number){
    if(Math.abs(y-street)<.15&&apron(x,z))return street
    if(Math.abs(y-deck)<.15&&x<=front&&z>north+.26&&z<south-.26)return deck
    if(z>rail+.24&&z<outer-.24&&x>=foot&&x<door-.25&&Math.abs(y-stair(x))<.16)return stair(x)
    if(Math.abs(y-transfer)<.15&&x> -9080.75&&x<=front&&z>north+.26&&
        z<(x<foot?outer-.24:rail-.24))return transfer
    if(Math.abs(y-street)<.15&&x>=-9073.6&&x<door-.25&&z> -535.94&&z<=rail+.24)return street
  }
  const box=art.box.bind(art)
  function panel(x:number,y:number,z:number,end:number,height:number,color:number){
    box((x+end)/2,y,z,end-x,height,.09,color)
  }
  // The ceiling and walls lap the frame of the platform hall, which stands a hair away.
  for(const y of [deck,deck+3.18]){
    const lap=y===deck?0:.04
    art.quad([chord(north)-lap,y,north],[front,y,north],[front,y,south],[chord(south)-lap,y,south],y===deck?tile:white)
  }
  for(const z of [north,south]){
    panel(chord(z)-.04,deck,z,front,3.18,z===north?blue:steel)
    for(let i=0;i<8;i++)box(front-.6-i,deck+.11,z+(z===north?.05:-.05),.032,2.95,.024,ink)
  }
  for(const y of [deck,transfer]){
    const end=y===deck?south:rail
    for(const [a,b] of [[north,-539.98],[-538.4,-538.17],[-536.59,y===deck?south:-536.09]])
      box(front,y,(a+b)/2,.1,2.56,b-a,steel)
    box(front,y+2.56,(north+end)/2,.1,(y===deck?.62:.29),end-north,ink)
    for(let i=0;i<5;i++){
      box(front-.55-i,y+.003,-538.3,.96,.004,.09,0xe9dbab)
      box(front-.55-i,y+(y===deck?3.12:2.79),-538.3,.12,.04,2.24,white)
    }
  }
  signs.hanging([-9082.1,-538.35],[1,0],deck,3.9,['C','Jousenpuistonpolku','Bågparksstigen','↑'],'platform',3.18)
  signs.hanging([-9076.5,-538.3],[1,0],deck,3,'liftPair','platform',3.18)
  // The two deep cars return to the same face. Cross the landing to the through car.
  box(-9078.05,transfer-.09,(north+rail)/2,5.9,.09,rail-north,tile)
  box(-9078.05,transfer+2.85,(north+rail)/2,5.9,.09,rail-north,white)
  box(-9081,transfer,(north+outer)/2,.1,2.85,outer-north,blue)
  panel(-9081,transfer,north,front,2.85,steel)
  signs.hanging([-9076.82,-536.43],[0,1],transfer,2.55,['C','','','↑'],'liftPair',2.85)
  signs.hanging([-9077.9,-538.26],[1,0],transfer,3,'platform','name',2.85)
  box(-9080.05,transfer-.09,(rail+outer)/2,1.9,.09,outer-rail,tile)
  const steps=17,tread=(head-foot)/steps
  for(let i=0;i<steps;i++){
    const a=foot+i*tread,b=a+tread
    box(a+tread/2,stair(a)-.04,(rail+outer)/2,tread,stair(b)-stair(a)+.04,outer-rail,tile)
    box(a+.025,stair(b),-533.415,.05,.006,1.66,ink)
  }
  for(const z of [rail,outer]){
    const p=(x:number,h:number):Point=>[x,stair(x)+h,z]
    art.quad(p(foot,-.15),p(head,-.15),p(head,2.85),p(foot,2.85),blue)
    const inset=z===rail?.07:-.07
    const grip=(x:number,h:number):Point=>[x,stair(x)+h,z+inset]
    art.quad(grip(foot,.88),grip(head,.88),grip(head,.95),grip(foot,.95),steel)
    for(let i=0;i<5;i++){
      const x=foot+.3+i*1.1
      box(x,stair(x)+.87,z+inset/2,.045,.045,.1,steel)
    }
  }
  panel(foot,transfer,rail-.05,front,2.85,blue)
  panel(-9081,transfer,outer,foot,2.85,steel)
  panel(head,street,rail,-9073.6,2.85,steel)
  box(front,transfer,-534.41,.1,2.85,.18,steel)
  box(-9073.6,street,-536.14,.08,2.85,.12,steel)
  panel(head,street,outer,door,2.85,steel)
  art.quad([-9081,transfer+2.85,rail],[foot,transfer+2.85,rail],[foot,transfer+2.85,outer],[-9081,transfer+2.85,outer],white)
  art.quad([foot,transfer+2.85,rail],[head,street+2.85,rail],[head,street+2.85,outer],[foot,transfer+2.85,outer],white)
  for(const y of [street,street+2.85]){
    art.quad([head,y,rail],[door,y,rail],[door,y,outer],[head,y,outer],y===street?tile:white)
    art.quad([-9073.6,y,-536.2],[door,y,-536.2],[door,y,rail],[-9073.6,y,rail],y===street?tile:white)
  }
  panel(-9073.6,street,-536.2,door,2.85,blue)
  const centre=-534.44
  if(open){
    // One opening opposite the short lift. Keep the adjacent service door fixed.
    const left=centreC-halfWidth,right=centreC+halfWidth
    for(const [a,b] of [[centre-1.95,left],[right,centre+1.95]]){
      box(door+.025,street,(a+b)/2,.23,3.2,b-a,white)
      box(door-.03,street,(a+b)/2,.08,2.85,b-a,ink)
    }
    for(const z of [left-.045,right+.045])box(door+.04,street,z,.28,2.27,.09,steel)
    box(door+.025,street+2.27,centreC,.23,.93,2*halfWidth,white)
    box(door+.025,street-.1,centreC,.29,.1,2*halfWidth,steel)
  }else{
    box(door,street,-534.355,.075,2.85,3.69,ink)
    box(door+.065,street,centre,.13,3.2,3.9,white)
  }
  for(const z of open?[-533.34]:[-535.09,-533.34]){
    box(door-.07,street,z,.09,2.27,1.65,steel)
    for(const side of [-1,1]){
      const a=z+side*.045,b=z+side*.763
      glass.quad([door-.13,street+.16,a],[door-.13,street+.16,b],[door-.13,street+2.16,b],[door-.13,street+2.16,a],0x246079)
      box(door-.16,street+.88,z+side*.4,.04,.055,.74,ink)
    }
  }
  // Shallow relief on the packed garage wall, inside its collision margin.
  for(const z of open?[-533.34]:[centre-.8,centre+.8]){
    box(door+.14,street+.06,z,.036,2.24,1.48,ink)
    glass.quad([door+.17,street+.15,z-.71],[door+.17,street+.15,z+.71],
      [door+.17,street+2.25,z+.71],[door+.17,street+2.25,z-.71],0x769db4)
    box(door+.18,street+.92,z,.03,.046,1.48,steel)
    box(door+.18,street+.06,z,.03,.08,1.48,steel)
  }
  box(door+.59,street+3.16,centre,1.31,.1,4.14,steel)
  box(door+.76,street+3.13,centre,.08,.03,3.22,white)
  signs.face([door+.15,centre],[-1,0],street+2.38,3.62,.65,{letter:'C',fascia:true,lift:true})
  const fins=[0x92be40,0xeeeeea,0x24896e,0xb9cc57,0x418592,0xe6ecdf]
  for(let i=0;i<16;i++){
    const z=-532.9-i*.63,h=i<6?3.27:0
    box(door+.11+(i*.01),street+h,z,.055,7.2-h,.62,fins[i%fins.length])
    box(door+.15+(i*.01),street+h,z+.3,.04,7.2-h,.034,steel)
  }
  for(const y of [3.3,5.25,7.2])box(door+.22,street+y,-537.61,.12,.065,10.06,ink)
  signs.face([door-.1,-534.34],[1,0],street+2.32,3.1,.4,['C','Jousenpuistonpolku','Bågparksstigen','↑'])
  signs.face([-9073.44,-535.3],[-1,0],street+2.31,1.54,.34,'platform')
  return {lifts,contains,floor,openings}
}
