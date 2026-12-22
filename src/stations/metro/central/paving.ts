import type {Group} from 'three'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {batchArtwork,paint} from '../../parts/platforms/finishes.js'

export function balconyTiles(){
  const grid=typeof document==='undefined'?undefined:paint(256,256,c=>{
    c.fillStyle='#ada6a0'
    c.fillRect(0,0,256,256)
    for(let i=0;i<64;i++){
      const v=235+i*17%11
      c.fillStyle='rgb('+v+','+(v-4)+','+(v-11)+')'
      c.fillRect(i%8*32,Math.floor(i/8)*32,31.54,31.54)
    }
  })
  const floor=new Batch(p=>p,grid,undefined,([x,,z])=>[x/2.4,z/2.4])
  return {floor,finish(group:Group){
    const dispose=floor.finish(group)
    return ()=>{dispose();grid?.dispose()}
  }}
}

export function arcadeWindow(name=''){
  const panes=8
  const map=typeof document==='undefined'?undefined:batchArtwork(1536,512,c=>{
    const rect=(x:number,y:number,w:number,h:number,tone:string)=>{
      c.fillStyle=tone
      c.fillRect(x,y,w,h)
    }
    const tone=['#ae6245','#ded6a9','#b03c2c','#47614b','#e2a53a','#556983','#be9c72']
    const light=name==='K-Market',cafe=name==='Round Bakery & Cafe'||name==='PIZZA'
    rect(0,0,1536,512,light?'#aba596':'#372f2e')
    for(let i=0;i<panes;i++){
      const x=i*192
      const warm=cafe||!name&&i>=5
      const ceiling=c.createLinearGradient(0,83,0,391)
      ceiling.addColorStop(0,light?'#e1ddc2':warm?'#282126':'#242326')
      ceiling.addColorStop(.24,warm?'#46362c':'#958b7e')
      ceiling.addColorStop(1,warm?'#8a6c58':'#c3b898')
      c.fillStyle=ceiling
      c.fillRect(x,81,192,374)
      rect(x+18,108+i%3*8,152,5,'#fffdec')
      for(let j=0;j<3;j++)rect(x+37+j*49,145+i%3*3,11,4,'#fff3ca')
      if(warm){
        rect(x+91,92,3,68,'#151416')
        rect(x+75,160,36,23,'#d0a151')
        rect(x+77,182,32,5,'#fff2b0')
        rect(x+17,200,158,90,'#1d1919')
        for(let j=0;j<7;j++){
          rect(x+24,208+j*11,70+(j*i*13)%44,3,'#c7b9a2')
          rect(x+143,208+j*11,16,3,'#dac7a4')
        }
        rect(x,320,192,111,'#674635')
        rect(x,320,192,8,'#d6a86e')
        for(let k=0;k<16;k++)rect(x+k*12,328,5,103,'#985f3e')
        if(i%3===0){
          rect(x+16,289,159,39,'#535756')
          rect(x+18,292,155,28,'#ddb665')
          for(let k=0;k<8;k++)rect(x+20+k*19,302+k%4,14,9,'#89512c')
        }else{
          rect(x+19,365,128,12,'#c69772')
          rect(x+75,377,13,72,'#302925')
        }
      }else if(!name&&i%3===1){
        rect(x+15,174,155,249,'#212a32')
        rect(x+21,180,143,232,i===1?'#debe81':'#598ba2')
        rect(x+34,201,101,12,'#f9f4e3')
        rect(x+34,222,70,7,'#f9f4e3')
        for(let j=0;j<8;j++)rect(x+24+j*16,289-j*9,13,115+j*9,tone[(i+j)%tone.length])
      }else{
        const base=light?194:176
        rect(x,base,192,204,'#302d2e')
        for(let j=0;j<5;j++){
          const y=base+j*39
          for(let l=0;l<14;l++){
            const n=17*i+31*j+l*5,h=12+n%19
            rect(x+l*13+2,y+32-h,12,h,tone[(n+i*j)%tone.length])
            rect(x+l*13+3,y+22,9,3,'#e1c59c')
          }
          rect(x,y+31,192,4,'#aaa490')
          for(let k=0;k<6;k++)rect(x+k*32+4,y+32,16,5,'#f3dbb7')
        }
        rect(x,base+197,192,38,light?'#b8b2a1':'#373536')
      }
      rect(x,453,192,32,'#464246')
      rect(x,485,192,27,'#272627')
      const reflection=c.createLinearGradient(x,17,x+80,480)
      for(const [t,col] of [[0,'#1c344b46'],[.31,'#def4ff2e'],[.38,'#f7f9ff60'],[.39,'#54686e99'],[.64,'#152c343b'],[.69,'#dcd4cd67'],[1,'#78969a26']] as const)
        reflection.addColorStop(t,col)
      c.fillStyle=reflection
      c.fillRect(x,81,192,412)
      rect(x,73,3,420,'#dadbd6')
      rect(x+3,73,3,420,'#474749')
      rect(x+6,200,186,7,'#eee9df66')
      rect(x,368,192,5,'#999890')
    }
    rect(0,0,1536,77,light?'#d8d1bd':name==='Round Bakery & Cafe'?'#91352c':'#242327')
    rect(0,75,1536,4,'#f1bc8f')
    c.fillStyle=light?'#153b69':'#fffbec'
    c.textAlign='center'
    c.font='600 64px Manrope,Arial,sans-serif'
    c.fillText(name,768,62)
  })
  const window=new Batch(p=>p,map)
  function wall(a:Point,b:Point,h:number,frame:Batch){
    const len=Math.hypot(a[0]-b[0],a[2]-b[2])
    const repeats=Math.max(1,Math.round(len/(1.26*panes)))
    const n=name?repeats*panes:Math.max(1,Math.round(len/1.26))
    const at=(t:number,y:number):Point=>[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])+y,a[2]+t*(b[2]-a[2])]
    window.quad(a,b,at(1,h),at(0,h),0xffffff,[.42,.51,1.22,1.16],n/panes)
    for(let i=0;i<n;i++){
      const [x,y,z]=at(i/n,0)
      frame.box(x,y,z,.041,h,.042,0x53504c)
      frame.box(x,y+.088,z,.046,.09,.047,0xbbbbb2)
    }
  }
  return {wall,finish(group:Group){
    const dispose=window.finish(group)
    return ()=>{dispose();map?.dispose()}
  }}
}

export function brushedPanel(g:Batch,a:Point,b:Point,h:number){
  const n=Math.max(1,Math.round(Math.hypot(a[0]-b[0],a[2]-b[2])/.92))
  const p=(u:number,y:number):Point=>[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u+h*y,a[2]+(b[2]-a[2])*u]
  const band=(l:number,r:number,y:number,t:number,c:number,low:number,high:number)=>{
    const glow=(x:number)=>.88+.21*Math.cos(8*x*n+2.7*x)+.13*Math.sin(16*x*n)
    g.quad(p(l,y),p(r,y),p(r,t),p(l,t),c,[glow(l)*low,glow(r)*low,glow(r)*high,glow(l)*high])
  }
  for(let i=0;i<n;i++){
    const u=i/n,v=(i+1)/n
    band(u,u+.011/n,0,1,0x353639,.55,.81)
    for(const [y,t,c,low,high] of [[0,.051,0x656362,.43,.84],[.051,.34,0xaba7a5,.69,1.34],
      [.34,.54,0xbfb8b1,1.13,.53],[.54,.65,0x9c9192,.52,.76],[.65,.69,0xb49b98,.73,.68],
      [.69,.78,0xb3b4be,1.01,1.35],[.78,.96,0xbbbaba,1.29,.56],[.96,1,0x57534f,.77,.58]]){
      for(const [r,s] of [[.011,.23],[.23,.67],[.67,1]])
        band(u+r/n,Math.min(v,u+s/n),y,t,c,low,high)
    }
  }
}

/** Glass and steel guard between two points on a balcony's floor. */
export function balconyRail(g:Batch,glass:Batch,left:Point,right:Point){
  const h=([x,y,z]:Point,up:number):Point=>[x,y+up,z]
  const edge=(u:number,v:number,tint:number,batch=g)=>
    batch.quad(h(left,u),h(right,u),h(right,v),h(left,v),tint,[.66,.61,.92,.99])
  edge(.07,1.04,0xa6c0c6,glass)
  edge(0,.07,0x917d69)
  edge(.07,.094,0xd4cdc1)
  edge(.094,.116,0x777369)
  edge(1.01,1.067,0xdedbcf)
  edge(1.067,1.08,0x747470)
  const n=Math.ceil(Math.hypot(left[0]-right[0],left[2]-right[2])/1.18)
  for(let i=0;i<n;i++){
    const t=i/n,x=left[0]+(right[0]-left[0])*t,y=left[1],z=left[2]+(right[2]-left[2])*t
    g.box(x,y,z,.052,1.02,.08,0xa7a6a1)
    g.box(x,y+.059,z,.064,.073,.098,0x5d5c5b)
    g.box(x,y+.892,z,.068,.07,.084,0xd5d4ce)
  }
}
