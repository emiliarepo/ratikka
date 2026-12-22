import {platformFascia} from './fascia.js'
import type {Point} from './frame.js'
import type {PlatformInterior} from './interior.js'

export interface SoukkaOpenings {west:[number,number];east:[number,number]}
type HallAccess=SoukkaOpenings|{left:number;right:number}
export type AlaHall='soukka'|'espoonlahti'|'kivenlahti'
type Room=Pick<PlatformInterior,'frame'|'solid'|'tiles'|'dots'|'high'|'boards'|'block'|'bench'>
const dark=0x18191f,white=0xfaf9f4,blue=0x2257a0
const glow=[2,2,2,2]
const roof=6.9,portal=5.29-1.10

// All three ALA halls have a column-free island. Keep the enclosing shell
// independent of the suspended lighting and the reflective ceiling strips.
export function* alaHall(theme:AlaHall,room:Room,tile:number,access?:HallAccess){
  const {frame:{half,length},solid,tiles,dots,bench,block,boards}=room
  const pool=theme==='espoonlahti',terminal=theme==='kivenlahti'
  const wallColor=pool?0x11233d:dark
  const corner=(x:number,s:number):Point=>[x,roof,s*(half(x)+4.7)]
  solid.quad(corner(0,-1),corner(length,-1),corner(length,1),corner(0,1),dark)
  for(const s of [-1,1]){
    yield
    const edge=(x:number,y:number,d:number):Point=>[x,y,s*(half(x)+d)]
    const wall=(d:number,y:number,top:number,color:number)=>
      solid.quad(edge(0,y,d),edge(length,y,d),edge(length,top,d),edge(0,top,d),color)
    wall(0,-1.55,0,0x68676a)
    wall(4.7,-1.7,roof,wallColor)
    platformFascia(room,s,roof,terminal?white:pool?0xb7b6b2:0x67504b,terminal?length:0)
    const bays=Math.round(length/2)
    for(let i=0;i<bays;i++){
      yield
      const a=i*length/bays,b=(i+1)*length/bays
      const floor=(x:number,d:number):Point=>edge(x,0,-d)
      const band=(l:number,r:number,color:number,tactile=false)=>{
        const inner=(x:number):Point=>r===Infinity?[x,0,0]:floor(x,r)
        const m=i%2?.95:1.04,n=i%2?1.04:.95
        const batch=tactile?dots:tiles
        batch.quad(floor(a,l),floor(b,l),inner(b),inner(a),color,[m,n,n,m],
          (b-a)/(tactile?.62:4),tactile?1:(Math.min(r,half(a))-l)/4,l/4)
      }
      band(0,.42,tile)
      band(.42,.54,0xffce29)
      band(.54,.89,0xe5e4df,true)
      band(.89,1.63,i%2?tile:pool?blue:0x85858b)
      band(1.63,4.22,tile)
      band(4.22,4.71,pool?(s>0?blue:tile):terminal?0x383748:tile)
      band(4.71,Infinity,tile)

    }
    let opening:[number,number]|undefined
    if(theme==='soukka'&&access&&'west' in access)opening=s<0?access.west:access.east
    if((pool||terminal&&s>0)&&access&&'left' in access)opening=[access.left,access.right]
    endScreen(theme,room,s,opening)
  }
  if(pool)poolCeiling(room)
  else lights(room,terminal)
  for(const x of [12,34,56,78])for(const side of [-1,1])bench(x,.51*side,side)
  for(const x of [23,45,67]){
    yield
    block(x,0,.76)
    solid.box(x,0,0,1.34,2.53,.39,dark)
    for(const s of [-1,1]){
      yield
      solid.box(x,.57,s*.21,1.21,1.58,.04,white)
      boards.face([x-s*.58,1.25,s*.25],[x+s*.58,1.25,s*.25],.54,boards.diagram)
    }
  }
}

function endScreen(theme:AlaHall,{frame:{half,length},solid,boards}:Room,end:number,opening?:[number,number]){
  const x=end<0?0:length,w=half(x)
  const point=(z:number,y:number,d=0):Point=>[x-end*d,y,z]
  const panel=(a:number,b:number,y:number,h:number,d:number,color:number)=>
    solid.quad(point(a,y,d),point(b,y,d),point(b,h,d),point(a,h,d),color)
  panel(-w-4.7,w+4.7,portal,roof,0,dark)
  const color=theme==='kivenlahti'?0xd5d6d5:0x35343a
  if(opening){
    const [a,b]=opening
    panel(-w,a,0,portal,0,color)
    panel(b,w,0,portal,0,color)
    if(theme==='espoonlahti'){
      const trim=end>0?0xf9cd12:0xd32932
      panel(a-.18,a,0,portal,.05,blue)
      panel(b,b+.18,0,portal,.05,trim)
      panel(a-.18,-.8,portal,portal+.18,.05,blue)
      panel(-.8,b+.18,portal,portal+.18,.05,trim)
    }
    return
  }
  panel(-w,w,0,portal,0,color)
  if(theme==='kivenlahti'&&end<0){
    panel(-w,w,0,.19,.025,dark)
    panel(-w,w,3.52,portal,.025,white)
    for(let i=-5;i<=5;i++){
      const z=1.36*i
      panel(z-.67,z+.67,.19,3.5,.025,i%2?0xe0ded8:0xe7e5df)
      if(Math.abs(i)>2)continue
      panel(z-.67,z+.67,.19,2.55,.04,0x44494a)
      panel(z-.59,z+.59,.28,2.42,.05,0x697477)
      panel(z-.59,z+.59,1.02,1.08,.06,0xbfc4c1)
    }
    panel(-3.4,3.4,2.55,2.76,.05,dark)
    return
  }
  const lifts=theme==='soukka'&&end>0
  for(const side of [-1,1]){
    const z=side*2.8
    const trim=theme==='espoonlahti'?(side<0?blue:end>0?0xf9cd12:0xd32932):lifts?0x97756b:0xadb3b5
    panel(z-2.67,z+2.67,0,2.49,.05,trim)
    for(let i=-2;i<2;i++){
      const left=z+i*1.3
      panel(left+.055,left+1.245,.04,2.38,.08,lifts?0x555057:0x788791)
      panel(left+.08,left+1.22,.21,2.27,.11,lifts?0x85858a:0x9facb3)
    }
    boards.face(point(z-end*2.65,2.72,.1),point(z+end*2.65,2.72,.1),.32,0)
  }
  panel(-5.47,5.47,2.49,2.72,.06,white)
}

// Blue lanes between silver shoulders. Sample the ripple at shared vertices
// so adjoining facets never overlap, including at the tapered ends.
function poolCeiling({frame:{length,half},solid,high}:Room){
  const bays=high?90:45
  for(const s of [-1,1]){
    const point=(i:number,j:number):Point=>{
      const x=length*i/bays,t=j/8
      return [x,6.45-.94*t+.055*Math.sin(x*2+j*3),s*(3.52+(half(x)-3.76)*t)]
    }
    const light=(i:number,j:number)=>.76+.18*Math.sin(i*2.3+j*5)+.12*Math.cos(j*2.1)
    for(let i=0;i<bays;i++)for(let j=0;j<8;j++){
      solid.quad(point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1),0xd2d4d7,
        [light(i,j),light(i+1,j),light(i+1,j+1),light(i,j+1)])
    }
  }
  for(const z of [-2.9,0,2.9])solid.box(length/2,5.9,z,length-.1,.28,.14,blue)
  for(let i=0;i<30;i++){
    const x=(i+.5)*length/30
    solid.box(x,6.22,0,length/30-.07,.22,5.72,i%2?0x1d4370:0x224b7b)
    solid.box(x,6.08,0,.06,.11,6.87,dark)
  }
}

function lights({frame:{length},solid,high}:Room,pendants:boolean){
  const rows=pendants?12:14,bays=high?(pendants?54:64):40
  for(let j=0;j<rows;j++){
    const z=(j-(rows-1)/2)*(pendants?.98:.89)
    solid.box(length/2,6.56,z,length-.1,.14,.08,0x565960)
    for(let i=0;i<10;i++){
      const x=length*(i+.5)/10
      solid.quad([x-.04,6.7,z],[x+.04,6.7,z],[x+.04,roof,z],[x-.04,roof,z],0x48494f)
    }
    for(let i=0;i<bays;i++){
      const x=(i+.5)*length/bays
      const drop=pendants?1.52+.96*Math.sin(i*4.73+j*1.71):.83+.58*Math.sin(x*.29+z*.44)
      const y=6.56-drop,r=pendants?.085:.15
      const color=pendants?0xe0e0df:0x57595c
      solid.quad([x-r,y,z],[x+r,y,z],[x+r,y+.09,z],[x-r,y+.09,z],white,glow)
      solid.quad([x-r,y,z-r],[x+r,y,z-r],[x+r,y,z+r],[x-r,y,z+r],white,glow)
      solid.quad([x-.025,y+.09,z],[x+.025,y+.09,z],[x+.025,6.56,z],[x-.025,6.56,z],color)
      solid.quad([x,y+.09,z-.025],[x,y+.09,z+.025],[x,6.56,z+.025],[x,6.56,z-.025],color)
    }
  }
}
