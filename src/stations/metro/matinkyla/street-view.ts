import type {Group} from 'three'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {streetFront} from '../../parts/access/street-front.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {eastDoors,eastWorld,underpass} from './east.js'
import {westMouths,westWorld} from './west.js'

type XZ=readonly [number,number]
type Front=ReturnType<typeof streetFront>
const sheet=[0xd9dcda,0xcfd3d2,0xe2e4e1,0xc6cbcb],louvre=[0x8d9394,0x9aa0a0,0x83898b]
const slate=[0x84898c,0x767b7f,0x92979a,0x6b7074,0x7f8487]
const dark=0x262c31,glazing=0x5b7682,soffit=0xf2ecdc

// Corners of the packed Iso Omena ring, clockwise from Piispansilta round to
// the bus terminal's western street.
const mall:readonly XZ[]=[
  [-11430.85,986.05],[-11446,992.39],[-11428.96,1013.1],[-11427.11,1011.46],[-11421.06,1026.12],
  [-11414.04,1042.07],[-11404.82,1038.31],[-11397.64,1055.84],[-11420.83,1065.22],
]
const terminal:readonly XZ[]=[
  [-11542.93,1119.33],[-11567.39,1059.75],[-11556.35,1059.23],[-11556.21,1050.33],[-11587.8,976.16],
]
// The low annex beside C, bw1188039389, drawn as the terminal's glazed box.
const annex:readonly XZ[]=[[-11566,1044.7],[-11562.4,1043.2],[-11559.2,1049.7],[-11566,1049.3],[-11566,1044.7]]
const frontage:readonly XZ[]=[
  [-11664.91,1138.81],[-11654.31,1164.14],[-11642.21,1159.1],[-11641.28,1161.31],[-11657.25,1167.96],
  [-11671.63,1133.6],[-11667.75,1131.98],
]

/** Station fronts at Iso Omena and under the hotel. See docs/metro-stations-west.md. */
export function createMatinkylaStreet(group:Group){
  const art=new Batch(p=>p),walls=Batch.streetWall(p=>p),glass=new Batch(p=>p),signs=concourseSigns(art,'Matinkylä','Mattby')
  const front=(ring:readonly XZ[],i:number)=>streetFront(art,walls,glass,ring[i],ring[i+1])

  /** Overlapping blades tilted out from the wall. */
  function blades(wall:Front,from:number,to:number,y:number,height:number){
    const rows=Math.round(height/.62),pitch=height/rows,step=height/rows*.86
    for(let i=0;i<rows;i++){
      const low=y+i*pitch,tint=louvre[i*5%louvre.length]
      walls.quad(wall.at(from,low,.42),wall.at(to,low,.42),wall.at(to,low+step,.24),wall.at(from,low+step,.24),
        tint,[.72,.72,1.08,1.08])
      walls.quad(wall.at(from,low+step,.12),wall.at(to,low+step,.12),wall.at(to,low+pitch,.12),wall.at(from,low+pitch,.12),dark)
    }
    for(const end of [from,to])wall.slab(end-.06,end+.06,y,height,0,.45,0x6f7577)
  }
  /** Dark leaves, a transom and side lights around an open doorway. */
  function doorway(wall:Front,from:number,to:number,y:number,side:number,height=3.3){
    for(const [a,b] of [[from-side,from],[to,to+side]] as const){
      if(b-a>.3)wall.windows({from:a,to:b,y:y-.3,height:height+.3,depth:.2},1.15,glazing)
    }
    for(const at of [from,to])wall.slab(at-.08,at+.08,y-.2,height+.2,-.1,.3,dark)
  }
  /** Projecting roof with a pale fascia and a slatted, lit underside. */
  function canopy(wall:Front,from:number,to:number,y:number,reach:number,tint:number){
    wall.slab(from,to,y,.36,0,reach,tint)
    for(let d=.35;d<reach-.1;d+=.42)wall.slab(from+.1,to-.1,y-.05,.05,d,d+.2,dark)
    wall.slab(from+.2,to-.2,y-.07,.04,reach-.16,reach-.08,soffit,art)
  }
  /** M cube on its own mast, facing people who approach along the street. */
  function mast(wall:Front,along:number,y:number,out:number,letter:string){
    const [ax,,az]=wall.at(0,y),[bx,,bz]=wall.at(1,y)
    signs.entrance({point:wall.at(along,y,out),outward:Math.atan2(bx-ax,az-bz)-Math.PI/2,halfWidth:0},letter,true)
  }

  // Piispansilta: glazed shops under a louvred upper storey.
  const B=eastDoors[1].entrance,C=eastDoors[2].entrance
  for(let i=0;i<mall.length-1;i++){
    const wall=front(mall,i),{length}=wall,top=B.y+3.95
    if(i===1){
      const door=wall.along(B.x,B.z),near=door-1.72,far=door+1.72
      wall.windows({from:.05,to:near-2.3,y:B.y-.5,height:3.8},1.5,glazing)
      doorway(wall,near,far,B.y,2.3)
      wall.windows({from:far+2.3,to:length-.05,y:B.y-.5,height:3.8},1.5,glazing)
      canopy(wall,near-3.2,Math.min(length-.1,far+3.2),B.y+3.42,2.5,0xdfe2df)
      mast(wall,near-2.6,B.y,3.1,'B')
      wall.slab(.05,near-3.2,B.y+3.3,.65,0,.2,dark)
      wall.slab(near-3.2,length-.05,B.y+3.78,.17,0,.2,dark)
    }else{
      if(length>3)wall.windows({from:.05,to:length-.05,y:B.y-.9,height:4.2},1.5,glazing)
      else wall.slab(0,length,B.y-.9,4.2,0,.1,dark)
      wall.slab(0,length,B.y+3.3,.65,0,.2,dark)
    }
    blades(wall,.06,length-.06,top,7.2)
    wall.slab(0,length,top+7.2,.3,0,.5,0xb9bebe)
  }

  // Bus terminal: pale sheet with scattered window slots over a glazed base.
  for(let i=0;i<terminal.length-1;i++){
    const wall=front(terminal,i),{length}=wall,y=C.y
    if(i===2){
      const door=wall.along(C.x,C.z),near=door-1.72,far=door+1.72
      doorway(wall,near,far,y,Math.min(near,length-far)-.06)
      canopy(wall,.05,length-.05,y+3.45,2.3,0xdfe2df)
      mast(wall,far+1.55,y,2.9,'C')
    }else wall.windows({from:.05,to:length-.05,y:y-.6,height:3.9},1.6,glazing)
    wall.slab(0,length,y+3.3,.15,0,.16,dark)
    wall.panels({from:.02,to:length-.02,y:y+(i===2?3.81:3.45),height:i===2?13.2:13.56,depth:.12},1.2,sheet)
    if(length<12)continue
    for(let row=0;row<3;row++)for(let n=0;n<length/3.4-1;n++){
      const pick=(n*7+row*5+i)%9
      if(pick>4)continue
      const from=1.2+n*3.4,wide=pick<2?2.9:.7,h=y+5+row*4.1
      wall.slab(from,from+wide,h,pick<2?1.35:2.7,0,.17,pick===1?0xb4552b:dark)
      if(pick!==1)glass.quad(wall.at(from+.06,h+.06,.185),wall.at(from+wide-.06,h+.06,.185),
        wall.at(from+wide-.06,h+(pick<2?1.29:2.64),.185),wall.at(from+.06,h+(pick<2?1.29:2.64),.185),glazing,[.7,.8,1.3,1.1])
    }
  }

  for(let i=0;i<annex.length-1;i++){
    const wall=front(annex,i)
    wall.windows({from:.02,to:wall.length-.02,y:8.3,height:4.95,depth:.14},1.2,glazing)
    wall.slab(-.1,wall.length+.1,13.25,.42,-.1,.2,0xd9dcda)
  }

  // D and E: split-face stone courses, dark glazed doors and a deep canopy.
  function courses(wall:Front,from:number,to:number,y:number,top:number){
    if(to-from<.05)return
    const rows=Math.round((top-y)/.21),bays=Math.max(1,Math.round((to-from)/1.4))
    for(let r=0;r<rows;r++)for(let b=0;b<bays;b++){
      const l=from+(to-from)*b/bays,e=from+(to-from)*(b+1)/bays,h=(top-y)/rows
      const out=.05+.025*((r*3+b*5)%4),low=y+r*h
      walls.quad(wall.at(l,low,out),wall.at(e,low,out),wall.at(e,low+h,out+.02),wall.at(l,low+h,out+.02),
        slate[(r*7+b*11+(r>>2))%slate.length],[.78,.78,1.04,1.04])
      walls.quad(wall.at(l,low+h,out+.02),wall.at(e,low+h,out+.02),wall.at(e,low+h,.04),wall.at(l,low+h,.04),slate[0])
    }
    for(const end of [from,to])walls.quad(wall.at(end,y),wall.at(end,y,.14),wall.at(end,top,.14),wall.at(end,top),slate[3],[.7,.7,.8,.8])
  }
  const roofline=13.36
  for(let i=0;i<frontage.length-1;i++){
    const wall=front(frontage,i),{length}=wall
    if(i!==3&&i!==4){if(i===2||i===5)courses(wall,0,length,8.1,roofline);continue}
    const mouth=i===3?westMouths.E:westMouths.D,letter=i===3?'E':'D'
    const jambs=[mouth.left,mouth.right].map(w=>{
      const [x,,z]=westWorld(letter==='E'?[w,0,mouth.end]:[mouth.end,0,w])
      return wall.along(x,z)
    }).sort((a,b)=>a-b)
    const [near,far]=jambs,left=Math.max(.1,near-2.2),right=Math.min(length-.1,far+2.2),y=mouth.grade
    courses(wall,0,left-.02,y-.5,roofline)
    courses(wall,right+.02,length,y-.5,roofline)
    doorway(wall,near,far,y,Math.min(near-left,right-far),3.45)
    if(near-left<2.2&&near-left>.3)wall.slab(left-.04,left,y-.3,3.75,0,.2,dark)
    // Clerestory between the station band and the canopy.
    wall.slab(near,far,y+3.42,.12,0,.2,dark)
    canopy(wall,Math.max(0,left-1),Math.min(length,right+1),y+3.56,2.6,0x3a4046)
    courses(wall,left,right,y+3.92,roofline)
    mast(wall,letter==='D'?near-1.6:far+1.6,y,3.1,letter)
  }

  // A: the path comes out below the Suomenlahdentie deck.
  const end=underpass.at(-1)!,back=underpass.at(-2)!
  const [ax,,az]=eastWorld([end.u+15,0,back.v+.35]),[bx,,bz]=eastWorld([end.u-15,0,back.v+.35])
  const deck=streetFront(art,walls,glass,[ax,az],[bx,bz]),gate=deck.length/2
  const concrete=0xa9a69f,below=end.y-.4
  for(const [from,to] of [[0,gate-2.62],[gate+2.62,deck.length]])deck.slab(from,to,below,4.2,-.5,-.05,0x8f8c86)
  deck.slab(0,deck.length,end.y+3.35,2.35,-.6,.55,concrete)
  deck.slab(0,deck.length,end.y+5.7,.18,-.6,.75,0x5d6266)
  for(let s=.3;s<deck.length;s+=1.5)deck.slab(s-.03,s+.03,end.y+5.88,1.05,.5,.56,dark)
  for(const h of [6.35,6.88])deck.slab(0,deck.length,end.y+h,.06,.49,.57,dark)
  for(const s of [gate-12,gate-7.6,gate-3.3,gate+3.3,gate+7.6,gate+12]){
    const [x,,z]=deck.at(s,0,.18)
    const rim=(n:number,h:number):Point=>[x+.36*Math.cos(n*Math.PI/8),h,z+.36*Math.sin(n*Math.PI/8)]
    for(let n=0;n<16;n++)walls.quad(rim(n,below),rim(n+1,below),rim(n+1,end.y+3.36),rim(n,end.y+3.36),0xbdbab2,
      [.78+.16*Math.sin(n),.78+.16*Math.sin(n+1),1,1])
  }
  signs.face([deck.at(gate,0,.57)[0],deck.at(gate,0,.57)[2]],
    [deck.at(0,0)[0]-deck.at(0,0,1)[0],deck.at(0,0)[2]-deck.at(0,0,1)[2]],end.y+3.55,4.4,.55,{letter:'A',fascia:true})
  mast(deck,gate+3.3,end.y,2.4,'A')

  const release=[art.finish(group),walls.finish(group),glass.finish(group,.4),signs.finish(group)]
  return ()=>{for(const free of release)free()}
}
