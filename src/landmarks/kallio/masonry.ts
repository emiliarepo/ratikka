import {Batch,type Point} from '../../view/mesh.js'

export const ash=0x938e89, trim=0xc4bdb0, dark=0x494647, joint=0x696469
export const seam=0x315550,cu=0x538979,cap=0x70a090,bronze=0x453731
export const pi=Math.PI,sides=[-1,1]
const silvers=[0x95928e,0x908b87,0x999591,0xaaa49c,0x96928d,0x8e8885,0xa49e98]
const pinks=[0x908176,0x93867a,0x877b74,0xa4958a,0x978780,0x847974]

export class Stonework{
  stone=new Batch('static')
  glass=new Batch()
  private seed=2408
  random(){
    this.seed=Math.imul(this.seed,1664525)+1013904223>>>0
    return this.seed/4294967296
  }
  face(x=0,z=0,turn=0){return new Face(this,x,z,turn)}
}

// Each bay works in its outward-facing plane. Depth increases toward the street.
export class Face{
  private c:number
  private s:number
  constructor(readonly kit:Stonework,readonly x:number,readonly z:number,readonly turn:number){
    this.c=Math.cos(turn);this.s=Math.sin(turn)
  }
  point(u:number,h:number,d:number):Point{
    return [this.x+u*this.c+d*this.s,h,this.z-u*this.s+d*this.c]
  }
  offset(u:number,d:number,angle=0){
    const [x,,z]=this.point(u,0,d)
    return this.kit.face(x,z,this.turn+angle)
  }
  box(x:number,y:number,d:number,w:number,h:number,t:number,color:number){
    this.kit.stone.axis({x:this.x,y:0,z:this.z,tx:this.s,tz:this.c},-x,y,d,w,h,t,color)
  }
  panel(x:number,y:number,d:number,w:number,h:number,color:number,lit=false){
    const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2
    const batch=lit?this.kit.glass:this.kit.stone
    batch.quad(this.point(l,b,d),this.point(r,b,d),this.point(r,t,d),this.point(l,t,d),color)
  }
  // Courses vary in length and relief. A bevel catches the light on the retaining blocks.
  wall(x:number,b:number,t:number,w:number,d=0,retaining=false){
    this.panel(x,(t+b)/2,d-.015,w,t-b,joint)
    const n=Math.max(1,Math.round((t-b)/(retaining?.61:.51))),h=(t-b)/n
    const colors=retaining?pinks:silvers
    for(let i=0;i<n;i++){
      const y=b+i*h
      let l=x-w/2
      while(l<x+w/2-.001){
        const edge=x+w/2
        let r=l+.68+this.kit.random()*1.14
        if(r>edge-.45)r=edge
        const color=colors[Math.floor(this.kit.random()*colors.length)]
        const relief=d+.014+this.kit.random()*(retaining?.064:.031)
        this.panel((l+r)/2,y+h/2,relief,r-l-.023,h-.022,color)
        if(retaining){
          this.kit.stone.quad(this.point(l+.01,y+h-.011,relief),this.point(r-.01,y+h-.011,relief),
            this.point(r,y+h,d-.012),this.point(l,y+h,d-.012),0xb3a392)
        }
        l=r
      }
    }
  }
  // Single stepped archivolt, with independently shaded voussoirs and an actual soffit.
  arch(x:number,y:number,r:number,out:number,d:number,back:number,n:number,color:number){
    const at=(i:number,radius:number,depth:number)=>this.point(x+Math.cos(i*pi/n)*radius,y+Math.sin(i*pi/n)*radius,depth)
    const a=this.kit.stone
    for(let i=0;i<n;i++){
      const l=i+.018,k=i+.982
      a.quad(at(l,r,d),at(l,out,d),at(k,out,d),at(k,r,d),i%4===0?color-0x0b0b0a:color)
      a.quad(at(i,r,back),at(i,r,d),at(i+1,r,d),at(i+1,r,back),0x766f66)
      a.quad(at(i,out,d),at(i,out,back),at(i+1,out,back),at(i+1,out,d),ash)
    }
  }
  // The face behind the opening sits at -0.45. No wall surface crosses the glass.
  opening(x:number,b:number,spring:number,r:number,door=false){
    const d=-.31,h=spring-b,outer=r+(door?.38:.23)
    this.panel(x,(spring+b)/2,d-.05,2*r+.1,h,dark)
    const curve=(i:number,depth:number)=>this.point(x+r*Math.cos(i*pi/16),spring+r*Math.sin(i*pi/16),depth)
    for(let i=0;i<8;i++){
      const batch=door?this.kit.stone:this.kit.glass
      batch.quad(curve(i,d),curve(i+1,d),curve(15-i,d),curve(16-i,d),door?0x786f66:0x75635a)
    }
    for(const s of sides){
      this.box(x+s*(r+outer)/2,(spring+b)/2,-.08,outer-r,h,.66,trim)
      this.box(x+s*(r+.1),spring,.02,.36,.15,.53,0xab9f90)
    }
    this.arch(x,spring,r,outer,.25,d-.015,17,trim)
    if(door){
      this.arch(x,spring,outer,outer+.24,.43,.01,23,0xa59c90)
      for(const s of sides){
        this.box(x+s*(outer+.12),b+h/2,.22,.24,h,.42,0xaea698)
        for(let i=0;i<9;i++)
          this.box(x+s*(outer+.12),b+h*(i+.5)/9,.45,.16,h/9-.035,.095,trim)
      }
      this.doors(x,b,r,h,d)
    }else{
      this.grid(x,b,spring,2*r,d)
      for(let j=-1;j<=1;j++){
        const w=j*r*.5,dy=Math.sqrt(r*r-w*w)
        this.panel(x+w,spring+dy*.5,d+.046,.047,dy,bronze)
      }
      this.panel(x,spring+r*.44,d+.05,r*1.78,.06,bronze)
      this.box(x,b-.09,0,2*outer+.11,.18,.72,trim)
    }
  }
  grid(x:number,b:number,t:number,w:number,d:number,amber=false){
    const n=Math.max(2,Math.round((t-b)/.74))
    for(let i=0;i<n;i++){
      const pane=amber?[0xaf7027,0xa26b35,0x896338,0x785943,0x6a5450]:
        [0x554843,0x625754,0x756865,0x827875,0x90847a]
      const y=b+i*(t-b)/n
      this.panel(x,y+(t-b)/n*.5,d,w,(t-b)/n,pane[Math.floor(i*5/n)],true)
      this.panel(x,y,d+.056,w,i%3===0?.077:.039,bronze)
    }
    for(let j=-2;j<=2;j++)this.panel(x+w*j/4,(t+b)/2,d+.045,j%2===0?.055:.034,t-b,bronze)
    this.panel(x,t,d+.057,w,.086,bronze)
  }
  private doors(x:number,b:number,r:number,h:number,d:number){
    this.panel(x,b+h/2,d,2*r,h,0x6e625d)
    const w=(r-.24)/2,high=h-.32
    this.box(x,b+h/2-.08,d+.19,.36,h+.68,.5,trim)
    this.box(x,b+.64,d+.2,.43,1.28,.56,0x99938c)
    for(let i=-3;i<=3;i++)
      this.box(x+i*.045,b+h*.68,d+.445,.022,h*.57,.032,0x999287)
    this.arch(x,b+h+.25,.03,.18,d+.45,d+.13,11,0xbfb4a3)
    // Carved band around the timber doors.
    for(let i=0;i<27;i++){
      const a=pi*(i+.5)/27
      const u=x+(r+.5)*Math.cos(a),v=b+h+(r+.5)*Math.sin(a)
      this.box(u,v,.46,.115,.115,.1,trim)
      this.panel(u,v,.517,.046,.046,0x827667)
    }
    this.box(x,b+high+.073,d+.065,r*2,.15,.16,trim)
    for(const side of sides){
      for(const leaf of [0,1]){
        const u=x+side*(.21+w*(leaf+.5))
        this.box(u,b+high/2,d+.053,w-.021,high,.095,0x93552d)
        for(let i=-1;i<=1;i++)this.panel(u+i*w*.33,b+.75,d+.146,.021,.72,0x82421e)
        for(const s of sides){
          this.panel(u+s*w*.21,b+high*.69,d+.113,w*.22,high*.35,0x302a20,true)
          this.box(u+s*w*.21,b+high*.25,d+.112,w*.32,high*.27,.043,0x603619)
        }
        this.panel(u,b+.135,d+.14,w-.036,.27,0x796043)
        this.box(u+(leaf===0?1:-1)*side*(w*.5-.057),b+high*.44,d+.166,.04,.45,.082,0xc79757)
      }
      this.box(x+side*r*.55,b+h-.09,d+.18,.15,.29,.26,bronze)
      this.panel(x+side*r*.55,b+h-.1,d+.32,.1,.18,0xffcd86,true)
    }
  }
}
