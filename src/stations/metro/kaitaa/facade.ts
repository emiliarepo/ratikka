import {Group,ShapeUtils,Vector2} from 'three'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {metroPylon} from '../../parts/platforms/pylon.js'
import {entrance,hall,halfWidth} from './plan.js'

const dark=0x25282c,panel=0x55585a,mesh=0x74787a,light=0xfffaeb
type Pair=[number,number]
type Material=(s:number,h:number)=>number

// Mapped shell bw989146920. The street front runs from the glazed corner by A
// to the far end. Operator photographs 52516395714, 52516606855 and
// 53408004478 and PES views 04 and 05 set the bands. Heights are estimates
// scaled from the 2.55 m doors.
const corner:Pair=[41.68,-15.19],far:Pair=[23.4,29.8]
const outline:Pair[]=[corner,far,[9.05,23.8],[12.94,16.06],[12.28,10.9],[1.75,11.37],[2.39,-5.47],[20.29,-6.04],[24.94,-14.92]]
const eaves=5.7,base=-1.6
/** Height and outward lean of the perforated screen at each corner of the roof. */
const lip:readonly [height:number,out:number][]=[[8.1,2],[6.9,.7],[6.2,.15],[6.1,.1],[6.1,.1],[6.1,.1],[6.2,.1],[6.5,.2],[7,1]]

export function kaitaaFacade(group:Group,lamps:Batch,glass:Batch){
  const walls=Batch.streetWall(p=>p)
  const sides=outline.map(([x,z],i)=>{
    const [u,v]=outline[(i+1)%outline.length],length=Math.hypot(u-x,v-z),dx=(u-x)/length,dz=(v-z)/length
    const at=(s:number,h:number,out=.12):Point=>[x+dx*s+dz*out,hall+h,z+dz*s-dx*out]
    return {length,at,out:[dz,-dx] as Pair}
  })
  function face(i:number,from:number,to:number,low:number,high:number,color:number,out=.12,shade=[.72,.72,1.06,1.06],on=walls){
    const {at}=sides[i]
    on.quad(at(from,low,out),at(to,low,out),at(to,high,out),at(from,high,out),color,shade)
  }
  function cladding(i:number,from:number,to:number,low:number,high:number,tint:Material=()=>panel){
    const n=Math.max(1,Math.round((to-from)/1.2)),width=(to-from)/n
    for(let j=0;j<n;j++){
      const a=from+j*width
      face(i,a,a+width,low,high,tint(j,0))
      face(i,a,a+.025,low,high,dark,.135)
    }
    for(let h=low+1.3;h<high-.2;h+=1.3)face(i,from,to,h,h+.02,dark,.135)
  }
  function glazing(i:number,from:number,to:number,low:number,high:number,opaque=true){
    if(opaque)face(i,from,to,low,high,0x35434b,.1,[.75,.8,1.5,1.35])
    const n=Math.max(1,Math.round((to-from)/1.7))
    for(let j=0;j<=n;j++){
      const s=from+(to-from)*j/n
      face(i,s-.04,s+.04,low,high,dark,.15)
    }
    for(const h of [low,high-.08])face(i,from,to,h,h+.08,dark,.15)
  }
  const [street,...rest]=sides,end=sides.length-1,front=street.length
  // Upper glass above the canopy. The hall's own glazing shows below it.
  glazing(0,0,27.5,4.15,eaves)
  glazing(0,19.4,27.5,0,3.4)
  face(0,19.4,27.5,3.4,4.15,dark)
  face(0,19.4,front,base,0,dark)
  cladding(0,27.5,front,0,3.45)
  // Clear glass turns the corner. Grey panels hide the rooms beyond it.
  const turn=sides[end].length-10.3
  glazing(end,turn,sides[end].length,4.15,eaves)
  cladding(end,0,turn,base,eaves)
  rest.slice(0,-1).forEach((side,i)=>cladding(i+1,0,side.length,base,eaves))
  for(const i of [0,end])face(i,0,sides[i].length,base,-.02,dark,.05)
  // The sill covers the joint between the hall floor and the front.
  for(const [i,a,b] of [[0,0,.78],[0,6.1,19.4],[end,turn,sides[end].length]])face(i,a,b,-.02,.16,dark,.05)
  for(const [x,z] of outline.slice(1))walls.box(x,hall+base,z,.3,eaves-base,.3,dark)

  // The perforated screen leans out to a prow above the entrance corner.
  const tips=outline.map(([x,z],i):Point=>{
    const [a,b]=sides[(i+end)%sides.length].out,[c,d]=sides[i].out,[h,out]=lip[i]
    const reach=out/Math.max(.35,1+a*c+b*d)
    return [x+(a+c)*reach,hall+h,z+(b+d)*reach]
  })
  const mix=(a:Point,b:Point,t:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
  function screen(i:number,from:number,to:number,foot:number){
    const {at,length}=sides[i],a=tips[i],b=tips[(i+1)%tips.length]
    const p=(s:number,t:number):Point=>mix(at(s,foot,.2),mix(a,b,s/length),t)
    const n=Math.max(1,Math.round((to-from)/.6)),rows=6
    for(let j=0;j<n;j++){
      const l=from+(to-from)*j/n,r=from+(to-from)*(j+1)/n
      for(let k=0;k<rows;k++){
        // Seen from below, daylight shows through the punched slots in runs.
        const tone=(j+k)%2?.93:1.05
        walls.quad(p(l,k/rows),p(r,k/rows),p(r,(k+1)/rows),p(l,(k+1)/rows),mesh,[.78*tone,.78*tone,tone,tone])
      }
      if(j%3===0)walls.quad(p(l,0),p(l+.03,0),p(l+.03,1),p(l,1),dark)
    }
  }
  screen(0,0,27.5,eaves)
  screen(0,27.5,front,3.45)
  for(let i=1;i<sides.length;i++)screen(i,0,sides[i].length,eaves)
  // A warm lamp line runs under the prow on both glazed sides.
  face(0,0,27.5,eaves-.02,eaves+.05,light,.22,[1,1,1,1],lamps)
  face(end,turn,sides[end].length,eaves-.02,eaves+.05,light,.22,[1,1,1,1],lamps)
  for(const [a,b,c] of ShapeUtils.triangulateShape(tips.map(([x,,z])=>new Vector2(x,z)),[])){
    const p=(i:number):Point=>[tips[i][0],tips[i][1]-.12,tips[i][2]]
    walls.quad(p(a),p(b),p(c),p(c),0x66696b)
  }

  // Glass canopy on dark ribs, hung from the upper mullions.
  const long=(s:number,h:number,d:number):Point=>street.at(s,h,d)
  // Continue over the full 27 m row of stands, ending 5 m before the corner.
  const depth=2.3,length=front-5,ribs=29
  glass.quad(long(.3,3.42,.1),long(length,3.42,.1),long(length,3.5,depth),long(.3,3.5,depth),0x7698ac)
  const bar=(a:Point,b:Point,c:Point,d:Point)=>walls.quad(a,b,c,d,dark)
  for(let i=0;i<=ribs;i++){
    const s=.3+(length-.3)*i/ribs
    for(const w of [-.03,.03])bar(long(s+w,3.24,.1),long(s+w,3.36,depth),long(s+w,3.5,depth),long(s+w,3.42,.1))
    bar(long(s-.03,3.24,.1),long(s+.03,3.24,.1),long(s+.03,3.36,depth),long(s-.03,3.36,depth))
    if(i%2===0)for(const w of [-.012,.012])
      bar(long(s+w,3.48,depth-.3),long(s+w,3.51,depth-.3),long(s+w,5.03,.12),long(s+w,5,.12))
  }
  bar(long(.3,3.3,depth),long(length,3.3,depth),long(length,3.5,depth),long(.3,3.5,depth))
  bar(long(.3,3.3,depth-.1),long(length,3.3,depth-.1),long(length,3.3,depth),long(.3,3.3,depth))

  // Steel surround of the sliding doors, with the lamp in its soffit.
  const door=(d:number,l:number,h:number):Point=>{
    const [u,v]=entrance(d,l)
    return [u,hall+h,v]
  }
  const steel=0x6d6a66,reach=.31,jamb=halfWidth+.42
  for(const s of [-1,1]){
    walls.quad(door(reach,s*halfWidth,-.1),door(reach,s*jamb,-.1),door(reach,s*jamb,3.2),door(reach,s*halfWidth,3.2),steel)
    for(const l of [halfWidth,jamb])
      walls.quad(door(0,s*l,-.1),door(reach,s*l,-.1),door(reach,s*l,3.2),door(0,s*l,3.2),steel,[.6,.8,.9,.7])
  }
  walls.quad(door(reach,-halfWidth,2.55),door(reach,halfWidth,2.55),door(reach,halfWidth,3.2),door(reach,-halfWidth,3.2),steel)
  lamps.quad(door(0,-halfWidth,2.55),door(0,halfWidth,2.55),door(reach,halfWidth,2.55),door(reach,-halfWidth,2.55),light)
  walls.quad(door(0,-jamb,3.2),door(0,jamb,3.2),door(reach,jamb,3.2),door(reach,-jamb,3.2),steel)
  const release=walls.finish(group),pylon=metroPylon(group,lamps,[44.2,hall-.2,-17.6])
  return {sign:door,reach,release(){release();pylon()}}
}

// OSM centre lines, widths and capacities. The long shelter has one row,
// the other two have stands on both sides of the spine (photo 52516675928).
const shelters=[
  [1107073731,-14131.305,2175.58,-14120.395,2200.615,2.8,56,1],
  [1107073732,-14154.02,2168.065,-14141.47,2155.345,3.92,72,2],
  [1107073733,-14156.635,2161.97,-14144.08,2149.25,3.92,72,2],
] as const

export function cycleShelters(group:Group,height:(x:number,z:number)=>number){
  const walls:[string,Pair[][],number][]=[],release:(()=>void)[]=[]
  for(const [id,x,z,u,v,width,capacity,rows] of shelters){
    const length=Math.hypot(u-x,v-z),dx=(u-x)/length,dz=(v-z)/length
    const plan=(s:number,r:number):Pair=>[x+dx*s-dz*r,z+dz*s+dx*r]
    const base=height(x,z),grade=(height(u,v)-base)/length
    const solid=new Batch(([s,h,r])=>{
      const [a,b]=plan(s,r)
      return [a,base+grade*s+h,b]
    })
    if(rows===2){
      solid.box(length/2,2.48,0,length,.07,width,0x899799)
      for(const sign of [-1,1])solid.box(length/2,2.42,sign*width/2,length,.15,.07,dark)
      const bays=Math.round(length/3)
      for(let i=0;i<=bays;i++){
        const s=.1+(length-.2)*i/bays
        solid.box(s,-.5,0,.13,2.87,.14,dark)
        solid.box(s,2.37,0,.12,.11,width,dark)
      }
    }
    const count=capacity/(2*rows)
    for(let i=0;i<count;i++){
      const s=length*(i+.5)/count
      for(const r of rows===1?[0]:[-1,1]){
        const y=height(...plan(s,r))-base-grade*s
        solid.box(s,y+.76,r,.055,.055,1.05,0xbec4c6)
        for(const leg of [r-.5,r+.5])solid.box(s,y-.22,leg,.055,.98,.055,0x92999c)
      }
    }
    const edge=rows===1?.54:1.54
    walls.push(['w'+id,[[plan(0,-edge),plan(length,-edge),plan(length,edge),plan(0,edge)]],base])
    release.push(solid.finish(group))
  }
  return {walls,dispose(){for(const free of release)free()}}
}
