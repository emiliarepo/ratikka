import {across,along} from './station-frame.js'
import {frames as vaultFrames} from './vault.js'
import type {Group} from 'three'
import type {Sky} from '../../render/weather.js'
import {Batch,paint,xyz,type Ink,type LinePose,type Point} from '../../render/mesh.js'
import {cutAlong,type Cut} from './ground-cuts.js'
import {kivistoHalls} from './kivisto-hall.js'
import {PAST,RIM,kivistoLobby} from './kivisto-lobby.js'
import {LOBBY,kivistoEntries} from './kivisto-plan.js'
import {kivistoPrints,type KivistoPrint} from './kivisto-print.js'
import {toned} from './lentoasema-finish.js'
import {polish,ringKit} from './ring-kit.js'
import {layFloor,slabs} from './slabs.js'
import type {StationBatch} from './station-batch.js'

// The platform is this far above the rail centreline that the halls follow.
const PLATFORM=.55,WALL=12,BOX=8.6,INNER=3.2,CEILING=6.45,COLUMN=3.35
/** Panels in a column of the wall, and columns between two points of the centreline. */
const ROWS=6,PARTS=3
/** Across the ceiling, from the wall: cast concrete, brown panels of wood wool, and a pale band beside the glass. */
const WOOL=8.7,PALE=5.2
const panels=[0xd6dadd,0xd6dadd,0xe2e5e7,0xe2e5e7,0xa3abb2,0xa3abb2,0x83898e,0xcdc8be]
const grid=0x6a7174,dark=0x2b2f31,steel=0xb9bdbe,lamp=0xfff6e6,PANEL=6.4/ROWS

/** From the edge inwards, in metres: brown blocks, the dark guide band, a pale kerb and the worn yellow line. */
export const kivistoBands=[[0,.62,0xb5aa9b],[.62,.98,0x3f4040],[.98,1.1,0xd8d3c8],[1.1,1.17,0xd6a93c]] as const

/** The ceiling's height over a distance from the middle of the hall. */
const slope=(r:number)=>5.95+(CEILING-5.95)*(WALL-r)/(WALL-INNER)
/** The same tile gets the same colour each time. */
const pick=(i:number,j:number)=>{
  const n=Math.sin(i*127.1+j*311.7)*43758.5453
  return n-Math.floor(n)
}

// The separate western box and station follow the paired rail centrelines. The station architect's photographs and
// those on Wikimedia Commons show the panels, columns, ceiling, lobbies, benches and signs.
export function* kivisto(covers:Point[][],m:StationBatch,floor:Batch,root:Group,sky?:Sky){
  const kit=yield* ringKit<KivistoPrint>('Kivistö',kivistoPrints),{cast,rough,pierced,print,printed}=kit
  const cuts:Cut[]=[],panes=new Batch()
  yield
  const stones=slabs('#9b9b98',(i,j)=>206+(i*7+j*3)%5*4,true),paving=polish(paint({map:stones,color:0xc3cde0}),.75),deck=floor.add(root,paving,'Laiturikiveys')
  // Small pale stones, laid along the platform.
  if(deck)layFloor(deck,kivistoEntries[1].tx,kivistoEntries[1].tz,3.6)
  /** The lobby over this place, allowing this much beyond its ends. */
  const under=([x,,z]:Point,more=0)=>kivistoEntries.find(p=>{
    const s=along(p,x,z)
    return s>-LOBBY-1.5-more&&s<p.lift+PAST+more
  })
  const between=(a:LinePose,b:LinePose,u:number):LinePose=>({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,z:a.z+(b.z-a.z)*u,tx:a.tx,tz:a.tz})
  for(const [index,points] of covers.entries()){
    const hall=index===1,width=hall?WALL:BOX
    const frames=vaultFrames(points)
    for(let i=1;i<frames.length;i++){
      const a=frames[i-1],b=frames[i],bright=hall&&i>=9&&i<=62
      m.stripe(a,b,-width,width,-.44,0x353639)
      if(!bright){
        m.stripe(a,b,-width,width,CEILING,0x5d5e60)
        for(const side of [-1,1]){
          m.quad(xyz(a,side*width,-.45),xyz(a,side*width,CEILING),xyz(b,side*width,CEILING),xyz(b,side*width,-.45),0x67696b)
          m.beam(xyz(a,side*width,-.45),xyz(a,side*width,CEILING),.23,.25,0x878789)
        }
        continue
      }
      yield
      // Lamps on the columns light the walls and the ceiling. A column stands at every second point.
      const L=Math.hypot(b.x-a.x,b.z-a.z),far=(k:number)=>{const n=i-1+k/PARTS;return Math.abs(n-2*Math.round(n/2))*L}
      const spot=(k:number,h:number)=>.72+.62*Math.exp(-((far(k)/3.3)**2)-(((h-3.5)/2.3)**2))
      const near=(k:number)=>.72+.45*Math.exp(-((far(k)/2.8)**2))
      for(let k=0;k<PARTS;k++){
        const p=between(a,b,k/PARTS),q=between(a,b,(k+1)/PARTS),n=i*PARTS+k
        const lobby=under(xyz(p,0,0,L/PARTS/2),-1)
        for(const side of [-1,1]){
          // Cast panels, two metres wide, from the track to the ceiling.
          for(let j=0;j<ROWS;j++){
            const h=-.45+j*PANEL,t=h+PANEL,colour=panels[Math.floor(pick(n+(side<0?500:0),j)*panels.length)]
            cast.sheet([xyz(p,side*width,h),xyz(q,side*width,h),xyz(q,side*width,t),xyz(p,side*width,t)],[[0,0],[2.4,0],[2.4,1.2],[0,1.2]],
              toned(colour,1.6),[spot(k,h),spot(k+1,h),spot(k+1,t),spot(k,t)])
          }
          // The tracks curve past the straight lobbies. Meet the rim at both ends of each panel.
          const inner=(f:LinePose)=>{
            if(!lobby)return INNER
            const dot=f.tx*lobby.tx+f.tz*lobby.tz
            return (RIM-side*Math.sign(dot)*across(lobby,f.x,f.z))/Math.abs(dot)
          }
          const part=(sheets:typeof cast,from:number,to:number,colour:number,light:number,edge=light,last=to)=>
            sheets.sheet([xyz(p,side*from,slope(from)),xyz(q,side*from,slope(from)),xyz(q,side*last,slope(last)),xyz(p,side*to,slope(to))],
              [[n*1.97,0],[n*1.97+1.97,0],[n*1.97+1.97,from-last],[n*1.97,from-to]],colour,[edge*near(k),edge*near(k+1),light*near(k+1),light*near(k)])
          part(cast,width,WOOL,0xb0aca4,2.5,1.7)
          part(rough,WOOL,PALE,0x9c9080,5.2)
          part(cast,PALE,inner(p),0xe6e3db,2.7,2.7,inner(q))
          // Dark joints between the panels of wood wool.
          for(const u of [k/PARTS,(k+.5)/PARTS]){
            const s=u*L
            m.quad(xyz(a,side*WOOL,slope(WOOL)-.02,s),xyz(a,side*PALE,slope(PALE)-.02,s),xyz(a,side*PALE,slope(PALE)-.02,s+.055),xyz(a,side*WOOL,slope(WOOL)-.02,s+.055),0x45423d)
          }
          for(const r of [WOOL,PALE])m.quad(xyz(p,side*r,slope(r)-.02),xyz(q,side*r,slope(r)-.02),xyz(q,side*(r-.07),slope(r)-.02),xyz(p,side*(r-.07),slope(r)-.02),0x504e4a)
        }
        // Milky glass between the rows of columns, in a thin frame.
        if(lobby)continue
        for(let j=0;j<2;j++){
          const u=between(p,q,j/2),v=between(p,q,(j+1)/2),d=Math.abs(1-(i-1+(k+(j+.5)/2)/PARTS)%2)*L
          const light=.62+.34*Math.exp(-((d/2.6)**2))+.1*pick(n,j+20)
          for(const side of [-1,1])m.glow.stripe(u,v,side>0?INNER:0,side>0?0:-INNER,6.4,toned(0xc3cfca,light))
          m.quad(xyz(u,-INNER,6.385),xyz(u,INNER,6.385),xyz(u,INNER,6.385,.045),xyz(u,-INNER,6.385,.045),grid)
        }
        m.stripe(p,q,-.025,.025,6.385,grid)
        for(const r of [-INNER,INNER])m.beam(xyz(p,r,6.37),xyz(q,r,6.37),.12,.09,grid)
      }
      if(under(xyz(a),1.2))continue
      if(i%2===0){
        // A wide round lamp in the middle of each bay, set into the glass.
        const [x,y,z]=xyz(a,0,6.27),rim=28
        const edge=(n:number,r:number):Point=>[x+r*Math.cos(n*2*Math.PI/rim),y,z+r*Math.sin(n*2*Math.PI/rim)]
        for(let n=0;n<rim;n+=2)m.glow.quad([x,y,z],edge(n,1.22),edge(n+1,1.22),edge(n+2,1.22),0xfffdf6)
        m.post([x,y-.05,z],1.32,.16,0xf2f2ee,1.32,rim)
        if(i%4===0)m.lamp([x,y-.2,z],12,60)
        continue
      }
      // Pairs of round columns, cast against narrow boards, each with two lamps on an arm across the platform.
      for(const side of [-1,1]){
        const [x,y,z]=xyz(a,side*COLUMN,PLATFORM)
        column([x,y,z])
        const s=.56,bar=(r:number,h:number)=>xyz(a,side*r,h,s)
        m.beam(bar(COLUMN-.8,4.66),bar(COLUMN+1.75,4.66),.07,.07,steel)
        for(const r of [COLUMN+.55,COLUMN+.95])m.beam(bar(r,4.66),bar(r,slope(r)),.045,.045,steel)
        for(const r of [COLUMN-.8,COLUMN+1.75]){
          m.axis(a,side*r,4.6,s,.34,.12,.3,dark)
          m.glow.axis(a,side*r,4.535,s,.26,.03,.22,lamp)
        }
      }
    }
    for(const i of [0,frames.length-1]){
      const p=frames[i]
      m.axis(p,0,6.9,0,2*width+.6,1,.65,0x999994)
      for(const side of [-1,1])m.axis(p,side*width,3.1,0,.62,7,.65,0x969592)
    }
    for(let i=0;i<points.length-1;i+=8){
      const a=points[i],b=points[Math.min(i+8,points.length-1)]
      // Only the station hall has shafts. Their sides must stop at its ceiling.
      cuts.push({...cutAlong(a,b,2*width+.6,3),lined:hall,
        below:Math.max(a[1],b[1])+CEILING,floor:Math.min(a[1],b[1])-.5})
    }
    if(hall)yield* furnish(frames)
  }

  function column([x,y,z]:Point){
    const N=14,R=.42,levels=[0,1.6,3.3,4.6,CEILING-PLATFORM],light=[1.15,1.35,1.75,1.9,1.35]
    const round=(n:number,h:number):Point=>[x+R*Math.cos(n*2*Math.PI/N),y+h,z+R*Math.sin(n*2*Math.PI/N)]
    for(let n=0;n<N;n++)for(let k=1;k<levels.length;k++){
      const [low,high]=[levels[k-1],levels[k]],u=n/N*2.2+.1
      // Boards leave some strips of a column darker than others.
      const board=.86+.24*pick(n,Math.round(x))
      cast.sheet([round(n,low),round(n+1,low),round(n+1,high),round(n,high)],[[u,low],[u+2.2/N,low],[u+2.2/N,high],[u,high]],0xcfc9bd,
        [light[k-1]*board,light[k-1]*board,light[k]*board,light[k]*board])
    }
    m.solid.post([x,y,z],R-.03,2.5,0xa7a299,R-.03,6)
    m.post([x,y,z],R+.03,.1,0x8c8f8e,R+.03,N)
  }

  function* furnish(frames:readonly LinePose[]){
    const hung=(p:LinePose,s:number,r:number,w:number,tall:number,h:number,front:KivistoPrint,back=front)=>{
      kit.sign(m,p,s,r,h,w,tall,front,back)
      const top=Math.abs(r)<INNER?6.4:slope(Math.abs(r))
      for(const u of w>1.2?[-w*.36,w*.36]:[0])m.beam(xyz(p,r+u,h+tall/2,s),xyz(p,r+u,top,s),.045,.045,0x39457a)
    }
    // Track numbers beside the columns, letters of the sectors over the edges of the platform, and the ways out.
    for(let i=11;i<62;i+=4){
      const p=frames[i-1]
      if(under(xyz(p),1.2))continue
      for(const side of [-1,1]){
        // The number hangs right above the name, so neither hides the other from either side.
        hung(p,0,side*(COLUMN-1),.85,.85,3.93,side<0?'one':'two')
        hung(p,0,side*(COLUMN-1),1.15,.32,3.3,'name')
        m.names.push(xyz(p,side*(COLUMN-1),3.3))
      }
    }
    for(const [i,name] of [[13,'A'],[23,'B'],[29,'C'],[41,'D'],[53,'E']] as const)
      for(const side of [-1,1])hung(frames[i],1.4,side*4.5,.5,.5,3.6,name)
    for(const [i,ahead,behind] of [[18,'middle','west'],[26,'middle','west'],[38,'east','middle'],[48,'east','middle']] as const)
      for(const side of [-1,1]){
        hung(frames[i],2.2,side*1.62,2.5,.43,3.6,ahead,behind)
        m.names.push(xyz(frames[i],side*1.62,3.6,2.2))
      }
    yield
    // Maps and benches between the ways up, in the order of HSL's map.
    for(const i of [18,28,38,52])info(frames[i])
    yield
    for(const i of [22,24,42,46]){
      const p=frames[i]
      for(const s of [-2.7,2.7])seats(p,s)
      m.solid.post(xyz(p,0,PLATFORM,.42),.2,.78,0xa9adad,.2,16)
      m.post(xyz(p,0,PLATFORM+.78,.42),.205,.05,dark,.205,16)
      m.solid.axis(p,0,PLATFORM+.62,-.42,.34,.72,.3,0xb7bcbe)
      m.axis(p,0,PLATFORM+.13,-.42,.07,.26,.07,dark)
      yield
    }
  }
  /** Two rows of seats of pierced steel, back to back on one beam. */
  function seats(p:LinePose,s:number){
    const N=4,W=.6,l=N*W,at=(r:number,h:number,u:number)=>xyz(p,r,PLATFORM+h,s+u)
    m.solid.whole(()=>{
      m.solid.axis(p,0,PLATFORM+.34,s,.12,.1,l,0x8f9596)
      for(const side of [-1,1])m.solid.axis(p,side*.6,PLATFORM+.405,s,.56,.03,l-.04,0x7d8486)
    })
    for(const u of [-l*.32,l*.32]){
      m.axis(p,0,PLATFORM+.17,s+u,.13,.34,.09,0x8f9596)
      m.axis(p,0,PLATFORM+.02,s+u,.62,.04,.12,0x8f9596)
      for(const side of [-1,1])m.beam(at(side*.05,.3,u),at(side*.55,.39,u),.07,.07,0x8f9596)
    }
    const ink:Ink=toned(0xe4e8ea,2.1),back:Ink=toned(0xe4e8ea,2.7)
    for(const side of [-1,1]){
      for(let k=0;k<N;k++){
        const a=k*W-l/2+.02,b=a+W-.04
        pierced.sheet([at(side*.34,.43,a),at(side*.34,.43,b),at(side*.86,.46,b),at(side*.86,.46,a)],[[a,0],[b,0],[b,.52],[a,.52]],ink)
        pierced.sheet([at(side*.35,.46,a),at(side*.35,.46,b),at(side*.12,.96,b),at(side*.12,.96,a)],[[a,0],[b,0],[b,.55],[a,.55]],back)
      }
      for(let k=0;k<=N;k++){
        const u=k*W-l/2
        m.beam(at(side*.28,.68,u),at(side*.76,.68,u),.035,.035,0xc3c8c9)
        m.beam(at(side*.76,.68,u),at(side*.8,.45,u),.035,.035,0xc3c8c9)
      }
      for(const u of [-.75,.75])m.seats.push(at(side*.6,0,u))
    }
  }
  /** A blue wall with maps and timetables, and a case with a poster at each of its ends. */
  function info(p:LinePose){
    const l=3.6,show=(name:KivistoPrint,side:number,low:number,tall:number,w:number)=>{
      const e=side*w/2,r=side*.156
      print.sheet([xyz(p,r,low,-e),xyz(p,r,low,e),xyz(p,r,low+tall,e),xyz(p,r,low+tall,-e)],printed(name),0xffffff)
    }
    m.solid.axis(p,0,PLATFORM+1.12,0,.3,2.24,l,0x141b52)
    m.axis(p,0,PLATFORM+2.27,0,.34,.06,l+.04,0xb9bdbe)
    for(const side of [-1,1]){
      show('wall',side,PLATFORM+.88,1.285,l-.02)
      m.solid.axis(p,0,PLATFORM+1.12,side*(l/2+.86),.3,2.24,1.4,dark)
      m.axis(p,0,PLATFORM+2.27,side*(l/2+.86),.34,.06,1.44,0xb9bdbe)
      for(const face of [-1,1]){
        const c=side*(l/2+.86),e=face*.6,r=face*.16
        kit.posters.frame(xyz(p,r,PLATFORM+.27,c-e),xyz(p,r,PLATFORM+.27,c+e),1.8)
      }
    }
  }
  yield
  for(const [i,p] of kivistoEntries.entries())yield* kivistoLobby(m,panes,kit,p,(['west','middle','east'] as const)[i])
  const closeHalls=yield* kivistoHalls(root,m,panes,kit,sky?.u.night)
  yield* kit.hang(root)
  const glazing=paint({transparent:true,opacity:.3,depthWrite:false})
  panes.add(root,glazing,'Kivistön lasit')
  return {
    cuts,
    dispose(){closeHalls();kit.dispose();glazing.dispose();stones.dispose();paving.dispose()}
  }
}
