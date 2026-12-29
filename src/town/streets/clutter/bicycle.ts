import type {Batch,Point} from '../../../render/mesh.js'

type At=(x:number,y:number,d?:number)=>Point
const rubber=0x15171a,black=0x202326,zinc=0x9aa1a1,steel=0x70787a

/** A thin tube with four flat sides and open ends. */
export function tube(m:Batch,a:Point,b:Point,r:number,color:number,end=r){
  const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],l=Math.hypot(x,y,z)||1,flat=Math.hypot(x,z)
  // Across the tube on the level, and the way that is left.
  const u:Point=flat>.02*l?[-z/flat,0,x/flat]:[1,0,0],v:Point=[(y*u[2]-z*u[1])/l,(z*u[0]-x*u[2])/l,(x*u[1]-y*u[0])/l]
  const ring=(p:Point,q:number)=>[0,1,2,3].map((i):Point=>{
    const c=Math.cos(i*Math.PI/2+.4)*q,s=Math.sin(i*Math.PI/2+.4)*q
    return [p[0]+u[0]*c+v[0]*s,p[1]+u[1]*c+v[1]*s,p[2]+u[2]*c+v[2]*s]
  })
  const from=ring(a,r),to=ring(b,end)
  for(let i=0;i<4;i++)m.quad(from[i],to[i],to[(i+1)%4],from[(i+1)%4],color)
}
/** A strip bent round an axle, such as a tyre, a rim or a mudguard. `d` is how far each edge lies from the middle of the wheel. */
function hoop(m:Batch,at:At,x:number,y:number,[r,d]:readonly [number,number],[q,e]:readonly [number,number],color:number,n:number,from=0,to=Math.PI*2){
  const point=(i:number,r:number,d:number)=>{const a=from+(to-from)*i/n;return at(x+r*Math.cos(a),y+r*Math.sin(a),d)}
  for(let i=0;i<n;i++)m.quad(point(i,r,d),point(i+1,r,d),point(i+1,q,e),point(i,q,e),color)
}

/** A town bicycle that has stood outside for some winters. `at` puts it in its place: ahead, up and to the right. */
export function bicycle(m:Batch,at:At,seed:number,paint:number){
  const low=!!(seed&16),y=.34
  for(const x of [-.51,.53]){
    for(const s of [-1,1])hoop(m,at,x,y,[.338,0],[.307,s*.016],rubber,18)
    hoop(m,at,x,y,[.31,.004],[.29,.004],zinc,18)
    for(let i=0;i<8;i++){
      const a=i*Math.PI/8+.1,c=Math.cos(a),s=Math.sin(a),w=.0016
      m.quad(at(x+.295*c-w*s,y+.295*s+w*c),at(x+.295*c+w*s,y+.295*s-w*c),at(x-.295*c+w*s,y-.295*s-w*c),at(x-.295*c-w*s,y-.295*s+w*c),zinc)
    }
    tube(m,at(x,y,-.05),at(x,y,.05),.021,steel)
  }
  const crank:[number,number]=[-.08,.29],seat:[number,number]=[-.205,.79],head:[number,number]=[.372,.83],neck:[number,number]=[.402,.7]
  tube(m,at(...crank),at(...seat),.016,paint)
  tube(m,at(...crank),at(...neck),.018,paint)
  tube(m,low?at(-.142,.54):at(-.196,.755),low?at(.392,.755):at(.378,.8),.015,paint)
  tube(m,at(...neck),at(...head),.021,paint)
  for(const s of [-1,1]){
    m.wire(at(-.51,y,s*.05),at(crank[0],crank[1],s*.03),.009,paint)
    m.wire(at(-.51,y,s*.05),at(seat[0]+.01,seat[1]-.04,s*.016),.008,paint)
    // A fork has a blade on each side of its wheel.
    m.wire(at(.405,.69,s*.034),at(.53,y,s*.05),.012,paint)
    m.wire(at(-.51,y,s*.055),at(-.6,.725,s*.05),.004,steel)
    tube(m,at(.31,1.035,s*.03),at(.29,1.05,s*.2),.011,zinc)
    tube(m,at(.29,1.05,s*.2),at(.165,1.03,s*.285),.015,black)
    const foot=s*.115
    m.wire(at(crank[0],crank[1],s*.05),at(crank[0]+foot,crank[1]+s*.115,s*.07),.009,zinc)
    m.quad(at(crank[0]+foot-.045,crank[1]+s*.115,s*.075),at(crank[0]+foot+.045,crank[1]+s*.115,s*.075),at(crank[0]+foot+.045,crank[1]+s*.115,s*.16),at(crank[0]+foot-.045,crank[1]+s*.115,s*.16),black)
  }
  // Mudguards, the carrier and the guard over the chain.
  hoop(m,at,-.51,y,[.358,-.026],[.358,.026],black,8,.05,3.25)
  hoop(m,at,.53,y,[.358,-.026],[.358,.026],black,6,.75,3.05)
  for(const s of [-1,0,1])m.wire(at(-.79,.728,s*.055),at(-.3,.735,s*.055),.006,steel)
  m.quad(at(-.79,.727,-.055),at(-.77,.727,-.055),at(-.77,.727,.055),at(-.79,.727,.055),steel)
  m.quad(at(-.55,.375,.052),at(-.02,.365,.052),at(.02,.255,.052),at(-.55,.31,.052),black)
  // Saddle, stem and lamps.
  tube(m,at(...seat),at(-.23,.9),.012,zinc)
  const top=.945,wide=[[-.36,.075],[-.25,.082],[-.08,.02]] as const
  for(let i=1;i<3;i++){
    const [a,p]=wide[i-1],[b,q]=wide[i]
    m.quad(at(a,top,-p),at(b,top-.01*i,-q),at(b,top-.01*i,q),at(a,top,p),black)
    for(const s of [-1,1])m.quad(at(a,top,s*p),at(b,top-.01*i,s*q),at(b,top-.055,s*q*.5),at(a,top-.06,s*p*.6),black)
  }
  m.quad(at(-.36,top,-.075),at(-.36,top,.075),at(-.36,top-.06,.045),at(-.36,top-.06,-.045),black)
  tube(m,at(...head),at(.32,1.03),.014,zinc)
  tube(m,at(.4,.87),at(.455,.865),.03,black,.034)
  m.quad(at(.456,.84,-.025),at(.456,.84,.025),at(.456,.89,.025),at(.456,.89,-.025),0xe6e8e2)
  m.quad(at(-.862,.45,-.03),at(-.862,.45,.03),at(-.862,.52,.03),at(-.862,.52,-.03),0xa32018)
  if(seed&32){
    // A basket of wire in front.
    const rim=(y:number,k:number,i:number)=>at(.42+(i===1||i===2?.27:0)*k,y,(i<2?-1:1)*.17*k)
    for(let i=0;i<4;i++){
      m.wire(rim(1.03,1,i),rim(1.03,1,(i+1)%4),.006,black)
      m.wire(rim(.92,.93,i),rim(.92,.93,(i+1)%4),.003,black)
      m.wire(rim(1.03,1,i),rim(.82,.85,i),.004,black)
    }
    m.quad(rim(.82,.85,0),rim(.82,.85,1),rim(.82,.85,2),rim(.82,.85,3),0x4a3b2c)
  }
}
