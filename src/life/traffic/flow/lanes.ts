import {BRIDGE,TUNNEL,heading,ONEWAY,RING,turn,type Net} from './net.js'

// What the lanes need from the city. Tiles arrive later than the distant relief.
export interface Site {
  surface(x:number,z:number,y:number):{y:number;blocked?:boolean;kind?:string}
  roadDeck?(x:number,z:number):number|undefined // a road with its own surveyed deck
  deck(x:number,z:number,y:number):number|undefined
  relief(x:number,z:number):number|undefined
  /** Whether a fence or a garden wall stands there. */
  fenced?(x:number,z:number):boolean
  paving(x:number,z:number):number|undefined    // ground material, or nothing without its tile
  parked?(x:number,z:number):boolean            // a car in a marked bay stands here
  platformEdge?(x:number,z:number,nx:number,nz:number):number|undefined
  track?(x:number,z:number):boolean             // trams pass here behind a kerb
  hidden?(x:number,y:number,z:number,from:{x:number;z:number}):boolean // a building stands between a car here and the player
}
export interface Course {
  x:Float64Array;y:Float64Array;z:Float64Array
  nx:Float64Array;nz:Float64Array      // unit vector to the right of the line
  shift:Float64Array;width:Float64Array
  step:number
  rough:boolean     // some of it still rests on the distant relief
  open:boolean
}
// Asphalt, road setts and concrete carriageways, the cycle lanes and
// crossings painted on them, and the plain concrete of a bridge.
const road=new Set([7,8,11,18,19,22,25])
const surely=new Set([7,22,25])

interface Axis {x:Float64Array;z:Float64Array;nx:Float64Array;nz:Float64Array;step:number}
interface Cross {divided:boolean;shift:Float64Array;width:Float64Array;share:number;whole:boolean;cars?:Sides;trams?:Sides}
type Sides=readonly [left:Float64Array,right:Float64Array]
/** The surveyed cross-section of every road looked at so far. */
export type Survey=Map<number,Axis&Cross>

function centre(net:Net,e:number,site:Site,{x,z,nx,nz,step}:Axis):Cross{
  const lanes=net.forward[e]+net.back[e],n=x.length,shift=new Float64Array(n),width=new Float64Array(n),good=new Uint8Array(n)
  const usual=lanes*3.35,bridge=net.flags[e]&BRIDGE,one=net.flags[e]&ONEWAY
  // Check for a continuous stone divider with a full carriageway beyond.
  // Grass can border a tram reservation that also looks paved.
  function separator(i:number,q:number,side:number){
    const across=(j:number)=>{
      if(j<0||j>=n)return false
      const at=(d:number)=>site.paving(x[j]+nx[j]*d,z[j]+nz[j]*d)??-1
      const stone=(d:number)=>at(d)===4
      return (stone(q)||stone(q-.5)||stone(q+.5))&&surely.has(at(q+side*usual))&&
        surely.has(at(q+side*usual/2))&&surely.has(at(q-side*usual/2))
    }
    return across(i)&&(across(i+1)&&across(i+2)||across(i-1)&&across(i-2))
  }
  let seen=0,paved=0,divided=false
  for(let i=0;i<n;i++){
    width[i]=usual
    if(bridge){if(site.paving(x[i],z[i])!==undefined)seen++;continue}
    const at=(d:number)=>site.paving(x[i]+nx[i]*d,z[i]+nz[i]*d)
    if(at(0)===undefined)continue
    seen++
    let from=0,found=false
    for(let d=0;d<=4&&!found;d+=.5)for(const s of [d,-d])if(!found&&surely.has(at(s)??-1)){from=s;found=true}
    if(!found)continue
    paved++
    let a=from,b=from
    for(const s of [-1,1]){
      let edge=from,gap=0
      for(let d=.5;d<17&&gap<1.5;d+=.5){
        // Paving goes on behind a fence, but no road does.
        if(site.fenced?.(x[i]+nx[i]*(from+s*d),z[i]+nz[i]*(from+s*d)))break
        if(road.has(at(from+s*d)??-1)){
          // The two missing samples are 0.5 and 1 m past the last road sample.
          if(!one&&gap>=1&&Math.abs(edge)>=usual/2&&separator(i,edge+s*.75,s)){
            divided=true
            break
          }
          edge=from+s*d;gap=0
        }else gap+=.5
      }
      if(s<0)a=edge
      else b=edge
    }
    // The hard shoulders and ramps of a motorway are paved too. Its line is the better guide.
    if(net.rank[e]===5)continue
    let w=b-a+.5,c=(a+b)/2
    if(w<2.6)continue
    // The arms open the outer side of a roundabout. Its island is the clear edge.
    if(net.flags[e]&RING){
      if(a<-usual/2-3)continue
      w=Math.min(w,usual+1);c=a+w/2-.25
    }else if(one&&w>usual+4){c=b-usual/2-.5;w=usual+1}
    else if(w>usual+13)continue
    const s=i*step
    if((s<13||(n-1-i)*step<13)&&n*step>45)continue
    shift[i]=Math.max(-4,Math.min(4,c));width[i]=w;good[i]=1
  }
  if(good.includes(1)){
    // Carry the nearest clear cross-section over junctions, then level it out.
    const raw=[shift.slice(),width.slice()],near=new Int32Array(n)
    let last=-1
    for(let i=0;i<n;i++){if(good[i])last=i;near[i]=last}
    last=-1
    for(let i=n-1;i>=0;i--){if(good[i])last=i;if(near[i]<0||last>=0&&last-i<i-near[i])near[i]=last}
    const reach=Math.max(1,Math.round(18/step))
    for(const [k,out] of [shift,width].entries())for(let i=0;i<n;i++){
      let sum=0,m=0
      for(let j=Math.max(0,i-reach);j<=Math.min(n-1,i+reach);j++){sum+=raw[k][near[j]];m++}
      out[i]=sum/m
    }
  }
  return {divided,shift,width,share:seen&&!bridge?paved/seen:1,whole:seen===n}
}

// The two directions of a divided road can end at one point, where the road goes
// on undivided. Keep each on its own side of that point.
function part(net:Net,e:number,x:Float64Array,z:Float64Array,nx:Float64Array,nz:Float64Array,shift:Float64Array,step:number){
  if((net.flags[e]&(ONEWAY|RING))!==ONEWAY)return
  const {points:p,first}=net,n=x.length
  for(const last of [false,true]){
    const node=last?net.to[e]:net.from[e],[u,v]=heading(net,e,last)
    for(let q=net.at[node];q<net.at[node+1];q++){
      const f=net.meet[q]
      if(f===e||(net.flags[f]&(ONEWAY|RING))!==ONEWAY||(last?net.from[f]:net.to[f])!==node)continue
      const [a,b]=heading(net,f,!last)
      if(u*a+v*b>-.8)continue
      const room=(net.forward[e]+net.forward[f])*1.65+.4
      for(let i=0;i<n;i++){
        const at=last?n-1-i:i
        if(i*step>90)break
        let best=Infinity,left=0
        for(let j=first[f]+1;j<first[f+1];j++){
          const x0=p[2*j-2]-x[at],z0=p[2*j-1]-z[at],dx=p[2*j]-p[2*j-2],dz=p[2*j+1]-p[2*j-1]
          const t=Math.max(0,Math.min(1,-(x0*dx+z0*dz)/(dx*dx+dz*dz||1))),ox=x0+t*dx,oz=z0+t*dz,d=ox*ox+oz*oz
          if(d<best){best=d;left=-(ox*nx[at]+oz*nz[at])}
        }
        if(left<room&&left>-2)shift[at]=Math.max(shift[at],(room-Math.max(0,left))/2)
      }
    }
  }
}

function survey(net:Net,e:number,site:Site,known:Survey){
  const old=known.get(e)
  if(old?.whole)return old
  const axis=old??line(net,e),row={...axis,...centre(net,e,site,axis),cars:sides(axis,site.parked),trams:sides(axis,site.track)}
  known.set(e,row)
  return row
}
// The road that carries straight on from one end of this one, if each is the other's best way on.
function onward(net:Net,e:number,last:boolean){
  const best=(e:number,last:boolean)=>{
    const node=last?net.to[e]:net.from[e],[x,z]=heading(net,e,last),s=last?1:-1
    let angle=.5,found:{f:number;end:boolean}|undefined
    for(let i=net.at[node];i<net.at[node+1];i++){
      const f=net.meet[i]
      if(f===e||!net.open[f]||net.flags[f]&TUNNEL)continue
      for(const end of [false,true])if((end?net.to[f]:net.from[f])===node){
        // One-way roads carry on in one direction only.
        if(net.flags[e]&net.flags[f]&ONEWAY&&end===last)continue
        const [u,v]=heading(net,f,end),k=end?-1:1,a=Math.abs(turn(x*s,z*s,u*k,v*k))
        if(a<angle){angle=a;found={f,end}}
      }
    }
    return found
  }
  const next=best(e,last)
  return next&&best(next.f,next.end)?.f===e?next:undefined
}
// How far from the line of the map the first parked car or tram is on each side, eased along the road.
function sides({x,z,nx,nz,step}:Axis,full?:(x:number,z:number)=>boolean):Sides|undefined{
  if(!full)return
  const n=x.length,m=Math.max(1,Math.ceil(step/1.5)),both=[new Float64Array(n).fill(Infinity),new Float64Array(n).fill(Infinity)] as const
  let any=false
  for(const [k,free] of both.entries()){
    const s=k?1:-1
    for(let i=0;i<n;i++)for(let j=0;j<m&&(!j||i<n-1);j++){
      const t=j/m,u=i+(i<n-1?1:0),px=x[i]+(x[u]-x[i])*t,pz=z[i]+(z[u]-z[i])*t
      for(let d=.5;d<9;d+=.25)if(full(px+nx[i]*d*s,pz+nz[i]*d*s)){
        any=true;free[i]=Math.min(free[i],d);free[u]=Math.min(free[u],d)
        break
      }
    }
    // A car gives way to it over some twelve metres for each metre to the side.
    for(let i=1;i<n;i++)free[i]=Math.min(free[i],free[i-1]+step*.08)
    for(let i=n-2;i>=0;i--)free[i]=Math.min(free[i],free[i+1]+step*.08)
  }
  return any?both:undefined
}
// Keep the outer lanes off the parked cars and the trams behind a kerb. The compiler leaves room for cars on the
// line of the map itself. A track may ask for a little more.
function squeeze(net:Net,e:number,{shift,width}:Pick<Cross,'shift'|'width'>,both:Sides|undefined,past=0,clearance=1.05){
  if(!both)return
  const [left,right]=both
  for(let i=0;i<shift.length;i++){
    const most=offset(net,e,false,0,width[i])+clearance,least=(net.back[e]?offset(net,e,true,0,width[i]):offset(net,e,false,net.forward[e]-1,width[i]))-clearance
    const high=right[i]-most,low=-left[i]-least
    if(shift[i]>high)shift[i]=Math.max(high,Math.min(-past,shift[i]))
    if(shift[i]<low)shift[i]=Math.min(low,Math.max(past,shift[i]))
  }
}
// Two roads that part or join at a small angle share their paving there.
function forked(net:Net,e:number,last:boolean){
  const node=last?net.to[e]:net.from[e],[u,v]=heading(net,e,last)
  for(let i=net.at[node];i<net.at[node+1];i++){
    const f=net.meet[i]
    if(f===e||!net.open[f]||net.flags[f]&TUNNEL)continue
    for(const end of [false,true])if((end?net.to[f]:net.from[f])===node){
      const [a,b]=heading(net,f,end)
      if((u*a+v*b)*(end===last?1:-1)>.85)return true
    }
  }
  return false
}
// Neighbouring sections are surveyed one by one. Agree on one cross-section where
// they meet, or every joint would be a sideways step that traffic brakes for.
function level(net:Net,e:number,site:Site,known:Survey,own:Axis&Cross){
  const shift=own.shift.slice(),width=own.width.slice(),n=shift.length,length=(n-1)*own.step,range=Math.min(60,length/2)
  // The arcs of a roundabout all follow its island already.
  if(net.flags[e]&RING)return {shift,width}
  for(const last of [false,true]){
    const next=onward(net,e,last),fork=forked(net,e,last)||!!next&&forked(net,next.f,next.end),i=last?n-1:0
    if(!next&&!fork)continue
    const other=next?survey(net,next.f,site,known):own,j=next?next.end?other.shift.length-1:0:i,sign=next?.end===last?-1:1
    // The line of the map is the better guide where the paving belongs to both.
    const divide=own.divided!==other.divided
    const ds=fork||divide?-own.shift[i]:(other.shift[j]*sign-own.shift[i])/2,dw=(other.width[j]-own.width[i])/2
    const lanes=!!next&&net.forward[e]+net.back[e]===net.forward[next.f]+net.back[next.f]
    for(let k=0;k*own.step<range&&k<n;k++){
      const f=k*own.step/range,ease=1-f*f*(3-2*f),at=last?n-1-k:k
      shift[at]+=ds*ease
      if(lanes)width[at]+=dw*ease
    }
  }
  squeeze(net,e,{shift,width},own.cars)
  squeeze(net,e,{shift,width},own.trams,.8)
  return {shift,width}
}

function line(net:Net,e:number):Axis{
  const {points:p,first}=net,a=first[e],b=first[e+1]-1,length=net.length[e]
  const step=net.rank[e]===5?8:5,m=Math.max(2,Math.ceil(length/step)),n=m+1,ds=length/m
  const x=new Float64Array(n),z=new Float64Array(n)
  let j=a,done=0
  for(let i=0;i<n;i++){
    const goal=Math.min(length,i*ds)
    let d=Math.hypot(p[2*j+2]-p[2*j],p[2*j+3]-p[2*j+1])
    while(j<b-1&&done+d<goal){done+=d;j++;d=Math.hypot(p[2*j+2]-p[2*j],p[2*j+3]-p[2*j+1])}
    const t=d?Math.min(1,(goal-done)/d):0
    x[i]=p[2*j]+(p[2*j+2]-p[2*j])*t;z[i]=p[2*j+1]+(p[2*j+3]-p[2*j+1])*t
  }
  // The map keeps corners to a metre. Round them off within that. A roundabout would shrink.
  if(!(net.flags[e]&RING))for(let k=0;k<4;k++){
    let u=x[0],v=z[0]
    for(let i=1;i<n-1;i++){
      const s=x[i],t=z[i]
      x[i]=(u+2*s+x[i+1])/4;z[i]=(v+2*t+z[i+1])/4
      u=s;v=t
    }
  }
  const nx=new Float64Array(n),nz=new Float64Array(n)
  for(let i=0;i<n;i++){
    const dx=x[Math.min(m,i+1)]-x[Math.max(0,i-1)],dz=z[Math.min(m,i+1)]-z[Math.max(0,i-1)],d=Math.hypot(dx,dz)||1
    nx[i]=-dz/d;nz[i]=dx/d
  }
  return {x,z,nx,nz,step:ds}
}

// A street over an underpass runs on a slab that the map does not know. The relief below it lies in the trench,
// so a lane that reaches the slab on its level stays on it. Either end can lie on the slab itself.
function carried(at:readonly (readonly [number,number])[],y:Float64Array,site:Site,step:number){
  const on=new Uint8Array(y.length)
  for(const way of [1,-1])for(let i=way>0?1:y.length-2;i>=0&&i<y.length;i+=way){
    const from=y[i-way]
    if(!Number.isFinite(from))continue
    const deck=site.deck(...at[i],from)
    if(deck!==undefined&&deck-y[i]>.5&&Math.abs(deck-from)<.3+step*.1){y[i]=deck;on[i]=1}
  }
  return on
}

export function course(net:Net,e:number,site:Site,known:Survey=new Map()):Course{
  // There is no road surface to sample under the roof. Keep the lanes
  // open at their mapped width and use the terrain only at the portals.
  if(net.flags[e]&TUNNEL){
    const axis=line(net,e),n=axis.x.length
    const width=new Float64Array(n).fill((net.forward[e]+net.back[e])*3.35)
    const y=axis.x.map((x,i)=>site.relief(x,axis.z[i])??NaN)
    return {...axis,y,width,shift:new Float64Array(n),rough:false,open:true}
  }
  const own=survey(net,e,site,known),{x,z,nx,nz,step:ds,share}=own,{shift,width}=level(net,e,site,known,own)
  const n=x.length,m=n-1,y=new Float64Array(n)
  part(net,e,x,z,nx,nz,shift,ds)
  // Keep the entire carriageway on its side of a platform, including a
  // bus flank and a little room by the kerb. Ease out before the ramp.
  if(site.platformEdge&&!(net.flags[e]&BRIDGE)){
    let edges:Sides|undefined
    for(let i=0;i<n;i++){
      const d=site.platformEdge(x[i],z[i],nx[i],nz[i])
      if(d===undefined||Math.abs(d)>14)continue
      edges??=[new Float64Array(n).fill(Infinity),new Float64Array(n).fill(Infinity)]
      edges[d>0?1:0][i]=Math.abs(d)
    }
    if(edges){
      for(const row of edges){
        for(let i=1;i<n;i++)row[i]=Math.min(row[i],row[i-1]+ds*.08)
        for(let i=n-2;i>=0;i--)row[i]=Math.min(row[i],row[i+1]+ds*.08)
      }
      squeeze(net,e,{shift,width},edges,4,1.5)
    }
  }
  let rough=false,blocked=0,paved=share
  const at=Array.from(x,(_,i)=>[x[i]+nx[i]*shift[i],z[i]+nz[i]*shift[i]] as const)
  const ground=(i:number)=>{
    const u=x[i]+nx[i]*shift[i],v=z[i]+nz[i]*shift[i]
    // A bridge can be split into several ways above the same rail yard.
    // The ends of those ways are on the deck, well above the relief.
    const deck=site.roadDeck?.(u,v)
    if(deck!==undefined)return deck
    if(site.paving(u,v)===undefined){rough=true;return site.relief(u,v)??NaN}
    return site.surface(u,v,NaN).y
  }
  if(net.flags[e]&BRIDGE){
    const y0=ground(0),y1=ground(m)
    for(let i=0;i<n;i++){
      const guess=y0+(y1-y0)*i/m,u=x[i]+nx[i]*shift[i],v=z[i]+nz[i]*shift[i]
      const deck=site.deck(u,v,guess)
      if(deck!==undefined&&Math.abs(deck-guess)<7){y[i]=deck;continue}
      // The city has no deck here. No height means no car is drawn: traffic
      // skips the gap and carries on where the road does.
      const known=site.paving(u,v)!==undefined,under=known?site.surface(u,v,NaN):{y:site.relief(u,v)??NaN,kind:''}
      y[i]=under.y<guess-1.2||under.kind==='water'||!known&&under.y<.6?NaN:guess
    }
    if(!Number.isFinite(y0+y1))return {x,y,z,nx,nz,shift,width,step:ds,rough,open:false}
  }else{
    const stop=new Uint8Array(n)
    for(let i=0;i<n;i++){
      const [u,v]=at[i],base=site.relief(u,v)
      if(site.paving(u,v)===undefined){rough=true;y[i]=base??NaN;continue}
      const q=site.surface(u,v,base??NaN)
      y[i]=q.y
      if(q.blocked||q.kind==='water'||q.kind==='platform')stop[i]=1
    }
    const on=rough?undefined:carried(at,y,site,ds)
    for(let i=0;i<n;i++){
      if(stop[i]&&!on?.[i])blocked++
      // The slab is the road here, whatever the floor of the trench is made of.
      if(on?.[i]&&!surely.has(site.paving(...at[i])??-1))paved+=1/n
    }
  }
  let open=paved>.62&&blocked*ds<7
  if(!(net.flags[e]&BRIDGE))for(let i=0;i<n;i++)
    if(!Number.isFinite(y[i])||i&&!rough&&Math.abs(y[i]-y[i-1])>(net.rank[e]>2?3:1.1)+ds*.16)open=false
  if(!(net.flags[e]&BRIDGE)&&rough)for(let i=1;i<m;i++)y[i]=(y[i-1]+2*y[i]+y[i+1])/4
  return {x,y,z,nx,nz,shift,width,step:ds,rough,open}
}

// Distance of one lane from the middle of the carriageway, positive to the
// right of the line. Lane 0 is always the rightmost in its own direction.
export function offset(net:Net,e:number,back:boolean,lane:number,width:number){
  const f=net.forward[e],b=net.back[e]
  if(!b){
    if(f===1)return net.flags[e]&RING?0:Math.max(0,Math.min(width/2-2.1,width-5.4))
    const pitch=Math.max(3,Math.min(3.7,width/f))
    return ((f-1)/2-lane)*pitch
  }
  const n=back?b:f,pitch=Math.max(2.9,Math.min(3.5,width/(f+b)))
  const inner=f===b?Math.max(1.5,pitch/2):pitch/2
  const side=inner+(n-1-lane)*pitch
  return back?-side:side
}

export interface Line {x:number[];y:number[];z:number[];v:number[];length:number}
export function speeds(line:Line,top:number,ease=1.5){
  const {x,z,v}=line,n=x.length,ds=line.length/(n-1)
  for(let i=0;i<n;i++){
    const a=Math.max(0,i-2),b=Math.min(n-1,i+2),m=Math.min(n-2,Math.max(1,i))
    const ux=x[m]-x[a],uz=z[m]-z[a],vx=x[b]-x[m],vz=z[b]-z[m]
    const bend=Math.abs(Math.atan2(ux*vz-uz*vx,ux*vx+uz*vz)),reach=(Math.hypot(ux,uz)+Math.hypot(vx,vz))/2
    v[i]=Math.max(3.2,Math.min(top,Math.sqrt(2.1*reach/Math.max(bend,1e-4))))
  }
  for(let i=n-2;i>=0;i--)v[i]=Math.min(v[i],Math.sqrt(v[i+1]**2+2*ease*ds))
}
export function laneLine(net:Net,e:number,c:Course,back:boolean,lane:number,head:number,tail:number):Line{
  const length=net.length[e],m=c.x.length-1,from=head,to=length-tail
  const count=Math.max(2,Math.ceil((to-from)/(net.rank[e]===5?8:5)))
  const line:Line={x:[],y:[],z:[],v:[],length:0}
  for(let i=0;i<=count;i++){
    let s=from+(to-from)*i/count
    if(back)s=length-s
    const f=s/c.step,j=Math.min(m-1,Math.max(0,Math.floor(f))),t=f-j
    const mix=(v:Float64Array)=>v[j]+(v[j+1]-v[j])*t
    const d=mix(c.shift)+offset(net,e,back,lane,mix(c.width))
    line.x.push(mix(c.x)+mix(c.nx)*d);line.z.push(mix(c.z)+mix(c.nz)*d);line.y.push(mix(c.y))
    if(i)line.length+=Math.hypot(line.x[i]-line.x[i-1],line.z[i]-line.z[i-1])
  }
  speeds(line,net.speed[e])
  return line
}

// A long junction can dip between the two lane ends. Keep the grade
// between them if a tile is missing or the street belongs to another level.
function turnHeights(line:Line,site:Site){
  const y=line.y.slice(),last=y.length-1
  for(let i=1;i<=last;i++){
    const x=line.x[i],z=line.z[i]
    if(i<last){
      if(site.paving(x,z)===undefined)return
      const floor=site.surface(x,z,y[i])
      if(floor.blocked||floor.kind==='water'||!Number.isFinite(floor.y)||Math.abs(floor.y-y[i])>1.2)return
      y[i]=floor.y
    }
    const step=Math.hypot(x-line.x[i-1],z-line.z[i-1])
    if(Math.abs(y[i]-y[i-1])>.16*step+.1)return
  }
  line.y=y
}

// A cubic turn between the end of one lane and the start of another.
export function turnLine(a:Line,b:Line,top:number,site?:Site):Line|undefined{
  const n=a.x.length-1
  let px=a.x[n],pz=a.z[n],qx=b.x[0],qz=b.z[0],d=Math.hypot(qx-px,qz-pz)
  let ux=px-a.x[n-1],uz=pz-a.z[n-1],vx=b.x[1]-qx,vz=b.z[1]-qz
  const u=Math.hypot(ux,uz)||1,v=Math.hypot(vx,vz)||1
  ux/=u;uz/=u;vx/=v;vz/=v
  // On the inside of a bend the two ends can touch. Reach back a little, so
  // that the road still carries on.
  if(d<.4){
    px-=ux*.3;pz-=uz*.3;qx+=vx*.3;qz+=vz*.3
    d=Math.hypot(qx-px,qz-pz)
    if(d<.2)return
  }
  const long=d>30,count=Math.max(2,Math.min(28,Math.ceil(d/(long?3:1.3)))),line:Line={x:[],y:[],z:[],v:[],length:0}
  for(let i=0;i<=count;i++){
    const t=i/count,h=1-t,k=d*.37,a0=h*h*h,a1=3*h*h*t,a2=3*h*t*t,a3=t*t*t
    line.x.push(a0*px+a1*(px+ux*k)+a2*(qx-vx*k)+a3*qx)
    line.z.push(a0*pz+a1*(pz+uz*k)+a2*(qz-vz*k)+a3*qz)
    line.y.push(a.y[n]+(b.y[0]-a.y[n])*t)
    if(i)line.length+=Math.hypot(line.x[i]-line.x[i-1],line.z[i]-line.z[i-1])
  }
  // The motion kernel advances by distance, not by the cubic parameter.
  // The coarse samples across long junctions can differ by metres.
  const step=line.length/count
  // Re-space only curves with a visible burst of speed over one interval.
  // Allow the same 30% and half metre as the camera continuity check.
  if(long&&line.x.some((x,i)=>i>0&&Math.hypot(x-line.x[i-1],line.z[i]-line.z[i-1])>1.3*step+.5)){
    const x=line.x.slice(),z=line.z.slice()
    let j=0,start=0,end=Math.hypot(x[1]-x[0],z[1]-z[0])
    for(let i=1;i<count;i++){
      const target=i*step
      while(end<target){
        start=end;j++
        end+=Math.hypot(x[j+1]-x[j],z[j+1]-z[j])
      }
      const t=(target-start)/(end-start)
      line.x[i]=x[j]+(x[j+1]-x[j])*t
      line.z[i]=z[j]+(z[j+1]-z[j])*t
    }
  }
  if(long&&site)turnHeights(line,site)
  speeds(line,top)
  return line
}
