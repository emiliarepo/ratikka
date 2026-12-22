import {lighting} from './light.js'
import * as T from 'three'
import {Batch,paint,type Point} from '../../../render/mesh.js'

export const cream=0xf2d5a5, ivory=0xffebc3, ochre=0xc39c73, clay=0x9d4734, umber=0x603329
export const bronze=0x554539, pewter=0x666163, wood=0xb39c7c, shadow=0x382e2c
export const granite=0xa79a8e, slate=0x514f53, seam=0x797479, brass=0xe6b663
export const sides=[-1,1]
const pi=Math.PI

// One period of the stretcher bond. The yellow lozenges are laid in
// stepped half-bricks so the courses still read at walking distance.
function bond(pattern:boolean){
  const n=256, pixels=new Uint8Array(n*n*4)
  const reds=[0xa9513c,0xa54a35,0x964032,0xb55a42,0x9d4939]
  const yellows=[0xe2bc7c,0xf4d590,0xc79962,0xecc689,0xd3ab72]
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const row=y>>3, u=(x+8*(row%2))%n, col=u>>4
    const a=Math.abs(2*col+1-row%2-16),b=Math.abs(2*row+1-32)
    const stripe=Math.abs(a-b*.61)
    const vee=b>=19&&Math.abs(a-(b-19)*.83)<2.2
    const light=pattern&&(stripe<2.86||vee||(a>10&&Math.abs(a-10-b*.54)<2.22))
    const index=(row*17+col*13+row*col*7+row*row)%5
    const tint=(light?yellows:reds)[index]
    const joint=(y%8===0||u%16===0)
    const i=4*(y*n+x),shade=(y%8===1?.88:1)
    for(let k=0;k<3;k++){
      const channel=(tint>>(16-k*8))&255
      pixels[i+k]=joint?channel*.47+[192,151,121][k]*.53:channel*shade
    }
    pixels[i+3]=255
  }
  const map=new T.DataTexture(pixels,n,n)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.anisotropy=4
  map.colorSpace=T.SRGBColorSpace
  map.needsUpdate=true
  return map
}

export function workshop(mobile:boolean){
  const body=new Batch(),lit=new Batch(),detail=new Batch(),brick=new Batch(),diamonds=new Batch()
  const plainUV:number[]=[],diamondUV:number[]=[]
  function wall(x:number,z:number,angle:number){
    const c=Math.cos(angle),s=Math.sin(angle)
    // +u to the viewer's right, +d towards the viewer.
    const at=(u:number,y:number,d=0):Point=>[x+c*u+s*d,y,z-s*u+c*d]
    function panel(u:number,w:number,y:number,h:number,d:number,color:number,b=body){
      const l=u-w/2,r=u+w/2
      b.quad(at(l,y,d),at(r,y,d),at(r,h,d),at(l,h,d),color)
    }
    function bondWall(u:number,w:number,y:number,h:number,d=0,count=0){
      panel(u,w,y,h,d,0xffffff,count?diamonds:brick)
      const a=count||w/3.2,b=count?1:(h-y)/2.58
      ;(count?diamondUV:plainUV).push(0,0,a,0,a,b,0,b)
    }
    // Return the jambs and soffit on projections, leave the buried face out.
    function block(u:number,w:number,y:number,h:number,d:number,t:number,color:number,b=body){
      const l=u-w/2,r=u+w/2
      panel(u,w,y,h,d,color,b)
      b.quad(at(l,y,t),at(l,y,d),at(l,h,d),at(l,h,t),color)
      b.quad(at(r,y,d),at(r,y,t),at(r,h,t),at(r,h,d),color)
      b.quad(at(l,h,d),at(r,h,d),at(r,h,t),at(l,h,t),color)
      b.quad(at(l,y,t),at(r,y,t),at(r,y,d),at(l,y,d),color)
    }
    function line(a:number,y:number,b:number,h:number,d:number,w:number,color:number,batch=body){
      const scale=w*.5/Math.hypot(b-a,h-y),du=(y-h)*scale,dv=(b-a)*scale
      batch.quad(at(a-du,y-dv,d),at(b-du,h-dv,d),at(b+du,h+dv,d),at(a+du,y+dv,d),color)
    }
    function arch(u:number,y:number,rx:number,ry:number,width:number,d:number,
                  color:number,alternate=color,full=false,n=16){
      const point=(i:number,r:number)=>at(u+(rx+r)*Math.cos(i*pi/n),y+(ry+r)*Math.sin(i*pi/n),d)
      for(let j=0;j<(full?2*n:n);j++){
        body.quad(point(j,0),point(j,width),point(j+1,width),point(j+1,0),j%2?alternate:color)
      }
    }
    function fan(u:number,y:number,rx:number,ry:number,d:number,color:number,b=lit){
      for(let j=0;j<16;j++){
        const p=(i:number)=>at(u+rx*Math.cos(i*pi/16),y+ry*Math.sin(i*pi/16),d)
        const k=b.p.length/3
        b.vertex(at(u,y,d),color);b.vertex(p(j),color);b.vertex(p(j+1),color)
        b.i.push(k,k+1,k+2)
      }
    }
    function peak(u:number,y:number,w:number,h:number,d:number,color:number){
      const k=body.p.length/3
      for(const p of [at(u-w/2,y,d),at(u+w/2,y,d),at(u,h,d)])body.vertex(p,color)
      body.i.push(k,k+1,k+2)
    }
    return {at,panel,bondWall,block,line,arch,fan,peak}
  }
  function finish(){
    const group=new T.Group()
    group.name='Vanha kauppahalli · Gamla saluhallen'
    group.position.set(378.15,0,413.9)
    group.rotation.y=.0535
    const solid=paint(),glass=paint(),fine=paint()
    const red=bond(false),gold=bond(true)
    const brickwork=paint({map:red}),pattern=paint({map:gold})
    const parts:T.Mesh<T.BufferGeometry,T.MeshLambertMaterial>[]=[]
    function add(b:Batch,m:T.MeshLambertMaterial,name:string,shadow=false,uv?:number[]){
      const mesh=b.add(group,m,name,shadow)
      if(!mesh)return
      if(uv)mesh.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
      parts.push(mesh)
      return mesh
    }
    add(body,solid,'Graniitti, tiilinauhat ja vesikatto',true)
    add(brick,brickwork,'Punatiili',true,plainUV)
    add(diamonds,pattern,'Keltatiilikuviot',true,diamondUV)
    add(lit,glass,'Halli-ikkunat')
    const trim=add(detail,fine,'Puitteet ja saumat')
    const lights=lighting([solid,fine,brickwork,pattern],glass)
    function update({night=0}:{night?:number},camera?:Pick<T.Camera,'position'>){
      const distance=camera?Math.hypot(camera.position.x-378.15,camera.position.z-413.9):0
      group.visible=distance<1450
      if(trim)trim.visible=distance<(mobile?105:186)
      if(!group.visible)return
      lights(night)
    }
    function dispose(){
      for(const part of parts){part.geometry.dispose();part.material.dispose()}
      red.dispose();gold.dispose()
      group.clear()
    }
    update({})
    return {group,update,dispose}
  }
  return {wall,body,lit,detail,mobile,finish}
}
export type Workshop=ReturnType<typeof workshop>
export type Wall=ReturnType<Workshop['wall']>
