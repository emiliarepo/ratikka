import * as T from 'three'
import {initialLevel} from '../../render/levels.js'

// The body of a car as one mesh: pressed sides with open wheel arches, a cabin of glass and alloy wheels.
// White surfaces take the paint of the car. The front faces -z.
export type P=readonly [number,number,number]
/** A point and which way the surface faces there. */
export type Spot=readonly [P,P]
export const glazing=0x1c262d,alloy=0xa9b0b4,chrome=0x8d9498,lens=0xe9eff2,tailLamp=0x86121a
export const driverSkin=0xaa836b,driverShirts=[0xa25732,0x33746d,0x345698] as const
/** Half the width of the strip that carries the gap between two panels in its middle, in metres. */
export const SEAM=.02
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
export const carColours=[0x18202b,0xd2d3cf,0x454954,0x620e12,0x235786,0xdcdbd4,0x184637,0xd8d8d4,
  0x8a7458,0x686f76,0xadb0b4,0xcfcec7,0x20344a,0x767d82,0x222428,0xd2d3cf]
/** What stands and drives on Finnish roads: grey, black and white, some dark blue, a red one now and then. */
const roadColours=[0x5b6065,0x17191b,0xd4d6d6,0x8b9093,0x1f3560,0x2b2e31,0xcfd0cd,0x74797c,0x111315,0xa4a8aa,0xd6d7d5,0x3a4148,0x6e1216,0x2a4a72,0x44484b,0xc6c8c8]
/** The paint of a car, by chance. */
export const colourOf=(chance:number)=>initialLevel.deep?roadColours[chance%roadColours.length]:carColours[chance%carColours.length]
const estate:Coachwork={l:2.33,w:.89,belt:.97,roof:1.49,foot:-1.26,front:-.4,back:1.84,tail:2.24,nose:.81,deck:1,axles:[-1.47,1.42],r:.34,clear:.18,rails:true}
export const coachworks:readonly Coachwork[]=[
  {l:1.93,w:.84,belt:.93,roof:1.49,foot:-1.13,front:-.46,back:1.37,tail:1.77,nose:.8,deck:.95,axles:[-1.22,1.21],r:.31,clear:.19},
  {l:2.28,w:.9,belt:1.12,roof:1.74,foot:-1.36,front:-.47,back:1.72,tail:2.22,nose:.99,deck:1.07,axles:[-1.47,1.41],r:.37,clear:.25,rails:true,clad:true},
  {l:2.31,w:.89,belt:.95,roof:1.4,foot:-1.24,front:-.36,back:.69,tail:1.62,nose:.79,deck:1.01,axles:[-1.46,1.42],r:.34,clear:.18,bar:true},
  estate,
  {l:2.29,w:.89,belt:1.1,roof:1.96,foot:-1.51,front:-.86,back:2.02,tail:2.17,nose:1,deck:1.1,axles:[-1.46,1.43],r:.34,clear:.21,van:true},
  {...estate,taxi:true},
  {l:2.16,w:.86,belt:.89,roof:1.455,foot:-1.09,front:-.69,back:.93,tail:1.24,nose:.81,deck:.93,axles:[-1.36,1.31],r:.31,clear:.2},
]

/** Where a pair of lamps shines: height, half the distance between them, metres from the middle, how far they turn to the side, and their size as shares of .3 by .17 m. */
export type Lamps=readonly [y:number,x:number,z:number,turn:number,wide:number,high:number]
export interface Lights {front:Lamps;back:Lamps}
/** Heights of the lamps. They sit below the shoulder, where the ends are upright. */
const lampFront=({nose}:Coachwork)=>nose*.8,lampBack=({deck}:Coachwork)=>deck*.8
/** Where the lamps of a car are. */
export const carLights=(car:Coachwork):Lights=>({
  front:[lampFront(car),car.w*.68,car.l+.006,.3,.8,.34],
  // Leave the curved ends of the lens visible even with night glare.
  back:car.van?[lampBack(car)+.045,car.w*.875,car.l-.05,.5,.3,.19]:[lampBack(car)+.012,car.w*.68,car.l-.012,.3,.62,.19],
})
/** Wheels of a body: along it, half the width at the tyre, the radius, and whether they are steel ones. */
export interface Wheels {axles:readonly number[];x:number;r:number;steel:boolean}

export const carWheels=({axles,w,r}:Coachwork):Wheels=>({axles,x:w-.012,r,steel:false})

/** Which body a car has, by chance. Hatchbacks and estates are common, with occasional taxis, tall vans and older saloons. */
const common=[0,3,1,2,0,3,1,2,6,4,0,1,3,6,4,5]
export const bodyOf=(chance:number)=>common[chance%common.length]
/** What one takes for the same from across a street: white, silver, light grey, dark grey, black, blue and red paint, and an estate with or without its taxi light. */
const alike=[2,4,0,1,5,4,0,2,4,1,0,3,6,5,3,1],kin=(shape:number)=>shape===5?3:shape
/** The region lies under a honeycomb, and each cell holds one of so many sets of looks. No look is in two sets. Cells with the same set are so far apart that
 * two cars within 7 m of each other never look the same, whichever tiles they are in. A cell is as wide as the least distance of two cars. */
const SETS=21,CELL=2.42
/** Shapes and paints in their ordinary shares, dealt out so that all sets hold about as many. */
const looks=(()=>{
  const found=new Map<number,(readonly [shape:number,paint:number])[]>(),sets=Array.from({length:SETS},():(readonly [number,number])[]=>[])
  for(const shape of common)for(const [i,paint] of roadColours.entries()){
    const key=kin(shape)*8+alike[i]
    found.set(key,[...found.get(key)??[],[shape,paint]])
  }
  for(const [,look] of [...found].sort((a,b)=>b[1].length-a[1].length||a[0]-b[0]))sets.reduce((a,b)=>b.length<a.length?b:a).push(...look)
  return sets
})()
/** The body and the paint of a car that waits at a place in the world. `chance` picks one of the looks that belong there. */
export function parkedLook(x:number,z:number,chance:number):{shape:number;paint:number}{
  // Round to the middle of a cell, in steps along two sides of the honeycomb.
  const r=z/(CELL*.75),q=x/(CELL*Math.sqrt(3)/2)-r/2,s=-q-r
  let i=Math.round(q),k=Math.round(r)
  const a=Math.abs(i-q),b=Math.abs(k-r),c=Math.abs(Math.round(s)-s)
  if(a>b&&a>c)i=-k-Math.round(s)
  else if(b>c)k=-i-Math.round(s)
  const set=looks[((i+17*k)%SETS+SETS)%SETS],[shape,paint]=set[chance%set.length]
  return {shape,paint}
}

/** These sculpted bodies stand on the floor of another shape, so traffic and parking know only that one: the electric crossover on the tall one,
 * an estate of fifteen years on the younger one, and a small round car on the hatchback. */
const guests:Readonly<Record<number,number>>={7:1,8:3,9:0}
/** Which sculpted body stands for a shape. */
export function sculptOf(shape:number,chance:number){
  if(shape===1)return chance>>>6&1?7:1
  if(shape===3)return chance>>>7&1?8:3
  return shape===0&&chance>>>7&1?9:shape
}
/** The shape in traffic whose place a sculpted body fills. */
export const shapeOf=(sculpt:number)=>guests[sculpt]??sculpt
/** How the sculpted bodies stand: on wheels that fill their arches, close to the ends of the car. Traffic and parking keep the plain axles. */
const stances:readonly Pick<Coachwork,'axles'|'r'>[]=[
  {axles:[-1.21,1.23],r:.315},
  {axles:[-1.45,1.34],r:.365},
  {axles:[-1.47,1.35],r:.335},
  {axles:[-1.47,1.35],r:.335},
  {axles:[-1.47,1.44],r:.35},
  {axles:[-1.47,1.35],r:.335},
  {axles:[-1.36,1.29],r:.3},
  {axles:[-1.47,1.38],r:.37},
  {axles:[-1.45,1.33],r:.32},
  {axles:[-1.23,1.24],r:.295},
]
const stood=stances.map((stance,i):Coachwork=>({...coachworks[shapeOf(i)],...stance}))
export const SCULPTS=stood.length
export const sizesOf=(sculpt:number)=>stood[sculpt]

const mix=(a:number,b:number,u:number)=>a+(b-a)*u
const clamp=(u:number)=>Math.max(0,Math.min(1,u))

export class Press {
  private readonly p:number[]=[]
  private readonly n:number[]=[]
  private readonly c:number[]=[]
  /** Where a point lies on a number plate, or 3 and how far across the gap between two panels. Everything else has -1. */
  private readonly u:number[]=[]
  private readonly i:number[]=[]
  get corners(){return this.i.length}
  private readonly ink=new T.Color()
  /** A sheet through rows of points, smooth all over. A square may be left out. It still bends its neighbours, unless they are `alone`. */
  sheet(rows:readonly (readonly P[])[],color:number,keep:(column:number,row:number)=>boolean=()=>true,alone=false,across?:readonly number[]){
    const base=this.p.length/3,wide=rows[0].length,points=rows.flat(),normals=points.map(()=>new T.Vector3())
    const a=new T.Vector3(),b=new T.Vector3(),index:number[]=[]
    for(let r=1;r<rows.length;r++)for(let k=1;k<wide;k++){
      const kept=keep(k-1,r-1)
      if(alone&&!kept)continue
      const q=[(r-1)*wide+k-1,(r-1)*wide+k,r*wide+k,r*wide+k-1]
      for(const [u,v,w] of [[q[0],q[1],q[2]],[q[0],q[2],q[3]]]){
        const o=points[u],s=points[v],t=points[w]
        a.set(s[0]-o[0],s[1]-o[1],s[2]-o[2]);b.set(t[0]-o[0],t[1]-o[1],t[2]-o[2]);a.cross(b)
        if(a.lengthSq()<1e-14)continue
        for(const j of [u,v,w])normals[j].add(a)
        if(kept)index.push(base+u,base+v,base+w)
      }
    }
    this.ink.set(color)
    points.forEach((q,j)=>{
      // The other half of the car mirrors this one, and the two meet without a crease.
      const m=(q[0]===0?normals[j].setX(0):normals[j]).normalize()
      this.p.push(...q);this.n.push(m.x,m.y,m.z);this.c.push(this.ink.r,this.ink.g,this.ink.b)
      if(across)this.u.push(3,across[Math.floor(j/wide)])
      else this.u.push(-1,-1)
    })
    this.i.push(...index)
  }
  /** Rows of points whose normals are known. `across` makes it the paint on both sides of a gap, from -1 to 1 for the rows. */
  laid(rows:readonly (readonly Spot[])[],color:number,across?:readonly number[]){
    const base=this.p.length/3,wide=rows[0].length,a=new T.Vector3(),b=new T.Vector3(),n=new T.Vector3()
    this.ink.set(color)
    rows.forEach((row,r)=>row.forEach(([p,m])=>{
      n.set(...m).normalize()
      this.p.push(...p);this.n.push(n.x,n.y,n.z);this.c.push(this.ink.r,this.ink.g,this.ink.b)
      if(across)this.u.push(3,across[r])
      else this.u.push(-1,-1)
    }))
    for(let r=1;r<rows.length;r++)for(let k=1;k<wide;k++){
      const [o,n0]=rows[r-1][k-1],s=rows[r-1][k][0],t=rows[r][k][0],q=[(r-1)*wide+k-1,(r-1)*wide+k,r*wide+k,r*wide+k-1].map(j=>base+j)
      a.set(s[0]-o[0],s[1]-o[1],s[2]-o[2]);b.set(t[0]-o[0],t[1]-o[1],t[2]-o[2])
      if(a.cross(b).dot(n.set(...n0))<0)q.reverse()
      // The middle of a fan is one point.
      const same=(i:number,j:number)=>[0,1,2].every(c=>Math.abs(this.p[q[i]*3+c]-this.p[q[j]*3+c])<1e-6)
      if(!same(0,1)&&!same(1,2))this.i.push(q[0],q[1],q[2])
      if(!same(2,3)&&!same(3,0))this.i.push(q[0],q[2],q[3])
    }
  }
  /** Both sides of the car from one. */
  pair(rows:readonly (readonly P[])[],color:number,keep?:(column:number,row:number)=>boolean,alone=false,across?:readonly number[]){
    this.sheet(rows,color,keep,alone,across)
    this.sheet(rows.map(row=>row.map(([x,y,z]):P=>[-x,y,z])).reverse(),color,keep&&((k,r)=>keep(k,rows.length-2-r)),alone,across)
  }
  /** The gap between two panels, along the middle of a strip of paint. The paint of phones has none. */
  gap(rows:readonly [readonly P[],readonly P[]],both=true){
    if(initialLevel.compact)return
    if(both)this.pair(rows,white,undefined,false,[-1,1])
    else this.sheet(rows,white,undefined,false,[-1,1])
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
  // The side is fullest at half height. A narrow step under the windows catches the sky and runs out at the lamps.
  return [[half-.07+.055*roll,low],[half-.024+.03*roll,up(.19)],[half,mix(ridge-.085*waist,mix(up(.19),ridge,.55),near)],[half-(.007+.005*near)*waist,ridge],
    [half-.033,mix(high-.064*waist,ridge+.018*waist,near)],[half-.084,high-.007],[half*.63,high+.022],[0,high+.033]]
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
  // The pillars turn away at the corners. Glass that followed them would squeeze the whole sky into its edge.
  m.pair(cabinRows(car),white,(k,row)=>k!==DOOR&&!pillar(k,row),true)
  return m.geometry()
}
const seats=({w,foot,front,belt,roof}:Coachwork)=>({
  seat:Math.max(foot+.98,front+.4),low:belt+.05,high:Math.min(.42,roof-belt-.14),x:w*.44,
})
/** The face sits forward of the headrest, clear of the roof even in the coupe. */
export function driverPlace(car:Coachwork){
  const {seat,low,high,x}=seats(car)
  return {x:-x,z:seat-.213,y:low+high*.71,h:Math.min(.124,high*.31)}
}
function driverHead(m:Press,car:Coachwork){
  const {z,y,h,x}=driverPlace(car),skin=driverSkin
  const oval=(up:number,r:number,d:number,forward=0)=>Array.from({length:9},(_,i):P=>{
    const a=i*Math.PI/4
    return [x-r*Math.sin(a),y+h*up,z+d*Math.cos(a)-forward]
  })
  m.sheet([oval(.76,.074,.079),oval(.16,.095,.102),oval(-.48,.083,.086,.013),
    oval(-.85,.052,.059,.03),oval(-.93,.047,.05),oval(-1.6,.062,.059)],skin)
  const hair=car.roof<1.47?0x694837:0x342825
  m.sheet([oval(1.09,0,0),oval(.92,.077,.085),oval(.54,.101,.109),
    oval(.25,.099,.098,-.009).map(([u,v,w]):P=>[u,v+.061*Math.cos((w-z)*14+1.4),w])],hair)
  for(const s of [-1,1]){
    const line=(up:number,r:number,t:number,colour:number)=>{
      const point=(u:number,v:number):P=>[x+s*.036+u,y+h*up+v,z-.104+s*.36*u]
      m.face([point(-r,-t),point(-r,t),point(r,t),point(r,-t)],colour)
    }
    line(.09,.016,.005,0x352220)
    line(.23,.021,.004,hair)
    m.face([[x+s*.015,y-.018,z-.104],[x,y+.018,z-.106],[x,y-.024,z-.126]],0xc28b6c)
  }
  m.face([[x-.021,y-h*.39,z-.098],[x,y-h*.345,z-.106],[x+.021,y-h*.39,z-.098],[x,y-h*.42,z-.106]],0x774035)
}

/** What the windows show: the dashboard, the seats, and the driver on the left. */
function inside(m:Press,car:Coachwork,driven:boolean){
  const {w,roof,foot,front,tail,back}=car,{seat,low,high,x}=seats(car)
  // The shelf shows its top and the ceiling its underside. Their light leans a little, because rain makes everything level gleam like the street.
  const flat=(y:number,from:number,to:number,half:number,up:number,color:number)=>
    m.laid([from,to].map(z=>[-half,half].map((x):Spot=>[[x,y,z],[0,up*.86,-.5]])),color)
  flat(low+.015,foot+.18,tail-.18,w-.245,1,0x101217)
  flat(roof-.08,front+.13,back-.13,w-.36,-1,0x232526)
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
      cushion(-.03,.62,.25,.082,0x191a1c)
      cushion(.62,.91,.135,.064,0x222426)
      continue
    }
    m.box(s*x,low+high*.3,z,.44,high*.6,.11,0x1f2023)
    m.box(s*x,low+high*.78,z+.02,.24,high*.28,.08,0x1f2023)
  }
  if(!driven)return
  const shirt=driverShirts[roof>1.5?0:roof<1.46?1:2],skin=driverSkin
  m.ball(-x,low+high*.21,seat-.16,.225,high*.4,.135,shirt)
  const hub=low+Math.min(.055,high*.71-.2)
  for(const s of [-1,1]){
    m.box(-x+s*.15,hub+.063,seat-.34,.088,.085,.31,shirt)
    m.ball(-x+s*.15,hub+.075,seat-.531,.038,.053,.046,skin)
  }
  // Diagonal belt from the driver's left shoulder down to the centre buckle.
  m.sheet([[-.17,.41,-.239],[-.103,.36,-.279],[.1,.04,-.3]].map(([u,v,q])=>
    [-.022,.022].map((k):P=>[-x+u+k,low+high*v+k*.6,seat+q])),rubber)
  const rim=(radius:number)=>Array.from({length:13},(_,i):P=>{
    const a=i*Math.PI/6,h=radius*Math.cos(a)
    return [-x+radius*Math.sin(a),hub+h,seat-.5-.42*h]
  })
  m.sheet([rim(.18),rim(.155)],rubber)
}

/** Goes round one end of the body. `at` is the place `t` metres from the middle, measured along the paint at a height, and `lift` off it.
 * `bends` are the places where the pressing turns. */
function around(sections:readonly (readonly P[])[],car:Coachwork,end:-1|1){
  // It ends where the wheel opening begins.
  const {w,axles}=car,arch=Math.abs(axles[end<0?0:1])+archRadius(car)+.031
  const near=(end<0?sections:[...sections].reverse()).filter(([[,,z]])=>end*z>arch)
  const contour=(y:number)=>{
    const row=near.map((outline):P=>{
      const above=outline.findIndex(p=>p[1]>=y),i=above<0?5:Math.max(1,Math.min(5,above)),p=outline[i-1],q=outline[i]
      const u=clamp((y-p[1])/(q[1]-p[1]))
      return [mix(p[0],q[0],u),mix(p[1],q[1],u),mix(p[2],q[2],u)]
    })
    const [[x,h,z]]=row,flat=z+end*.095*(x/w)**2
    return [[0,h,flat],[near[0][6][0],h,flat-end*.038],...row] as P[]
  }
  const at=(t:number,y:number,lift:number):P=>{
    const row=contour(y),side=Math.sign(t)||1
    let left=Math.abs(t)
    for(let i=1;;i++){
      const a=row[i-1],b=row[i],dx=b[0]-a[0],dz=b[2]-a[2],long=Math.hypot(dx,dz),u=Math.min(1,left/long)
      // Outwards is a quarter turn from the way along.
      if(left<=long||i===row.length-1)
        return [side*(mix(a[0],b[0],u)+Math.abs(dz)/long*lift),mix(a[1],b[1],u),mix(a[2],b[2],u)+end*dx/long*lift]
      left-=long
    }
  }
  const bends=(y:number)=>{
    let t=0
    return contour(y).map((p,i,row)=>t+=i?Math.hypot(p[0]-row[i-1][0],p[2]-row[i-1][2]):0)
  }
  return {at,bends}
}

type Strip=(from:number,to:number,low:(t:number)=>number,high:(t:number)=>number,color:number|'gap',lift?:number,n?:number)=>void
type At=ReturnType<typeof around>['at']

/** What gives a car its look: lamps that run round the corners, grille, intake, plates and plastic. */
function expression(m:Press,car:Coachwork,sections:readonly (readonly P[])[]){
  const {l,w,deck,clear}=car,slab=!!car.van,old=!car.van&&!car.rails&&!car.bar&&car.belt<.9
  for(const end of [-1,1] as const){
    const {at,bends}=around(sections,car,end)
    /** A strip over the paint between two heights, on either side of the middle unless it starts there. */
    const strip:Strip=(from,to,low,high,color,lift=.006,n=1)=>{
      const folds=bends((low(from)+high(from))/2),rows=Math.max(1,Math.ceil((high(to)-low(to))/.13))
      // The pressing turns a little further out or in at every height, and the strip has to turn with it.
      const place=(t:number,y:number)=>{
        const own=bends(y),far=Math.abs(t),i=Math.max(1,folds.findIndex(f=>f>=far)),u=clamp((far-folds[i-1])/(folds[i]-folds[i-1]))
        return at((far>folds[folds.length-1]?far:mix(own[i-1],own[i],u))*(Math.sign(t)||1),y,lift)
      }
      const cuts=[...Array.from({length:n+1},(_,i)=>mix(from,to,i/n)),...folds.filter(t=>t>from+.012&&t<to-.012)].sort((a,b)=>a-b)
      const along=cuts.filter((t,i)=>!i||t-cuts[i-1]>.012||t===to)
      for(const row of from?[along.map(t=>-t).reverse(),along]:[[...along.slice(1).map(t=>-t).reverse(),...along]]){
        const sheet=Array.from({length:rows+1},(_,i)=>row.map(t=>place(t,mix(high(Math.abs(t)),low(Math.abs(t)),i/rows))))
        if(end>0)sheet.reverse()
        if(color==='gap')m.gap([sheet[0],sheet[rows]],false)
        else m.sheet(sheet,color)
      }
    }
    const level=(y:number)=>()=>y
    // Bare plastic takes the stones of the road. Vans wear more of it.
    const plastic=clear+(slab?.33:car.clad?.24:.15)
    strip(0,w+.6,level(clear-.05),level(plastic),dark,.013)
    if(!slab)strip(0,w+.6,level(plastic+.056-SEAM),level(plastic+.056+SEAM),'gap',.004)
    if(end<0)front(strip,at,level)
    else rear(strip,at,level)
    const y=end<0?clear+(slab?.42:.32):lampBack(car)-(slab?.17:.13),z=end*(l+.017)
    m.box(0,y,z,.49,.119,.016,rubber)
    // The paint writes the number of each car on it.
    const corner=[[0,0],[1,0],[1,1],[0,1]] as const
    m.face(corner.map(([u,v]):P=>[end*(u-.5)*.468,y+(v-.5)*.102,z+end*.009]),0xe9ebe5,corner)
  }
  function front(strip:Strip,at:At,level:(y:number)=>()=>number){
    const y=lampFront(car),inner=old?.38:.36,outer=w+(old?-.05:.1),long=outer-inner
    const share=(t:number)=>(t-inner)/long
    // Slim towards the middle, tall at the corner and swept back.
    const low=(t:number)=>y-(old?.088:slab?.115:.035+.05*share(t)-.03*share(t)**4)
    const high=(t:number)=>y+(old?.042:slab?.045+.025*share(t):.032+.05*share(t)**1.5)
    strip(inner,outer,low,high,glazing,.005,2)
    strip(inner+.02,outer-.02,t=>high(t)-.024,t=>high(t)-.009,lens,.009,2)
    for(const u of [.24,.55])for(const s of [-1,1]){
      const t=inner+long*u,r=old?.05:slab?.045:.03,middle=(low(t)+high(t)-.018)/2
      const disc=(k:number,out:number,color:number)=>
        m.face(Array.from({length:8},(_,i)=>at(s*(t+k*Math.sin(i*Math.PI/4)),middle+k*Math.cos(i*Math.PI/4),out)),color)
      disc(r,.009,chrome)
      disc(r*.78,.013,lens)
    }
    // The front edge of the bonnet, and a grille between the lamps.
    strip(0,w*.97,t=>high(Math.max(inner,t))+.018-SEAM,t=>high(Math.max(inner,t))+.018+SEAM,'gap',.003,3)
    const tall=car.clad?.1:slab?.07:old?.05:.034
    strip(0,inner-.012,level(y-tall*(car.clad?1.1:.8)),level(y+tall*.6),dark,.005)
    for(const v of car.bar?[0]:car.clad?[-.075,-.03,.015]:[-tall*.3])
      strip(0,inner-.04,level(y+v-.004),level(y+v+.004),car.bar?lens:chrome,.009)
    // The intake is wider at the bottom, with a slot for the fog lamp on either side.
    const base=clear+(slab?.12:.09)
    strip(0,w*.6,level(base),t=>base+.13-.4*Math.max(0,t/w-.42),rubber,.018,2)
    strip(0,w*.56,level(base+.05),level(base+.057),chrome,.022)
    strip(w*.72,w*.95,level(base+.02),t=>base+.075+.1*(t/w-.72),rubber,.018)
  }
  function rear(strip:Strip,at:At,level:(y:number)=>()=>number){
    const y=lampBack(car)
    if(slab||old){
      // Upright lamps beside the doors of a van, plain ones on an old saloon.
      const [from,to,down,up]=slab?[w*.8,w+.03,.17,.1]:[w*.5,w+.02,.075,.036]
      strip(from,to,level(y-down),level(y+up),tailLamp,.006)
      strip(from+.02,to-.02,level(y+up-.055),level(y+up-.02),0xeb4c32,.01)
      strip(from+.02,to-.02,level(y-down+.02),level(y-down+.05),lens,.01)
    }else{
      const inner=w*(car.bar?.42:.5),outer=w+.17,share=(t:number)=>(t-inner)/(outer-inner)
      const low=(t:number)=>y-.03-.045*share(t),high=(t:number)=>y+.035+.03*share(t)
      strip(inner,outer,low,high,tailLamp,.006)
      strip(inner+.02,outer-.03,t=>high(t)-.028,t=>high(t)-.012,0xeb4c32,.01)
      strip(inner+.02,outer-.03,t=>low(t)+.012,t=>low(t)+.024,0xbf3526,.01)
      if(car.bar)strip(0,inner,level(y-.004),level(y+.022),tailLamp,.006)
    }
    // The lid goes round the plate and between the lamps.
    const half=w*(slab?.76:.72),foot=slab?clear+.36:y-(car.bar||old?.29:.33)
    for(const s of [-1,1])m.gap([-s,s].map(d=>[at(s*half-d*SEAM,foot,.003),at(s*half-d*SEAM,y-.08,.003)]) as [P[],P[]],false)
    strip(0,half,level(foot-SEAM),level(foot+SEAM),'gap',.003)
    if(slab)m.gap([-1,1].map(d=>[foot,deck*.93].map(y=>at(d*SEAM,y,.004)).reverse()) as [P[],P[]],false)
    strip(w*.74,w*.96,level(clear+(slab?.2:.105)),level(clear+(slab?.225:.13)),0xbf3526,.018)
  }
}

/** `driven` leaves out the wheels, which are drawn apart, and shows who sits inside. */
export function coachwork(car:Coachwork,driven=false){
  const m=new Press(),{l,w,belt,roof,foot,front,back,tail,nose,deck,axles,r,clear}=car
  const R=archRadius(car),footing=R+.032
  // Sides, bonnet and boot. The lower edge runs over the wheels.
  const cuts:[number,boolean][]=[]
  // The wheel openings have cuts of their own.
  for(const d of [0,.064,.21,.41])for(const z of [d-l,l-d])if(axles.every(a=>Math.abs(z-a)>footing+.02))cuts.push([z,true])
  for(const a of axles){
    cuts.push([a-footing,false],[a+footing,false])
    for(let i=0;i<=8;i++)cuts.push([a-R*Math.cos(i*Math.PI/8),true])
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
    m.pair(end<0?corners.reverse():corners,white)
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
    m.gap([line(-SEAM),line(SEAM)])
  }
  // The gaps round the bonnet, and where the bumpers meet the body.
  const shut=sections.filter(([,,,,,[,,z]])=>z>-l+.02&&z<foot)
  const edge=(d:number)=>shut.map(([,,,,,[x,y,z],[X,Y]]):P=>[x-d,y+(Y-y)*d/(x-X)+.004,z])
  m.gap([edge(.004+2*SEAM),edge(.004)])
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
  expression(m,car,sections)
  // Keep the head last. A driver looking around can then use the same
  // car buffers with just this final run of triangles left out.
  const body=m.corners
  if(driven)driverHead(m,car)
  const geometry=m.geometry()
  if(driven)geometry.userData.bodyCorners=body
  return geometry
}


/** Share all vertex and index data with the ordinary moving car. */
export function separateDriver(body:T.BufferGeometry){
  const g=new T.BufferGeometry()
  for(const [name,attribute] of Object.entries(body.attributes))g.setAttribute(name,attribute)
  g.setIndex(body.index)
  const count:unknown=body.userData.bodyCorners
  if(typeof count!=='number')throw Error('Missing driver in the car')
  g.setDrawRange(0,count)
  return g
}
