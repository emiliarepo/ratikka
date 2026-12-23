/** Paints the trip on the map. Everything comes from `moment`, so any point of the scroll can be drawn alone. */
import {along,at,beyond,clamp,end,last,moment,phase,pictures,start,stations,steps,track,walk,type Chart,type Moment,type Point,type Sky,type Track} from './trip.js'

type Rgb=readonly [number,number,number]
type Paint='land'|'sea'|'house'|'park'|'street'
const rgb=(hex:string):Rgb=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)) as unknown as Rgb
const palette=(land:string,sea:string,house:string,park:string,street:string):Record<Paint,Rgb>=>
  ({land:rgb(land),sea:rgb(sea),house:rgb(house),park:rgb(park),street:rgb(street)})
const skies:Record<Sky,Record<Paint,Rgb>>={
  day:palette('#efeee2','#bfdadb','#dbd3c1','#d3dfbd','#fffef9'),
  snow:palette('#f2f5f6','#b3ccd9','#cdd7de','#e0eae5','#ffffff'),
  dusk:palette('#f8dfbd','#8d88ab','#e3b48e','#e6d2a0','#fff3dd'),
  night:palette('#17363f','#0a212b','#28505a','#1b453f','#2b5560'),
  late:palette('#0f2a34','#071a22','#1d414b','#143831','#1f4450')
}
/** The same trip for a device in dark mode: a clear night, a snowy one and the last of the dusk. */
const darkSkies:typeof skies={
  ...skies,day:skies.night,
  snow:palette('#2a414b','#10252f','#3d5661','#2c4b4c','#48636e'),
  dusk:palette('#3b3448','#1a1b30','#56445c','#3f4148','#625065')
}
const white:Rgb=[255,255,255]
const mix=(a:Rgb,b:Rgb,t:number):Rgb=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
const css=(c:Rgb,alpha=1)=>`rgba(${c.map(Math.round).join()},${alpha})`

const trams=['','#926634','#205da2','#b83865','#603fa6','#007794','#c04f27','#407039','#a02d8a','#a67006','#425686','#a23f32','#007055','#007d87','','#5c4086']
/** The colours the game gives the lines. */
export const colour=(line:string)=>/^[IPL]$/.test(line)?'#8c4799':line[0]==='M'?'#cf3915':trams[parseInt(line)]
/** Side, roof and the number of cars. */
const vehicles:Readonly<Record<string,readonly [string,string,number]>>={
  12:['#007a50','#f7f6ee',5],4:['#0a5a3c','#f2bf45',3],I:['#8c4799','#fbfaf4',4],M1:['#cf3915','#f0693a',4]
}

function path(points:readonly number[],closed=false){
  const out=new Path2D
  for(let i=0;i<points.length;i+=2)out.lineTo(points[i],points[i+1])
  if(closed)out.closePath()
  return out
}

/** Houses, parks and streets of one square, from `detail.json`. */
export type Square=readonly [x:number,z:number,parts:Readonly<Partial<Record<'b'|'g'|'m'|'s',readonly (readonly number[])[]>>>]
interface Block{house:Path2D;lit:Path2D;park:Path2D;main:Path2D;street:Path2D}
function block([x,,parts]:Square):Block{
  const out:Block={house:new Path2D,lit:new Path2D,park:new Path2D,main:new Path2D,street:new Path2D}
  const add=(to:Path2D,row:readonly number[],closed:boolean)=>{
    let px=row[0]*2,pz=row[1]*2
    to.moveTo(px,pz)
    for(let i=2;i<row.length;i+=2)to.lineTo(px+=row[i]*2,pz+=row[i+1]*2)
    if(closed)to.closePath()
  }
  parts.b?.forEach((row,i)=>{
    add(out.house,row,true)
    if((i*7919+x)%10<3)add(out.lit,row,true)
  })
  for(const row of parts.g??[])add(out.park,row,true)
  for(const row of parts.m??[])add(out.main,row,false)
  for(const row of parts.s??[])add(out.street,row,false)
  return out
}

function pen(canvas:HTMLCanvasElement){
  const g=canvas.getContext('2d',{alpha:false})
  if(!g)throw Error('No canvas')
  return g
}

export interface Placed{now:Moment;x:number;y:number;night:number;light:number}

export function painter(canvas:HTMLCanvasElement,chart:Chart,theme:{readonly matches:boolean}){
  const g=pen(canvas)
  const tracks=chart.rides.map(track)
  const lines=chart.lines.map(([line,points])=>({line,points,path:path(points),track:track({line,path:points,stops:[]})}))
  const sea=new Path2D
  for(const ring of chart.water)sea.addPath(path(ring,true))
  // The compiled shore ends south of the islands. The rest of the gulf is one plain shape.
  const gulf=path([-14500,5870,12680,5870,12680,-2725,75000,-32000,75000,60000,-70000,60000,-70000,34000],true)
  let squares:{at:Square;block?:Block}[]=[],settled=0
  let W=0,H=0,D=1,still:HTMLCanvasElement|undefined

  function size(){
    W=innerWidth
    H=innerHeight
    D=Math.min(devicePixelRatio||1,2)
    canvas.width=Math.round(W*D)
    canvas.height=Math.round(H*D)
    still=undefined
  }

  const line=(points:readonly Point[],width:number,style:string)=>{
    g.strokeStyle=style
    g.lineWidth=width
    g.beginPath()
    for(const [x,y] of points)g.lineTo(x,y)
    g.stroke()
  }

  /** A vehicle from above, bending along its own track, with its line number over the front. */
  function vehicle(track:Track,front:number,k:number,screen:(p:Point)=>Point,night:number,alpha:number,size=1){
    if(alpha<=0)return
    const [side,roof,cars]=vehicles[track.line],s=(W<700?.85:1)*size,car=21*s,gap=2*s
    const place=(back:number)=>screen(at(track,front-back/k))
    const nose=place(0),behind=place(8),turn=Math.atan2(nose[1]-behind[1],nose[0]-behind[0])
    g.save()
    g.globalAlpha=alpha
    if(night>.05){
      g.save()
      g.translate(nose[0],nose[1])
      g.rotate(turn)
      g.globalAlpha=alpha*night
      const beam=g.createLinearGradient(0,0,120,0)
      beam.addColorStop(0,'#fff0b0b0')
      beam.addColorStop(1,'#fff0b000')
      g.fillStyle=beam
      g.beginPath()
      g.moveTo(0,-4);g.lineTo(125,-34);g.lineTo(125,34);g.lineTo(0,4)
      g.fill()
      g.restore()
    }
    const way:Point[]=[]
    for(let i=0;i<=cars*5;i++)way.push(place(i*(car+gap)/5))
    g.lineCap=g.lineJoin='round'
    g.save()
    g.translate(0,3)
    g.globalAlpha=alpha*.25
    line(way,20*s,'#04161c')
    g.restore()
    line(way,19*s,'#fffef9')
    line(way,15.5*s,side)
    line(way,8.5*s,roof)
    g.lineCap='butt'
    for(let i=1;i<cars;i++)line([place(i*(car+gap)-1.6),place(i*(car+gap)+1.6)],15.5*s,'#1b2a31')
    g.translate(nose[0],nose[1])
    g.save()
    g.rotate(turn)
    g.fillStyle='#1b2a31'
    g.beginPath()
    g.roundRect(-s,-5*s,5.5*s,10*s,2)
    g.fill()
    g.restore()
    g.font='700 17px Finlandica'
    const wide=Math.max(30,g.measureText(track.line).width+16)
    g.fillStyle='#fffef9'
    g.beginPath()
    g.roundRect(-wide/2-2.5,-50,wide+5,31,8)
    g.fill()
    g.fillStyle=colour(track.line)
    g.beginPath()
    g.roundRect(-wide/2,-47.5,wide,26,6)
    g.fill()
    g.fillStyle='#fff'
    g.textAlign='center'
    g.textBaseline='middle'
    g.fillText(track.line,0,-34)
    g.restore()
  }

  /** The dotted way between two stops, and whoever walks it. */
  function footpath([a,b]:readonly [Point,Point],gone:number,screen:(p:Point)=>Point,night:number){
    const [ax,ay]=screen(a),[bx,by]=screen(b),dots=Math.max(2,Math.round(Math.hypot(bx-ax,by-ay)/13))
    g.fillStyle=night>.5?'#ffce4d':'#122f32'
    for(let i=1;i<dots;i++){
      const t=i/dots
      g.globalAlpha=t<gone?1:.3
      g.beginPath()
      g.arc(ax+(bx-ax)*t,ay+(by-ay)*t,2.6,0,7)
      g.fill()
    }
    const x=ax+(bx-ax)*gone,y=ay+(by-ay)*gone,hop=Math.abs(Math.sin(gone*dots*.9))*3
    // Getting off at one end and on at the other.
    g.globalAlpha=phase(gone,0,.1)*(1-phase(gone,.88,1))
    g.fillStyle='#04161c40'
    g.beginPath()
    g.ellipse(x,y+2,8,3.5,0,0,7)
    g.fill()
    g.lineCap='round'
    line([[x,y-5-hop],[x,y-13-hop]],15,'#fffef9')
    line([[x,y-5-hop],[x,y-13-hop]],10,'#102e32')
    g.fillStyle='#fffef9'
    g.beginPath()
    g.arc(x,y-25-hop,8,0,7)
    g.fill()
    g.fillStyle='#ffb62e'
    g.beginPath()
    g.arc(x,y-25-hop,5.5,0,7)
    g.fill()
    g.globalAlpha=1
  }

  /** Small trams and trains on every line while the page rests on its first view. */
  function traffic(k:number,screen:(p:Point)=>Point,time:number,alpha:number){
    if(alpha<=0)return
    g.save()
    g.globalAlpha=alpha
    // Metres between two Metro trains. It fits a whole number of times into both lines, there and back,
    // and half of it lies between M1 and M2 all along the track they share, so that they never run in pairs.
    const metro=W<=760?7520:3760
    for(const [n,{line,track:way}] of lines.entries()){
      // I and P run the same loop, one each way round. A train that turns back at Helsinki already stands for the other line.
      if(line==='P')continue
      // L shares its track with I as far as Huopalahti. A quarter of their gap keeps it clear of I in both directions.
      const turn=way.length*2,gap=/^[IL]$/.test(line)?2*metro:line[0]==='M'?metro:165/k,count=Math.max(1,Math.round(turn/gap))
      const rail=/^[IML]/.test(line),ahead=!rail?n*977:line==='L'||line==='M2'&&W>760?metro/2:0
      // Both Metro lines cover one gap in the same time, or their trains would drift together.
      const pace=rail?17*turn/(count*gap):9
      for(let i=0;i<count;i++){
        const gone=(turn*i/count+ahead+time*pace/k)%turn
        const [x,y]=screen(at(way,gone<way.length?gone:turn-gone))
        g.fillStyle='#fffef9'
        g.beginPath()
        g.arc(x,y,4.4,0,7)
        g.fill()
        g.fillStyle=colour(line)
        g.beginPath()
        g.arc(x,y,2.7,0,7)
        g.fill()
      }
    }
    g.restore()
  }

  function draw(u:number,intro:number,time:number):Placed{
    const now=moment(tracks,u,W<=760),{step,travel,focus,centre}=now,from=stations[step],to=stations[step+1],phone=W<=760
    const span=now.span*(phone?.62:1),k=W/span
    // The first and the last view leave the left side, or the bottom of a phone, to their text.
    const side=step===0?1-phase(travel,.3,1):step===last-1?phase(travel,0,.8):0
    const cx=W*(phone?.5:.5+.2*side),cy=H*(phone?.5-.2*side:.52)
    const sky=theme.matches?darkSkies:skies,dark=(at:Sky)=>theme.matches||at==='night'||at==='late'?1:0,night=dark(from.sky)*(1-travel)+dark(to.sky)*travel
    // Between night and day the sun rises or sets, because their plain mix is grey.
    const low=from.sky==='day'&&to.sky==='late'||from.sky==='night'&&to.sky==='day'
    const paint=(what:Paint)=>{
      const [a,b]=[sky[from.sky][what],sky[to.sky][what]]
      return !low?mix(a,b,travel):travel<.5?mix(a,sky.dusk[what],travel*2):mix(sky.dusk[what],b,travel*2-1)
    }
    const land=paint('land'),bright=(name:string)=>css(mix(rgb(colour(name)),white,.3*night))
    const world=()=>g.setTransform(D*k,0,0,D*k,D*(cx-centre[0]*k),D*(cy-centre[1]*k))
    const flat=()=>g.setTransform(D,0,0,D,0,0)
    const screen=([x,z]:Point):Point=>[cx+(x-centre[0])*k,cy+(z-centre[1])*k]
    const [X,Y]=screen(focus),open=pictures(now)
    const placed:Placed={now,x:X,y:Y,night,light:Math.max(open.behind,open.ahead)}
    // A picture covers the whole map.
    if(placed.light>=1)return placed

    flat()
    g.globalAlpha=1
    g.fillStyle=css(land)
    g.fillRect(0,0,W,H)
    world()
    g.fillStyle=css(paint('sea'))
    g.fill(sea,'evenodd')
    g.fill(gulf)
    g.lineJoin=g.lineCap='round'

    // Fades in with the zoom, and after a late download.
    const near=clamp((11500-span)/4000)*clamp((time-settled)/.4)
    if(near>0&&squares.length){
      const x0=centre[0]-cx/k-900,x1=centre[0]+(W-cx)/k+900,z0=centre[1]-cy/k-900,z1=centre[1]+(H-cy)/k+900,seen:Block[]=[]
      for(const row of squares){
        const [x,z]=row.at
        if(x>x0&&x<x1&&z>z0&&z<z1)seen.push(row.block??=block(row.at))
      }
      g.globalAlpha=near
      g.fillStyle=css(paint('park'))
      for(const part of seen)g.fill(part.park)
      g.strokeStyle=css(paint('street'))
      g.lineWidth=Math.max(5,1.6/k)
      for(const part of seen)g.stroke(part.street)
      g.lineWidth=Math.max(12,3/k)
      for(const part of seen)g.stroke(part.main)
      g.fillStyle=css(paint('house'))
      for(const part of seen)g.fill(part.house)
      if(night>0){
        g.globalAlpha=near*night*.8
        g.fillStyle='#f0bd63'
        for(const part of seen)g.fill(part.lit)
      }
    }

    const quiet=step===0?phase(travel,.3,.8):step===last-1?1-.35*phase(travel,.3,1):1
    for(const {line,path} of lines){
      g.globalAlpha=1-.62*quiet
      g.strokeStyle=bright(line)
      g.lineWidth=(k>.1?5:3.4)/k
      if(intro<1)g.setLineDash([60000*intro,90000])
      else if(near>.5&&line[0]==='M')g.setLineDash([14/k,9/k])
      g.stroke(path)
      g.setLineDash([])
    }

    // The trip so far, one vehicle after another.
    const trail=(way:Track,a:number,b:number)=>{
      if(b<=a)return
      const out=new Path2D,first=beyond(way,a),stop=beyond(way,b)
      out.moveTo(...at(way,a))
      for(let i=first;i<stop;i++)out.lineTo(way.path[i*2],way.path[i*2+1])
      out.lineTo(...at(way,b))
      g.strokeStyle=css(land)
      g.lineWidth=15/k
      g.stroke(out)
      g.strokeStyle=bright(way.line)
      g.lineWidth=9/k
      g.stroke(out)
    }
    g.globalAlpha=1
    for(let i=0;i<=step;i++)for(const [j,leg] of steps[i].legs.entries()){
      if(!('ride' in leg)||i===step&&j>now.leg)continue
      const way=tracks[leg.ride]
      trail(way,start(way,leg),along(way,leg,i===step&&j===now.leg?now.gone:1))
    }
    flat()

    if(!phone&&side>0){
      const wash=g.createLinearGradient(W*.2,0,W*.52,0)
      wash.addColorStop(0,css(land,side))
      wash.addColorStop(1,css(land,0))
      g.fillStyle=wash
      g.fillRect(0,0,W*.52,H)
    }

    const {legs}=steps[step],leg=legs[now.leg],moving=travel>0&&travel<1
    const names=(way:Track,alpha:number)=>{
      if(alpha<=0)return
      const seen:Point[]=[],ends:number[]=[]
      g.globalAlpha=alpha
      g.textAlign='left'
      g.textBaseline='middle'
      g.font='620 15px Finlandica'
      for(const [name,,x,z] of way.stops){
        const [sx,sy]=screen([x,z])
        if(sx<-50||sy<-20||sx>W+20||sy>H+20)continue
        g.fillStyle=css(land)
        g.beginPath()
        g.arc(sx,sy,6,0,7)
        g.fill()
        g.lineWidth=3
        g.strokeStyle=bright(way.line)
        g.stroke()
        const left=sx+14,right=left+g.measureText(name).width
        // Names give way to the vehicle and to each other, softly while it passes.
        const free=clamp((Math.hypot(sx-X,sy-Y)-(moving?70:30))/50)
        if(free<=0||seen.some((at,i)=>Math.abs(at[1]-sy)<19&&left<ends[i]+8&&at[0]<right+8))continue
        seen.push([left,sy])
        ends.push(right)
        g.globalAlpha=alpha*free
        g.lineWidth=4
        g.strokeStyle=css(land)
        g.strokeText(name,left,sy+1)
        g.fillStyle=night>.5?'#fcf9eb':'#122f32'
        g.fillText(name,left,sy+1)
        g.globalAlpha=alpha
      }
    }
    const zoomed=clamp((11000-span)/2500),shown=step===0?phase(travel,.12,.3):step===last-1?1-phase(travel,.5,.9):1
    // Small on the wide map, where a full vehicle would be longer than the bends it runs through.
    const grown=step===0||step===last-1?.4+.6*clamp((24000-now.span)/14000):1
    if('ride' in leg){
      const way=tracks[leg.ride]
      names(way,zoomed)
      vehicle(way,along(way,leg,now.gone),k,screen,night,shown,grown)
    }else{
      // One vehicle leaves the picture while the next one is waiting at its stop.
      const before=legs[now.leg-1]??steps[step-1].legs[steps[step-1].legs.length-1],after=legs[now.leg+1]??steps[step+1].legs[0]
      const leaving=1-phase(now.gone,.1,.55),waiting=phase(now.gone,.25,.75)
      footpath(walk(tracks,step,now.leg),now.gone,screen,night)
      if('ride' in before&&'ride' in after){
        const old=tracks[before.ride],next=tracks[after.ride]
        names(old,zoomed*leaving)
        names(next,zoomed*waiting)
        vehicle(old,end(old,before),k,screen,night,leaving)
        vehicle(next,start(next,after),k,screen,night,waiting)
      }
    }
    g.globalAlpha=1
    if(step===0&&intro>=1){
      const fade=1-phase(travel,0,.25)
      if(!travel){
        still??=document.createElement('canvas')
        if(still.width!==canvas.width||still.height!==canvas.height)Object.assign(still,{width:canvas.width,height:canvas.height})
        pen(still).drawImage(canvas,0,0)
      }
      traffic(k,screen,time,fade)
    }
    return placed
  }

  /** Only the traffic moves while nobody scrolls, so the map under it is a picture. */
  function idle(time:number){
    if(!still)return
    const {centre,span}=moment(tracks,0),phone=W<=760,k=W/(span*(phone?.62:1))
    const cx=W*(phone?.5:.7),cy=H*(phone?.3:.52)
    g.setTransform(1,0,0,1,0,0)
    g.globalAlpha=1
    g.drawImage(still,0,0)
    g.setTransform(D,0,0,D,0,0)
    traffic(k,([x,z])=>[cx+(x-centre[0])*k,cy+(z-centre[1])*k],time,1)
  }

  size()
  return {tracks,size,draw,idle,fill(rows:readonly Square[],time:number){squares=rows.map(at=>({at}));settled=time}}
}
