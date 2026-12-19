import {Batch,type Point} from '../stations/frame.js'
import {paint} from '../stations/finishes.js'
import type {PlatformInterior} from '../stations/interior.js'

const navy=0x172b4c,silver=0xb9bdbb,red=0xd91f20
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
      c.fillStyle='#f6ead6';c.font='bold 22px Arial';c.fillText(title,12,39,165)
      c.font='13px Arial';c.fillText(['Helsingfors','Gräsviken','Kaapelitehdas','Busholmen'][i],13,57)
      for(let j=0;j<12;j++)c.fillRect((j*37)%140,180+j*4,7+(j*11)%31,1)
      c.restore()
    }
  })
}

export function galleries({frame:{world,length,half},solid,rock,boards,high,group,sign,landings}:PlatformInterior,west:number,east:number){
  const box=solid.box.bind(solid)
  const perforated=paint(64,64,c=>{
    c.fillStyle='#deded6';c.fillRect(0,0,64,64)
    c.fillStyle='#202529'
    for(let i=0;i<8;i++)for(let j=0;j<8;j++)c.fillRect(i*8+(j%2)*3,j*8,4,4)
  })
  const paper=posters(),prints=new Batch(world,paper),grille=new Batch(world,perforated)
  for(const s of [-1,1]){
    const p=(x:number,y:number,d:number):Point=>[x,y,s*(half(x)-d)]
    const wall=(a:number,b:number,d:number,l:number,h:number,tint:number,light=1)=>
      solid.quad(p(a,l,d),p(b,l,d),p(b,h,d),p(a,h,d),tint,[light*.73,light*.73,light,light])
    wall(0,length,0,-1.7,0,0x535152)
    wall(0,length,-.002,-.16,-.01,0xada99f)
    wall(0,length,-4.7,-1.65,3.04,0x45444a)
    wall(0,length,-4.55,-.49,-.375,0xc28b2e)
    wall(0,length,-4.62,.49,2.38,0x151720)
    wall(0,length,-4.57,2.38,2.673,0xe3e1da)
    wall(0,length,-4.57,2.673,2.966,red)
    const panels=Math.round(length/3.6),span=length/panels
    for(let i=0;i<panels;i++){
      const a=i*span,b=a+span,m=(a+b)/2
      rock.quad(p(a,-.38,-4.67),p(b,-.38,-4.67),p(b,.49,-4.67),p(a,.49,-4.67),0x6a6869,[.53,.61,1,.97],.77,.25)
      wall(a,b,-4.59,.66,2.27,navy)
      if(i%5===2){
        wall(a+.06,b-.06,-4.56,.69,2.23,0xeeefea)
        sign(p(m+s*1.67,1.29,-4.545),p(m-s*1.67,1.29,-4.545),.48,boards.diagram)
        wall(a+.08,b-.08,-4.54,.72,.81,red)
        wall(a+.08,b-.08,-4.54,2.11,2.19,red)
      }else{
        for(let j=0;j<3;j++){
          const l=a+j*span/3+.03,r=l+span/3-.06
          if((i*3+j)%7<2)continue
          const x=s>0?r:l,u=s>0?l:r
          prints.quad(p(x,.69,-4.555),p(u,.69,-4.555),p(u,2.23,-4.555),p(x,2.23,-4.555),
            0xf3eadf,[.42,.51,.73,.68],1,.248,.001+((i*7+j)%4)/4)
        }
      }
      if(i%4===1)sign(p(m+s*2.15,2.38,-4.535),p(m-s*2.15,2.38,-4.535),.586,boards.ribbon(s,m,landings[0][0]))
    }
    for(const x of [0,length]){
      const k=x===0?1:-1,z=s*(half(x)+core)/2,w=half(x)-core
      box(x,0,z,.1,3.1,w,0xb0bcbc)
      box(x+.065*k,2.56,z,.045,.211,w,red)
      box(x+.068*k,.016,z,.05,.22,w,0x726f70)
      box(x+.076*k,.025,z,.065,2.23,1.62,0x353942)
      for(const d of [-1,1])box(x+k*.12,.063,z+.39*d,.03,2.14,.757,0xbdc4c0)
      box(x+k*.14,1.28,z,.02,.08,1.5,navy)
      box(x+k*.156,2.21,z,.04,.299,.8,0x008f5c)
    }
    const bays=Math.round(length/1.49),pitch=length/bays
    for(let i=0;i<bays;i++){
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
      for(const d of [1.32,3.57])wall(a,b,d,3.87,4,0x929890)
      if(i%2===0){
        strip(a,a+.19,3.86,1.34,3.6,silver)
        strip(a+.04,a+.15,3.851,1.63,3.31,0xfffaf0,1.7)
      }
      if(m<west||m>east){
        const arc=(x:number,t:number):Point=>[x,2.77+1.83*Math.sin(t),s*(core+2.35*(1-Math.cos(t)))]
        const n=high?10:6
        for(let j=0;j<n;j++){
          const t=j*Math.PI/(2*n),u=(j+1)*Math.PI/(2*n)
          const l=arc(m,t),r=arc(m,u)
          const offset=(v:Point):Point=>[v[0],v[1]-.06,v[2]+s*.049]
          solid.quad(l,r,offset(r),offset(l),navy)
          solid.quad(l,r,arc(m+.069,u),arc(m+.069,t),0x293d63)
        }
      }else{
        for(const d of [.95,3.94]){
          const beam=(x:number,y:number)=>p(x,y,d)
          for(const [x,y,t] of [[a,4.43,4.01],[m,4.01,4.43]]){
            solid.quad(beam(x,y),beam(x+pitch/2,t),beam(x+pitch/2,t+.048),beam(x,y+.048),navy)
          }
          wall(a,b,d,4.43,4.51,navy)
        }
      }
      if(i%16===9&&Math.abs(m-length/2)>9){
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
  const free=grille.finish(group),release=prints.finish(group)
  return ()=>{free();perforated.dispose();release();paper.dispose()}
}
