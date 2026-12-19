import {Batch,type Point} from '../stations/frame.js'
import type {PlatformInterior} from '../stations/interior.js'
import {core,galleries} from './harbour-gallery.js'
import {harbourVault} from './harbour-vault.js'
import {square} from './harbour-square.js'

const navy=0x182c50,silver=0xb3b4b1,pale=0xe6e6db,red=0xd91f20
type XY=[number,number]

export function interior(room:PlatformInterior){
  const {frame:{length},solid,rock,block,sign,boards,high,landings}=room
  const [u,,v]=landings[0],west=u+1.23,east=u+26
  const centre=u+12.86,axis=v-.825
  const gallery=galleries(room,west,east)
  const paving=square(room,centre,axis)
  const vault=harbourVault(room,centre,west,east)
  const box=solid.box.bind(solid)
  const uv=new WeakMap<Point,XY>()
  const fascia=new Batch(room.frame.world,boards.map,undefined,p=>uv.get(p)!)
  function cladding(a:XY,b:XY,normal:XY,next=normal,lit=false){
    const p=(u:XY,y:number):Point=>[u[0],y,u[1]]
    const band=(y:number,h:number,c:number,l=1,r=1)=>solid.quad(p(a,y),p(b,y),p(b,h),p(a,h),c,[l,l,r,r])
    if(lit){
      const westSide=a[0]<centre
      const sparkle=.71+.58*Math.cos(a[0]*2+a[1])**6
      const lamp=westSide?.29+1.59*Math.max(0,normal[0]-.18*normal[1]):.13
      for(const [low,top,color,tint,l,r] of [
        [0,.31,0x282e38,0x535e6e,.72,.83],[.31,.86,0x535e6e,0x918b8e,.83,.92],
        [.86,1.48,0x918b8e,0xadd7d9,.92,1.03],[1.48,2.06,0xadd7d9,0xc3d1cf,1.03,1.27],
        [2.06,2.31,0xc3d1cf,0xfff4d8,1.27,1.92],
      ] as const){
        rock.quad(p(a,low),p(b,low),p(b,top),p(a,top),[color,color,tint,tint],
          [l*sparkle*lamp,l*lamp,r*lamp,r*sparkle*lamp],.53,(top-low)*.71,low*.71)
      }
    }else{
      band(0,.263,0x9e9186,.43,.86)
      band(.263,.304,0x454954,.63,.94)
      band(.304,.89,0x9eada2,.53,.94)
      band(.89,1.35,0xb5c4ba,.8,.93)
      band(1.35,1.82,0xafbcbb,.71,.83)
      band(1.82,2.31,0xd6dfda,.7,.98)
    }
    band(2.31,2.335,0x7e8184,.82,1.02)
    band(2.335,2.54,pale,.75,.91)
    band(2.54,2.77,red,.87,.61)
    vault.spring(a,b,normal,next)
  }
  function mullion([x,z]:XY){
    box(x,.008,z,.043,2.308,.046,navy)
    if(high)for(const y of [.29,1.07,2.26])box(x,y,z,.062,.032,.069,silver)
  }
  function bench(x:number,s:number){
    const along=(u:number,d:number,h:number):Point=>[x+u,h,s*(core+d)]
    for(const d of [-1.17,0,1.17]){
      block(x+d,s*(core+.347),.4)
      box(x+d,.28,s*(core+.302),.075,.088,.62,navy)
      box(x+d,.31,s*(core+.074),.06,.71,.07,navy)
    }
    box(x,.35,s*(core+.42),2.64,.061,.14,navy)
    const profile=[[.682,.365],[.681,.412],[.638,.456],[.426,.431],[.325,.442],[.264,.471],[.214,.518],[.14,.886],[.105,.919],[.071,.927]]
    const bin=x+1.94
    block(bin,s*(core+.162),.184)
    for(let i=0;i<14;i++){
      const rim=(j:number,y:number,r:number):Point=>[bin+r*Math.sin(j*Math.PI/7),y,s*(core+.163+r*Math.cos(j*Math.PI/7))]
      const lit=.75+.52*Math.cos(i*.89)**4
      solid.quad(rim(i,.426,.131),rim(i+1,.426,.131),rim(i+1,.824,.172),rim(i,.824,.172),silver,[.41,.4,lit,lit])
      solid.quad(rim(i,.824,.172),rim(i+1,.824,.172),rim(i+1,.824,.151),rim(i,.824,.151),pale)
      solid.quad(rim(i,.824,.151),rim(i+1,.824,.151),rim(i,.824,0),rim(i,.824,0),0x212327)
    }
    for(let i=-2;i<=2;i++){
      const a=i*.53-.25,b=a+.501
      for(let j=1;j<profile.length;j++){
        const [u,h]=profile[j-1],[v,t]=profile[j],l=j===3?1.12:j===1?.43:.86
        solid.quad(along(a,u,h),along(b,u,h),along(b,v,t),along(a,v,t),0xeac47b,[l,l,l+.1,l+.1])
        if(high)for(const d of [a,b])
          solid.quad(along(d,u,h),along(d,u-.014,h-.014),along(d,v-.014,t-.014),along(d,v,t),0x92633d)
      }
      for(const y of [.615,.731,.84])box(x+i*.53,y,s*(core+.332-.215*y),.5,.008,.01,0x8e613b)
    }
  }
  for(const s of [-1,1]){
    for(const [a,b,base,k] of [[0,west,west,1],[east,length,east,-1]]){
      const n=Math.ceil((b-a)/1.31),pitch=(b-a)/n
      for(let i=0;i<n;i++){
        const start:XY=[a+i*pitch,s*core],end:XY=[a+(i+1)*pitch,s*core]
        cladding(start,end,[0,s])
        mullion(start)
        if(i%8===5&&i<n-1)bench(start[0],s)
        if(i%14===9){
          const x=start[0]+pitch*.5,z=s*(core+.067)
          box(x,.72,z,3.12,1.49,.082,0x353c44)
          box(x,.768,z+.047*s,3.04,1.391,.022,pale)
          sign([x-1.42*s,1.24,z+.062*s],[x+1.42*s,1.24,z+.062*s],.46,boards.diagram)
          sign([x-1.43*s,1.83,z+.062*s],[x+1.43*s,1.83,z+.062*s],.263,0)
        }
      }
      const inner=k>0?axis+s*2.99:s*3.89
      const r=(core-inner*s)/2,mid=s*(core-r),count=2*Math.ceil(Math.PI*r/(high?.47:.81)/2)
      const normal=(i:number):XY=>[k*Math.sin(i*Math.PI/count),s*Math.cos(i*Math.PI/count)]
      const at=(i:number):XY=>[base+normal(i)[0]*r,mid+normal(i)[1]*r]
      for(let i=0;i<count;i++){
        cladding(at(i),at(i+1),normal(i),normal(i+1),true)
        if(!high||i%2===0)mullion(at(i))
      }
      mullion(at(count))
      block(base,mid,r)
      const steps=Math.max(2,Math.round(count/(Math.PI*r)))
      const row=k>0?s>0?boards.right:boards.left:s>0?boards.eastbound:boards.westbound
      function letter(i:number,y:number,line:number,v:number):Point{
        const [dx,dz]=normal(count/2+k*s*i)
        const p:Point=[base+dx*(r+.013),y,mid+dz*(r+.013)]
        uv.set(p,[.5+i/(steps*2),(line+v)/boards.rows])
        return p
      }
      for(let j=-steps;j<steps;j++)for(const [line,h] of [[0,2.54],[row,2.31]]){
        fascia.quad(letter(j,h,line,.02),letter(j+1,h,line,.02),letter(j+1,h+.23,line,.98),letter(j,h+.23,line,.98),0xffffff)
      }
      if(k<0){
        const face=base-1.18
        const flank:XY=[face,inner]
        cladding(at(count),flank,[0,-s],[-1,-s])
        for(let i=0;i<5;i++){
          const a:XY=[face,inner*(1-i/5)],b:XY=[face,inner*(1-(i+1)/5)]
          cladding(a,b,i===0?[-1,-s]:[-1,0],[-1,0])
          mullion(a)
        }
        block(face+.64,inner/2,.67)
        block(face+.64,inner*.83,.67)
        block(face+.64,inner*.14,.67)
        box(face-.06,.72,inner*.48,.12,1.62,3.02,navy)
        box(face-.137,.78,inner*.48,.061,1.486,2.96,pale)
        sign([face-.172,1.13,inner*.48-1.43],[face-.172,1.13,inner*.48+1.43],.48,boards.diagram)
        sign([face-.172,1.83,inner*.48-1.43],[face-.172,1.83,inner*.48+1.43],.338,s>0?boards.eastbound:boards.westbound)
      }
      for(let i=0;i<=Math.ceil((b-a-4)/.94);i++){
        const x=Math.min(b-2,a+2+i*.94)
        block(x,s*2.28,2.33)
        block(x,s*6.86,2.32)
      }
      for(let j=.41;j<core;j+=.77){
        block(base-k*.46,s*j,.46)
        if(k<0)block(base-k*1.25,s*j,.83)
      }
    }
  }
  const ceiling=vault.finish(),letters=fascia.finish(room.group)
  return ()=>{ceiling();gallery();paving();letters()}
}
