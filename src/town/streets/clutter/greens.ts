import {Color} from 'three'
import type {Batch,Ink,Point} from '../../../render/mesh.js'
import {dice,type Draw} from './draw.js'
import {lengthOf,write} from './letters.js'

/** What stands in a pot: a clipped ball of box, a tuft of thin leaves, pansies, or the spruce and twigs of the winter. */
export type Plant='ball'|'leaves'|'bloom'|'twigs'
const kinds:readonly Plant[]=['ball','leaves','bloom']
/** The plant of a pot at this time of the year. In the winter a third of the shops take theirs in. With `few`, all look alike and share one draw. */
export function plantOf(seed:number,season:string,few=false):Plant|undefined{
  if(season==='winter')return seed%3?'twigs':undefined
  return few?'leaves':kinds[seed%(season==='autumn'?2:3)]
}

const shade=new Color(),light=new Color()
const mixed=(a:number,b:number,t:number):Ink=>{
  const {r,g,b:blue}=shade.set(a).lerp(light.set(b),t)
  return {r,g,b:blue}
}
type Ring=readonly [r:number,y:number,ink:(i:number)=>Ink]
/** A round body. Its corners are shared, so that the light runs round it. */
function turned(m:Batch,rows:readonly Ring[],sides:number,wobble=0){
  const first=m.p.length/3
  rows.forEach(([r,y,ink],j)=>{
    for(let i=0;i<sides;i++){
      const a=(i+j%2*.5*Number(wobble>0))*2*Math.PI/sides,out=r*(1+wobble*(dice(i+j*sides)-.5))
      m.vertex([out*Math.cos(a),y+wobble*.12*(dice(i*3+j)-.5),out*Math.sin(a)],ink(i))
    }
  })
  for(let j=1;j<rows.length;j++)for(let i=0;i<sides;i++){
    const a=first+(j-1)*sides+i,b=first+(j-1)*sides+(i+1)%sides,c=b+sides,d=a+sides
    m.i.push(a,d,c,a,c,b)
  }
}
function triangle(m:Batch,a:Point,b:Point,c:Point,ink:Ink,tip=ink){
  const j=m.p.length/3
  m.vertex(a,ink);m.vertex(b,ink);m.vertex(c,tip)
  m.i.push(j,j+1,j+2)
}

/** A pot with a rolled rim, full of soil to a hand below it. */
function pot(m:Batch,sides:number,body:number,rim:number,foot=.175,wide=.235,high=.37){
  const plain=(c:number)=>()=>c as Ink
  turned(m,[[foot,0,plain(mixedDown(body))],[wide,high,plain(body)]],sides)
  turned(m,[[wide+.004,high-.008,plain(mixedDown(rim))],[wide+.042,high+.002,plain(rim)],[wide+.046,high+.062,plain(rim)],[wide+.018,high+.074,plain(rim)],[wide,high+.03,plain(mixedDown(rim))]],sides)
  turned(m,[[wide+.002,high+.036,plain(0x33291f)],[.001,high+.05,plain(0x4a3b2b)]],sides)
  return high+.04
}
/** The colour of something in its own shadow, as a plain number. */
const mixedDown=(c:number)=>shade.set(c).multiplyScalar(.62).getHex()

/** Leaves that rise from the middle and bend over, thinner than a finger. */
function blades(m:Batch,y:number,count:number,tall:number,reach:number,wide:number,low:number,high:number,hang=.2){
  for(let i=0;i<count;i++){
    const a=i*2.4+dice(i)*.6,far=dice(i+31),out=reach*(.25+.75*far),up=tall*(1-.3*far)*(.82+.3*dice(i+7)),w=wide*(.75+.5*dice(i+3))
    const c=Math.cos(a),s=Math.sin(a),root=.03+.1*dice(i+17)
    const at=(r:number,h:number,side:number):Point=>[c*r-s*side,y+h,s*r+c*side]
    const j=m.p.length/3,dark=mixed(low,high,.05+.2*dice(i+5)),mid=mixed(low,high,.45+.3*dice(i+9)),bend=root+Math.max(0,out-root)*.5
    m.vertex(at(root,-.02,-w*.7),dark);m.vertex(at(root,-.02,w*.7),dark)
    m.vertex(at(bend,up*.74,w),mid);m.vertex(at(bend,up*.74,-w),mid)
    // The longer ones hang over.
    m.vertex(at(out,up*(1-hang*far*(.6+.4*dice(i+23))),0),mixed(low,high,.75+.25*dice(i+2)))
    m.i.push(j,j+1,j+2,j,j+2,j+3,j+3,j+2,j+4)
  }
}
/** Single leaves that break the outline of a clipped shape. */
function sprouts(m:Batch,x:number,y:number,r:number,squash:number,count:number,size:number,low:number,high:number){
  for(let i=0;i<count;i++){
    const a=i*2.4,v=1-(i+.5)/count*1.5,h=Math.sqrt(Math.max(0,1-v*v)),c=Math.cos(a)*h,s=Math.sin(a)*h,t=size*(.7+.7*dice(i+60)),lie=dice(i+12)*6.28
    // They lie almost flat, each its own way, and lift only their tips.
    const u=Math.cos(lie)*t,w=Math.sin(lie)*t
    const at=(out:number,side:number,up:number):Point=>[x+c*(r+out)-Math.sin(a)*side-Math.cos(a)*v*up,y+(v*(r+out)+h*up)*squash,s*(r+out)+Math.cos(a)*side-Math.sin(a)*v*up]
    triangle(m,at(.004,-w*.4,u*.4),at(.004,w*.4,-u*.4),at(.012+t*.38,u,w),mixed(low,high,.25+.5*dice(i+80)),mixed(low,high,.6+.4*dice(i+33)))
  }
}

/** `few` is for the small picture of a phone: fewer and broader leaves, which still read across the street. */
export const plants=(few:boolean):Record<Plant,Draw>=>({
  ball(m){
    const soil=pot(m,12,0x93503c,0xb06a4b),r=.245,y=soil+.205
    const leaf=(v:number)=>(i:number)=>mixed(0x14260f,0x4d6f2c,Math.max(0,.1+.62*v+.34*(dice(i+v*97)-.5)))
    turned(m,[[.12,soil-.01,leaf(0)],...[-.62,-.15,.35,.74].map((v):Ring=>[r*Math.sqrt(1-v*v),y+v*r,leaf(.5+v*.5)]),[.012,y+r,leaf(1)]],8,.12)
    sprouts(m,0,y,r,1,96,.05,0x1f3a14,0x6d8f3c)
  },
  leaves(m){
    blades(m,pot(m,few?10:12,0x4b575c,0x5c696d,.17,.225,.4),few?34:44,few?.7:.6,few?.37:.36,few?.021:.0105,0x23401f,0x86a550,.55)
  },
  bloom(m){
    const soil=pot(m,12,0x7c827f,0x8e9592,.215,.25,.27),leaf=(v:number)=>(i:number)=>mixed(0x1c3416,0x55802f,v+.3*(dice(i+v*50)-.5))
    turned(m,[[.262,soil+.005,leaf(.1)],[.255,soil+.075,leaf(.45)],[.15,soil+.15,leaf(.7)],[.01,soil+.17,leaf(.8)]],8,.16)
    sprouts(m,0,soil+.012,.215,.78,30,.05,0x2c4a1b,0x6d9440)
    for(let i=0;i<19;i++){
      // The dark eye makes it a pansy.
      const a=i*2.4,d=.235*Math.sqrt((i+.5)/19),x=d*Math.cos(a),z=d*Math.sin(a),y=soil+.185-1.5*d*d+.02*dice(i),r=.03+.009*dice(i+4),turn=dice(i+8)*3
      const ink=[0x5b3a8c,0xe8b93a,0x5b3a8c,0xe9e3ee,0x7d2f5c][i%5],tilt=d*2.2
      const at=(k:number,s:number,lift=0):Point=>{const b=turn+k*Math.PI/3,u=s*Math.cos(b),v=s*Math.sin(b);return [x+u,y+lift-(u*Math.cos(a)+v*Math.sin(a))*tilt,z+v]}
      m.quad(at(3,r),at(2,r*.88),at(1,r),at(0,r*.88),ink)
      m.quad(at(0,r*.88),at(5,r),at(4,r*.88),at(3,r),ink)
      triangle(m,at(4,r*.4,.004),at(2,r*.4,.004),at(0,r*.4,.004),i%5===1?0x4a2c14:0x2a1a34)
    }
  },
  twigs(m){
    const soil=pot(m,few?10:12,0x93503c,0xb06a4b)
    turned(m,[[.232,soil+.004,()=>0xdfe5ea],[.17,soil+.035,()=>0xeef2f5],[.01,soil+.05,()=>0xf2f5f7]],9,.1)
    blades(m,soil,16,.2,.3,.024,0x16261a,0x3c5a3c)
    blades(m,soil,few?8:11,.62,.17,.0045,0x3d2a20,0x7a5844)
  }
})

/** A board that opens like an A. One reads both sides walking along the wall. `few` writes less on it, in larger letters. */
export const leaning=(s:number,y:number,z:number,lift=0):Point=>[s*(.262-y*.225+lift),y,z]
function stand(m:Batch,ink:number,low:number,thick:number,few=false){
  const d=thick/2
  for(const s of [-1,1]){
    if(few){
      // Only the faces that show.
      const slat=(z:number,y:number,Z:number,Y:number)=>m.quad(leaning(s,y,z,d),leaning(s,y,Z,d),leaning(s,Y,Z,d),leaning(s,Y,z,d),ink)
      const edge=(z:number)=>m.quad(leaning(s,-.11,z,-d),leaning(s,-.11,z,d),leaning(s,1.03,z,d),leaning(s,1.03,z,-d),ink)
      for(const t of [-.275,.275]){slat(t-d,-.11,t+d,1.03);edge(t-d);edge(t+d)}
      slat(-.275+d,1.03-thick,.275-d,1.03)
      continue
    }
    for(const t of [-1,1])m.beam(leaning(s,-.11,t*.275),leaning(s,1.03,t*.275),thick,thick,ink)
    for(const y of [low,1])m.beam(leaning(s,y,-.275),leaning(s,y,.275),thick,thick,ink)
  }
  if(few)return
  // The strap that keeps the sides from sliding apart.
  m.beam(leaning(-1,.24,.24),leaning(1,.24,.24),.012,.012,0x2a2d2c)
}
function stroke(m:Batch,s:number,a:readonly [number,number],b:readonly [number,number],w:number,ink:number){
  const n=Math.hypot(b[0]-a[0],b[1]-a[1])||1,u=(b[1]-a[1])/n*w,v=(b[0]-a[0])/n*w,at=(z:number,y:number)=>leaning(s,y,-s*z,.012)
  m.quad(at(a[0]-u,a[1]+v),at(a[0]+u,a[1]-v),at(b[0]+u,b[1]-v),at(b[0]-u,b[1]+v),ink)
}
/** A line of writing that begins at `from` and is no longer than `room`. */
function line(m:Batch,s:number,text:string,from:number,room:number,y:number,high:number,ink:number,w:number,seed:number){
  const size=Math.min(high,room/lengthOf(text))
  write(text,from,y,size,seed+s,(a,b)=>stroke(m,s,a,b,w*(.55+.45*size/high),ink))
}
/** `lunch` and `coffee` stand before those who serve it, `open` before all other shops. */
export type Board='lunch'|'coffee'|'open'|'poster'
const serves=new Set(['cafe','restaurant','pub','bakery','bar','fast_food','kitchen'])
export type Menu=readonly [head:string,...lines:(readonly [string,string?])[]]
/** What is written on the boards: a heading, and lines with a price or without one. */
export const menus:Readonly<Record<Exclude<Board,'poster'>,Menu>>={
  lunch:['LOUNAS',['KEITTO','9,80 €'],['SALAATTI','11,50 €'],['PÄIVÄN KALA','13,90 €']],
  coffee:['KAHVI & PULLA',['YHDESSÄ','5,90 €'],['TEE','3,20 €'],['MUSTIKKAPIIRAS','4,80 €']],
  open:['AVOINNA',['TERVETULOA'],['SISÄÄN!']],
}
/** Nobody advertises ice cream in the snow. With `few`, two of them are enough. */
export const boardOf=(seed:number,season:string,few=false,shop=''):Board=>
  !serves.has(shop)?'open':few?'lunch':season==='winter'||seed%5<3?seed%2?'coffee':'lunch':'poster'
const chalk=0xe8e6dc,warm=0xe9b95e
type At=readonly [number,number]
/** What is written on a slate with chalk, in metres from the middle of the board and from the ground. `pen` gets half the width of each stroke. */
export function written([head,...lines]:Menu,few:boolean,seed:number,pen:(a:At,b:At,half:number,ink:number)=>void){
  const say=(text:string,from:number,room:number,y:number,high:number,ink:number,w:number,seed:number)=>{
    const size=Math.min(high,room/lengthOf(text))
    write(text,from,y,size,seed,(a,b)=>pen(a,b,w*(.55+.45*size/high),ink))
  }
  say(head,-.215,.43,.82,few?.13:.115,warm,few?.0105:.0068,seed)
  if(!few)pen([-.2,.785],[.19,.792],.003,warm)
  // On a phone only the first line is large enough to read.
  for(const [i,[text,price]] of lines.slice(0,few?1:3).entries()){
    const y=few?.6:.67-i*.115
    say(text,-.215,price?.225:.42,y,few?.11:price?.06:.085,chalk,few?.0075:.0042,seed+i*5+2)
    if(price)say(price,.035,.19,y,few?.1:.06,warm,few?.0075:.0044,seed+i*7+3)
  }
  // A cup with steam.
  if(!few&&lines[0][1])for(const [a,b] of [[[-.07,.36],[-.05,.28]],[[-.05,.28],[.03,.28]],[[.03,.28],[.05,.36]],[[-.07,.36],[.05,.36]],[[.05,.345],[.085,.325]],[[.085,.325],[.04,.3]],[[-.03,.385],[-.015,.41]],[[-.015,.41],[-.03,.435]],[[.015,.385],[.03,.41]],[[.03,.41],[.015,.435]]] as const)
    pen([a[0],a[1]-.05],[b[0],b[1]-.05],.004,chalk)
}
/** A slate in a frame of wood. */
function slate(m:Batch,few:boolean,board:Exclude<Board,'poster'>){
  stand(m,0x9b6d42,.2,few?.05:.036,few)
  for(const s of [-1,1]){
    m.quad(leaning(s,.2,-.27),leaning(s,.2,.27),leaning(s,1,.27),leaning(s,1,-.27),0x232a28)
    // Somebody wiped the old menu away with a wet sleeve.
    for(let i=0;i<(few?1:3);i++)stroke(m,s,[-.2+i*.06,.42+i*.17],[.17,.47+i*.16],few?.07:.045,0x2b3331)
    written(menus[board],few,board.length+s,(a,b,w,ink)=>stroke(m,s,a,b,w,ink))
  }
}
export const boards=(few:boolean):Record<Board,Draw>=>({
  lunch:m=>{slate(m,few,'lunch')},
  coffee:m=>{slate(m,few,'coffee')},
  open:m=>{slate(m,few,'open')},
  poster(m){
    stand(m,0xa9afb2,.17,.024)
    for(const s of [-1,1]){
      const field=(z0:number,z1:number,y0:number,y1:number,ink:number,lift:number)=>
        m.quad(leaning(s,y0,z0,lift),leaning(s,y0,z1,lift),leaning(s,y1,z1,lift),leaning(s,y1,z0,lift),ink)
      field(-.272,.272,.17,1,0xe9e5d8,.004)
      field(-.25,.25,.47,.975,s<0?0xb94a35:0x2f6169,.007)
      // An ice cream.
      const round=(z:number,y:number,r:number,ink:number,lift:number)=>{
        const at=(i:number)=>leaning(s,y+r*Math.sin(i*Math.PI/4),z+r*Math.cos(i*Math.PI/4),lift)
        for(const i of [0,2,4])m.quad(at(0),at(i+1),at(i+2),at(Math.min(8,i+3)),ink)
      }
      round(0,.77,.1,0xf0d9a8,.01)
      round(s*.035,.805,.05,0xf7ecd2,.012)
      const cone=(z:number,y:number,lift=.013)=>leaning(s,y,-s*z,lift)
      m.quad(cone(-.088,.7),cone(-.008,.49),cone(.008,.49),cone(.088,.7),0xc98f4e)
      stroke(m,s,[-.06,.69],[.02,.53],.004,0xa06c35)
      stroke(m,s,[.06,.69],[-.02,.53],.004,0xa06c35)
      line(m,s,'JÄÄTELÖ',-.2,.4,.355,.085,0x2a2d2f,.007,12)
      for(let i=0;i<3;i++)stroke(m,s,[-.2,.32-i*.035],[.19-.09*dice(i+s),.32-i*.035],.004,0x6b6a66)
    }
  }
})
