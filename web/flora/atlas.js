// Original procedural drawings. Coordinates within each atlas cell are in pixels.
import { CanvasTexture, SRGBColorSpace } from 'three'

export function random(seed) {
  let s = seed >>> 0
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296)
}

const size = 512
const palettes = {
  summer: ['849f43','749339','476b40','36583e','668434','9caa50'],
  autumn: ['e9ac34','ce712d','49683f','38573d','b84e2a','bb984d'],
  spring: ['a6bc55','92b847','527447','406547','89a840','8fb64f'],
  winter: ['988067','8c755c','506851','405b50','836849','ac9674']
}

function line(c,x,y,u,v,w,color) {
  c.beginPath()
  c.moveTo(x,y)
  c.lineTo(u,v)
  c.strokeStyle = color
  c.lineWidth = w
  c.stroke()
}

function spray(c,id,season,r) {
  const needles = id===2 || id===3
  const base = parseInt(palettes[season][id],16)
  const bare = season==='winter' && !needles
  const tint = k => 'rgb('+[base>>16,base>>8&255,base&255].map(n=>Math.round(n*k)).join(',')+')'
  c.lineCap='round'
  if(bare) {
    // Leaf cards are attached to the supporting twig at their centre.
    for(let i=0;i<5;i++) {
      const x=75+r()*362, y=40+r()*145
      const u=256+(x-256)*.45, v=210-r()*40
      line(c,256,256,u,v,5,'#604c3e')
      line(c,u,v,x,y,2.4,'#604c3e')
      line(c,u,v,x+r()*120-60,y+55,1.8,'#604c3e')
    }
    return
  }
  // A forked spray with side shoots and leaflets in alternating pairs.
  for(let i=-4;i<=4;i++) {
    const x=256+i*40+r()*34-17, y=76+i*i*8+r()*80
    const sx=256,sy=462
    line(c,sx,sy,x,y,3,'#594634')
    for(let j=0;j<11;j++) {
      const t=.18+j*.074, a=sx+(x-sx)*t,b=sy+(y-sy)*t
      const u=a+(j%2?1:-1)*(26+r()*55),v=b-(needles?15:32)-r()*43
      line(c,a,b,u,v,2,needles?tint(.74):'#695237')
      const light=.56+.57*t+r()*.33
      for(let k=0;k<(needles?19:id===0?8:11);k++) {
        const f=r(), angle=(k%2?1:-1)*(.35+r()*1.25)
        const px=a+(u-a)*f,py=b+(v-b)*f
        const l=(needles?13:5)+r()*(needles?13:9)
        const color=tint(light*(.76+r()*.46))
        if(needles) line(c,px,py,px+Math.sin(angle)*l,py-Math.cos(angle)*l,2+r()*3,color)
        else {
          c.beginPath()
          c.ellipse(px+Math.sin(angle)*14,py-Math.cos(angle)*13,l*.62,l,angle,0,Math.PI*2)
          c.fillStyle=color
          c.fill()
        }
      }
    }
  }
}

function herbs(c,id,season,r) {
  const dry=season==='winter'||season==='autumn'
  for(let i=0;i<43;i++) {
    const x=116+r()*280,dx=(r()-.5)*210,y=46+r()**.58*413
    c.fillStyle=dry?['#967345','#ba995f','#d3ba7d'][i%3]:['#607d32','#91a643','#baca68','#718937'][i%4]
    c.beginPath()
    c.moveTo(x,505)
    c.quadraticCurveTo(x+dx*.2,y+40,x+dx,y)
    c.quadraticCurveTo(x+dx*.2+4,y+50,x+6,505)
    c.fill()
    if(id===6 && i%4===0 && !dry) {
      for(let j=0;j<7;j++) {
        const a=j*6.283/7
        c.beginPath()
        c.ellipse(x+dx+Math.sin(a)*11,y+Math.cos(a)*11,5,10,-a,0,Math.PI*2)
        c.fillStyle=i%3?'#fff9e6':'#b99add'
        c.fill()
      }
      c.fillStyle='#ffbe25'
      c.fillRect(x+dx-5,y-5,10,10)
    }
  }
}

export function paint(models,season,texture) {
  const canvas=texture?.image ?? document.createElement('canvas')
  canvas.width=canvas.height=size*4
  const c=canvas.getContext('2d')
  for(let i=0;i<16;i++) {
    c.save()
    c.translate(i%4*size,Math.floor(i/4)*size)
    c.beginPath()
    c.rect(14,14,484,484)
    c.clip()
    const r=random(752+i)
    if(i<5) spray(c,i,season,r)
    else if(i<7) herbs(c,i,season,r)
    else if(i===7 || i===15) {
      const white=i===7
      c.fillStyle=white?'#e7e4dc':'#705843'
      c.fillRect(0,0,size,size)
      for(let j=0;j<1800;j++) {
        c.fillStyle=r()<.5?'#211e1b':'#f6eddc'
        c.globalAlpha=r()**3*(white?.85:.47)
        c.fillRect(r()*size,r()*size,white?r()*70:r()*10,white?r()*7:r()*84)
      }
    } else {
      const {limbs,cards,width}=models[i-8]
      const X=x=>256+x*500/width,Y=y=>498-y*484
      for(const [a,b,w] of limbs)
        line(c,X(a.x),Y(a.y),X(b.x),Y(b.y),Math.max(1,w*850/width),i===8?'#aba596':'#584133')
      for(const {p,w,h,angle,shade} of [...cards].sort((a,b)=>a.p.z-b.p.z)) {
        c.save()
        c.translate(X(p.x),Y(p.y))
        c.scale(1/width,1)
        c.rotate(angle)
        c.globalAlpha=Math.min(1,shade)
        c.drawImage(canvas,i%4*512,Math.floor((i-8)/4)*512,512,512,-250*w,-250*h,500*w,500*h)
        c.restore()
      }
    }
    c.restore()
  }
  texture ??= new CanvasTexture(canvas)
  texture.colorSpace=SRGBColorSpace
  texture.needsUpdate=true
  return texture
}
