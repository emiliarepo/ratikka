import {CatmullRomCurve3,Vector3,type Vector3Tuple as Point} from 'three'
import type {Batch} from '../artic/geometry.js'
import {curved,pipe} from '../artic/fittings.js'
import type {Solid} from './gather.js'
import type {Opening} from './sunlight.js'
import {LINING,SHELL,STEEL} from './railroom.js'

/* Parts that the saloons of the trains share on Ultra. */

type Pair=readonly [number,number]
export const steel=0xb6bcbe,black=0x17191b
const lot=(n:number)=>Math.abs(Math.sin(n*12.9898)*43758.5453)%1

/** A seat from the side, as metres ahead of its middle and above the floor: its front from the top of the back to the nose of the cushion, and its
 * rear and underside over the same way. */
export interface Profile {front:readonly Pair[];rear:readonly Pair[];/** Heights of the grooves across the back, and how far ahead those across the cushion are. */grooves:readonly number[];ribs?:readonly [from:number,to:number,each:number]}
const drawn=(points:readonly Pair[],n:number)=>new CatmullRomCurve3(points.map(([d,h])=>new Vector3(d,h,0)),false,'centripetal').getSpacedPoints(n).map(({x,y}):Pair=>[x,y])
interface Swept {ring:readonly Pair[];normals:readonly Pair[];half:number}
const known=new Map<Profile,Swept>()
function sweep(profile:Profile):Swept{
  const old=known.get(profile)
  if(old)return old
  const n=54,front=drawn(profile.front,n),rear=drawn(profile.rear,n),ring=[...front,...rear.slice(1,-1).reverse()]
  const normals=ring.map((_,i):Pair=>{
    const [a,b]=ring[(i+ring.length-1)%ring.length],[c,d]=ring[(i+1)%ring.length],l=Math.hypot(c-a,d-b)||1
    // The ring runs down the front, so its inner side lies on this hand.
    return [(d-b)/l,(a-c)/l]
  })
  const made={ring:ring.map(([d,h],i):Pair=>{
    const deep=profile.grooves.reduce((sum,at)=>sum+.0055*Math.exp(-(((h-at)/.013)**2)),0)*(h>.58?1:0)
    return [d+normals[i][0]*deep,h+normals[i][1]*deep]
  }),normals,half:n}
  known.set(profile,made)
  return made
}
const ACROSS=[-1,-.992,-.965,-.9,-.66,-.4,-.14,0,.14,.4,.66,.9,.965,.992,1]
/** One moulded shell for `places` people. `at` turns metres across the seat, ahead and up into a place in the car. */
export function bench(b:Batch,colour:number,profile:Profile,width:number,places:number,at:(u:number,d:number,h:number)=>Point){
  const {ring,normals,half}=sweep(profile),n=ring.length
  const spot=(c:number,j:number)=>{
    const u=ACROSS[c],[d,h]=ring[j%n],[x,y]=normals[j%n],edge=Math.abs(u)
    // Rounded off at both sides, and a shallow dish for everybody who sits here.
    const dish=j<half?.011*Math.sin(Math.PI*((u+1)/2*places%1))**2*(edge<1?1:0):0,inset=(edge===1?.017:edge>.99?.007:edge>.96?.0015:0)+dish
    return at(u*(width/2-(edge===1?0:edge>.99?.0015:0)),d+x*inset,h+y*inset)
  }
  b.surface(SHELL)
  b.grid(colour,ACROSS.length,n+1,(i,j)=>spot(i,j))
  for(const c of [0,ACROSS.length-1])b.strip(colour,Array.from({length:half+1},(_,j)=>spot(c,j)),Array.from({length:half+1},(_,j)=>spot(c,j?(n-j)%n:0)))
}

/** The wall around one window, from the skirting to the coving: a flat panel with a round hole, a lip that turns into it, and the rubber on the glass. */
export function windowWall(b:Batch,{side,left,right,base,top}:Opening,from:number,to:number,foot:number,head:number,x:number,glass:number,wall:number,frame:number,round=.1,lip=.024,framed:typeof LINING|typeof STEEL=LINING){
  const turns=7,each=turns+1,n=4*each
  const ring=(inset:number,r:number,across:number):Point[]=>Array.from({length:n+1},(_,j)=>{
    const corner=Math.floor(j/each)%4,a=(corner+j%each/turns)*Math.PI/2,w=(right-left)/2-inset,h=(top-base)/2-inset
    return [side*across,(base+top)/2+(corner<2?1:-1)*(h-r)+r*Math.sin(a),(left+right)/2+(corner%3?-1:1)*(w-r)+r*Math.cos(a)]
  })
  const outer=Array.from({length:n+1},(_,j):Point=>{
    const corner=Math.floor(j/each)%4
    return [side*x,corner<2?head:foot,corner%3?from:to]
  })
  const hole=ring(-.012,round+.012,x)
  b.surface(LINING)
  b.strip(wall,outer,hole)
  b.surface(framed)
  const curve=[[-.012,round+.012,x],[-.004,round+.004,x-.004],[.002,round-.002,x-.001],[lip*.6,round-lip*.6,x+(glass-x)*.45],[lip,round-lip,glass-.012]] as const
  const rings=curve.map(([a,r,at])=>ring(a,r,at))
  b.grid(frame,n+1,rings.length,(i,j)=>rings[j][i])
  b.surface(0)
  const seal=[[lip,round-lip,glass-.012],[lip+.006,round-lip-.006,glass-.016],[lip+.02,round-lip-.02,glass-.012],[lip+.026,round-lip-.026,glass-.003]].map(([a,r,at])=>ring(a,Math.max(.012,r),at))
  b.grid(black,n+1,seal.length,(i,j)=>seal[j][i])
}

/** A surface that runs along the car with one cross-section, from the middle outwards. */
export function run(b:Batch,colour:number,line:readonly Pair[],from:number,to:number,side:number,smooth=true){
  if(smooth)b.grid(colour,2,line.length,(i,j)=>[side*line[j][0],line[j][1],i?to:from])
  else for(let j=1;j<line.length;j++)b.strip(colour,[[side*line[j-1][0],line[j-1][1],from],[side*line[j-1][0],line[j-1][1],to]],[[side*line[j][0],line[j][1],from],[side*line[j][0],line[j][1],to]])
}
/** A steel bar with round bends. */
export function bar(b:Batch,line:readonly Point[],radius:number,colour=steel,turn=.07){
  const path:Point[]=[]
  for(const [i,at] of line.entries()){
    const a=line[i-1],c=line[i+1]
    if(!a||!c){path.push(at);continue}
    const to=(o:Point):Point=>{const l=Math.hypot(o[0]-at[0],o[1]-at[1],o[2]-at[2]),k=Math.min(turn/l,.5);return [at[0]+(o[0]-at[0])*k,at[1]+(o[1]-at[1])*k,at[2]+(o[2]-at[2])*k]}
    path.push(...curved([to(a),at,to(c)],4))
  }
  b.surface(STEEL)
  pipe(b,path,radius,colour)
}
/** A round thing that stands on `y`, as pairs of its radius and height. */
export function turned(b:Batch,colour:number,[x,y,z]:Point,shape:readonly Pair[],n=26){
  b.grid(colour,n,shape.length,(i,j)=>[x+shape[j][0]*Math.cos(i/n*2*Math.PI),y+shape[j][1],z+shape[j][0]*Math.sin(i/n*2*Math.PI)],true)
}

/** An empty paper cup with its lid, forgotten on a floor or a ledge. */
export function cup(b:Batch,at:Point){
  b.surface(0)
  turned(b,0xc9b592,at,[[0,.004],[.027,.002],[.0285,.006],[.0325,.05]])
  turned(b,0x5d3a26,at,[[.0326,.03],[.0362,.082]])
  turned(b,0xd8cfbf,at,[[.0355,.08],[.038,.104]])
  b.surface(SHELL)
  turned(b,0xe8e6e1,at,[[.0405,.103],[.0405,.109],[.0372,.112],[.036,.121],[.033,.1225],[.0305,.118],[0,.118]])
}
/** A folded newspaper, `turn` radians from square, that lies on something flat. `uv` is where its front page is in the sheet. */
export function paper(b:Batch,[x,y,z]:Point,turn:number,uv:readonly [number,number,number,number],n=0){
  const w=.2,d=.28,c=Math.cos(turn),s=Math.sin(turn)
  const at=(u:number,v:number,up:number):Point=>{
    // It has been read, so its corners stand up.
    const curl=.011*Math.max(0,u*1.7+v*1.2-.75*lot(n+1))**2+.002*Math.sin(v*5+n)
    return [x+u*w/2*c-v*d/2*s,y+up+curl,z+u*w/2*s+v*d/2*c]
  }
  const steps=8,[u0,v0,u1,v1]=uv
  b.surface(0)
  for(const up of [.003,.006,.009])b.grid(0xb9b5aa,steps+1,steps+1,(i,j)=>at(i/steps*2-1+up*2,j/steps*2-1-up*3,up))
  for(let j=0;j<steps;j++){
    const row=(k:number)=>Array.from({length:steps+1},(_,i)=>at(i/steps*2-1,k/steps*2-1,.0115)),v=(k:number)=>v0+(v1-v0)*k/steps
    b.strip(0xffffff,row(j),row(j+1),'chart',[u0,v(j),u1,v(j+1)])
  }
}
/** A box for the light, from its middle and its size. */
export const solid=(x:number,y:number,z:number,w:number,h:number,d:number,ink:number):Solid=>{
  const c=[ink>>16&255,ink>>8&255,ink&255].map(v=>(v/255)**2.2)
  // Red shells would dye the whole room. Clothes, bags and grime take much of that out of the light.
  const mean=(c[0]*2+c[1]*3+c[2])/6
  for(let i=0;i<3;i++)c[i]=c[i]*.5+mean*.5
  return {from:[x-w/2,y-h/2,z-d/2],to:[x+w/2,y+h/2,z+d/2],ink:[c[0],c[1],c[2]]}
}
/** Batches that ask for a glow, in the light of the room. */
export const inRoom=(b:Batch):Batch=>({...b,box:(c,x,y,z,w,h,d,_,tilt)=>b.box(c,x,y,z,w,h,d,'paint',tilt),rod:(c,p,q,r,_,n)=>b.rod(c,p,q,r,'paint',n),
  strip:(c,l,u,type,uv,shade)=>b.strip(c,l,u,type==='glow'?'paint':type,uv,shade)})
