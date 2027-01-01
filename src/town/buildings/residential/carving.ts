import type {Model,Shape} from '../../../render/models.js'

/** Parts of a street floor that code draws beside those of the model file. Metres: x along the wall, y up, z out of it. */
type P=readonly [x:number,y:number,z:number]
/** A row of even random numbers. */
function rolls(seed:number){
  let s=seed*2654435761>>>0||1
  return ()=>{
    s^=s<<13;s>>>=0
    s^=s>>>17
    s^=s<<5;s>>>=0
    return s/4294967296
  }
}
const span=(from:number,to:number,t:number)=>from+(to-from)*t

/** Collects faces. Each is seen from the side from which its corners run against the clock. */
function sculptor(kinds:readonly string[]){
  const position:number[]=[],normal:number[]=[],open:number[]=[],wear:number[]=[],material:number[]=[],index:number[]=[]
  const across=(a:P,b:P,c:P):P=>{
    const [x,y,z]=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],[u,v,w]=[c[0]-a[0],c[1]-a[1],c[2]-a[2]]
    return [y*w-z*v,z*u-x*w,x*v-y*u]
  }
  const put=(p:P,n:P,light:number,rub:number,kind:number)=>{
    const l=Math.hypot(...n)||1
    position.push(...p)
    normal.push(n[0]/l,n[1]/l,n[2]/l)
    open.push(light);wear.push(rub);material.push(kind)
    return open.length-1
  }
  const kindOf=(name:string)=>Math.max(0,kinds.indexOf(name))
  function face(kind:string,points:readonly P[],light=255,rub=0){
    const n=across(points[0],points[1],points[2]),at=points.map(p=>put(p,n,light,rub,kindOf(kind)))
    for(let i=2;i<at.length;i++)index.push(at[0],at[i-1],at[i])
  }
  /** A net of points with soft edges: `rows` from below, each from left to right. */
  function net(kind:string,rows:readonly (readonly P[])[],light:(i:number,j:number)=>number=()=>255,rub:(i:number,j:number)=>number=()=>0){
    const at=(i:number,j:number)=>rows[Math.min(rows.length-1,Math.max(0,j))][Math.min(rows[0].length-1,Math.max(0,i))]
    const ids=rows.map((row,j)=>row.map((p,i)=>{
      const [a,b,c,d]=[at(i-1,j),at(i+1,j),at(i,j-1),at(i,j+1)]
      return put(p,across([0,0,0],[b[0]-a[0],b[1]-a[1],b[2]-a[2]],[d[0]-c[0],d[1]-c[1],d[2]-c[2]]),light(i,j),rub(i,j),kindOf(kind))
    }))
    for(let j=1;j<ids.length;j++)for(let i=1;i<ids[0].length;i++)index.push(ids[j-1][i-1],ids[j-1][i],ids[j][i],ids[j-1][i-1],ids[j][i],ids[j][i-1])
  }
  /** A box without a back, with a bevel round its front. */
  function box(kind:string,[l,b,back]:P,[r,t,front]:P,bevel=0,light=255){
    const s=front-bevel,[x,X,y,Y]=[l+bevel,r-bevel,b+bevel,t-bevel]
    face(kind,[[x,y,front],[X,y,front],[X,Y,front],[x,Y,front]],light)
    if(bevel){
      face(kind,[[l,b,s],[r,b,s],[X,y,front],[x,y,front]],light,160)
      face(kind,[[r,b,s],[r,t,s],[X,Y,front],[X,y,front]],light,160)
      face(kind,[[r,t,s],[l,t,s],[x,Y,front],[X,Y,front]],light,160)
      face(kind,[[l,t,s],[l,b,s],[x,y,front],[x,Y,front]],light,160)
    }
    const dim=light*.75
    face(kind,[[l,b,back],[r,b,back],[r,b,s],[l,b,s]],dim)
    face(kind,[[r,b,back],[r,t,back],[r,t,s],[r,b,s]],dim)
    face(kind,[[r,t,back],[l,t,back],[l,t,s],[r,t,s]],dim)
    face(kind,[[l,t,back],[l,b,back],[l,b,s],[l,t,s]],dim)
  }
  /** A round bar between two points. */
  function rod(kind:string,a:P,b:P,radius:number,sides=6){
    const d:P=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],u=across([0,0,0],d,Math.abs(d[1])>Math.abs(d[2])?[0,0,1]:[0,1,0]),v=across([0,0,0],d,u),[p,q]=[Math.hypot(...u),Math.hypot(...v)]
    const ring=(c:P)=>Array.from({length:sides+1},(_,i):[P,P]=>{
      const s=Math.sin(i/sides*Math.PI*2)/q,k=Math.cos(i/sides*Math.PI*2)/p,n:P=[u[0]*k+v[0]*s,u[1]*k+v[1]*s,u[2]*k+v[2]*s]
      return [[c[0]+n[0]*radius,c[1]+n[1]*radius,c[2]+n[2]*radius],n]
    })
    const [low,high]=[ring(a),ring(b)].map(r=>r.map(([at,n])=>put(at,n,235,60,kindOf(kind))))
    for(let i=1;i<=sides;i++)index.push(low[i-1],low[i],high[i],low[i-1],high[i],high[i-1])
  }
  /** A round plate on the wall that is `out` thick. */
  function disc(kind:string,[x,y,z]:P,radius:number,out:number,sides=12){
    const at=(i:number,r:number,d:number):P=>[x+Math.cos(i/sides*Math.PI*2)*r,y+Math.sin(i/sides*Math.PI*2)*r,z+d]
    for(let i=0;i<sides;i++){
      face(kind,[[x,y,z+out],at(i,radius*.86,out),at(i+1,radius*.86,out)])
      face(kind,[at(i,radius,0),at(i+1,radius,0),at(i+1,radius*.86,out),at(i,radius*.86,out)],200,120)
    }
  }
  const shape=():Shape=>({position:new Float32Array(position),normal:new Float32Array(normal),open:new Uint8Array(open),wear:new Uint8Array(wear),material:new Uint8Array(material),index:new Uint16Array(index)})
  return {face,net,box,rod,disc,shape}
}
type Sculptor=ReturnType<typeof sculptor>

/** The size of a block as it is drawn, half its joint, and how far it stands out. */
export const BLOCK={wide:1,high:.4,edge:.07},JOINT=.014,PROUD=.045
/** A block of the street floor. Its face is not quite flat, its edges are broken here and there, and the joint around it is open to the wall. */
function block(to:Sculptor,kind:string,seed:number,coarse:number,fine:boolean){
  const roll=rolls(seed),w=BLOCK.wide/2-JOINT,b=JOINT,t=BLOCK.high-JOINT,bevel=.013,nx=fine?14:1,ny=fine?6:1
  const wave=[0,1,2,3,4].map(()=>[roll()*6-3,roll()*9-4.5,roll()*6.3,roll()+.4])
  const lie=(x:number,y:number)=>coarse*wave.reduce((sum,[u,v,p,much])=>sum+Math.sin(x*u*2.4+y*v*2.4+p)*much,0)/4
  const rim=(i:number,j:number)=>i===0||i===nx||j===0||j===ny
  const rows=Array.from({length:ny+1},(_,j)=>Array.from({length:nx+1},(_,i):P=>{
    const x=span(-w+bevel,w-bevel,i/nx),y=span(b+bevel,t-bevel,j/ny),chip=fine&&rim(i,j)&&roll()<.07?roll()*.008+.002:0
    return [x+(i===0?chip:i===nx?-chip:0),y+(j===0?chip:j===ny?-chip:0),PROUD+(fine?lie(x,y)+(roll()-.5)*coarse*.7:0)-chip*.4]
  }))
  to.net(kind,rows,()=>255,(i,j)=>rim(i,j)?150:0)
  // The four slopes from the face to the joint, and from there to the wall.
  const low=PROUD-bevel,side=(line:readonly P[],to2:(p:P)=>P,flip:boolean)=>{
    const outer=line.map(to2),back=outer.map(([x,y]):P=>[x,y,-.012])
    to.net(kind,flip?[outer,line]:[line,outer],()=>205,()=>90)
    to.net(kind,flip?[back,outer]:[outer,back],(_,j)=>flip===(j===0)?60:150)
  }
  side(rows[0],([x])=>[span(-w,w,(x+w-bevel)/(2*w-2*bevel)),b,low],true)
  side(rows[ny],([x])=>[span(-w,w,(x+w-bevel)/(2*w-2*bevel)),t,low],false)
  const column=(i:number)=>rows.map(row=>row[i]),up=(y:number)=>span(b,t,(y-b-bevel)/(t-b-2*bevel))
  side(column(0),([,y])=>[-w,up(y),low],false)
  side(column(nx),([,y])=>[w,up(y),low],true)
}

/** How long a piece of the dirt at the foot of a wall is. */
export const SOIL=1
/** What wind and brooms leave where the wall meets the pavement: a low bank of grit, stones and here and there a tuft of moss. */
function soil(to:Sculptor,seed:number){
  const roll=rolls(seed),n=18,wave=[roll()*6,roll()*6,roll()*6]
  // Both ends are alike, so that any two pieces meet.
  const much=(t:number)=>.42+Math.sin(Math.PI*t)*(.35*Math.sin(t*7+wave[0])+.3*Math.sin(t*17+wave[1])+.16*Math.sin(t*41+wave[2]))
  const rows=[0,1,2,3].map(j=>Array.from({length:n+1},(_,i):P=>{
    const t=i/n,m=Math.max(.05,much(t)),rough=i&&i<n?(roll()-.5)*.007:0
    return [t-.5,[-.012,.005,.02,.045][j]*(j?m:1)+(j===1||j===2?rough:0),[.17,.1,.045,-.01][j]*(j<3?m*.85+.15:1)]
  }))
  to.net('dirt',rows,(_,j)=>[255,235,190,120][j])
  for(let i=0;i<26;i++){
    const x=roll()*.94-.47,z=.015+roll()**1.6*.16,r=.0035+roll()**3*.011,y=Math.max(0,.02*(1-z/.09))+r*.35,turn=roll()*3
    const ring=[0,1,2,3].map((k):P=>[x+Math.cos(turn+k*1.57)*r*(1+roll()*.5),y,z+Math.sin(turn+k*1.57)*r]),top:P=[x,y+r*.8,z]
    for(let k=0;k<4;k++)to.face(roll()<.7?'stone':'dirt',[ring[(k+1)%4],ring[k],top])
  }
  if(roll()<.6)for(let i=0,at=roll()*.6-.3;i<34;i++){
    const x=at+(roll()+roll()-1)*.13,z=.008+roll()**2*.045,h=.008+roll()*.022,lean=(roll()-.5)*.02,w=.003+roll()*.004
    to.face('moss',[[x-w,.004,z],[x+w,.004,z+w*.6],[x+lean,h+.01,z+.008]])
  }
}

/** Bars before a cellar window. The part is as wide and high as the opening. */
function bars(to:Sculptor){
  const [w,h]=[.3,.4]
  for(const x of [-.27,-.162,-.054,.054,.162,.27])to.rod('iron',[x,-.02,.035],[x,h+.02,.035],.008,6)
  for(const y of [.05,h-.05])to.box('iron',[-w-.02,y-.012,.02],[w+.02,y+.012,.03])
  for(const x of [-w-.01,w+.01])for(const y of [.05,h-.05])to.disc('iron',[x,y,0],.02,.03,8)
}
/** An iron door for the soot of a chimney or a meter: a frame, a leaf, two hinges and a lock. */
function hatch(to:Sculptor){
  const [w,h]=[.27,.72]
  to.box('door',[-w-.04,-.04,-.01],[w+.04,h+.04,.012],.004,220)
  to.box('door',[-w,0,.01],[w,h,.026],.005)
  to.box('door',[-w+.05,.05,.02],[w-.05,h-.05,.031],.004)
  for(const y of [.12,h-.12])to.rod('iron',[-w-.012,y-.035,.03],[-w-.012,y+.035,.03],.009,8)
  to.disc('iron',[w-.035,h*.52,.026],.018,.008,10)
  to.box('iron',[w-.038,h*.52-.045,.03],[w-.03,h*.52+.006,.046])
}
/** A steel cabinet of the power company, with a rain edge, a seam and a lock. */
function cabinet(to:Sculptor){
  to.box('steel',[-.25,0,-.01],[.25,.74,.17],.006)
  to.box('steel',[-.27,.74,-.01],[.27,.765,.2],.004)
  to.box('steel',[-.235,.03,.16],[.235,.715,.178],.003)
  to.disc('iron',[.19,.38,.178],.017,.006,10)
  for(let i=0;i<5;i++)to.box('iron',[-.12,.09+i*.022,.17],[.12,.097+i*.022,.1795])
}
/** A steel rail over the cables that climb the wall, with its clips. A bare cable goes on from its end. */
function duct(to:Sculptor){
  to.box('steel',[-.032,-.03,-.01],[.032,2.4,.032],.008)
  for(const y of [.25,1.15,2.1])to.box('steel',[-.06,y,-.005],[.06,y+.028,.036],.003)
  to.rod('iron',[.004,2.38,.014],[.006,3.05,.012],.009,6)
  to.rod('iron',[-.014,2.38,.014],[-.017,3.05,.012],.007,6)
}
/** The rosette in which a wire of the tramway once hung, with its eye and a stripe of rust. */
function anchor(to:Sculptor){
  to.disc('iron',[0,.1,0],.1,.02,14)
  to.disc('iron',[0,.1,.02],.062,.022,12)
  to.rod('iron',[0,.1,.03],[0,.1,.13],.013,8)
  const ring=(k:number):P=>[0,.1+Math.sin(k/9*Math.PI*2)*.03,.16+Math.cos(k/9*Math.PI*2)*.03]
  for(let k=0;k<9;k++)to.rod('iron',ring(k),ring(k+1),.008,5)
  for(const [x,y] of [[-.06,.04],[.06,.04],[.06,.16],[-.06,.16]])to.disc('iron',[x,y,.018],.012,.008,6)
}
/** An iron for the soles of boots beside a street door. */
function scraper(to:Sculptor){
  for(const x of [-.13,.13]){
    to.rod('iron',[x,-.02,.09],[x,.15,.09],.009,6)
    to.rod('iron',[x,.13,.09],[x,.13,-.01],.007,5)
  }
  to.box('iron',[-.13,.085,.086],[.13,.13,.094])
}
/** Plates of the firms in a house, with their screws. The plates are blank. */
function plates(to:Sculptor){
  let y=0
  for(const [high,wide,kind] of [[.13,.15,'brass'],[.2,.17,'sheet'],[.1,.16,'brass']] as const){
    to.box(kind,[-wide,y,-.004],[wide,y+high,.011],.003)
    for(const x of [-wide+.015,wide-.015])for(const v of [y+.015,y+high-.015])to.disc('iron',[x,v,.011],.005,.003,6)
    y+=high+.035
  }
}
const MADE:Readonly<Record<string,(to:Sculptor)=>void>>={bars,hatch,cabinet,duct,anchor,scraper,plates}
export const BLOCKS=4,SOILS=4
/** What these add to the materials of the file. */
const OWN=['dirt','moss','steel']

/** The parts of the model, and those of this file. */
export function* carved({materials,parts}:Model):Generator<undefined,Model,void>{
  const kinds=[...materials,...OWN],all=new Map(parts),make=(name:string,...levels:((to:Sculptor)=>void)[])=>{
    all.set(name,levels.map(draw=>{
      const to=sculptor(kinds)
      draw(to)
      return to.shape()
    }))
  }
  for(let i=0;i<BLOCKS;i++)for(const [name,kind,coarse] of [['block','plaster',.0032],['hewn','plaster',.011],['ashlar','granite',.0034]] as const){
    make(`${name}-${i}`,to=>{block(to,kind,i*31+7,coarse,true)},to=>{block(to,kind,i*31+7,coarse,false)})
    yield
  }
  for(let i=0;i<SOILS;i++)make('soil-'+i,to=>{soil(to,i*17+3)})
  yield
  for(const [name,draw] of Object.entries(MADE))make(name,draw)
  return {materials:kinds,parts:all}
}
