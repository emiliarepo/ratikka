import type {Bounds,XY} from './data.js'
import {colour} from './palette.js'
import {clamp} from '../../core/route.js'

/** A point every ten metres of a line, with the direction there. */
export interface Step {x:number;z:number;tx:number;tz:number}
export function steps(shape:readonly XY[]):Step[]{
  const out:Step[]=[]
  let last:Step|undefined
  for(let i=1;i<shape.length;i++){
    const [x,z]=shape[i-1],[u,v]=shape[i],len=Math.hypot(u-x,v-z)
    if(!len)continue
    const n=Math.ceil(len/10),tx=(u-x)/len,tz=(v-z)/len
    for(let j=0;j<n;j++)out.push({x:x+(u-x)*j/n,z:z+(v-z)*j/n,tx,tz})
    last={x:u,z:v,tx,tz}
  }
  if(last)out.push(last)
  return out
}

type Kind='train'|'metro'|'tram'
const kindOf=(line:string):Kind=>/^\d/.test(line)?'tram':line[0]==='M'?'metro':'train'
/** Metres apart that lines may run and still share one group of labels. */
const beside:Record<Kind,number>={train:130,metro:60,tram:30}
/** Steps between two looks at which lines run here. */
const stride=6
const byName=new Intl.Collator('fi',{numeric:true}).compare

/** A line at a place: the step of its path there. */
interface Member {line:string;index:number;x:number;z:number}
interface Look {x:number;z:number;members:Member[];across:XY;room:number}
/** A stretch where the same lines run side by side. */
export interface Stretch {kind:Kind;looks:Look[]}

/** Every stretch of the network, each once. A line that comes back along its own way counts once too. */
export function stretches(rows:readonly {line:string;shape:readonly XY[]}[],stops:readonly {x:number;z:number}[]):Stretch[]{
  const out:Stretch[]=[],one=new Map(rows.toReversed().map(r=>[r.line,r.shape]))
  const block=(x:number,z:number)=>Math.floor(x/200)*10000+Math.floor(z/200)
  const stopsNear=new Map<number,{x:number;z:number}[]>()
  for(const s of stops){const id=block(s.x,s.z);stopsNear.set(id,[...stopsNear.get(id)??[],s])}
  for(const kind of ['train','metro','tram'] as const){
    const lines=[...one].filter(([line])=>kindOf(line)===kind).sort(([a],[b])=>byName(a,b)).map(([line,shape])=>({line,nodes:steps(shape)}))
    const reach=beside[kind],size=Math.max(60,reach),cell=(x:number,z:number)=>Math.floor(x/size)*10000+Math.floor(z/size)
    const grid=new Map<number,{line:string;index:number;n:Step}[]>()
    for(const {line,nodes} of lines)for(let index=0;index<nodes.length;index+=2){
      const n=nodes[index],id=cell(n.x,n.z),bucket=grid.get(id)
      if(bucket)bucket.push({line,index,n})
      else grid.set(id,[{line,index,n}])
    }
    for(const {line,nodes} of lines){
      let run:Look[]=[],now=''
      const close=()=>{if(run.length)out.push({kind,looks:run});run=[]}
      for(let index=0;index<nodes.length;index+=stride){
        const n=nodes[index],near=new Map([[line,{index,x:n.x,z:n.z,d:0}]]),id=cell(n.x,n.z)
        for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(const m of grid.get(id+i*10000+j)??[]){
          if(m.line===line||Math.abs(n.tx*m.n.tx+n.tz*m.n.tz)<.8)continue
          const d=Math.hypot(n.x-m.n.x,n.z-m.n.z)
          if(d<reach&&d<(near.get(m.line)?.d??Infinity))near.set(m.line,{index:m.index,x:m.n.x,z:m.n.z,d})
        }
        const members=[...near].map(([line,{index,x,z}])=>({line,index,x,z})).sort((a,b)=>byName(a.line,b.line)),set=members.map(m=>m.line).join()
        if(set!==now){close();now=set}
        if(members[0].line!==line)continue
        let room=200
        for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(const s of stopsNear.get(block(n.x,n.z)+i*10000+j)??[])
          room=Math.min(room,Math.max(Math.abs(s.x-n.x),Math.abs(s.z-n.z)))
        run.push({x:n.x,z:n.z,members,across:[-n.tz,n.tx],room})
      }
      close()
    }
  }
  return out
}

/** Where a group of labels may stand. It belongs to its stretch and never moves along it. */
export interface Place {id:number;lines:string[];members:Member[];x:number;z:number;across:XY}

/** The places in the order they are filled: first the fewest labels that name every line once,
 * then the middles of the stretches, and then ever finer parts for a closer look. */
export function places(all:readonly Stretch[],hidden:string,covered:(x:number,z:number)=>boolean):Place[]{
  const found:{look:Look;rank:number;stretch:Stretch}[]=[],middles:{stretch:Stretch;look:Look}[]=[]
  const names=(s:Stretch)=>s.looks[0].members.map(m=>m.line).filter(l=>l!==hidden)
  for(const stretch of all){
    if(!names(stretch).length)continue
    const looks=stretch.looks.filter(l=>covered(l.x,l.z))
    if(!looks.length)continue
    for(let parts=1;;parts*=2){
      const size=looks.length/parts
      if(parts>1&&size<1)break
      for(let i=0;i<parts;i++){
        // Keep clear of stops, in the middle half of the part.
        const from=Math.floor((i+.25)*size),to=Math.max(from+1,Math.ceil((i+.75)*size))
        const look=looks.slice(from,to).reduce((a,b)=>b.room>a.room?b:a)
        if(parts===1)middles.push({stretch,look})
        found.push({look,rank:size,stretch})
      }
    }
  }
  const first=new Set(cover(middles.map(({stretch,look})=>({look,lines:names(stretch),length:stretch.looks.length}))))
  const seen=new Set<Look>()
  return found.sort((a,b)=>Number(first.has(b.look))-Number(first.has(a.look))||b.rank-a.rank)
    .filter(({look})=>!seen.has(look)&&!!seen.add(look))
    .map(({look:{members,across}},id)=>{
      const shown=members.filter(m=>m.line!==hidden)
      return {id,lines:shown.map(m=>m.line),members:shown,x:shown[0].x,z:shown[0].z,across}
    })
}

/** The groups that name every line with the fewest labels. Among equals, those on the longest stretches. */
function cover(groups:readonly {look:Look;lines:readonly string[];length:number}[]):Look[]{
  const lines=[...new Set(groups.flatMap(g=>g.lines))],bit=new Map(lines.map((l,i)=>[l,1<<i])),all=(1<<lines.length)-1
  const best=new Map<number,{look:Look;mask:number;cost:number}>()
  for(const {look,lines,length} of groups){
    const mask=lines.reduce((m,l)=>m|bit.get(l)!,0),cost=8+10*lines.length-Math.log2(length),old=best.get(mask)
    if(!old||cost<old.cost)best.set(mask,{look,mask,cost})
  }
  const options=[...best.values()],known=new Map<number,{cost:number;looks:Look[]}>([[all,{cost:0,looks:[]}]])
  function rest(done:number):{cost:number;looks:Look[]}{
    const old=known.get(done)
    if(old)return old
    const next=~done&(done+1)
    let result={cost:Infinity,looks:[] as Look[]}
    for(const o of options)if(o.mask&next){
      const {cost,looks}=rest(done|o.mask)
      if(cost+o.cost<result.cost)result={cost:cost+o.cost,looks:[o.look,...looks]}
    }
    known.set(done,result)
    return result
  }
  return rest(0).looks
}

export interface Label {place:Place;slot:number;at:XY;foot:XY;box:Bounds}
interface Frame {
  /** Pixels between two groups that name the same line. */
  gap:number
  small:boolean
  /** Where a place is on the screen now. Undefined when it is out of view. */
  at(place:Place):XY|undefined
  fits(box:Bounds,stem:readonly Bounds[]):boolean
  take(box:Bounds):void
  /** Whether a box beside a line hides another line. */
  hides(box:Bounds):boolean
}

function size(lines:readonly string[],small:boolean){
  const plain=lines.length>1&&lines.every(l=>colour(l)===colour(lines[0]))
  const columns=lines.length>4?Math.ceil(lines.length/2):lines.length,rows=Math.ceil(lines.length/columns)
  const cell=Math.max(...lines.map(l=>plain?(small?7:9)+l.length*7:(small?15:20)+l.length*6)),high=small?19:23
  return {plain,columns,rows,cell,high,w:columns*cell+(plain?6:(columns-1)*2),h:rows*high+(plain?0:(rows-1)*2)}
}

const box=([x,y]:XY,w:number,h:number):Bounds=>[x-w/2,y-h/2,x+w/2,y+h/2]
/** On the line, or beside it at one of four fixed distances. */
function label(place:Place,slot:number,foot:XY,small:boolean):Label{
  const {w,h}=size(place.lines,small),[a,b]=place.across
  const far=slot?((slot>2?34:14)+Math.abs(a)*w/2+Math.abs(b)*h/2)*(slot%2?1:-1):0
  const at:XY=[foot[0]+a*far,foot[1]+b*far]
  return {place,slot,foot,at,box:box(at,w,h)}
}
const stem=({slot,at,foot}:Label)=>slot?[0,.3,.6].map(t=>box([foot[0]+(at[0]-foot[0])*t,foot[1]+(at[1]-foot[1])*t],4,4)):[]

const fade=140
/** The groups in view. One that is shown keeps its place until it no longer fits there. */
export class LineLabels{
  shown:Label[]=[]
  private ink=new Map<string,{label:Label;alpha:number}>()
  private clock:number|undefined
  private fresh=true

  /** Start over, for another set of lines. */
  reset(){this.shown=[];this.ink.clear();this.fresh=true;this.clock=undefined}

  /** Whether a line here has no other label within `gap`, and none of them has one within `least`. */
  private wanted({lines}:Place,[x,y]:XY,gap:number,least:number){
    const far=lines.map(line=>Math.min(...this.shown.filter(s=>s.place.lines.includes(line)).map(s=>Math.hypot(s.foot[0]-x,s.foot[1]-y))))
    return Math.max(...far)>=gap&&Math.min(...far)>=least
  }
  private put(found:Label,frame:Frame){this.shown.push(found);frame.take(found.box);for(const b of stem(found))frame.take(b)}

  /** First the chosen line's own number, then what was there before. New labels and names go around them. */
  keep(own:Place|undefined,frame:Frame){
    const before=this.shown.toSorted((a,b)=>a.place.id-b.place.id)
    this.shown=[]
    const foot=own&&frame.at(own)
    if(foot){
      const found=label(own,0,foot,frame.small)
      if(frame.fits(found.box,[]))this.put(found,frame)
    }
    for(const {place,slot} of before){
      const foot=place.id===own?.id?undefined:frame.at(place)
      if(!foot||!this.wanted(place,foot,frame.gap*.6,150))continue
      const found=label(place,slot,foot,frame.small)
      if(frame.fits(found.box,stem(found)))this.put(found,frame)
    }
  }
  /** Then new ones, wherever a line has none nearby. */
  add(all:readonly Place[],frame:Frame){
    for(const place of all){
      const foot=frame.at(place)
      if(foot&&this.wanted(place,foot,frame.gap,180))this.stand(place,foot,frame)
    }
  }
  /** Last, lines that no label names yet. Where they share tracks with named ones, only they are named. */
  rest(all:readonly Place[],frame:Frame){
    const named=new Set(this.shown.flatMap(l=>l.place.lines))
    for(const place of all){
      const members=place.members.filter(m=>!named.has(m.line))
      if(!members.length)continue
      const own={...place,members,lines:members.map(m=>m.line),x:members[0].x,z:members[0].z},foot=frame.at(own)
      if(foot&&this.stand(own,foot,frame))for(const {line} of own.members)named.add(line)
    }
  }
  private stand(place:Place,foot:XY,frame:Frame){
    const options=[0,1,2,3,4].map(slot=>label(place,slot,foot,frame.small)).filter(l=>frame.fits(l.box,stem(l)))
    const found=options.find(l=>!l.slot||!frame.hides(l.box))??options[0]
    if(found)this.put(found,frame)
    return !!found
  }

  /** Draw with a short fade. Returns whether another picture is needed. */
  draw(c:CanvasRenderingContext2D,small:boolean,paper:string,now:number,still:boolean,at:(place:Place)=>XY){
    const step=this.fresh||still?1:clamp((now-(this.clock??now-16))/fade,0,1)
    this.fresh=false
    const target=new Map(this.shown.map(l=>[l.place.id+'/'+l.slot+'/'+l.place.lines,l]))
    for(const [id,label] of target)this.ink.set(id,{label,alpha:Math.min(1,(this.ink.get(id)?.alpha??0)+step)})
    let busy=false
    c.save()
    for(const [id,ink] of this.ink){
      const going=!target.has(id)
      if(going){
        ink.alpha-=step
        if(ink.alpha<=0){this.ink.delete(id);continue}
        ink.label=label(ink.label.place,ink.label.slot,at(ink.label.place),small)
      }
      busy||=going||ink.alpha<1
      c.globalAlpha=ink.alpha
      paint(c,ink.label,small,paper)
    }
    c.restore()
    this.clock=busy?now:undefined
    return busy
  }
}

function paint(c:CanvasRenderingContext2D,{place:{lines},slot,at,foot,box:[l,t]}:Label,small:boolean,paper:string){
  const {plain,columns,rows,cell,high,w,h}=size(lines,small),ink=colour(lines[0])
  const round=(x:number,y:number,w:number,h:number,r:number,fill:string)=>{c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill()}
  if(slot){
    for(const [style,width] of [[paper,4],[ink,2]] as const){
      c.beginPath();c.moveTo(...foot);c.lineTo(...at);c.strokeStyle=style;c.lineWidth=width;c.stroke()
    }
    c.beginPath();c.arc(...foot,2.6,0,Math.PI*2);c.fillStyle=ink;c.fill()
    c.strokeStyle=paper;c.lineWidth=1.2;c.stroke()
  }
  round(l-2,t-2,w+4,h+4,8,paper)
  if(plain)round(l,t,w,h,6,ink)
  c.font='800 '+(small?12:14)+'px Manrope, sans-serif';c.textAlign='center';c.textBaseline='middle'
  lines.forEach((line,i)=>{
    const row=Math.floor(i/columns),column=i%columns,gap=plain?0:2
    // A shorter second row stands in the middle.
    const inset=row===rows-1?(columns*rows-lines.length)*(cell+gap)/2:0
    const x=l+(plain?3:0)+inset+column*(cell+gap),y=t+row*(high+gap)
    if(!plain)round(x,y,cell,high,6,colour(line))
    c.fillStyle='#fff';c.fillText(line,x+cell/2,y+high/2+.5)
  })
}
