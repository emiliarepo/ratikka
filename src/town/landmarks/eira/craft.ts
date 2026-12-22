import {Batch, type Point, type Ink, linePose} from '../../../render/mesh.js'

export type Plan = readonly [number,number]
export const plaster=0xeac381, honey=0xd7a663, reveal=0x875a38, pale=0xffe6b3
export const iron=0x413b3a, zinc=0x635654, granite=0x948783, shade=0x5d504e
export const clay=0x884735, sienna=0xa45134, frame=0x574b3f, limestone=0xe3d8bd
export const at=([x,z]:Plan,y:number):Point=>[x,y,z]
export class Workshop {
  stone=new Batch()
  glass=new Batch()
  rooms=new Batch()
  lamps=new Batch()
  seed=1578
  rand(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296}
  face(a:Plan,b:Plan){return new Face(this,a,b)}
  tri(a:Point,b:Point,c:Point,color:Ink,batch=this.stone){
    const base=batch.p.length/3
    for(const p of [a,b,c])batch.vertex(p,color)
    batch.i.push(base,base+1,base+2)
  }
}

// Survey edges run south on Laivurinkatu and west on Tehtaankatu.
// u increases to the observer's right, depth is positive towards the pavement.
export class Face {
  length:number
  dx:number
  dz:number
  constructor(readonly w:Workshop,readonly a:Plan,readonly b:Plan){
    const x=b[0]-a[0],z=b[1]-a[1]
    this.length=Math.hypot(x,z)
    this.dx=x/this.length;this.dz=z/this.length
  }
  p(u:number,y:number,d=0):Point{
    return [this.a[0]+this.dx*u-this.dz*d,y,this.a[1]+this.dz*u+this.dx*d]
  }
  sub(left:number,right:number,d:number){
    const [x,,z]=this.p(left,0,d),[u,,v]=this.p(right,0,d)
    return this.w.face([x,z],[u,v])
  }
  panel(u:number,width:number,low:number,high:number,d:number,color:Ink,batch=this.w.stone){
    const a=u-width/2,b=u+width/2
    batch.quad(this.p(a,low,d),this.p(b,low,d),this.p(b,high,d),this.p(a,high,d),color)
  }
  box(u:number,width:number,low:number,high:number,back:number,front:number,color:Ink){
    const [x,,z]=this.p(u,0,(back+front)/2)
    this.w.stone.axis(linePose(x,0,z,Math.atan2(-this.dx,this.dz)),0,(low+high)/2,0,width,high-low,front-back,color)
  }
  bar(a:Point,b:Point,r:number,c:Ink){this.w.stone.beam(a,b,r,r,c)}
  finish(low:number,high:number,depth:number,ink:Ink){
    this.box(this.length/2,this.length,low,high,-.025,depth,ink)
  }
  // Split-face granite. Break the courses at different widths and tip each
  // block very slightly so the sun picks up the roughness on a moving tram.
  stonework(low:number,high:number,d=0){
    const n=Math.ceil((high-low)/.45),dy=(high-low)/n
    this.panel(this.length/2,this.length,low,high,d,shade)
    const tones=[0x938986,0xa99d94,0x877e7d,0x948883,0x807574,0xb1a397,0x8e8382]
    for(let i=0;i<n;i++){
      const y=low+i*dy
      for(let x=0;x<this.length-.05;){
        const end=Math.min(this.length,x+.34+this.w.rand()*.69)
        const l=x+.014,r=end-.014,h=y+dy-.015,f=d+.018+this.w.rand()*.018
        const c=tones[Math.floor(this.w.rand()*tones.length)]
        this.w.stone.quad(this.p(l,y+.015,f),this.p(r,y+.015,f),this.p(r-.025,h,f+.018),this.p(l+.035,h,f+.008),c)
        x=end
      }
    }
  }
  wall(top=18.74,base=11.6,colour:Ink=plaster,detail=true){
    const u=this.length/2
    this.panel(u,this.length,base,top,0,colour)
    if(detail)this.stonework(8,base)
    else this.panel(u,this.length,8,base,0,granite)
    this.finish(base-.48,base,.105,granite)
    this.panel(u,this.length,base-.54,base-.48,.059,shade)
    this.panel(u,this.length,base-.065,base,.108,0xb4a89b)
    if(detail)for(let x=1.6;x<this.length;x+=1.64)this.panel(x,.019,base-.48,base,.11,shade)
    this.panel(u,this.length,top-.24,top,.008,honey)
  }
  glassColour(){
    const lit=this.w.rand()<.42
    const ink=lit?0x849292:[0x50626a,0x617781,0x778686,0x526167][Math.floor(this.w.rand()*4)]
    return {batch:lit?this.w.rooms:this.w.glass,ink}
  }
  window(u:number,y:number,width:number,h:number,cols=2,rich=true){
    const {batch,ink}=this.glassColour(),top=y+h
    this.panel(u,width+.16,y-.06,top+.11,.022,reveal)
    this.panel(u,width+.11,y-.04,top+.06,.034,frame)
    this.panel(u,width,y,top,.045,ink,batch)
    this.panel(u,width,top-h*.31,top,.051,0x9ca8a3,batch)
    const rail=(x:number,w:number,b:number,t:number)=>this.panel(x,w,b,t,.078,0xa4957d)
    if(rich){
      const curtain=.09+this.w.rand()*.18
      this.panel(u-width*(.5-curtain/2),width*curtain,y,top-.06,.055,0xadada1,batch)
      this.panel(u,width,top-.12,top,.062,frame)
      this.panel(u-width*.47,width*.035,y,top,.071,limestone)
      this.panel(u,width,y,y+.054,.065,0xc0ad94)
      this.panel(u,width,top-.36*h,top-.32*h,.065,frame)
      this.box(u,width+.26,y-.1,y,-.02,.16,zinc)
    }
    for(let j=1;j<cols;j++)rail(u+width*(j/cols-.5),.05,y,top)
    rail(u,width,top-h*.32,top-h*.32+.05)
    if(rich)rail(u,width,top-h*.16,top-h*.16+.029)
    if(rich&&h>1.45)rail(u,width,y+.36*h,y+.36*h+.03)
  }
  // Paired pointed lights use a shallow parabolic head on either side
  // of the point. The broader ward windows have a semicircular fanlight.
  arch(u:number,y:number,width:number,h:number,pointed=false){
    const r=width/2,head=pointed?r*1.13:r,sy=y+h-head
    const {batch,ink}=this.glassColour()
    const rise=(s:number)=>pointed?Math.sqrt(1-Math.abs(s)) : Math.sqrt(1-s*s)
    this.panel(u,width+.26,y,sy,.022,reveal)
    this.panel(u,width,y,sy,.05,ink,batch)
    this.panel(u,width*.73,y,sy,.054,0x829394,batch)
    this.panel(u,width*.55,y+.06,sy-.08,.058,0x9ca5a0,batch)
    this.panel(u,width,sy-.27,sy-.226,.085,0xc3b59b)
    for(const s of [-1,1]){
      this.panel(u+s*(r+.09),.058,y,sy,.117,honey)
      this.panel(u+s*r,.055,y,sy,.104,0xbfb49d)
    }
    for(let i=0;i<16;i++){
      const a=i/8-1,b=a+.125
      const edge=(x:number,l:number,d:number)=>this.p(u+(r+l)*x,sy+(head+l)*rise(x),d)
      const a1=edge(a,0,.05),b1=edge(b,0,.05)
      this.w.stone.quad(a1,b1,edge(b,.13,.115),edge(a,.13,.115),honey)
      this.w.tri(this.p(u,sy,.05),a1,b1,0x98a7a5,batch)
    }
    for(let i=-2;i<=2;i++){
      const x=i/3
      this.panel(u+x*r,i%2?.055:.035,y,sy+head*rise(x),.083,0xafa08b)
    }
    this.panel(u,width,sy-.06,sy+.015,.09,limestone)
    for(const t of [.34,.65]){
      const span=pointed?1-t*t:Math.sqrt(1-t*t)
      this.panel(u,width*span,sy+head*t,sy+head*t+.04,.091,0xccbea5)
    }
    this.box(u,width+.27,y-.1,y,.02,.155,zinc)
  }
  round(u:number,y:number,r:number,bars=true){
    const {batch,ink}=this.glassColour()
    const p=(a:number,s:number,d:number)=>this.p(u+Math.cos(a)*s,y+Math.sin(a)*s,d)
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12,b=a+Math.PI/12
      this.w.tri(this.p(u,y,.03),p(a,r,.03),p(b,r,.03),bars?ink:0x344044,bars?batch:this.w.glass)
      this.w.stone.quad(p(a,r,.03),p(b,r,.03),p(b,r+.09,.12),p(a,r+.09,.12),i<12?reveal:pale)
      this.w.stone.quad(p(a,r+.09,.12),p(b,r+.09,.12),p(b,r+.15,.012),p(a,r+.15,.012),honey)
    }
    if(bars)for(let i=-2;i<=2;i++){
      const a=r*i/3,b=Math.sqrt(r*r-a*a)
      this.panel(u+a,.046,y-b,y+b,.078,limestone)
      this.panel(u,b*2,y+a-.02,y+a+.02,.08,limestone)
    }
  }
}
