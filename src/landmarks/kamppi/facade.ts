import {ShapeUtils,Vector2} from 'three'
import {Batch,type Point} from '../../view/mesh.js'

export const steel=0x465059,ink=0x252c35,stone=0x797771,trim=0xb3bec0,
  blue=0x7696aa,smoke=0x4c6976,pearl=0xfff6dd,roof=0x687075
export type Plan=[u:number,v:number]
export const kamppiDLeaf={centre:41.001,half:1.96,bottom:10.318,top:13.17} as const

export class Site {
  readonly shell=new Batch()
  readonly glass=new Batch()
  readonly lights=new Batch()
  constructor(readonly detail:boolean){}
  wall(x:number,z:number,dx=1,dz=0){return new Wall(this,x,z,dx,dz)}
  flat(a:number,b:number,l:number,r:number,y:number,color=roof){
    this.shell.quad([a,y,l],[a,y,r],[b,y,r],[b,y,l],color)
  }
  // Boxes seated on a roof have no coincident bottom cap.
  plant(a:number,b:number,l:number,r:number,base:number,top:number,color:number){
    this.wall(0,r).panel(a,b,base,top,color)
    this.wall(0,l,-1).panel(-b,-a,base,top,color)
    this.wall(a,0,0,1).panel(l,r,base,top,color)
    this.wall(b,0,0,-1).panel(-r,-l,base,top,color)
    this.flat(a,b,l,r,top,trim)
  }
}

// s increases to the right as seen from outside, d towards the viewer.
export class Wall {
  constructor(readonly site:Site,readonly x:number,readonly z:number,
    readonly dx:number,readonly dz:number){}
  p(s:number,y:number,d=0):Point{return [this.x+s*this.dx-d*this.dz,y,this.z+s*this.dz+d*this.dx]}
  panel(a:number,b:number,lo:number,hi:number,c:number,d=0,batch=this.site.shell){
    batch.quad(this.p(a,lo,d),this.p(b,lo,d),this.p(b,hi,d),this.p(a,hi,d),c)
  }
  pane(a:number,b:number,lo:number,hi:number,c=blue,d=0){
    this.panel(a,b,lo,hi,c,d,this.site.glass)
  }
  // Projecting surrounds and canopies. Omit the face against the wall.
  lip(a:number,b:number,lo:number,hi:number,c:number,d:number,back=0){
    this.panel(a,b,lo,hi,c,d)
    for(const x of [a,b])this.site.shell.quad(this.p(x,lo,back),this.p(x,lo,d),this.p(x,hi,d),this.p(x,hi,back),c)
    for(const y of [lo,hi])this.site.shell.quad(this.p(a,y,back),this.p(b,y,back),this.p(b,y,d),this.p(a,y,d),c)
  }
  canopy(a:number,b:number,y:number,depth:number,n:number){
    this.lip(a,b,y,y+.2,steel,depth)
    this.panel(a+.07,b-.07,y+.045,y+.11,pearl,depth+.025,this.site.lights)
    for(let i=0;i<n;i++){
      const s=a+(i+.5)*(b-a)/n
      this.site.shell.beam(this.p(s,y-.04,.035),this.p(s,y-.04,depth-.08),.09,.12,ink)
      if(this.site.detail)this.site.shell.beam(this.p(s,y+.21,depth-.12),this.p(s,y+1.53,.1),.054,.054,trim)
    }
  }
}

// Purpose-drawn capitals in a 7 × 10 grid, with an open counter in each P.
const glyphs=[
  [[0,0],[0,10],[1.7,10],[1.7,5.6],[5.3,10],[7.3,10],[3.6,5.5],[7.4,0],[5.3,0],[2.5,4.2],[1.7,3.3],[1.7,0]],
  [[0,0],[2.6,10],[4.8,10],[7.5,0],[5.7,0],[5,2.4],[2.3,2.4],[1.7,0]],
  [[0,0],[0,10],[1.8,10],[3.7,4.7],[5.6,10],[7.4,10],[7.4,0],[5.8,0],[5.8,6.6],[4.2,2.5],[3.2,2.5],[1.6,6.6],[1.6,0]],
  [[0,0],[0,10],[4.6,10],[6.2,9.3],[7,7.8],[7,5.8],[6.1,4.3],[4.5,3.7],[1.75,3.7],[1.75,0]],
  [[0,0],[0,10],[1.8,10],[1.8,0]]
].map((outline,i)=>{
  const hole=i===1?[[2.7,4],[4.65,4],[3.6,8]]:i===3?[[1.75,5.3],[4.2,5.3],[5.2,6.1],[5.2,7.6],[4.2,8.4],[1.75,8.4]]:[]
  const points=[...outline,...hole].map(([x,y])=>new Vector2(x/10,y/10))
  return {points,faces:ShapeUtils.triangulateShape(points.slice(0,outline.length),hole.length?[points.slice(outline.length)]:[])}
})
export function sign(w:Wall,x:number,y:number,h:number,d:number){
  const m=w.site.lights
  for(const [i,k] of [0,1,2,3,3,4].entries()){
    const n=m.p.length/3,{points,faces}=glyphs[k]
    for(const p of points)m.vertex(w.p(x+h*(i*.91+p.x-2.37),y+h*p.y,d),0xf6fcff)
    for(const [a,b,c] of faces)m.i.push(n+a,n+b,n+c)
  }
}

// Full-height glazing occupies the opening itself. Stone piers meet it at
// the edges, so a moving tram never sees a second shop face through the glass.
export function shops(w:Wall,a:number,b:number,n:number,sill:number,top:number,entry=-1){
  const step=(b-a)/n
  for(let i=0;i<n;i++){
    const l=a+i*step,r=l+step,x=(l+r)/2,door=i===entry
    const u=l+.28,v=r-.28,y=door?Math.min(top-1.1,sill+2.9):top-.75
    w.panel(l,u,8,top,stone)
    w.panel(v,r,8,top,stone)
    w.panel(u,v,8,sill,ink)
    w.pane(u,v,sill,y,door?0x4b6061:[0x607786,0x596975,0x7b8380][i%3])
    w.panel(u,v,y,y+.19,ink)
    w.pane(u,v,y+.19,top,smoke)
    w.panel(x-.055,x+.055,sill,top,ink,.055)
    if(door){
      for(const s of [-1,1]){
        const post=x+s*step*.25
        w.lip(post-.05,post+.05,sill,y,steel,.115)
        w.panel(x+s*.18-.035,x+s*.18+.035,sill+1,sill+1.68,trim,.12)
      }
      w.panel(u+.06,v-.06,sill+1.22,sill+1.29,pearl,.08,w.site.lights)
    }else if(w.site.detail){
      const c=[0xc88555,0xd7b985,0x6a8f88,0xb85e50][i%4]
      w.panel(u+.15,x-.36,sill+.67,sill+2.18,c,.034,w.site.lights)
      w.panel(u+.34,x-.55,sill+1.8,sill+1.93,pearl,.065,w.site.lights)
      w.panel(x+.24,v-.18,y-.4,y-.32,pearl,.07,w.site.lights)
    }
  }
}
