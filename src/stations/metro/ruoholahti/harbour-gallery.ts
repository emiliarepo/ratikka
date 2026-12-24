import {bandRed,bandWhite} from '../../parts/platforms/symbols.js'
import {adverts,lamps} from '../../parts/adverts/index.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {paint} from '../../parts/platforms/finishes.js'
import {fitText} from '../../parts/platforms/wayfinding.js'
import {fitPanel} from '../west/panels.js'
import type {PlatformInterior} from '../../parts/platforms/interior.js'

const navy=0x172b4c,silver=0xb9bdbb
export const core=9.18

function posters(){
  return paint(192,1024,c=>{
    const titles=['HELSINKI','RUOHOLAHTI','KAAPELI','JÄTKÄSAARI']
    const sky=['#3c465e','#5b9eb1','#75382c','#34374b'],sea=['#1b2e44','#235875','#211e2c','#102534']
    for(const [i,title] of titles.entries()){
      c.save();c.translate(0,i*256)
      c.fillStyle=sky[i];c.fillRect(0,0,192,256)
      c.fillStyle=i%2?'#e1d3bb':'#e89754'
      c.beginPath();c.arc(i%2?124:52,112,37,0,2*Math.PI);c.fill()
      c.fillStyle=sea[i];c.fillRect(0,160,192,96)
      if(i%2){
        c.fillStyle='#efe7d2'
        c.beginPath();c.moveTo(37,161);c.lineTo(99,161);c.lineTo(99,70);c.fill()
        c.beginPath();c.moveTo(103,161);c.lineTo(132,161);c.lineTo(103,93);c.fill()
        c.fillRect(30,165,108,5)
      }else{
        for(let j=0;j<7;j++){
          const y=114+(j*13+i*11)%34
          c.fillStyle=sea[i];c.fillRect(28*j,y,29,60)
          c.fillStyle='#d4935c'
          for(let k=0;k<3;k++)c.fillRect(28*j+k*8+3,y+5,4,9)
        }
        c.fillStyle=sea[i];c.fillRect(i===0?36:139,82,8,66)
      }
      c.fillStyle='#f6ead6';c.font='bold 22px Arial';fitText(c,title,12,39,165)
      c.font='13px Arial';c.fillText(['Helsingfors','Gräsviken','Kaapelitehdas','Busholmen'][i],13,57)
      for(let j=0;j<12;j++)c.fillRect((j*37)%140,180+j*4,7+(j*11)%31,1)
      c.restore()
    }
  })
}

export function* galleries({station,frame:{world,length,half},solid,rock,boards,high,group,sign,block,landings}:PlatformInterior,west:number,east:number,bay:number){
  const box=solid.box.bind(solid)
  const perforated=paint(64,64,c=>{
    c.fillStyle='#deded6';c.fillRect(0,0,64,64)
    c.fillStyle='#202529'
    for(let i=0;i<8;i++)for(let j=0;j<8;j++)c.fillRect(i*8+(j%2)*3,j*8,4,4)
  })
  const ads=adverts(world,station.id)
  const paper=posters(),prints=new Batch(world,paper),grille=new Batch(world,perforated)
  for(const s of [-1,1]){
    yield
    const kiosk=west+.89,side=s*2.675
    block(kiosk,side,.303)
    box(kiosk,.004,side,.18,2.29,.715,0x15181e)
    box(kiosk+.058,.13,side,.078,2.09,.677,0x343b46)
    const face=(z:number,h:number):Point=>[kiosk+.102,h,side+z]
    ads.frame(face(.314,.48),face(-.314,.48),1.683)
    box(kiosk+.096,.337,side,.017,.041,.44,0x8d9395)
    if(s<0){
      block(kiosk+.447,side,.32)
      box(kiosk+.43,0,side,.477,.91,.574,0x676863)
      box(kiosk+.43,.91,side,.49,.148,.59,0x202428)
      box(kiosk+.68,.21,side,.031,.63,.495,0xcac9be)
      box(kiosk+.70,.576,side,.024,.155,.14,0x23785e)
    }
    const p=(x:number,y:number,d:number):Point=>[x,y,s*(half(x)-d)]
    const wall=(a:number,b:number,d:number,l:number,h:number,tint:number,light=1)=>
      solid.quad(p(a,l,d),p(b,l,d),p(b,h,d),p(a,h,d),tint,[light*.73,light*.73,light,light])
    wall(0,length,0,-1.7,0,0x313236)
    wall(0,length,-.002,-.16,-.01,0x948f88)
    wall(0,length,-4.7,-1.65,3.04,0x2d3034)
    for(const y of [-.85,-.71,-.54,-.48])wall(0,length,-4.63,y,y+.048,0x161618)
    wall(0,length,-4.55,-.49,-.375,0xb08337)
    wall(0,length,-4.62,.49,2.38,0x1e1f23)
    for(const [a,b,ink] of [[2.38,2.673,bandWhite],[2.673,2.966,bandRed]])
      solid.quad(p(0,a,-4.57),p(length,a,-4.57),p(length,b,-4.57),p(0,b,-4.57),ink)
    const panels=Math.round(length/3.6),span=length/panels
    for(let i=0;i<panels;i++){
      yield
      const a=i*span,b=a+span,m=(a+b)/2
      rock.quad(p(a,-.38,-4.67),p(b,-.38,-4.67),p(b,.49,-4.67),p(a,.49,-4.67),0x6a6869,[.53,.61,1,.97],.77,.25)
      wall(a,b,-4.59,.66,2.27,0x1c2736)
      wall(a,a+.044,-4.531,-.37,2.38,0x343338)
      if(high)for(const y of [.53,2.3])wall(a,b,-4.53,y,y+.023,0x686966)
      if(i%5===2){
        wall(a+.06,b-.06,-4.56,.69,2.23,0xb8bab9)
        sign(p(m+s*1.67,1.29,-4.545),p(m-s*1.67,1.29,-4.545),.48,boards.diagram)
        wall(a+.08,b-.08,-4.54,.72,.81,bandRed)
        wall(a+.08,b-.08,-4.54,2.11,2.19,bandRed)
      }else{
        for(let j=0;j<3;j++){
          const l=a+j*span/3+.03,r=l+span/3-.06
          const place=(i*3+j)%7,x=s>0?r:l,u=s>0?l:r
          if(place<2)continue
          if(place===3||place===6){
            ads.frame(p(x,.69,-4.555),p(u,.69,-4.555),1.54)
            continue
          }
          const art=fitPanel([p(x,.69,-4.555),p(u,.69,-4.555),p(u,2.23,-4.555),p(x,2.23,-4.555)],192/(1024*.248))
          prints.quad(...art,
            0xf3eadf,[...lamps],1,.248,.001+((i*7+j)%4)/4)
        }
      }
      if(i%4===1)sign(p(m+s*2.15,2.38,-4.535),p(m-s*2.15,2.38,-4.535),.586,boards.ribbon(s,m,landings[0][0]))
    }
    for(const x of [0,length]){
      yield
      const k=x===0?1:-1,z=s*(half(x)+core)/2,w=half(x)-core
      box(x,0,z,.1,3.1,w,0x9ca6a6)
      box(x+.065*k,2.56,z,.045,.211,w,bandRed,true)
      box(x+.068*k,.016,z,.05,.22,w,0x726f70)
      if(x===0){
        if(s<0)sign([x+.11,2.56,z+.93],[x+.11,2.56,z-.93],.211,0)
        for(let i=1;i<6;i++)box(.103,.251,z+w*(i/6-.5),.03,2.304,.019,0x686b68)
        continue
      }
      box(x+.076*k,.025,z,.065,2.23,1.62,0x353942)
      for(const d of [-1,1]){
        box(x+k*.12,.063,z+.39*d,.03,2.14,.757,0xbdc4c0)
        box(x+k*.156,.92,z+.39*d,.039,.037,.66,silver)
        box(x+k*.16,1.52,z+.39*d,.037,.405,.29,navy)
      }
      box(x+k*.14,1.28,z,.02,.08,1.5,navy)
      box(x+k*.156,2.21,z,.04,.299,.8,0x008f5c)
    }
    const bays=Math.round(length/1.49),pitch=length/bays
    for(let i=0;i<bays;i++){
      yield
      const a=i*pitch,b=(i+1)*pitch,m=(a+b)/2
      const strip=(x:number,end:number,y:number,u:number,v:number,tint:number,l=1)=>
        solid.quad(p(x,y,u),p(end,y,u),p(end,y,v),p(x,y,v),tint,[l,l,l,l])
      const support=(d:number,t:number)=>box(a,3.85,s*(half(a)-d),.021,t,.021,0x27282c)
      for(const d of [.65,4.27]){
        strip(a,b,3.739,d-.191,d+.191,navy)
        strip(a+.02,b-.02,3.729,d-.137,d+.137,0xfffcf5,1.42)
        wall(a,b,d-.191,3.74,3.92,navy)
        wall(a,b,d+.191,3.74,3.92,navy)
        if(i%2===0)support(d,3.2)
      }
      strip(a,b,3.921,1.32,3.61,0x505054)
      for(let j=0;j<2;j++){
        const l=a+.01+j*pitch/2,r=l+pitch/2-.022
        grille.quad(p(l,3.9,1.345),p(r,3.9,1.345),p(r,3.9,3.585),p(l,3.9,3.585),0xcacbc1,[.82,.79,.91,.87],6,18)
      }
      for(const d of [1.32,3.57]){
        wall(a,b,d,3.87,4,0x929890)
        strip(a,b,3.871,d-.021,d+.043,0xbfc4c1)
      }
      if(i%2===0){
        strip(a,a+.19,3.86,1.34,3.6,silver)
        strip(a+.04,a+.15,3.851,1.63,3.31,0xfffaf0,1.7)
      }
      if(s>0&&m<bay)continue
      if(m<west||m>east){
        const arc=(x:number,t:number):Point=>[x,2.77+1.69*Math.sin(t),s*(core+2.35*(1-Math.cos(t)))]
        const n=high?10:6
        for(let j=0;j<n;j++){
          const t=j*Math.PI/(2*n),u=(j+1)*Math.PI/(2*n)
          const l=arc(m,t),r=arc(m,u)
          const offset=(v:Point):Point=>[v[0],v[1]-.087,v[2]+s*.062]
          solid.quad(l,r,offset(r),offset(l),navy)
          solid.quad(l,r,arc(m+.069,u),arc(m+.069,t),0x293d63)
        }
        wall(m,m+.07,2.45,3.97,4.46,navy)
      }else{
        for(const d of [.95,3.94]){
          const beam=(x:number,y:number)=>p(x,y,d)
          for(const [x,y,t] of [[a,4.43,4.01],[m,4.01,4.43]]){
            solid.quad(beam(x,y),beam(x+pitch/2,t),beam(x+pitch/2,t+.048),beam(x,y+.048),navy)
          }
          wall(a,b,d,4.43,4.51,navy)
          wall(a,b,d,3.984,4.045,navy)
        }
      }
      if(i%29===9&&Math.abs(m-length/2)>9){
        const z=s*(half(m)-2.46)
        box(m,2.72,z,.135,.55,2.86,0x22272c)
        for(const k of [-1,1]){
          box(m,3.27,z+k*.981,.036,.65,.036,navy)
          const row=(landings[0][0]-m)*k>0?boards.combined:s>0?boards.eastbound:boards.westbound
          sign([m-k*.073,2.756,z-k*1.38],[m-k*.073,2.756,z+k*1.38],.474,row)
        }
      }
    }
  }
  const free=yield* grille.finishing(group)
  return {
    exhibit(x:number,z:number,angle:number,i:number){
      const p=(s:number,y:number):Point=>[x+s*Math.cos(angle),y,z-s*Math.sin(angle)]
      const w=.49
      prints.quad(p(-w,.63),p(w,.63),p(w,1.94),p(-w,1.94),0xf8ecda,[.64,.7,.98,1.24],1,.248,.001+.25*i)
      for(const s of [-w,w])box(p(s,0)[0],.46,p(s,0)[2],.023,1.67,.023,silver)
    },
    *finishing(){
      const release=yield* prints.finishing(group),papers=yield* ads.finishing(group)
      return ()=>{free();papers();perforated.dispose();release();paper.dispose()}
    },
  }
}
