import {platformFascia} from './fascia.js'
import type {Point} from './frame.js'
import type {PlatformInterior} from './interior.js'

export type EspooHall='rings'|'meadow'|'clouds'
type Room=Pick<PlatformInterior,'frame'|'solid'|'tiles'|'dots'|'high'|'boards'|'block'|'bench'>
const charcoal=0x202126,steel=0x92979c,white=0xfafafa
const portalTop=5.29-1.1 // Top of the bore trim above the platform.
const glow=[2,2,2,2]

// The lining closes independently of the suspended finishes. End walls share
// its exact chords above the portal trim.
export function* espooHall(theme:EspooHall,room:Room,tile:number,westOpen=false,eastOpen=false){
  const {frame:{half,length},solid,tiles,dots,boards,block,bench,high}=room
  const rings=theme==='rings',clouds=theme==='clouds'
  const height=clouds?4.34:rings?6.65:6.95
  const roof=(x:number,u:number):Point=>[x,clouds?7.38-(7.38-height)*u*u:height,u*(half(x)+4.7)]
  const spans=clouds?24:1
  for(let j=0;j<spans;j++){
    yield
    const u=2*j/spans-1,v=2*(j+1)/spans-1
    solid.quad(roof(0,u),roof(length,u),roof(length,v),roof(0,v),charcoal)
    for(const x of [0,length]){
      yield
      const a=roof(x,u),b=roof(x,v)
      solid.quad(a,b,[x,portalTop,b[2]],[x,portalTop,a[2]],0x303337)
    }
  }
  for(const s of [-1,1]){
    yield
    const edge=(x:number,y:number,d:number):Point=>[x,y,s*(half(x)+d)]
    const wall=(d:number,y:number,top:number,color:number)=>
      solid.quad(edge(0,y,d),edge(length,y,d),edge(length,top,d),edge(0,top,d),color)
    wall(4.7,-1.7,height,0x151619)
    wall(0,-1.55,0,0x747578)
    platformFascia(room,s,clouds?6.65:height,clouds?0xeeeef1:charcoal,0)
    // Clip every paving band to the island centre even on narrow tapers.
    const bands=[0,.43,.54,.87,1.52,3.1,Infinity]
    const bays=Math.round(length/2)
    for(let i=0;i<bays;i++){
      yield
      const a=length*i/bays,b=length*(i+1)/bays
      const floor=(x:number,d:number):Point=>[x,0,s*Math.max(0,half(x)-d)]
      for(let j=1;j<bands.length;j++){
        const l=bands[j-1],r=bands[j]
        const color=j===2?0xf8d041:j===3?0xedece5:rings&&j===1?0x8c7770:tile
        const batch=j===3?dots:tiles
        const m=i%2?.94:1.13,n=i%2?1.13:.94
        batch.quad(floor(a,l),floor(b,l),floor(b,r),floor(a,r),color,[m,n,n,m],
          (b-a)/(j===3?.62:4),j===3?1:(Math.min(r,half(a))-l)/4,l/4)
      }
    }
    if(rings)shards(length,5,(x,t)=>edge(x,3.08+3.51*t,-.30))
    if(theme==='meadow'){
      const palette=s>0?[0x298751,0x63ad53,0x9aca45,0xcddd54,0xffcf66]:[0xe65783,0xf47677,0xf69055,0xf5b246,0xc9d54a]
      const count=Math.round(length/.61)
      for(let i=0;i<count;i++){
        const a=i*length/count,b=(i+1)*length/count
        const swatch=(j:number)=>palette[Math.max(0,Math.min(4,Math.floor(1.7+1.25*Math.sin(i*.22+j*.52)+1.2*Math.cos(i*1.78+j*2)+j*.16)))]
        for(let j=0;j<5+(i%3?1:0);j++){
          const y=3.04+j*.61
          solid.quad(edge(a,y,-.30),edge(b,y,-.30),edge(b,y+.61,-.30),edge(a,y+.61,-.30),swatch(j),[1.16,1.16,.94,.94])
        }
      }
      for(let i=0;i<bays;i++){
        const x=(i+.5)*length/bays,z=s*(half(x)-.85)
        solid.box(x,6.12,z,.54,.83,.31,charcoal)
        for(const d of [-.13,.13])solid.quad([x+d-.075,6.1,z-.08],[x+d+.075,6.1,z-.08],
          [x+d+.075,6.1,z+.08],[x+d-.075,6.1,z+.08],white,glow)
      }
    }
  }
  // Distort a shared grid before insetting the corners to preserve the black joints.
  function shards(run:number,rows:number,point:(x:number,t:number)=>Point){
    const count=Math.round(run/(high?.78:.97))
    for(let i=0;i<count;i++)for(let j=0;j<rows;j++){
      const corner=(a:number,b:number)=>{
        const u=i+a,v=j+b
        const dx=u===0||u===count?0:.23*Math.sin(7.23*u+4.8*v)
        const dy=v===0||v===rows?0:.21*Math.sin(3.84*u+6.9*v)
        return point((u+dx+(1-2*a)*.074)*run/count,(v+dy+(1-2*b)*.075)/rows)
      }
      solid.quad(corner(0,0),corner(1,0),corner(1,1),corner(0,1),0xf4f3ef,[1,.83,.95,1])
    }
  }
  if(rings){
    shards(length,Math.round((half(length/2)+4.7)*2.6),(x,t)=>[x,6.54,(2*t-1)*(half(x)+4.7)])
    for(let i=0;i<12;i++){
      const x=length*(i+.5)/12
      block(x,0,.79)
      const n=high?32:20
      const radial=(j:number,r:number,y:number,z=0):Point=>[x+r*Math.cos(j*2*Math.PI/n),y,z+r*Math.sin(j*2*Math.PI/n)]
      for(let j=0;j<n;j++){
        const light=.84+.18*Math.cos(j*2*Math.PI/n)
        solid.quad(radial(j,.76,0),radial(j+1,.76,0),radial(j+1,.76,6.65),radial(j,.76,6.65),white,[light*.8,light*.8,light,light])
        for(const s of [-1,1]){
          const z=s*half(x)*.59
          solid.quad(radial(j,1.23,4.33,z),radial(j+1,1.23,4.33,z),radial(j+1,1.39,4.33,z),radial(j,1.39,4.33,z),white,glow)
          solid.quad(radial(j,1.39,4.33,z),radial(j+1,1.39,4.33,z),radial(j+1,1.39,4.54,z),radial(j,1.39,4.54,z),steel)
        }
      }
      for(const s of [-1,1])for(const d of [-1,1])solid.box(x+1.31*d,4.47,s*half(x)*.59,.025,2.18,.025,steel)
    }
  }else if(clouds){
    // Stagger the peaks of adjacent aluminium strips. The black reveal
    // opens at the crown and narrows to a continuous skirt over the rails.
    const count=Math.round(length/1.45)
    for(let i=0;i<count;i++)for(let j=0;j<spans;j++){
      const fold=(k:number,side:number):Point=>{
        const u=k*2/spans-1,t=Math.abs(u),peak=(k+i)%2
        const x=length*(i+.5+side*(.35+.15*Math.min(1,t*1.9)))/count
        const [,y,z]=roof(x,u)
        return [x,y-(.12+.48*(1-t)*peak),z]
      }
      const l=(i+j)%2?.68:1.08
      solid.quad(fold(j,-1),fold(j,1),fold(j+1,1),fold(j+1,-1),white,[l,l,1.7-l,1.7-l])
    }
  }else{
    for(let i=0;i<12;i++){
      const x=length*(i+.5)/12
      solid.box(x,6.69,0,length/12-.52,.18,2*half(x)-3.4,0x423e3e)
    }
  }
  for(const i of [2,4,8,10]){
    yield
    if(westOpen&&theme==='meadow'&&(i===2||i===10))continue
    const x=length*i/12
    for(const s of [-1,1])bench(x,.37*s,s)
  }
  // Double-sided platform maps on the centre line between seating groups.
  for(const x of [length*.25,length*.75]){
    yield
    block(x,0,.68)
    solid.box(x,0,0,1.18,2.21,.26,charcoal)
    for(const s of [-1,1]){
      yield
      solid.box(x,.45,s*.14,1.09,1.67,.04,0xd7e2e8)
      solid.box(x,1.89,s*.17,1.08,.22,.025,0x1762a1)
      boards.face([x-s*.52,1.32,s*.18],[x+s*.52,1.32,s*.18],.49,boards.diagram)
    }
  }
  for(const end of [-1,1]){
    yield
    const x=end<0?0:length,w=half(x),face=x-end*.11
    if(theme==='meadow'&&westOpen){
      // The escalators stand on the island. Keep the end closed, with
      // pale cladding set against the dark frame beside each bore.
      solid.quad([x,0,-w],[x,0,w],[x,portalTop,w],[x,portalTop,-w],charcoal)
      const bays=Math.round(2*w/1.2)
      for(let j=0;j<bays;j++){
        const a=w*(2*j/bays-1)+.018,b=w*(2*(j+1)/bays-1)-.018
        solid.quad([face,.12,a],[face,.12,b],[face,portalTop-.08,b],[face,portalTop-.08,a],
          0xb7b4ab,[.55,.55,.88,.88])
      }
      continue
    }
    if(clouds&&eastOpen&&end>0){
      const left=-w+1.447,right=-w+12.035
      for(const [a,b,y] of [[-w,left,0],[right,w,0],[left,right,3.65]])
        solid.quad([x,y,a],[x,y,b],[x,portalTop,b],[x,portalTop,a],charcoal)
      solid.box(face,2.55,(left+right)/2,.14,1.1,right-left,0x35434d)
      for(let j=0;j<=8;j++)solid.box(face-.08,2.55,left+j*(right-left)/8,.06,1.1,.07,charcoal)
      solid.box(face-.1,2.45,(left+right)/2,.14,.16,right-left,0xe6462a)
      continue
    }
    if((rings||clouds)&&westOpen&&end<0){
      const cross=(z:number)=> (z-room.frame.world([0,0,0])[2])*Math.hypot(1,.8726/16.0574)
      // Matinkylä's local v runs north along the skewed west edge.
      const l=clouds?w-12.972:cross(-547.5),r=clouds?w-2.018:cross(-534.5)
      for(const [a,b,y] of [[-w,l,0],[r,w,0],[l,r,clouds?3.65:4]])
        solid.quad([x,y,a],[x,y,b],[x,portalTop,b],[x,portalTop,a],charcoal)
      continue
    }
    solid.quad([x,0,-w],[x,0,w],[x,portalTop,w],[x,portalTop,-w],0x52636c,[.52,.83,.49,.33])
    for(let i=-5;i<=5;i++)solid.box(face,0,w*i/5*.98,.12,portalTop,.075,charcoal)
    // The pack stops at the smoke doors. Show the lift landings and the
    // colour behind the doors without inventing walkable street connections.
    const lift=theme!=='meadow'||end>0
    const reveal=rings?(end<0?0x423e8a:0xb6b8bf):clouds?(end>0?0xefe1a4:0xd9d8d1):0xf0ebe2
    for(const side of [-1,1]){
      yield
      const z=side*w*.59
      solid.box(face-end*.08,0,z,.075,2.35,w*.47,reveal)
      if(lift&&side===end){
        solid.box(face-end*.14,0,z,.06,2.27,1.91,charcoal)
        for(const k of [-1,1])solid.box(face-end*.19,0,z+k*.419,.06,2.14,.81,steel)
      }else{
        solid.box(face-end*.15,0,z,.08,2.32,2.22,0x394147)
        for(const k of [-1,1])solid.box(face-end*.21,.65,z+k*.14,.06,.82,.039,steel)
      }
    }
    solid.box(face,2.36,0,.16,.71,w*2,charcoal)
    for(const s of [-1,1]){
      yield
      const z=w*s*.49
      boards.face([face-end*.1,2.39,z-end*w*.46],[face-end*.1,2.39,z+end*w*.46],.64,0)
    }
  }
}
