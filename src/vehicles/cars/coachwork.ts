import * as T from 'three'

// The body of a car as one mesh: pressed sides with open wheel arches, a cabin of glass and alloy wheels.
// White surfaces take the paint of the car. The front faces -z.
export type P=readonly [number,number,number]
export const glazing=0x1c262d,alloy=0xa9b0b4,chrome=0x8d9498,lens=0xe9eff2,tailLamp=0x86121a
export const driverSkin=0xaa836b,driverShirts=[0xa25732,0x33746d,0x345698] as const
const white=0xffffff,rubber=0x15171b,dark=0x202328

export interface Coachwork {
  /** Half length, half width, and the heights of the window line and the roof. */
  l:number,w:number,belt:number,roof:number
  /** Along the car: the foot and the head of the windscreen, the head and the foot of the rear window. */
  foot:number,front:number,back:number,tail:number
  /** Heights of the bonnet at the nose and of the rear edge. */
  nose:number,deck:number
  axles:readonly [number,number],r:number,clear:number
  /** Lamps across the whole width, rails on the roof, dark plastic round the arches, or a taxi light. */
  bar?:true,rails?:true,clad?:true,taxi?:true,van?:true
}
// Four colours, five whites and seven shades from silver to charcoal.
export const carColours=[0x18202b,0xe3e4df,0x454954,0x620e12,0x235786,0xf5f4ec,0x184637,0xf0f0ec,
  0xb9935e,0x686f76,0xb7babe,0xe3e2da,0x20344a,0x767d82,0x222428,0xe3e4df]
const estate:Coachwork={l:2.33,w:.89,belt:.97,roof:1.49,foot:-1.26,front:-.4,back:1.84,tail:2.24,nose:.75,deck:1,axles:[-1.47,1.42],r:.34,clear:.18,rails:true}
export const coachworks:readonly Coachwork[]=[
  {l:1.93,w:.84,belt:.93,roof:1.49,foot:-1.13,front:-.46,back:1.37,tail:1.77,nose:.73,deck:.95,axles:[-1.22,1.21],r:.31,clear:.19},
  {l:2.28,w:.9,belt:1.12,roof:1.74,foot:-1.36,front:-.47,back:1.72,tail:2.22,nose:.92,deck:1.07,axles:[-1.47,1.41],r:.37,clear:.25,rails:true,clad:true},
  {l:2.31,w:.89,belt:.95,roof:1.4,foot:-1.24,front:-.36,back:.69,tail:1.62,nose:.73,deck:1.01,axles:[-1.46,1.42],r:.34,clear:.18,bar:true},
  estate,
  {l:2.29,w:.89,belt:1.1,roof:1.96,foot:-1.51,front:-.86,back:2.02,tail:2.17,nose:.92,deck:1.1,axles:[-1.46,1.43],r:.34,clear:.21,van:true},
  {...estate,taxi:true},
  {l:2.16,w:.86,belt:.89,roof:1.455,foot:-1.09,front:-.69,back:.93,tail:1.24,nose:.79,deck:.93,axles:[-1.36,1.31],r:.31,clear:.2},
]

/** Where a pair of lamps shines: height, half the distance between them, metres from the middle, how far they turn to the side, and their size as shares of .3 by .17 m. */
export type Lamps=readonly [y:number,x:number,z:number,turn:number,wide:number,high:number]
export interface Lights {front:Lamps;back:Lamps}
/** Where the lamps of a car are. */
export const carLights=({l,w,nose,deck}:Coachwork):Lights=>({
  front:[nose*.86+.012,w-.33,l+.012,.3,1.07,.34],
  // Leave the curved ends of the lens visible even with night glare.
  back:[deck*.84+.017,w*.61,l-.005,.22,.71,.19],
})
/** Wheels of a body: along it, half the width at the tyre, the radius, and whether they are steel ones. */
export interface Wheels {axles:readonly number[];x:number;r:number;steel:boolean}

export const carWheels=({axles,w,r}:Coachwork):Wheels=>({axles,x:w-.012,r,steel:false})

/** Which body a car has, by chance. Hatchbacks and estates are common, with occasional taxis, tall vans and older saloons. */
const common=[0,3,1,2,0,3,1,2,6,4,0,1,3,6,4,5]
export const bodyOf=(chance:number)=>common[chance%common.length]

const mix=(a:number,b:number,u:number)=>a+(b-a)*u
const clamp=(u:number)=>Math.max(0,Math.min(1,u))

export class Press {
  private readonly p:number[]=[]
  private readonly n:number[]=[]
  private readonly c:number[]=[]
  /** Where a point lies on a number plate. Everything else has -1. */
  private readonly u:number[]=[]
  private readonly i:number[]=[]
  private readonly ink=new T.Color()
  /** A sheet through rows of points, smooth all over. A square may be left out, or have a colour of its own by its column. */
  sheet(rows:readonly (readonly P[])[],color:number,keep:(column:number,row:number)=>boolean=()=>true){
    const base=this.p.length/3,wide=rows[0].length,points=rows.flat(),normals=points.map(()=>new T.Vector3())
    const a=new T.Vector3(),b=new T.Vector3(),index:number[]=[]
    for(let r=1;r<rows.length;r++)for(let k=1;k<wide;k++){
      const q=[(r-1)*wide+k-1,(r-1)*wide+k,r*wide+k,r*wide+k-1]
      for(const [u,v,w] of [[q[0],q[1],q[2]],[q[0],q[2],q[3]]]){
        const o=points[u],s=points[v],t=points[w]
        a.set(s[0]-o[0],s[1]-o[1],s[2]-o[2]);b.set(t[0]-o[0],t[1]-o[1],t[2]-o[2]);a.cross(b)
        if(a.lengthSq()<1e-14)continue
        for(const j of [u,v,w])normals[j].add(a)
        if(keep(k-1,r-1))index.push(base+u,base+v,base+w)
      }
    }
    this.ink.set(color)
    points.forEach((q,j)=>{
      const m=normals[j].normalize()
      this.p.push(...q);this.n.push(m.x,m.y,m.z);this.c.push(this.ink.r,this.ink.g,this.ink.b);this.u.push(-1,-1)
    })
    this.i.push(...index)
  }
  /** Both sides of the car from one. */
  pair(rows:readonly (readonly P[])[],color:number,keep?:(column:number,row:number)=>boolean){
    this.sheet(rows,color,keep)
    this.sheet(rows.map(row=>row.map(([x,y,z]):P=>[-x,y,z])).reverse(),color,keep&&((k,r)=>keep(k,rows.length-2-r)))
  }
  /** A flat outline, seen from the side of its normal when it runs anticlockwise. */
  face(points:readonly P[],color:number,plate?:readonly (readonly [number,number])[]){
    const [a,b,c]=points.map(q=>new T.Vector3(...q)),m=b.sub(a).cross(c.sub(a)).normalize(),base=this.p.length/3
    this.ink.set(color)
    points.forEach((q,j)=>{
      this.p.push(...q);this.n.push(m.x,m.y,m.z);this.c.push(this.ink.r,this.ink.g,this.ink.b);this.u.push(...plate?.[j]??[-1,-1])
    })
    for(let j=2;j<points.length;j++)this.i.push(base,base+j-1,base+j)
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,color:number,yaw=0){
    const s=Math.sin(yaw),c=Math.cos(yaw),at=(u:number,v:number,q:number):P=>[x+u*w/2*c+q*d/2*s,y+v*h/2,z-u*w/2*s+q*d/2*c]
    const low=[at(-1,-1,1),at(1,-1,1),at(1,-1,-1),at(-1,-1,-1)]
    low.forEach((q,i)=>{
      const next=low[(i+1)%4]
      this.face([q,next,[next[0],next[1]+h,next[2]],[q[0],q[1]+h,q[2]]],color)
    })
    this.face([at(-1,1,1),at(1,1,1),at(1,1,-1),at(-1,1,-1)],color)
    this.face([at(-1,-1,-1),at(1,-1,-1),at(1,-1,1),at(-1,-1,1)],color)
  }
  ball(x:number,y:number,z:number,w:number,h:number,d:number,color:number){
    this.sheet(Array.from({length:5},(_,i)=>{
      const a=i*Math.PI/4
      return Array.from({length:9},(_,k):P=>[x-w*Math.sin(a)*Math.sin(k*Math.PI/4),y+h*Math.cos(a),z+d*Math.sin(a)*Math.cos(k*Math.PI/4)])
    }),color)
  }
  wheel(z:number,x:number,r:number,side:number){
    const point=(a:number,q:number,d:number):P=>[side*(x+d),r+q*r*Math.sin(a),z-side*q*r*Math.cos(a)]
    const ring=(q:number,d:number,n=20)=>Array.from({length:n},(_,i)=>point(i*Math.PI*2/n,q,d))
    const closed=(row:P[])=>[...row,row[0]]
    const bead=closed(ring(.75,0)),hub:P[]=[]
    this.sheet([closed(ring(1,-.2)),closed(ring(1,-.031)),bead],rubber)
    this.sheet([bead,closed(ring(.59,-.034))],chrome)
    // The rim hides the perimeter of the disc. Its flats cover the opening.
    this.face(ring(.65,-.034,8),dark)
    for(let i=0;i<5;i++){
      const a=i*Math.PI*.4,half=Math.PI/10
      const left=point(a-half,.225,.021),right=point(a+half,.225,.021)
      hub.push(left,right)
      // Each spoke runs from a flat of the hub to the tyre bead.
      this.sheet([[point(a-.18,.69,-.015),bead[i*4],point(a+.18,.69,-.015)],
        [left,point(a,.225*Math.cos(half),.021),right]],alloy)
    }
    this.face(hub,chrome)
  }
  geometry(){
    const g=new T.BufferGeometry()
    for(const [name,row] of [['position',this.p],['normal',this.n],['color',this.c]] as const)g.setAttribute(name,new T.Float32BufferAttribute(row,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.u,2))
    g.setIndex(this.i)
    return g
  }
}

const archRadius=({r,clad}:Coachwork)=>r+(clad?.09:.055)

/** Up one side of the body at a place along it, from the lower edge over the window line to the middle of the car. */
function section(car:Coachwork,z:number,arch:boolean):P[]{
  const {l,w,belt,foot,tail,nose,deck,axles,r,clear}=car
  // The ends are round, seen from above and from the side.
  const near=clamp((l-Math.abs(z))/.41),round=Math.sqrt(1-(1-near)**2)
  const front=clamp((z+l)/(foot+l)),rear=clamp((l-z)/(l-tail))
  const high=(z<foot?mix(nose,belt,1-(1-front)**1.8):z>tail?mix(deck,belt,rear):belt)*(.94+.06*round)
  const archDistance=Math.min(...axles.map(a=>Math.abs(a-z)))
  const flare=.034*clamp(1-(archDistance/(r+.29))**2)
  const half=w*(.75+.25*round)+flare
  const R=archRadius(car)
  let low=clear+.09*(1-round)
  if(arch&&archDistance<=R+1e-6)low=Math.max(low,r+Math.sqrt(Math.max(0,R*R-archDistance*archDistance)))
  // Press the lower edge out into a rolled lip. Ease it back into the
  // sill at the feet of the arch, including the short vertical ends.
  const roll=clamp((R+.08-archDistance)/.08)
  const up=(u:number)=>mix(low,high,u)
  // Roll the shoulder in one direction so the panel gaps follow a smooth arc.
  const waist=clamp((high-low)/.49),ridge=high-.135*waist
  return [[half-.07+.055*roll,low],[half-.024+.03*roll,up(.19)],[half,ridge-.085*waist],[half-.007*waist,ridge],
    [half-.033,high-.064*waist],[half-.084,high-.007],[half*.63,high+.022],[0,high+.033]]
    .map(([x,y]):P=>[x,y,z-Math.sign(z)*.095*(x/w)**2*(1-near)**2])
}

/** Half the outline of the cabin at a share of its height, from the middle of the windscreen to the middle of the rear window. */
function cabin(car:Coachwork,u:number,inset=0,lift=0):P[]{
  const {w,belt,roof,foot,front,back,tail}=car,y=mix(belt-.056,roof-.045,u)+lift
  const x=mix(w-.1,w-(car.van?.134:car.rails?.205:.265),u**1.24)-inset,a=mix(foot-.03,front,u)+inset*1.6-.046*Math.sin(u*Math.PI),b=mix(tail+.03,back,u)-inset*1.6+.055*Math.sin(u*Math.PI),m=car.van?.08:(a+b)/2
  // The sill kicks up at the quarter window and the roof rolls down at the corners.
  const kick=car.rails?.038:car.bar?.079:.056
  return [[0,a-.105],[x*.55,a-.072],[x-.083,a+.044],[x-.039,a+.112],[x+.009,m-.036],[x+.009,m+.052],[x-.009,b-.34],[x-.038,b-.13],[x-.13,b-.015],[car.van?.085:x*.55,b+.052],[0,b+.078]]
    .map(([q,z]):P=>{
      const end=clamp((z-m)/(b-m)),roll=clamp(Math.abs((z-m)/(b-m)))
      const crown=(.039*roll**3+.026*(q/x)**3)*u*clamp(1-lift/.056)
      return [q,y+kick*end**2*(1-u)-crown,z]
    })
}

const cabinRows=(car:Coachwork)=>[1,.75,.5,.25,0].map(u=>cabin(car,u))
// Both the steel and its complementary glass use this grid. The van's
// two rear lights occupy the middle half of each cargo door.
const pillars=(car:Coachwork)=>(k:number,row:number)=>car.van?
  row===0||k===2||k>=5&&!(k===8&&(row===1||row===2)):k===2||k===7||k===6&&!car.rails
/** The narrow strip between the side windows. */
const DOOR=4
/** The windows of a car, to see through. */
export function coachGlass(car:Coachwork){
  const m=new Press(),pillar=pillars(car)
  m.pair(cabinRows(car),white,(k,row)=>k!==DOOR&&!pillar(k,row))
  return m.geometry()
}
/** What the windows show: the dashboard, the seats, and the driver on the left. */
function inside(m:Press,{w,belt,roof,foot,front,tail,back}:Coachwork,driven:boolean){
  const seat=Math.max(foot+.98,front+.4),low=belt+.05,high=Math.min(.42,roof-belt-.14),x=w*.44
  m.box(0,low,(foot+tail)/2,2*w-.49,.03,tail-foot-.36,0x101217)
  m.box(0,roof-.07,(front+back)/2,2*w-.72,.02,back-front-.26,0x36393b)
  m.box(0,low+.05,foot+.39,2*w-.52,.075,.29,dark)
  for(const s of [-1,1])for(const z of back-seat>.5?[seat,Math.min(seat+.86,back-.1)]:[seat]){
    if(!driven){
      // A sloping back with rounded shoulders and a padded head restraint.
      // Close each section at the back, where the rear glass exposes it.
      const cushion=(lowEnd:number,top:number,w:number,d:number,shade:number)=>{
        const sides=lowEnd<0?5:6
        const ring=(t:number,scale:number)=>Array.from({length:sides},(_,i):P=>{
          const a=i*2*Math.PI/sides
          return [s*x+w*scale*Math.sin(a),low+high*t,z+.09*t-d*scale*Math.cos(a)]
        })
        const lower=ring(lowEnd,1),upper=ring(top,.79)
        m.sheet([[...lower,lower[0]],[...upper,upper[0]]],shade)
        m.face(upper,shade)
      }
      cushion(-.03,.62,.25,.082,0x26282a)
      cushion(.62,.91,.135,.064,0x373a3d)
      continue
    }
    m.box(s*x,low+high*.3,z,.44,high*.6,.11,0x34353a)
    m.box(s*x,low+high*.78,z+.02,.24,high*.28,.08,0x34353a)
  }
  if(!driven)return
  const shirt=driverShirts[roof>1.5?0:roof<1.46?1:2],skin=driverSkin
  m.ball(-x,low+high*.21,seat-.16,.225,high*.4,.135,shirt)
  const hub=low+Math.min(.055,high*.71-.2)
  for(const s of [-1,1]){
    m.box(-x+s*.15,hub+.063,seat-.34,.088,.085,.31,shirt)
    m.ball(-x+s*.15,hub+.075,seat-.531,.038,.053,.046,skin)
  }
  // The face sits forward of the headrest, clear of the roof even in the coupe.
  const z=seat-.213,y=low+high*.71,h=Math.min(.124,high*.31)
  const oval=(up:number,r:number,d:number,forward=0)=>Array.from({length:9},(_,i):P=>{
    const a=i*Math.PI/4
    return [-x-r*Math.sin(a),y+h*up,z+d*Math.cos(a)-forward]
  })
  m.sheet([oval(.76,.074,.079),oval(.16,.095,.102),oval(-.48,.083,.086,.013),
    oval(-.85,.052,.059,.03),oval(-.93,.047,.05),oval(-1.6,.062,.059)],skin)
  const hair=roof<1.47?0x694837:0x342825
  m.sheet([oval(1.09,0,0),oval(.92,.077,.085),oval(.54,.101,.109),
    oval(.25,.099,.098,-.009).map(([u,v,w]):P=>[u,v+.061*Math.cos((w-z)*14+1.4),w])],hair)
  for(const s of [-1,1]){
    const line=(up:number,r:number,t:number,colour:number)=>{
      const point=(u:number,v:number):P=>[-x+s*.036+u,y+h*up+v,z-.104+s*.36*u]
      m.face([point(-r,-t),point(-r,t),point(r,t),point(r,-t)],colour)
    }
    line(.09,.016,.005,0x352220)
    line(.23,.021,.004,hair)
    m.face([[-x+s*.015,y-.018,z-.104],[-x,y+.018,z-.106],[-x,y-.024,z-.126]],0xc28b6c)
  }
  m.face([[-x-.021,y-h*.39,z-.098],[-x,y-h*.345,z-.106],[-x+.021,y-h*.39,z-.098],[-x,y-h*.42,z-.106]],0x774035)
  // Diagonal belt from the driver's left shoulder down to the centre buckle.
  m.sheet([[-.17,.41,-.239],[-.103,.36,-.279],[.1,.04,-.3]].map(([u,v,q])=>
    [-.022,.022].map((k):P=>[-x+u+k,low+high*v+k*.6,seat+q])),rubber)
  const rim=(radius:number)=>Array.from({length:13},(_,i):P=>{
    const a=i*Math.PI/6,h=radius*Math.cos(a)
    return [-x+radius*Math.sin(a),hub+h,seat-.5-.42*h]
  })
  m.sheet([rim(.18),rim(.155)],rubber)
}

/** `driven` leaves out the wheels, which are drawn apart, and shows who sits inside. */
export function coachwork(car:Coachwork,driven=false){
  const m=new Press(),{l,w,belt,roof,foot,front,back,tail,nose,deck,axles,r,clear}=car
  const R=archRadius(car),footing=R+.032
  // Sides, bonnet and boot. The lower edge runs over the wheels.
  const cuts:[number,boolean][]=[]
  for(const d of [0,.064,.21,.41])cuts.push([-l+d,true],[l-d,true])
  for(const a of axles){
    cuts.push([a-footing,false],[a+footing,false])
    for(let i=0;i<=10;i++)cuts.push([a-R*Math.cos(i*Math.PI/10),true])
  }
  for(const z of [foot,(foot+tail)/2,tail])if(axles.every(a=>Math.abs(z-a)>footing))cuts.push([z,true])
  cuts.sort((a,b)=>a[0]-b[0])
  const sections=cuts.map(([z,arch])=>section(car,z,arch))
  m.pair(sections,white)
  for(const [row,end] of [[sections[0],-1],[sections[sections.length-1],1]] as const){
    // The bumper wraps round the corners. The bonnet shares its last row.
    const corners=row.slice(0,6).map(([x,y,z],i):P[]=>{
      const inset=[.03,0,.012,.008,.021,0][i]
      return [[0,y,end*(l-inset)],[row[6][0],y,end*(l-.038-inset)],[x,y,z]]
    })
    corners.push([row[7],row[6],row[5]])
    // The lowest part takes the stones of the road and has no paint.
    const lip=corners.slice(0,2),upper=corners.slice(1)
    m.pair(end<0?lip.reverse():lip,dark)
    m.pair(end<0?upper.reverse():upper,white)
  }
  // Floor and wheel houses.
  m.box(0,clear+.1,0,2*w-.36,.12,2*l-.5,rubber)
  for(const a of axles){
    // They stay under the bonnet of a low car.
    const top=Math.min(r+R+.02,...[-R,R].map(d=>section(car,a+d,false)[6][1]-.04)),foot=r-R+.22
    m.box(0,(top+foot)/2,a,2*w-.42,top-foot,2*R+.02,rubber)
    // Fold the real panel edge into the well. The wider plastic
    // surrounds turn in further, leaving the same clearance at the tyre.
    const inset=(r+.026)/R
    const opening=sections.filter((_,i)=>cuts[i][0]>=a-footing&&cuts[i][0]<=a+footing)
    m.pair(opening.map(([edge])=>{
      const [,y,z]=edge
      return [[w-.21,Math.min(y,r+(y-r)*inset),a+(z-a)*inset],edge]
    }),car.clad?dark:rubber)
    if(!driven)for(const s of [-1,1])m.wheel(a,w-.012,r,s)
  }
  // The sill follows the actual lower edge between the two wheel openings.
  const skirt=sections.filter((_,i)=>cuts[i][0]>=axles[0]+footing&&cuts[i][0]<=axles[1]-footing)
  m.pair(skirt.map(([[x,y,z]])=>[[x-.026,y-.025,z],[x+.018,y-.019,z],[x+.027,y+.035,z],[x+.008,y+.046,z]]),dark)
  // Glass all round, with painted pillars at the corners.
  const rows=cabinRows(car),pillar=pillars(car)
  inside(m,car,driven)
  m.pair(rows,dark,k=>k===DOOR)
  m.pair(rows,white,pillar)
  if(car.van){
    const seam=rows.map(row=>{
      const [,y,z]=row[10]
      return [[-.012,y,z+.004],[.012,y,z+.004]] as P[]
    })
    m.sheet(seam,dark)
    m.box(.084,belt+.15,tail+.104,.116,.044,.02,dark)
  }
  // Window seals follow the curvature of the glass, including the rear quarter.
  for(const u of [.101,.935])m.pair([cabin(car,u+.032,-.004),cabin(car,u,-.004)],rubber,k=>k>=3&&k<=(car.van?3:6))
  // The roof is a little wider than the glass.
  const crown=[cabin(car,1,Math.min(.2,(back-front-.5)*.25),.056),cabin(car,1,.05,.043),cabin(car,1,.004,.022),cabin(car,.965,-.006)]
  m.pair(crown,white)
  const top=crown[0]
  m.face([...top,...top.slice(1,-1).reverse().map(([x,y,z]):P=>[-x,y,z])].reverse(),white)
  if(car.taxi){
    m.box(0,roof+.017,.16,.41,.026,.16,rubber)
    m.box(0,roof+.049,.16,.36,.056,.125,0xffbd30)
  }
  if(!car.van){
    // An aerial like a fin.
    const from=back-.16
    for(const s of [-1,1])m.face([[0,roof+.05,from+.03],[s*.018,roof-.004,from-.1],[s*.022,roof-.004,from+.05]],rubber)
  }
  // Door seams, handles and mirrors.
  const hinge=Math.max(foot+.34,axles[0]+footing+.02)
  const base=rows[rows.length-1],post=(base[DOOR][2]+base[DOOR+1][2])/2
  const doors=car.roof>1.3?[hinge,post,axles[1]-footing-.02]:[hinge,.45]
  // At the doors the body is a straight span between its sampled cross sections.
  // Evaluating the arch flare afresh would put the seam inside that span.
  const panel=(z:number,i:number):P=>{
    const j=cuts.findIndex(([end])=>end>=z),a=sections[j-1][i],b=sections[j][i]
    const t=(z-a[2])/(b[2]-a[2])
    return [mix(a[0],b[0],t),mix(a[1],b[1],t),z]
  }
  for(const z of doors){
    const line=(d:number)=>Array.from({length:6},(_,i):P=>{
      const [x,y,along]=panel(z+d,i)
      return [x+.006,y,along]
    })
    m.pair([line(-.007),line(.007)],dark)
  }
  // The gaps round the bonnet, and where the bumpers meet the body.
  const shut=[-l+.13,-l+.3,(foot-l)/2,foot-.16,foot-.03]
  m.pair([-.0055,.0055].map(d=>shut.map((z):P=>{
    const [x,y,along]=panel(z,5)
    return [x+d-.012,y+.0065,along]
  })),dark)
  for(const [row,end] of [[sections[0],-1],[sections[sections.length-1],1]] as const){
    const line=(d:number)=>{
      const [x0,y0,z0]=row[1],[x1,y1,z1]=row[2],t=.45,y=mix(y0,y1,t)+d
      return [[0,y,end*(l+.001)],[row[6][0],y,end*(l-.037)],[mix(x0,x1,t)+.004,y,mix(z0,z1,t)+end*.004]] as P[]
    }
    m.pair(end<0?[line(.0045),line(-.0045)]:[line(-.0045),line(.0045)],dark)
  }
  for(const s of [-1,1]){
    for(const z of doors.slice(1)){
      const handle=z-.13,lip=panel(handle,3)[0]
      const line=(h:number,depth:number)=>[-.092,-.069,.069,.092].map((t):P=>[s*(lip+depth-.012*(t/.092)**4),belt-.129+h*(1-.55*(t/.092)**4),handle+t])
      m.sheet([line(.021,.006),line(-.024,.006)],dark)
      m.sheet([line(.015,.012),line(.009,.027),line(-.008,.023)],chrome)
    }
    // Black trim around the front pillar finishes at the mirror foot.
    const pillar=(offset:number)=>[0,.25,.5,.75,1].map(u=>{
      const [x,y,z]=cabin(car,u,-.003)[3]
      return [s*x,y,z+offset] as P
    })
    m.sheet([pillar(-.019),pillar(.007)],rubber)
    m.box(s*(w-.025),belt+.045,foot+.3,driven?.14:.09,.03,.06,dark)
    const mirror=(scale:number,z:number)=>Array.from({length:9},(_,i):P=>{
      const a=i*Math.PI/4,u=.099*Math.sin(a)*scale
      // Fold the mirrors against the side glass when parked.
      if(!driven)return [s*(w+.015-(z-.24)*.74),belt+.095+.063*Math.cos(a)*scale,foot+.4+u]
      return [s*(w+.074+u),belt+.095+.063*Math.cos(a)*scale+.1*u,foot+z-.18*u]
    })
    m.sheet([mirror(0,.211),mirror(.87,.24),mirror(1,.31)],white)
    m.sheet([mirror(1,.31),mirror(.85,.319)],rubber)
    m.face(mirror(.85,.318).slice(0,8),glazing)
    if(car.rails)m.box(s*(w-.3),roof+.03,(front+back)/2,.03,.03,back-front-.35,chrome)
  }
  // The face: slim lamps, a grille and a wide intake.
  const lamp=nose*.86
  for(const s of [-1,1]){
    const light=(u:number,v:number,depth:number):P=>[s*(w-.33+u),lamp+v+.09*u,-l-.006+depth+.093*u+.49*u*u]
    // A swept housing, a thin upper strip and two recessed lamps.
    const edge=(v:number,depth:number)=>[-.18,-.075,.045,.145,.225].map(u=>light(u,v*(1-2*u*u),depth))
    m.sheet([edge(.066,0),edge(-.07,0)],glazing)
    m.sheet([edge(.056,-.005),edge(.043,-.005)],lens)
    for(const centre of [-.091,.028]){
      const ring=(r:number,d:number)=>Array.from({length:9},(_,i)=>light(centre+r*Math.sin(i*Math.PI/4),-.012+r*Math.cos(i*Math.PI/4),d))
      m.sheet([ring(.036,-.007),ring(.029,-.005)],chrome)
      m.face(ring(.029,-.005).slice(0,8),lens)
    }
  }
  const intake=(y:number,width:number,h:number,colour:number)=>{
    const row=(v:number)=>[-1,-.82,0,.82,1].map((u):P=>{
      const x=u*width*(1-.09*v)
      return [x,y+v*h*(1-.46*u**6),-l-.013+.047*(x/w)**2]
    })
    m.sheet([row(1),row(-1)],colour)
  }
  intake(lamp-.014,w*.48,car.bar?.014:.058,car.bar?lens:dark)
  intake(clear+.19,w*.71,car.clad?.086:.072,dark)
  for(const offset of [-.032,.015])intake(clear+.19+offset,w*.64,.005,chrome)
  const plate=(s:number,y:number)=>{
    const z=s*(l+.024)
    m.box(0,y,z,.49,.119,.016,rubber)
    // The paint writes the number of each car on it.
    const at=[[0,0],[1,0],[1,1],[0,1]] as const
    m.face(at.map(([u,v]):P=>[s*(u-.5)*.468,y+(v-.5)*.102,z+s*.009]),0xe9ebe5,at)
  }
  plate(-1,clear+.33)
  // The tail.
  const red=deck*.84
  for(const s of [-1,1]){
    const strip=(h:number,lift:number)=>[.29,.49,.66,.76,.82].map((u):P=>[
      s*w*u,red+h*(1-.6*u)+.14*(u-.48),l+lift-.105*u*u-.64*Math.max(0,u-.65)])
    m.sheet([strip(.084,.014),strip(-.083,.014)],tailLamp)
    m.sheet([strip(.062,.019),strip(.033,.019)],0xeb4c32)
    m.sheet([strip(-.015,.018),strip(-.039,.018)],0xbf3526)
  }
  if(car.bar)m.box(0,red+.01,l,w*1.1,.045,.03,tailLamp)
  plate(1,red-.17)
  const valance=(u:number)=>[-.79,-.56,0,.56,.79].map((x):P=>[
    w*x,clear+.147+u*.061+.081*x*x,l+.014-.091*x*x-.44*Math.max(0,Math.abs(x)-.69)])
  m.sheet([valance(-1),valance(1)],dark)
  return m.geometry()
}
