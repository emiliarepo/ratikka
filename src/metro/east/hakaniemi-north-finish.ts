import {CanvasTexture,ClampToEdgeWrapping,Float32BufferAttribute,Mesh,RepeatWrapping,SRGBColorSpace,type Group} from 'three'
import {Batch,type Point} from '../stations/frame.js'

type XY=readonly [number,number]
const rust=0xb67451,steel=0x99a0a2
const xz=([x,z]:XY,y:number):Point=>[x,y,z]
const mix=(a:XY,b:XY,t:number):XY=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
type Paint=(g:CanvasRenderingContext2D)=>void

function texture(paint:Paint){
  if(typeof document==='undefined')return
  const c=document.createElement('canvas')
  c.width=c.height=512
  const g=c.getContext('2d')!
  paint(g)
  const t=new CanvasTexture(c)
  t.colorSpace=SRGBColorSpace;t.wrapS=t.wrapT=RepeatWrapping
  t.anisotropy=8
  return t
}
function seed(start:number){
  return ()=>((start=Math.imul(start,1664525)+1013904223|0)>>>0)/4294967296
}
const terrazzo:Paint=g=>{
  const rand=seed(216)
  g.fillStyle='#babbba';g.fillRect(0,0,512,512)
  for(let i=0;i<18200;i++){
    const a=91+Math.floor(rand()*137),x=rand()*512,y=rand()*512
    g.fillStyle='rgba('+a+','+(a+1)+','+a+','+(rand()*.35+.18)+')'
    g.fillRect(x,y,rand()*1.95+.34,rand()*1.33+.43)
  }
}
const diffuser:Paint=g=>{
  g.fillStyle='#aaa7a2';g.fillRect(0,0,512,512)
  const rand=seed(888)
  for(let i=0;i<1250;i++){
    const x=rand()*512,y=rand()*512,l=rand()*12+6,w=rand()*11+5
    g.save();g.translate(x,y);g.rotate([-.73,.45,.9,-.21][i%4]+rand()*.3)
    g.fillStyle=i%7===0?'#faf5ea':'#fcfcf7'
    g.beginPath();g.moveTo(0,0);g.lineTo(l,0);g.lineTo(rand()*l*.7,w);g.closePath();g.fill()
    g.restore()
  }
  g.fillStyle='#626261'
  g.fillRect(0,0,512,2);g.fillRect(0,0,2,512)
}
export function northFinish(){
  const stone=texture(terrazzo),light=texture(diffuser)
  const slab=new Batch(p=>p,stone),roof=new Batch(p=>p,light),metal=new Batch(p=>p)
  return {
    slab,roof,metal,
    finish(group:Group){
      const cleanup=[slab,roof,metal].map((b,i)=>{
        const dispose=b.finish(group),mesh=group.children.at(-1),tex=i===0?stone:i===1?light:undefined
        if(mesh instanceof Mesh&&tex){
          const p=mesh.geometry.getAttribute('position'),uv=new Float32Array(p.count*2),scale=i===0?.9:.7
          for(let j=0;j<p.count;j++){
            uv[j*2]=p.getX(j)*scale;uv[j*2+1]=p.getZ(j)*scale
            if(i===0){
              const c=mesh.geometry.getAttribute('color')
              const shade=.9+.1*Math.exp(-((p.getZ(j)+1286.7)**2)/13)
              c.setXYZ(j,shade,shade,shade)
            }
          }
          mesh.geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
        }
        return dispose
      })
      return ()=>{cleanup.forEach(d=>d());stone?.dispose();light?.dispose()}
    },
  }
}

export function hallFrontage(q:Batch,a:XY,b:XY,inward:XY,y:number,index:number,high:boolean){
  const t=(along:number,dy:number,depth=0)=>{
    const [x,z]=mix(a,b,along)
    return xz([x+inward[0]*depth,z+inward[1]*depth],y+dy)
  }
  const d=Math.hypot(a[0]-b[0],a[1]-b[1])
  if(d<.03)return
  // Put shop glazing in the long upper north hall only. Rendered doors
  // here do not pretend to add interiors to the actual retail businesses.
  const shop=index===1||index===4||index===5
  const quad=(lo:number,hi:number,bot:number,top:number,depth:number,c:number,
              tone=[1,1,1,1])=>q.quad(t(lo,bot,depth),t(hi,bot,depth),t(hi,top,depth),t(lo,top,depth),c,tone)
  const band=high?.067:.11,n=Math.max(1,Math.ceil(d/band))
  for(let i=0;i<n;i++){
    const lo=i/n,hi=(i+.32)/n
    quad(lo,hi,2.82,3.70,.034,rust,[.72,.89,1.11,1.03])
  }
  if(shop){
    quad(0,1,.15,2.47,.013,0x687778,[.66,.79,1.15,.75])
    quad(.09,.91,.30,2.31,.017,0xb29777,[.27,.32,1,.69])
    quad(.27,.73,.59,2.15,.021,0xcfad81,[.41,.60,.92,.72])
    quad(.03,.97,1.82,1.855,.028,0xc3d5cd,[.33,.61,.92,.71])
    quad(.12,.78,1.11,1.22,.029,0xd6d3bd,[.23,.41,.32,.35])
    quad(0,1,2.29,2.43,.031,0x393e3e)
    quad(0,Math.min(.16,.039/d),.01,2.46,.035,steel,[.83,.78,.87,1])
  }else{
    quad(0,1,.12,2.46,.012,0x9a988e,[.52,.63,1,.96])
    if(index%3===0)quad(0,.65,1.1,1.14,.02,0x878783)
  }
  quad(0,1,.021,.17,.027,0x554f49)
}

interface Panel {
  point:Point
  outward:number
  half:number
  bottom:number
  height:number
  top:string
  bottomLine:string
  letter?:string
}
export function northPanels(group:Group,from:readonly Panel[]){
  const done=from.flatMap(p=>{
    const map=texture(g=>{
      const transit=!!p.letter
      g.fillStyle=transit?'#cf381e':'#15343d';g.fillRect(0,0,512,512)
      g.fillStyle='#fffefa'
      g.font=transit?'bold 72px sans-serif':'bold 66px sans-serif'
      g.fillText(p.top,26,169,464)
      if(transit){
        g.fillRect(0,248,512,264)
        g.fillStyle='#147ba9';g.fillRect(378,248,134,264)
        g.fillStyle='#fffefa';g.font='bold 120px sans-serif';g.fillText(p.letter!,406,423,86)
        g.fillStyle='#183a49'
      }
      g.font=transit?'bold 60px sans-serif':'54px sans-serif'
      g.fillText(p.bottomLine,26,414,transit?330:464)
    })
    if(!map)return []
    map.wrapS=map.wrapT=ClampToEdgeWrapping
    map.needsUpdate=true
    const [x,y,z]=p.point,s=Math.sin(p.outward),c=Math.cos(p.outward)
    const b=new Batch(a=>a,map)
    const a=(w:number,h:number):Point=>[x+w*c+s*.041,y+p.bottom+h,z+w*s-c*.041]
    b.quad(a(p.half,0),a(-p.half,0),a(-p.half,p.height),a(p.half,p.height),0xffffff)
    const dispose=b.finish(group)
    return [()=>{dispose();map.dispose()}]
  })
  return ()=>done.forEach(d=>d())
}
