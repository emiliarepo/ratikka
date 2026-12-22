import {Batch,type Point} from '../../../render/mesh.js'

export const pi=Math.PI,sides=[-1,1]
export const lime=0xf5f2e8,white=0xfffdf5,stone=0xe6e1d4,shadow=0x9e9c94,soffit=0xc6c2b9
export const green=0x3e756e,verdigris=0x568b80,seam=0x285657,gilt=0xffcf61,glass=0x435865
export type Profile=readonly [height:number,radius:number,colour:number][]

// Each frame has its own outward normal. X follows the elevation, Y is N2000.
export class Frame {
  readonly c:number
  readonly s:number
  constructor(readonly stonework:Batch,readonly lights:Batch,readonly detail:boolean,
    readonly x=0,readonly z=0,readonly angle=0){
    this.s=Math.sin(angle)
    this.c=Math.cos(angle)
  }
  point(u:number,y:number,v:number):Point{
    return [this.x+this.c*u+this.s*v,y,this.z-this.s*u+this.c*v]
  }
  at(u:number,v:number,angle=0){
    const [x,,z]=this.point(u,0,v)
    return new Frame(this.stonework,this.lights,this.detail,x,z,this.angle+angle)
  }
  around(n:number,r:number,draw:(frame:Frame,i:number)=>void,theta=0){
    for(let i=0;i<n;i++){
      const a=i*2*pi/n+theta
      draw(this.at(Math.sin(a)*r,Math.cos(a)*r,a),i)
    }
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,ink:number){
    this.stonework.axis({x:this.x,y:0,z:this.z,tx:this.s,tz:this.c},-x,y,z,w,h,d,ink)
  }
  line(a:Point,b:Point,w:number,h:number,ink:number){
    this.stonework.beam(this.point(...a),this.point(...b),w,h,ink)
  }
  face(x:number,y:number,z:number,w:number,h:number,ink:number,lit=false){
    const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2
    const batch=lit?this.lights:this.stonework
    batch.quad(this.point(l,b,z),this.point(r,b,z),this.point(r,t,z),this.point(l,t,z),ink)
  }
  triangle(a:Point,b:Point,c:Point,ink:number){
    const batch=this.stonework,k=batch.p.length/3
    for(const p of [a,b,c])batch.vertex(this.point(...p),ink)
    batch.i.push(k,k+1,k+2)
  }
  post(x:number,y:number,z:number,r:number,h:number,ink:number,top=r,n=this.detail?12:8){
    this.stonework.post(this.point(x,y,z),r,h,ink,top,n)
  }
  turn(profile:Profile,n:number){
    for(let i=1;i<profile.length;i++){
      const [y,r,ink]=profile[i-1],[t,s]=profile[i]
      this.post(0,y,0,r,t-y,ink,s,n)
    }
  }
  // Arched recess, with radial voussoirs and an inset field.
  arch(x:number,y:number,z:number,r:number,band:number,ink:number,field:number){
    const n=this.detail?14:7
    const arc=(i:number,a:number):Point=>[x+a*Math.cos(i*pi/n),y+a*Math.sin(i*pi/n),z]
    for(let i=0;i<n;i++){
      this.triangle([x,y,z],arc(i,r),arc(i+1,r),field)
      this.stonework.quad(this.point(...arc(i,r)),this.point(...arc(i,r+band)),
        this.point(...arc(i+1,r+band)),this.point(...arc(i+1,r)),ink)
    }
  }
  window(x:number,y:number,z:number,w:number,h:number,lit=true){
    this.face(x,y,z+.014,w+.28,h+.28,shadow)
    this.face(x,y,z+.04,w,h,glass,lit)
    for(const s of sides)this.face(x+s*(w/2+.11),y,z+.105,.18,h+.36,lime)
    this.box(x,y-h/2-.14,z+.16,w+.68,.21,.42,white)
    this.face(x,y+h/2+.16,z+.13,w+.56,.22,lime)
    this.face(x,y,z+.082,.11,h,stone)
    this.face(x,y,z+.085,w,.095,stone)
    if(!this.detail)return
    for(const s of sides)this.face(x+s*w/4,y,z+.074,.046,h,soffit)
    const n=Math.max(2,Math.round(h/1.05)*2)
    for(let i=1;i<n;i++)if(i!==n/2)this.face(x,y+h*(i/n-.5),z+.07,w,.05,soffit)
  }
  // Projecting rakes, a recessed tympanum and a pitched copper roof.
  pediment(w:number,y:number,h:number,z:number,d:number,close=true){
    const a=w/2
    this.triangle([-a,y,z],[a,y,z],[0,y+h,z],stone)
    if(close)this.triangle([a,y,z-d],[-a,y,z-d],[0,y+h,z-d],soffit)
    const scale=Math.min(1,w/14)
    this.box(0,y,z-d/2,w,.32*scale,d+.26,lime)
    this.box(0,y+.23*scale,z+.08,w*.94,.15*scale,.18,white)
    for(const s of sides){
      this.stonework.quad(this.point(0,y+h,z-d),this.point(0,y+h,z),this.point(s*a,y,z),this.point(s*a,y,z-d),s<0?green:verdigris)
      this.line([0,y+h-.24*scale,z+.08],[a*s,y-.24*scale,z+.08],.27*scale,.32*scale,shadow)
      this.line([0,y+h,z+.1],[a*s,y,z+.1],.54*scale,.25*scale,lime)
      if(!this.detail)continue
      this.line([0,y+h+.13*scale,z+.15],[a*s,y+.13*scale,z+.15],.63*scale,.1*scale,white)
      const n=Math.ceil(a/.69)
      for(let i=0;i<n;i++)this.box(s*(i+.5)*a/n,y+h*(1-(i+.5)/n)-.42*scale,z+.12,.26*scale,.22*scale,.26,lime)
    }
  }
}
