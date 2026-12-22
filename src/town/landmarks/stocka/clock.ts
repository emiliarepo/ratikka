import * as T from 'three'
import type {Point} from '../../../render/mesh.js'
import {Wall,bronze,brass,ink,ivory} from './site.js'

// Original single-line lettering on a common 6 × 8 grid.
const letters:Record<string,string[]>={
  S:['675818070514546361501001'],T:['0868','3830'],O:['105061675818070110'],
  C:['6758180701105061'],K:['0800','680460'],M:['0008336860'],A:['003860','1353'],N:['00086068']
}
export function sign(w:Wall,x:number,y:number,d:number,h:number,vertical=false){
  const pitch=h*(vertical?1.27:1.04)
  for(const [i,key] of Array.from('STOCKMANN').entries()){
    const ox=x+(vertical?0:(i-4)*pitch),oy=y+(vertical?(4-i)*pitch:0)
    for(const path of letters[key]){
      for(let j=2;j<path.length;j+=2){
        const point=(k:number)=>w.point(ox+(Number(path[k])-3)*h/8,oy+(Number(path[k+1])-4)*h/8,d)
        w.glow.beam(point(j-2),point(j),.105*h,.105*h,ivory)
      }
    }
  }
}

export function clock(w:Wall){
  const cx=w.length/2,cy=8.31,depth=2.86
  const centre=w.point(cx,cy,depth),indices:number[]=[]
  const faces:Wall[]=[]
  w.box(cx,.075,cy+.49,9.21,depth+.038,depth-.038,brass)
  const corner=(i:number):[number,number,number]=>{
    const a=i*Math.PI/2,p=w.point(cx+Math.sin(a)*.75,cy,depth+Math.cos(a)*.75)
    return [p[0]+300,200-p[2],cy]
  }
  for(let i=0;i<4;i++){
    const f=new Wall(w.shell,w.glow,corner(i),corner(i+1)),x=f.length/2
    faces.push(f)
    f.box(x,f.length,cy-.56,cy+.56,0,-.045,bronze)
    const polar=(a:number,r:number,d:number)=>f.point(x+r*Math.sin(a),cy+r*Math.cos(a),d)
    for(let k=0;k<32;k++){
      const a=k*Math.PI/16,b=a+Math.PI/16
      f.glow.quad(polar(a,.035,.01),polar(b,.035,.01),polar(b,.444,.01),polar(a,.444,.01),ivory)
      f.shell.quad(polar(a,.444,.01),polar(b,.444,.01),polar(b,.471,.018),polar(a,.471,.018),brass)
    }
    for(let k=0;k<12;k++){
      const a=k*Math.PI/6
      f.shell.quad(polar(a-.05,.311,.022),polar(a+.05,.311,.022),polar(a+.063,.452,.022),polar(a-.063,.452,.022),ink)
    }
    for(const j of [8*i,8*i+4])indices.push(j,j+1,j+2,j,j+2,j+3)
  }
  for(const height of [cy-.56,cy+.56]){
    const base=(i:number):Point=>faces[i].point(0,height,0)
    w.shell.quad(base(0),base(1),base(2),base(3),bronze)
  }
  const geometry=new T.BufferGeometry()
  const attr=new T.Float32BufferAttribute(4*2*4*3,3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',attr)
  geometry.setIndex(indices)
  geometry.boundingSphere=new T.Sphere(new T.Vector3(...centre),1)
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({color:0x16161b,side:T.DoubleSide}))
  mesh.name='Stockan kello'
  let last=NaN
  function update(seconds:number){
    const s=Math.floor(seconds)
    if(s===last||!Number.isFinite(s))return
    last=s
    let index=0
    for(const f of faces){
      for(const hour of [true,false]){
        const theta=(s%43200)*2*Math.PI/(hour?43200:3600)
        const sin=Math.sin(theta),cos=Math.cos(theta),r=hour?.258:.381,b=hour?.033:.022
        const write=(width:number,len:number)=>attr.setXYZ(index++,...f.point(
          f.length/2+len*sin+width*cos,cy+len*cos-width*sin,hour?.031:.039))
        write(-b,-.055);write(b,-.055);write(b*.68,r);write(-b*.68,r)
      }
    }
    attr.needsUpdate=true
  }
  update(0)
  return {mesh,update,dispose(){mesh.material.dispose();geometry.dispose()}}
}
