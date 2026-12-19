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
    if(lit&&a[0]>centre){
      band(0,.27,0x999185,.62,1)
      band(.27,.44,0x383c46,.71,1.12)
      band(.44,.9,0x354355,.83,.94)
      band(.9,1.7,0x3c4651,.89,1.05)
      band(1.7,2.31,0x354354,.97,.8)
    }else if(lit){
      const sparkle=.76+.32*Math.cos(a[0]*2+a[1])**2
      for(const [low,top,color,tint,l,r] of [
        [0,.38,0x30414d,0x405964,.77,1.08],[.38,.8,0x405964,0x908990,1.08,1.02],
        [.8,1.59,0x908990,0xcad4d3,1.02,1.27],[1.59,2.31,0xcad4d3,0xfffae7,1.27,1.93],
      ] as const){
        rock.quad(p(a,low),p(b,low),p(b,top),p(a,top),[color,color,tint,tint],
          [l*sparkle,l,r,r*sparkle],.29,(top-low)*.44,low*.44)
      }
    }else{
      band(0,.263,0x817a75,.59,.9)
      band(.263,.37,0x545e68,.68,1.14)
      band(.37,.84,0x9aa7ad,.84,1.2)
      band(.84,1.35,0xc9d2d0,.74,1.06)
      band(1.35,1.99,0xc9d2d0,1.06,.87)
      band(1.99,2.31,0xd6dfda,.87,1.13)
    }
    band(2.31,2.54,pale,.82,1.02)
    band(2.54,2.77,red,1.09,.92)
    vault.spring(a,b,normal,next)
  }
  function mullion([x,z]:XY){
    box(x,.008,z,.062,2.308,.061,navy)
    if(high)for(const y of [.42,1.36,2.265])box(x,y,z,.076,.034,.078,silver)
  }
  function bench(x:number,s:number){
    const along=(u:number,d:number,h:number):Point=>[x+u,h,s*(core+d)]
    for(const d of [-1.17,0,1.17]){
      block(x+d,s*(core+.347),.4)
      box(x+d,.28,s*(core+.302),.075,.088,.62,navy)
      box(x+d,.31,s*(core+.074),.06,.71,.07,navy)
    }
    box(x,.35,s*(core+.42),2.64,.061,.14,navy)
    const profile=[[.681,.402],[.638,.456],[.325,.44],[.214,.518],[.13,.909],[.071,.927]]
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
        const [u,h]=profile[j-1],[v,t]=profile[j],l=j===2?1.18:.82
        solid.quad(along(a,u,h),along(b,u,h),along(b,v,t),along(a,v,t),0xeac47b,[l,l,l+.1,l+.1])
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
        if(i%8===2){
          const x=start[0]+pitch*.5,z=s*(core+.067)
          box(x,.72,z,3.12,1.49,.082,0x353c44)
          box(x,.768,z+.047*s,3.04,1.391,.022,pale)
          sign([x-1.42*s,1.24,z+.062*s],[x+1.42*s,1.24,z+.062*s],.46,boards.diagram)
          sign([x-1.43*s,1.83,z+.062*s],[x+1.43*s,1.83,z+.062*s],.263,0)
        }
      }
      const inner=k>0?axis+s*2.99:s*3.89
      const r=(core-inner*s)/2,mid=s*(core-r),count=2*Math.ceil(Math.PI*r/(high?.64:.91)/2)
      const normal=(i:number):XY=>[k*Math.sin(i*Math.PI/count),s*Math.cos(i*Math.PI/count)]
      const at=(i:number):XY=>[base+normal(i)[0]*r,mid+normal(i)[1]*r]
      for(let i=0;i<count;i++){
        cladding(at(i),at(i+1),normal(i),normal(i+1),true)
        mullion(at(i))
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
