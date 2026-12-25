import {AdditiveBlending,BufferAttribute,CanvasTexture,DoubleSide,MeshBasicMaterial,SRGBColorSpace,type Color,type Group,type Material} from 'three'
import {steady} from '../../render/gpu/nodes.js'
import {Batch,type Point} from '../../render/mesh.js'
import {signSymbol,type SignSymbol} from '../parts/platforms/symbols.js'

type Place=(u:number,v:number,h:number)=>Point
type Coloured=Material&{color:Color}
function picture(w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void){
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  const c=canvas.getContext('2d')
  if(!c)throw Error('The hall of Pasila requires a 2D canvas context')
  draw(c)
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=8
  return map
}

/** After dark the shops, the kiosks and the fronts upstairs light the hall, as in the photograph of December 2025. */
export function eveningOf(point:Place,floor:number){
  const lit=new Batch(),pools=new Batch(),uv:number[]=[],night={value:0}
  const rooms:Coloured[]=[],shops:Coloured[]=[]
  const pool=picture(64,64,c=>{
    const g=c.createRadialGradient(32,32,2,32,32,32)
    for(const [at,k] of [[0,225],[.4,180],[.62,104],[.82,38],[1,0]] as const)g.addColorStop(at,`rgb(${k},${k},${k})`)
    c.fillStyle=g;c.fillRect(0,0,64,64)
  })
  const bright=new MeshBasicMaterial({vertexColors:true,side:DoubleSide}),
    spill=new MeshBasicMaterial({map:pool,vertexColors:true,blending:AdditiveBlending,transparent:true,depthWrite:false})
  return {
    /** What shines by itself. */
    lit,
    /** Light on the floor before a shop or round a kiosk. */
    spill(u:number,v:number,ru:number,rv:number,colour=0xd99a56){
      const h=floor+.03
      pools.quad(point(u-ru,v+rv,h),point(u+ru,v+rv,h),point(u+ru,v-rv,h),point(u-ru,v-rv,h),colour)
      uv.push(0,0,1,0,1,1,0,1)
    },
    finish(group:Group){
      lit.add(group,bright,'Pasilan iltavalot')
      pools.add(group,spill,'Pasilan valoläikät')?.geometry.setAttribute('uv',new BufferAttribute(new Float32Array(uv),2))
    },
    /** Walls and floors, which grow darker and warmer, and shops, which grow brighter. */
    follow(walls:readonly Coloured[],windows:readonly Coloured[]){
      for(const m of walls)rooms.push(steady(m,night))
      shops.push(...windows)
    },
    update(day:number){
      const n=night.value=1-day
      for(const m of rooms)m.color.setRGB(1-.3*n,1-.39*n,1-.5*n)
      for(const m of shops)m.color.setRGB(1+.4*n,1+.24*n,1+.04*n)
      bright.color.setRGB(.82+.6*n,.82+.44*n,.82+.2*n)
      spill.color.setScalar(.1+.9*n)
      spill.visible=n>.02
    },
    dispose(){for(const item of [bright,spill,pool])item.dispose()}
  }
}

type Way=readonly [icons:readonly SignSymbol[],fi:string,sv:string]
const inward:readonly [Way,Way]=[[['↑','lift','tickets'],'Raiteet 1–11','Spår 1–11'],[['←'],'Raiteet 9–11','Spår 9–11']],
  outward:readonly [Way,Way]=[[['↑','tram','bus'],'Pasilansilta','Böle bro'],[['↑','taxi'],'Taksit','Taxi']]
const WIDE=1024,TALL=256,ROW=TALL/2
/** Blue signs that hang in the high hall. One side leads to the trains, the other to the street. */
export function hangingSigns(){
  const map=picture(WIDE,TALL*2,c=>{
    for(const [side,ways] of [inward,outward].entries()){
      c.fillStyle='#007ac9';c.fillRect(0,side*TALL,WIDE,TALL)
      ways.forEach(([icons,fi,sv],i)=>{
        const y=side*TALL+i*ROW
        icons.forEach((icon,k)=>signSymbol(c,icon,20+k*118,y+12,104))
        c.fillStyle='#fff';c.textBaseline='alphabetic';c.textAlign='left'
        c.font='bold 64px Arial';c.fillText(fi,400,y+64,600)
        c.font='46px Arial';c.fillText(sv,400,y+112,600)
        if(i)c.fillRect(20,y-1,WIDE-40,3)
      })
    }
  })
  const faces=new Batch(),uv:number[]=[],material=new MeshBasicMaterial({map})
  return {
    width:5.6,height:5.6*TALL/WIDE,
    add(point:Place,u:number,v:number,h:number){
      const w=this.width/2,t=this.height/2
      for(const [side,way] of [1,-1].entries()){
        const y=v+way*.07
        faces.quad(point(u-way*w,y,h-t),point(u+way*w,y,h-t),point(u+way*w,y,h+t),point(u-way*w,y,h+t),0xffffff)
        uv.push(0,.5-side*.5,1,.5-side*.5,1,1-side*.5,0,1-side*.5)
      }
    },
    finish(group:Group){faces.add(group,material,'Pasilan opasteet')?.geometry.setAttribute('uv',new BufferAttribute(new Float32Array(uv),2))},
    dispose(){material.dispose();map.dispose()}
  }
}
