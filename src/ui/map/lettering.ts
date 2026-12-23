import type {MetroEntrance} from './index.js'
import {mapColours} from './palette.js'
import type {Bounds,Projection,Span,XY,Location} from './data.js'
import type {atlas as atlasLayer} from './atlas.js'
import {colour,stroke} from './network.js'
import {along,beside} from './spread.js'

export interface StopNode extends Location {
  key:string; index:number; u:number; v:number; end:boolean; name:string; priority:number
  /** Where the stop is, when its dot had to move away from another. */
  u0?:number; v0?:number
}
export interface MetroHit {r:Bounds;point:MetroEntrance}
export interface Hit {r:Bounds; n:StopNode}
export function dot(c:CanvasRenderingContext2D,x:number,y:number,r:number,fill:string,border?:string,w=1){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=fill;c.fill()
  if(border)stroke(c,border,w)
}

function rect(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number,fill:string){
  c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill()
}

const anchor:Record<string,string>={
  Rautatientori:'senw',Kaisaniemenkatu:'eswn',Kaisaniemenpuisto:'ewsn',
  Hakaniemi:'nwse',Merihaka:'snwe',Nihti:'nswe',Korkeasaari:'swne',
  Kruunuvuori:'swne',Hopealaakso:'esnw',Gunillankallio:'eswn',Reiherintie:'wnes',
  Yliskylänkulma:'swne','Yliskylän keskusta':'nwse'
}
const seas:[string,number,number,number][]=[
  ['Kruunuvuorenselkä',2500,530,.035],['Vanhankaupunginselkä',2630,-3640,.105],
  ['Pohjoissatama',1160,-465,.33],['Eteläsatama',770,565,.26],['Töölönlahti',-445,-1150,.38],
  ['Laajalahti',-5180,-3370,.095],['Seurasaarenselkä',-3420,-880,.1],
  ['Suomenlahti',2570,4700,.025]
]

export function lettering(c:CanvasRenderingContext2D,{w,h,k,screen}:Projection,obstacles:Bounds[],colours=mapColours()){
  const {ink,paper}=colours
  const boxes=[...obstacles],tracks:XY[]=[],printed=new Set<string>(),hits:Hit[]=[]
  const box=(x:number,y:number,a:number,b:number):Bounds=>[x-a/2,y-b/2,x+a/2,y+b/2]
  function clear(r:Bounds,p=3){
    return r[0]>7&&r[1]>7&&r[2]<w-7&&r[3]<h-7&&
      !boxes.some(([l,t,a,b])=>l<r[2]+p&&t<r[3]+p&&a>r[0]-p&&b>r[1]-p)
  }
  function free(r:Bounds){
    return !tracks.some(([x,y])=>x>=r[0]-3&&x<=r[2]+3&&y>=r[1]-3&&y<=r[3]+3)
  }
  function reserve(points:XY[]){
    for(let i=1;i<points.length;i++){
      const [x,y]=points[i-1],[a,b]=points[i]
      if(Math.max(x,a)<0||Math.min(x,a)>w||Math.max(y,b)<0||Math.min(y,b)>h)continue
      const n=Math.max(1,Math.ceil(Math.hypot(a-x,b-y)/6))
      for(let j=0;j<n;j++)tracks.push([x+(a-x)*j/n,y+(b-y)*j/n])
    }
  }
  function text(name:string,x:number,y:number,fill:string,halo=paper,width=4){
    c.textAlign='center';c.textBaseline='middle'
    c.lineWidth=width;c.strokeStyle=halo;c.strokeText(name,x,y)
    c.fillStyle=fill;c.fillText(name,x,y)
    printed.add(name)
  }
  function badge(line:string,x:number,y:number){
    if(x<35||x>w-35||y<28||y>h-28)return false
    const a=(w<480?15:20)+line.length*6,b=w<480?19:23,r=box(x,y,a,b)
    if(!clear(r,2))return false
    boxes.push(r)
    rect(c,r[0]-2,r[1]-2,a+4,b+4,8,paper)
    rect(c,r[0],r[1],a,b,6,colour(line))
    c.font='800 '+(w<480?12:14)+'px Manrope, sans-serif';c.fillStyle='#fff'
    c.textAlign='center';c.textBaseline='middle';c.fillText(line,x,y+.5)
    return true
  }
  /** The number of a line: on it where there is room, otherwise beside it with a stem.
   * `lanes` are the other lines, which it covers only when nothing else is left. */
  function number(line:string,points:readonly XY[],preferred:readonly XY[],lanes:readonly XY[]):XY|undefined{
    for(const at of preferred)if(badge(line,...at))return at
    const seen=([x,y]:XY)=>x>8&&x<w-8&&y>8&&y<h-8&&!obstacles.some(([l,t,r,b])=>x>l&&x<r&&y>t&&y<b)
    const places=along(points,seen)
    for(const {at} of places)if(badge(line,...at))return at
    const crowd=lanes.filter(seen),a=w<480?12:16,b=w<480?12:14
    // From far away a long stem would point at nothing in particular.
    const near=along(points,seen,10),gaps=k<.045?[20,28]:undefined
    for(const strict of [true,false])for(const {at,from} of beside(near,gaps)){
      const [x,y]=at
      if(strict&&crowd.some(([u,v])=>Math.abs(u-x)<a&&Math.abs(v-y)<b))continue
      const stem=[0,.25,.5,.75].map(t=>box(from[0]+(x-from[0])*t,from[1]+(y-from[1])*t,4,4))
      if(!stem.every(r=>clear(r,0))||x<35||x>w-35||y<28||y>h-28)continue
      if(!clear(box(x,y,(w<480?15:20)+line.length*6,w<480?19:23),2))continue
      c.beginPath();c.moveTo(...from);c.lineTo(x,y)
      stroke(c,paper,4);stroke(c,colour(line),2)
      dot(c,...from,2.6,colour(line),paper,1.2)
      badge(line,x,y)
      boxes.push(...stem)
      return at
    }
  }
  /** Ties a dot that moved to its place on the line. */
  function stem({u,v,u0=u,v0=v}:StopNode){
    if(Math.hypot(u-u0,v-v0)<4)return
    c.beginPath();c.moveTo(u0,v0);c.lineTo(u,v)
    stroke(c,paper,3.4);stroke(c,colours.leader,1.4)
  }
  function stops(nodes:StopNode[],line:string,playable:boolean,number:XY|null,routeInk=colours.route(line)){
    const small=w<540
    const printedNodes=nodes.slice().sort((a,b)=>b.priority-a.priority)
    for(const n of printedNodes){
      const size=n.end?(small?5.5:7):small?2.8:5
      stem(n)
      boxes.push(box(n.u,n.v,2*size+4,2*size+4))
      dot(c,n.u,n.v,size+1.6,paper,paper,2)
      dot(c,n.u,n.v,size,paper,routeInk,n.end?3:2.3)
      if(n.end)dot(c,n.u,n.v,2,routeInk)
    }
    // Keep platform dots and selection pins above the number in priority.
    // Stop names can choose another side. A blocked number waits for space.
    const shown=number&&badge(line,...number)?number:null
    for(const n of printedNodes){
      const {u,v,name,end}=n
      if(small&&!end&&k<.03&&playable)continue
      // Two platforms close together need the name only once.
      if(!end&&hits.some(h=>h.n.name===name&&Math.hypot(h.n.u-u,h.n.v-v)<90))continue
      const size=(small?12:14)+(end?2:0)
      c.font=(end?'800 ':'700 ')+size+'px Manrope, sans-serif'
      const names=end&&small&&name.includes(' ')?name.split(' '):[name]
      const a=Math.max(...names.map(s=>c.measureText(s).width))+6,b=(size+2)*names.length+4
      const dirs=anchor[name]||'ewns'
      let placed=false
      for(const gap of [end?17:14,25,42,61]){
        if(!end&&gap>25&&(!playable||small))break
        for(const d of dirs){
          let x=u+(d==='e'?1:d==='w'?-1:0)*(gap+a/2)
          let y=v+(d==='s'?1:d==='n'?-1:0)*(gap+b/2)
          if('sn'.includes(d))x=Math.min(w-a/2-9,Math.max(a/2+9,x))
          const r=box(x,y,a,b)
          if(!clear(r)||!free(r))continue
          if(gap>20&&Math.hypot(x-u,y-v)>30){
            const length=Math.hypot(x-u,y-v)
            const stop=Math.min(a/2/Math.abs(x-u),b/2/Math.abs(y-v))
            const ex=x-(x-u)*stop,ey=y-(y-v)*stop
            const mid=box((ex+u)/2,(ey+v)/2,1,1)
            if(!free(mid)||!clear(mid,0))continue
            const offset=(end?9:7)/length
            c.beginPath();c.moveTo(u+(x-u)*offset,v+(y-v)*offset);c.lineTo(ex,ey)
            stroke(c,colours.paper,2.7);stroke(c,colours.leader,1)
          }
          names.forEach((s,i)=>text(s,x,y+(i-(names.length-1)/2)*(size+2),end?routeInk:ink,paper,end?5:4))
          boxes.push(r);hits.push({r,n})
          placed=true;break
        }
        if(placed)break
      }
    }
    return shown
  }
  function metro(points:readonly MetroEntrance[],chosen?:MetroEntrance){
    const targets:MetroHit[]=[]
    if(k<.2)return targets
    const orange='#e43e13'
    const pins=points.map(point=>({point,at:screen(point.x,point.z)}))
      .filter(({at:[x,y]})=>x>=6&&x<w-6&&y>=6&&y<h-6)
      .sort((a,b)=>Number(b.point===chosen)-Number(a.point===chosen))
    for(const {at:[x,y]} of pins)boxes.push(box(x,y,10,10))
    c.save()
    c.textAlign='center';c.textBaseline='middle'
    const font='700 13px Manrope,sans-serif'
    for(const {point,at:[u,v]} of pins){
      const size=point.towards?44:36,half=size/2
      // Keep the playable threshold at its world coordinate. Offset the sign to leave
      // room for the player arrow and adjacent tram stops.
      for(const [dx,dy] of [[0,-24],[0,24],[-32,0],[32,0],[-26,-26],[26,-26],[-26,26],[26,26],[0,-39],[0,39],[-43,0],[43,0]]){
        const x=u+dx,y=v+dy,r=box(x,y,size,22)
        if(!clear(r)||!free(r))continue
        c.beginPath();c.moveTo(u,v);c.lineTo(x,y)
        stroke(c,paper,4);stroke(c,orange,2)
        dot(c,u,v,3,orange,paper,1.5)
        rect(c,x-half-2,y-13,size+4,26,6,paper)
        rect(c,x-half,y-11,size,22,4,'#143952')
        rect(c,x-half,y-11,21,22,4,orange)
        c.fillStyle='#fff'
        c.font='900 16px Manrope,sans-serif';c.fillText('M',x-half+10.5,y+.5)
        c.font=font;c.fillText(point.towards?'↑ '+point.label:point.label,x+10.5,y+.5,size-23)
        boxes.push(r);targets.push({r:box(x,y,size+4,28),point})
        targets.push({r:box(u,v,16,16),point})
        if(k>=.36||point===chosen){
          const street=k>=.65&&c.measureText(point.street).width+36<w/2?point.street:''
          const a=Math.max(c.measureText(point.fi).width,c.measureText(street).width)+6,b=street?32:17
          for(const side of [1,-1]){
            const cx=x+side*(half+6+a/2),label=box(cx,y,a,b)
            if(!clear(label)||!free(label))continue
            text(point.fi,cx,street?y-7:y,ink)
            if(street){
              c.font='500 12px Finlandica,sans-serif'
              text(street,cx,y+8,colours.streetLabel,colours.streetHalo)
            }
            boxes.push(label);targets.push({r:label,point});break
          }
        }
        break
      }
    }
    c.restore()
    return targets
  }
  function bridges(spans:Span[]){
    if(k<.15)return
    c.save()
    c.font='600 12px Finlandica,sans-serif'
    c.letterSpacing='.7px'
    for(const {name,points,kind} of spans){
      if(kind==='passage')continue
      const a=points[0],b=points[points.length-1],width=c.measureText(name).width
      if(Math.hypot(a[0]-b[0],a[2]-b[2])*k<width*1.35)continue
      const [x,,z,tx,tz]=points[Math.floor(points.length/2)]
      const [u,v]=screen(x,z),angle=Math.atan(tz/tx)
      const gap=Math.max(29,k*19)
      for(const side of [-1,1]){
        const hx=u-side*gap*Math.sin(angle),hy=v+side*gap*Math.cos(angle)
        const r=box(hx,hy,Math.abs(width*tx)+15,Math.abs(width*tz)+14)
        if(!clear(r,6))continue
        c.save();c.translate(hx,hy);c.rotate(angle)
        text(name,0,0,colours.waterLabel,colours.waterHalo,3);c.restore();boxes.push(r);break
      }
    }
    c.restore()
  }
  function geography(atlas:ReturnType<typeof atlasLayer>){
    c.save()
    c.font='italic 500 '+(k>.13?16:13)+'px Finlandica, sans-serif'
    c.letterSpacing='1.8px'
    for(const [name,x,z,min] of seas){
      if(k<min||printed.has(name))continue
      const [u,v]=screen(x,z),r=box(u,v,c.measureText(name).width,19)
      if(clear(r,12)&&free(r)){text(name,u,v,colours.seaLabel,colours.seaHalo,3);boxes.push(r)}
    }
    c.letterSpacing=k>.17?'1.8px':'1px'
    for(const [,name,x,z,kind] of atlas.names){
      const major=kind==='suburb'
      if(!major&&k<.32||printed.has(name)||k<.043)continue
      const [u,v]=screen(x,z)
      if(u<0||u>w||v<0||v>h)continue
      c.font='600 '+(major&&k>.16?13:11)+'px Finlandica, sans-serif'
      const s=name.toLocaleUpperCase('fi'),r=box(u,v,c.measureText(s).width,17)
      if(!clear(r,k>.14?19:29)||!free(r))continue
      text(s,u,v,colours.areaLabel,colours.areaHalo,3);boxes.push(r)
    }
    if(k>.36){
      c.letterSpacing='.2px';c.font='500 12px Finlandica, sans-serif'
      for(const [name,x,z,angle,length] of atlas.streets){
        if(length*k<55||printed.has(name))continue
        const [u,v]=screen(x,z)
        if(u<0||u>w||v<0||v>h)continue
        const a=c.measureText(name).width
        if(length*k<a*.9)continue
        const r=box(u,v,Math.abs(a*Math.cos(angle))+12,Math.abs(a*Math.sin(angle))+13)
        if(!clear(r,9)||!free(r))continue
        c.save();c.translate(u,v);c.rotate(angle)
        text(name,0,0,colours.streetLabel,colours.streetHalo,3);c.restore();boxes.push(r)
      }
    }
    c.restore()
  }
  const taken=(u:number,v:number)=>boxes.some(([l,t,r,b])=>u>l-3&&u<r+3&&v>t-3&&v<b+3)
  return {reserve,number,taken,stem,metro,bridges,stops,badge,geography,hits,protect:(u:number,v:number,r:number)=>boxes.push(box(u,v,r*2,r*2))}
}
