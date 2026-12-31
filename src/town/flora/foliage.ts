import {random} from '../../core/random.js'

// The leaves of each kind of tree and the shoots that carry them, drawn here at the start. Without Three, because the workers load it.
// Nearby every leaf stands for itself, cut out by the picture of a leaf. Further away one card shows a whole shoot with the same leaves in the same places.

/** The kinds of leaves, in the order of the layers. */
export const SORTS=['birch','linden','maple','oak','cherry','willow','rowan','alder'] as const
/** The shrubs of beds and hedges, whose pictures stand on sheets of their own. */
export const SHRUBS=['hawthorn','currant','spiraea','cotoneaster','dogwood','lilac'] as const
/** All of them by number, first those of trees. */
const ALL=[...SORTS,...SHRUBS] as const
/** The number of a shrub among all leaves. */
export const shrubSort=(kind:number)=>SORTS.length+kind
/** Metres that the blade of a shrub is long. */
export const BLADE=[.034,.036,.026,.021,.046,.045] as const
/** After the shrubs, the sheet of leaves ends with a head of flowers, and that of shoots with a dead twig and the same head. */
export const HEAD_LEAF=SHRUBS.length,DEAD=SHRUBS.length*2,HEAD=DEAD+1
/** Metres that a dead twig is long, and from its middle to either side. */
export const DEAD_BOX=[.2,.06] as const
/** Which leaves a species has, by its row in `species`. */
export const sortOf=(id:number)=>({0:0,12:0,7:2,14:2,8:3,15:3,9:6,10:5,11:4} as Record<number,number>)[id]??1
/** Shoots of one kind that differ. */
export const VARIANTS=2
/** Points along and across the picture of a leaf and of a shoot. */
export const LEAF_SIDE=256,SHOOT_SIDE=256

type Pair=readonly [number,number]
interface Kind {
  /** One side of the outline from the stalk to the tip, for a blade that is one long. */
  edge:readonly Pair[]
  /** Corners stay sharp. */
  sharp?:boolean
  /** Teeth along one side, how deep they are, and small ones on the large. */
  teeth:number;deep:number;twice?:boolean
  /** Side veins on one side, and how steeply they run forward. A palm has a vein for each of its lobes instead. */
  veins:number;slope:number;palm?:readonly Pair[]
  /** A leaf of many leaflets: pairs of them along the stalk. */
  leaflets?:number
  /** The bare stalk before the blade, how many leaves a shoot has, how far apart they are, and at which angle they stand off. */
  stalk:number;many:number;gap:number;angle:number;pairs?:boolean
  /** Degrees by which leaves differ in how they stand off. A shoot of narrow leaves in good order looks like a fern. */
  loose?:number
}
const KINDS:Readonly<Record<typeof ALL[number],Kind>>={
  birch:{edge:[[0,0],[.015,.13],[.08,.29],[.19,.385],[.31,.375],[.47,.28],[.66,.155],[.84,.055],[1,0]],teeth:9,deep:.034,twice:true,veins:6,slope:.95,stalk:.34,many:9,gap:.44,angle:52},
  linden:{edge:[[.03,0],[-.05,.09],[-.075,.24],[-.01,.39],[.13,.485],[.31,.5],[.5,.43],[.68,.29],[.81,.135],[.89,.045],[1,0]],teeth:19,deep:.022,veins:6,slope:.8,stalk:.42,many:7,gap:.5,angle:58},
  maple:{sharp:true,edge:[[.02,0],[-.05,.07],[-.09,.2],[-.13,.31],[-.03,.33],[.0,.47],[.1,.4],[.2,.33],[.25,.44],[.33,.47],[.36,.6],[.47,.68],[.5,.53],[.6,.47],[.52,.36],[.45,.17],[.58,.2],[.66,.31],[.73,.2],[.85,.19],[.85,.08],[1,0]],
    teeth:0,deep:0,veins:0,slope:0,palm:[[1,0],[.47,.68],[-.13,.42]],stalk:.62,many:6,gap:.85,angle:62,pairs:true},
  oak:{edge:[[0,0],[.02,.05],[.05,.09],[.11,.06],[.17,.15],[.245,.165],[.27,.08],[.36,.235],[.45,.255],[.475,.12],[.57,.31],[.68,.31],[.695,.17],[.79,.27],[.88,.23],[.9,.13],[.98,.1],[1,0]],teeth:0,deep:0,veins:5,slope:.75,stalk:.06,many:8,gap:.23,angle:58},
  cherry:{edge:[[0,0],[.03,.09],[.14,.21],[.32,.285],[.5,.28],[.68,.2],[.83,.085],[.92,.03],[1,0]],teeth:21,deep:.016,veins:8,slope:.75,stalk:.26,many:8,gap:.36,angle:50},
  willow:{edge:[[0,0],[.06,.045],[.25,.088],[.5,.092],[.75,.06],[1,0]],teeth:0,deep:0,veins:12,slope:1.6,stalk:.07,many:13,gap:.2,angle:36},
  rowan:{edge:[[0,0],[.06,.09],[.25,.15],[.55,.155],[.82,.09],[1,0]],teeth:13,deep:.022,veins:8,slope:1.1,leaflets:6,stalk:.12,many:6,gap:.36,angle:54},
  alder:{edge:[[0,0],[.05,.13],[.2,.31],[.42,.43],[.62,.45],[.8,.37],[.92,.2],[.95,.07],[.925,0]],teeth:12,deep:.022,twice:true,veins:7,slope:.75,stalk:.25,many:7,gap:.44,angle:55},
  hawthorn:{sharp:true,edge:[[0,0],[.08,.04],[.17,.11],[.21,.25],[.28,.35],[.37,.38],[.41,.3],[.4,.19],[.49,.27],[.58,.35],[.67,.34],[.69,.25],[.67,.16],[.76,.2],[.84,.21],[.9,.16],[.96,.08],[1,0]],teeth:0,deep:0,veins:3,slope:.75,stalk:.3,many:11,gap:.34,angle:54},
  currant:{edge:[[.03,0],[-.03,.1],[0,.27],[.13,.42],[.32,.5],[.44,.46],[.47,.3],[.52,.23],[.64,.27],[.78,.23],[.91,.12],[1,0]],teeth:9,deep:.036,veins:0,slope:0,palm:[[1,0],[.42,.46]],stalk:.36,many:10,gap:.36,angle:58},
  spiraea:{edge:[[0,0],[.08,.09],[.3,.19],[.58,.18],[.84,.08],[1,0]],teeth:8,deep:.026,veins:5,slope:1,stalk:.08,many:12,gap:.4,angle:46,loose:75},
  cotoneaster:{edge:[[0,0],[.05,.14],[.27,.29],[.55,.28],[.82,.14],[1,0]],teeth:0,deep:0,veins:4,slope:.8,stalk:.14,many:14,gap:.42,angle:56,loose:50},
  dogwood:{edge:[[0,0],[.08,.18],[.32,.3],[.6,.25],[.83,.09],[1,0]],teeth:0,deep:0,veins:5,slope:1.35,stalk:.2,many:9,gap:.56,angle:56,pairs:true},
  lilac:{edge:[[.03,0],[-.05,.1],[-.05,.25],[.07,.37],[.25,.39],[.46,.31],[.7,.16],[.88,.055],[1,0]],teeth:0,deep:0,veins:5,slope:.95,stalk:.32,many:9,gap:.58,angle:54,pairs:true}
}

/** Corners cut off twice, but for the two ends. */
function rounded(line:readonly Pair[]):Pair[]{
  let now=[...line]
  for(let turn=0;turn<3;turn++)now=[now[0],...now.slice(1).flatMap((b,i):Pair[]=>{
    const a=now[i],mix=(t:number):Pair=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
    return i?i===now.length-2?[mix(.25)]:[mix(.25),mix(.75)]:[mix(.75)]
  }),now[now.length-1]]
  return now
}
/** The outline of one side with its teeth, which point to the tip. */
function side({edge,sharp,teeth,deep,twice}:Kind):Pair[]{
  const line=sharp?[...edge]:rounded(edge)
  if(!teeth)return line
  const far=[0]
  for(let i=1;i<line.length;i++)far.push(far[i-1]+Math.hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1]))
  const all=far[far.length-1],n=teeth*(twice?18:8),out:Pair[]=[]
  for(let k=0,i=1;k<=n;k++){
    const at=k/n*all
    while(i<line.length-1&&far[i]<at)i++
    const [a,b]=[line[i-1],line[i]],long=far[i]-far[i-1]||1,t=(at-far[i-1])/long,dx=(b[0]-a[0])/long,dy=(b[1]-a[1])/long
    const saw=(many:number)=>{const f=k/n*many%1;return f<.78?f/.78:(1-f)/.22}
    const ease=Math.min(1,k/n*7,(1-k/n)*6),off=deep*ease*((saw(teeth)-.45)+(twice?.45*(saw(teeth*3)-.5):0))
    out.push([a[0]+(b[0]-a[0])*t-dy*off+dx*off*.5,Math.max(0,a[1]+(b[1]-a[1])*t+dx*off+dy*off*.5)])
  }
  return out
}
/** The box around a leaf, from the root of its stalk to its tip and to either side, for a blade that is one long. */
export interface Box {from:number;to:number;half:number}
export const leafBox=(sort:number):Box=>{
  const k=KINDS[ALL[sort]]
  return {from:-k.stalk-.01,to:1.02,half:k.leaflets?.4:Math.max(...k.edge.map(([,v])=>v))+k.deep+.015}
}

/** Pictures of `side` by `side` points with four numbers each. */
export interface Drawn {side:number;data:Uint8Array<ArrayBuffer>}
/** How much of each point lies inside a closed line. */
function fill(cover:Float32Array,n:number,line:readonly Pair[]){
  const FINE=4
  for(let row=0;row<n*FINE;row++){
    const y=(row+.5)/FINE,cuts:number[]=[]
    for(let i=0;i<line.length;i++){
      const [ax,ay]=line[i],[bx,by]=line[(i+1)%line.length]
      if(ay<=y!==by<=y)cuts.push(ax+(y-ay)/(by-ay)*(bx-ax))
    }
    cuts.sort((a,b)=>a-b)
    const at=Math.floor(row/FINE)*n
    for(let i=0;i+1<cuts.length;i+=2){
      const from=Math.max(0,cuts[i]),to=Math.min(n,cuts[i+1])
      for(let x=Math.floor(from);x<to;x++)cover[at+x]+=(Math.min(to,x+1)-Math.max(from,x))/FINE
    }
  }
}
const drawnLeaves=new Map<number,Drawn>()
/** One leaf: how much of a vein there is, how full it stands between the veins, whether it is stalk, and how much of the point it covers. */
export function drawLeaf(sort:number):Drawn{
  const known=drawnLeaves.get(sort)
  if(known)return known
  const kind=KINDS[ALL[sort]],n=LEAF_SIDE,{from,to,half}=leafBox(sort),data=new Uint8Array(n*n*4),cover=new Float32Array(n*n),stem=new Float32Array(n*n)
  const px=(u:number)=>(u-from)/(to-from)*n,py=(v:number)=>(v/half+1)/2*n,one=side(kind)
  // Each side of a real leaf is a little different from the other.
  const blade=(place:(u:number,v:number)=>Pair)=>fill(cover,n,[...one.map(([u,v])=>place(u,v)),...one.slice(1,-1).reverse().map(([u,v])=>place(u*.985+.008,-v*(sort===1?.9:.96)))])
  const line=(u0:number,v0:number,u1:number,v1:number,a:number,b:number)=>{
    const x0=px(u0),y0=py(v0),x1=px(u1),y1=py(v1),l=Math.hypot(x1-x0,y1-y0)||1,nx=-(y1-y0)/l,ny=(x1-x0)/l,w=n*.5/half*.5
    fill(stem,n,[[x0+nx*a*w,y0+ny*a*w],[x1+nx*b*w,y1+ny*b*w],[x1-nx*b*w,y1-ny*b*w],[x0-nx*a*w,y0-ny*a*w]])
  }
  /** For each leaflet: where its stalk is, where it points and how long it is. */
  const parts:{u:number;v:number;a:number;long:number}[]=kind.leaflets?Array.from({length:kind.leaflets*2+1},(_,i)=>{
    const pair=i>>1,hand=i%2?1:-1,t=pair/kind.leaflets!
    return i===kind.leaflets!*2?{u:.7,v:0,a:0,long:.3}:{u:.04+.64*t,v:0,a:hand*(1.12-.32*t),long:.34-.05*Math.abs(t-.4)}
  }):[{u:0,v:0,a:0,long:1}]
  for(const {u,v,a,long} of parts){
    const c=Math.cos(a)*long,s=Math.sin(a)*long,thin=kind.leaflets?.8:1
    blade((x,y)=>[px(u+x*c-y*thin*s),py(v+x*s+y*thin*c)])
  }
  line(from,0,kind.leaflets?.72:.05,0,.05,kind.leaflets?.022:.034)
  for(let q=0;q<n;q++)for(let p=0;p<n;p++){
    const u=from+(p+.5)/n*(to-from),v=((q+.5)/n*2-1)*half
    let vein=0,full=1
    for(const {u:u0,v:v0,a,long} of parts){
      const x=((u-u0)*Math.cos(a)+(v-v0)*Math.sin(a))/long,y=((v-v0)*Math.cos(a)-(u-u0)*Math.sin(a))/long
      if(x<-.14||x>1.02||Math.abs(y)>.72||parts.length>1&&Math.abs(y)>.18)continue
      const soft=(d:number,w:number)=>Math.max(0,1-(d/w)**2),far=Math.abs(y)
      if(kind.palm)for(const [tx,ty] of kind.palm){
        const l=Math.hypot(tx,ty),t=(x*tx+far*ty)/l,off=Math.abs(x*ty-far*tx)/l
        if(t<0)continue
        vein=Math.max(vein,soft(off,.016*(1.15-t/l)+.004))
        // Every lobe has side veins of its own.
        const f=(t-off*.9)*9,near=Math.abs(f-Math.round(f))/9
        if(off<.3*(1.05-t/l))vein=Math.max(vein,.5*soft(near,.011))
      }else{
        vein=Math.max(vein,soft(far,Math.min(.018,half*.05)*(1.15-x)+.003))
        const f=(x-far*kind.slope)*kind.veins*1.15+(y>0?.35:0),near=Math.abs(f-Math.round(f))/kind.veins/1.15
        if(f>-.2)vein=Math.max(vein,.55*soft(near,.009))
        full=.5+Math.min(.5,near*kind.veins*1.4)
      }
    }
    const i=q*n+p,on=Math.min(1,cover[i]),stalk=Math.min(1,stem[i])
    data[i*4]=Math.round(vein*255);data[i*4+1]=Math.round(full*255);data[i*4+2]=Math.round((on>.5?0:stalk)*255);data[i*4+3]=Math.round(Math.max(on,stalk)*255)
  }
  const made={side:n,data}
  drawnLeaves.set(sort,made)
  return made
}

/** A leaf on a shoot. `x` runs along the shoot from its root, `y` across it. `a` is the angle in which it points, `long` its length, `tone` its own
 * green from 0 to 1, and it leans to one side and nods by `roll` and `nod`. */
export interface Sprig {x:number;y:number;a:number;long:number;tone:number;roll:number;nod:number}
/** A shoot for leaves that are one long: its leaves, the last ones on top, and the box that they need. */
export interface Shoot {leaves:readonly Sprig[];long:number;half:number;twig:readonly Pair[]}
const shoots=new Map<number,Shoot>()
export function shootOf(sort:number,variant:number):Shoot{
  const key=sort*VARIANTS+variant,known=shoots.get(key)
  if(known)return known
  const {many,gap,angle,pairs,stalk,loose=26}=KINDS[ALL[sort]],r=random(key*131+17),box=leafBox(sort),leaves:Sprig[]=[],twig:Pair[]=[]
  const last=pairs?Math.ceil((many-1)/2):many-1,bend=(r()-.5)*.5
  const at=(k:number):Pair=>[.12+k*gap,bend*Math.sin(k/last*2.4)*gap+(pairs?0:(k%2?.04:-.04))]
  for(let k=0;k<=last;k++){
    twig.push(at(k))
    for(const hand of k===last?[0]:pairs?[-1,1]:[k%2?1:-1]){
      const a=hand*(angle+(r()-.5)*loose)*Math.PI/180*(1.12-.35*k/last)+(hand?0:(r()-.5)*.4),long=(.74+.34*r())*(k===last?.92:k?1:.8)
      // The stalk grows from the twig, and the blade follows it.
      leaves.push({x:at(k)[0]+Math.cos(a)*stalk*long,y:at(k)[1]+Math.sin(a)*stalk*long,a:a*(.82+.3*r()),long,tone:r(),roll:(r()+r()-1)*1.1,nod:r()*.8-.2})
    }
  }
  leaves.sort((a,b)=>a.tone-b.tone)
  let long=0,half=0
  for(const {x,y,a,long:l} of leaves)for(const [u,v] of [[box.to,0],[.5,box.half],[.5,-box.half]] as const){
    long=Math.max(long,x+(u*Math.cos(a)-v*Math.sin(a))*l);half=Math.max(half,Math.abs(y+(u*Math.sin(a)+v*Math.cos(a))*l))
  }
  const made={leaves,long,half,twig}
  shoots.set(key,made)
  return made
}
/** The share of its box that a leaf covers, with its stalk. */
export function shareOf(sort:number){
  const {side:n,data}=drawLeaf(sort)
  let sum=0
  for(let i=3;i<data.length;i+=4)sum+=data[i]
  return sum/255/n/n
}
/** A whole shoot from above: the green of each leaf, how much light it has under those over it, how it leans, and how much of the point is covered. */
export function drawShoot(sort:number,variant:number):Drawn{
  const {leaves,long,half,twig}=shootOf(sort,variant),leaf=drawLeaf(sort),box=leafBox(sort),n=SHOOT_SIDE,data=new Uint8Array(n*n*4),m=leaf.side
  for(let i=0;i<n*n;i++){data[i*4]=128;data[i*4+1]=170;data[i*4+2]=128}
  const px=(x:number)=>x/long*n,py=(y:number)=>(y/half+1)/2*n
  const put=(i:number,cover:number,values:readonly [number,number,number])=>{
    for(let k=0;k<3;k++)data[i*4+k]=Math.round(data[i*4+k]+(values[k]*255-data[i*4+k])*cover)
    data[i*4+3]=Math.max(data[i*4+3],Math.round(cover*255))
  }
  const cover=new Float32Array(n*n)
  for(let k=1;k<twig.length;k++){
    const [a,b]=[twig[k-1],twig[k]],x0=px(k>1?a[0]:0),y0=py(a[1]),x1=px(b[0]),y1=py(b[1]),w=.9
    fill(cover,n,[[x0,y0-w],[x1,y1-w],[x1,y1+w],[x0,y0+w]])
  }
  for(let i=0;i<n*n;i++)if(cover[i])put(i,Math.min(1,cover[i]),[.35,.3,.5])
  for(const one of leaves){
    const c=Math.cos(one.a),s=Math.sin(one.a),reach=(Math.max(box.to,-box.from)+box.half)*one.long
    const look=(x:number,y:number)=>{
      const u=((x-one.x)*c+(y-one.y)*s)/one.long,v=((y-one.y)*c-(x-one.x)*s)/one.long,a=Math.floor((u-box.from)/(box.to-box.from)*m),b=Math.floor((v/box.half+1)/2*m)
      return a<0||b<0||a>=m||b>=m?-1:(b*m+a)*4
    }
    const x0=Math.max(0,Math.floor(px(one.x-reach))),x1=Math.min(n-1,Math.ceil(px(one.x+reach))),y0=Math.max(0,Math.floor(py(one.y-reach))),y1=Math.min(n-1,Math.ceil(py(one.y+reach)))
    for(let q=y0;q<=y1;q++)for(let p=x0;p<=x1;p++){
      const x=(p+.5)/n*long,y=((q+.5)/n*2-1)*half,i=q*n+p,shade=look(x-.07,y-.05)
      // It shades what lies under it, on the side of its stalk.
      if(shade>=0&&leaf.data[shade+3]>127)data[i*4+1]=Math.round(data[i*4+1]*.68)
    }
    for(let q=y0;q<=y1;q++)for(let p=x0;p<=x1;p++){
      const at=look((p+.5)/n*long,((q+.5)/n*2-1)*half)
      if(at<0||!leaf.data[at+3])continue
      const vein=leaf.data[at]/255,full=leaf.data[at+1]/255
      put(q*n+p,leaf.data[at+3]/255,[.2+.6*one.tone,.74+.1*full+.12*vein,.5+.45*one.roll/1.1])
    }
  }
  return {side:n,data}
}
/** A head of small flowers from above, each with five petals. The second number is how much light it has. */
function drawHead():Drawn{
  const n=LEAF_SIDE,data=new Uint8Array(n*n*4),r=random(77),many=46
  for(let i=0;i<n*n;i++){data[i*4]=0;data[i*4+1]=150;data[i*4+2]=128}
  for(let k=many-1;k>=0;k--){
    // The ones in the middle stand highest.
    const far=Math.sqrt((k+.5)/many)*n*.41,a=k*2.4+r()*.3,x0=n/2+Math.cos(a)*far,y0=n/2+Math.sin(a)*far,size=n*(.062+.014*r()),turn=r()*6.28,light=.74+.26*r()
    for(let y=Math.max(0,Math.floor(y0-size));y<=Math.min(n-1,y0+size);y++)for(let x=Math.max(0,Math.floor(x0-size));x<=Math.min(n-1,x0+size);x++){
      const d=Math.hypot(x-x0,y-y0)/size,petal=.62+.38*Math.abs(Math.cos((Math.atan2(y-y0,x-x0)+turn)*2.5))
      if(d>petal)continue
      const i=(y*n+x)*4
      data[i]=0;data[i+1]=Math.round(255*light*(d<.2?.5:.72+.28*d));data[i+3]=255
    }
  }
  return {side:n,data}
}
/** A twig that has died and dropped its leaves, with its side twigs. */
function drawDead():Drawn{
  const n=SHOOT_SIDE,data=new Uint8Array(n*n*4),cover=new Float32Array(n*n),r=random(303)
  const grow=(x:number,y:number,a:number,long:number,w:number,left:number)=>{
    for(let k=0;k<6;k++){
      a+=(r()-.5)*.3
      const u=x+Math.cos(a)*long/6,v=y+Math.sin(a)*long/6*1.6,thin=w*(1-k*.1)
      fill(cover,n,[[x,y-thin],[u,v-thin*.9],[u,v+thin*.9],[x,y+thin]])
      x=u;y=v
      if(left&&k<5)grow(x,y,a+(k%2?1:-1)*(.6+.4*r()),long*(.34+.2*r())*(1-k*.09),w*.62,left-1)
    }
  }
  grow(0,n/2,0,n*.95,2.6,2)
  for(let i=0;i<n*n;i++){
    data[i*4]=128;data[i*4+1]=190;data[i*4+2]=128
    data[i*4+3]=Math.round(Math.min(1,cover[i])*255)
  }
  return {side:n,data}
}
/** The pictures of all leaves and of all shoots, one after the other. */
export interface Sheets {leaves:Uint8Array<ArrayBuffer>;shoots:Uint8Array<ArrayBuffer>}
function sheets(from:number,to:number,lastLeaves:readonly Drawn[]=[],lastShoots:readonly Drawn[]=[]):Sheets{
  const sorts=Array.from({length:to-from},(_,i)=>from+i),join=(all:readonly Drawn[])=>{
    const one=all[0].data.length,whole=new Uint8Array(one*all.length)
    all.forEach(({data},i)=>whole.set(data,i*one))
    return whole
  }
  return {leaves:join([...sorts.map(drawLeaf),...lastLeaves]),shoots:join([...sorts.flatMap(sort=>Array.from({length:VARIANTS},(_,k)=>drawShoot(sort,k))),...lastShoots])}
}
export const drawSheets=()=>sheets(0,SORTS.length)
export function drawShrubs():Sheets{
  const head=drawHead()
  return sheets(SORTS.length,ALL.length,[head],[drawDead(),head])
}
