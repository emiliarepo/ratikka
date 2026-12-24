import {bandRed,bandWhite} from '../../parts/platforms/symbols.js'
import {escalatorHeight} from '../../parts/escalator/index.js'
import {M300_DOORS} from '../../../vehicles/m300/geometry.js'
import {bankWidth,islandLift,islandLobby,tapiolaScreens,type Bank,type Gallery} from './layout.js'
import {Batch,stationFrame,type Station,type Obstacle,type Point} from '../../parts/platforms/frame.js'
import {board} from './boards.js'
import {domeCanopy,marker,type islandFinishes} from './lighting.js'

const ivory=0xf3f2ef, steel=0x9ca5aa, ink=0x1e2228

function gallerySection(frame:ReturnType<typeof stationFrame>,{waypoints:[a,b],half}:Gallery){
  const u=b[0]-a[0],v=b[2]-a[2],length=Math.hypot(u,v)
  const offset=([x,,z]:Point)=>((z-a[2])*u-(x-a[0])*v)/length
  return (x:number)=>{
    const origin=frame.world([x,0,0]),start=offset(origin),span=offset(frame.world([x,0,1]))-start
    return {glass:(-half-start)/span,rock:(half-start)/span,floor:a[1]-origin[1]}
  }
}

function liftEnd(faces:Batch,signs:Batch,island:ReturnType<typeof islandFinishes>,length:number,half:number,west:boolean){
  const k=west?1:-1,origin=west?0:length
  const p=(u:number,y:number,d=0):Point=>[origin+k*(islandLift.front+d),y,u]
  const panel=(a:number,b:number,l:number,h:number,tint:number,d=0,light=[.55,.61,.8,.67],batch=faces)=>{
    batch.quad(p(a,l,d),p(b,l,d),p(b,h,d),p(a,h,d),tint,light)
  }
  const bankEdge=islandLobby.axis-islandLobby.half
  const from=-half,to=bankEdge
  const ranges=west?islandLift.west:islandLift.east
  const white=0xe6e7e4,dark=0x323234
  let edge=from
  for(const z of ranges){
    panel(edge,z-.825,0,2.38,dark)
    for(const s of [-1,1]){
      const x=z+s*.82
      panel(x,x+s*.043,0,2.4,0x697175,.009)
      panel(x,x+s*.009,.02,2.408,0xcacdd2,.012)
    }
    panel(z-.816,z+.816,2.189,2.416,0x464444)
    panel(z-.625,z+.625,2.202,2.221,0xeefbea,.01,[1,1,1,1])
    panel(z-.49,z+.49,2.263,2.369,0x232423,.008)
    edge=z+.825
  }
  panel(edge,to,0,2.38,dark)
  panel(from,from+.36,0,10.72,white,.022)
  panel(from,to,2.38,3.271,0x242526,.01)
  board(signs,p(k>0?to:from,2.69,.062),p(k>0?from:to,2.69,.062),.556,'islandLift')
  const start=ranges[0]-1.061,end=ranges[ranges.length-1]+1.061
  for(const [a,b] of [[from,start],[end,to]]){
    panel(a,b,3.254,10.72,white,.034)
    for(const y of [5.333,6.693,9.96])panel(a,b,y,y+.02,dark,.04)
  }
  for(const [index,z] of ranges.entries()){
    for(let i=0;i<4;i++){
      const a=z-1.144+i*.572,b=a+.572
      panel(a,b,3.264,10.72,0x484848,.035,[.31,.45,.6,.47],island.shaftGlass)
      if(i||!index)panel(a,a+(i?.011:.045),3.264,10.72,dark,.056)
    }
    const next=ranges[index+1]
    panel(z+1.116,next===undefined?z+1.145:next-1.144+.045,3.263,10.72,0x242529,.055)
    for(const y of [3.28,5.78,6.76,9.11,9.81]){
      panel(z-1.143,z+1.143,y,y+.069,dark,.05)
      panel(z-1.143,z+1.143,y+.054,y+.073,steel,.052)
    }
  }
  const opposite=islandLobby.axis+islandLobby.half
  const far=(h:number,z:number):Point=>p(z,h,.045-islandLift.front)
  for(const [l,h,a,b] of [[0,.122,.22,.21],[.122,2.72,.47,.86],[3.23,6.73,.86,.54],[6.73,10.7,.54,.39]]){
    const count=Math.ceil((half-opposite)/1.44)
    for(let i=0;i<count;i++){
      const z=opposite+(half-opposite)*i/count,t=opposite+(half-opposite)*(i+1)/count
      faces.quad(far(l,z),far(l,t),far(h,t),far(h,z),white,[a,b,b,a])
      faces.quad(far(l,z),far(l,z+.014),far(h,z+.014),far(h,z),steel)
    }
  }
  board(signs,far(2.694,k>0?half:opposite),far(2.694,k>0?opposite:half),.553,'escapeEnd')
}

export function tapiolaPlatform(station:Station,high:boolean,solid:Batch,island:ReturnType<typeof islandFinishes>,signs:Batch,grip:Batch,
                                nativeBanks:readonly Bank[]=[],gallery?:Gallery){
  const {floor:stone,mirror,lining}=island
  const frame=stationFrame(station),L=frame.length
  const overlook=gallery&&gallerySection(frame,gallery)
  const to=frame.world,half=frame.half, obstacles:Obstacle[]=[]
  const box=solid.box.bind(solid)
  function block(x:number,z:number,r:number){
    const [a,,b]=to([x,0,z]); obstacles.push({stationId:station.id,x:a,z:b,radius:r})
  }
  const columns=[23,38,53,68]
  const benches=columns.map(x=>x-3.72)
  const figure=L*.173
  marker(solid,figure)
  block(figure,0,.72)

  const xs=Array.from(new Set([
    ...Array.from({length:91},(_,i)=>L*i/90),
    ...overlook?[islandLift.front,L-islandLift.front]:[],
    ...M300_DOORS.flatMap(d=>[L/2+d-1,L/2+d+1]),
    ...[...columns,figure].flatMap(x=>[-1.6,-.85,0,.85,1.6].map(d=>x+d)),
    ...benches.flatMap(x=>[-3,-2,2,3].map(d=>x+d)),
  ])).sort((a,b)=>a-b)
  for(const s of [-1,1]){
    const edge=(x:number,d:number,y=0):Point=>[x,y,s*(half(x)-d)]
    for(let i=1;i<xs.length;i++){
      const a=xs[i-1],b=xs[i],mid=(a+b)/2
      const threshold=M300_DOORS.some(d=>Math.abs(mid-L/2-d)<1)
      const shaft=overlook&&s<0&&Math.min(mid,L-mid)<islandLift.front
      const bands=[
        [.33,0xac9f92],[.72,0xb0a598],[1.24,0xb0a59a],[1.79,0xafa598],[1.812,0x74746b],
        [2.26,0xded7cf],[2.7,0xa39c96],[4.7,0xa59c96],[half(mid)-1.36,0xaba39c],
        [half(mid)-1.26,0xffdb91],[half(mid)-.18,threshold?0x43383b:0xffffff],[half(mid),0xfaf8f5],
      ]
      function light([x,,z]:Point){
        const shade=(u:number,w:number,r:number)=>Math.exp(-((Math.max(0,Math.abs(x-u)-w)/.57)**2+(z/r)**2))
        const shadow=Math.max(shade(figure,.21,.56),...columns.map(u=>shade(u,.73,1.21)),
          ...benches.map(u=>shade(u,2,.73)))
        const soft=.86+.047*Math.cos(x*54*Math.PI/L)*Math.cos(z*1.77)
        const edge=Math.exp(-((Math.abs(z)-7.35)**2))
        const skirt=Math.exp(-(Math.max(0,Math.min(x,L-x)-8.81)**2+(Math.max(0,Math.abs(z-.34)-3.14))**2))
        return Math.max(.17,(soft+.52*edge-.74*shadow-.29*skirt)*.84)
      }
      const at=(x:number,d:number):Point=>d>5?edge(x,half(mid)-d):[x,0,s*d]
      let a0=at(a,0),b0=at(b,0)
      for(const [edge,tint] of bands){
        const d=shaft?Math.min(edge,islandLobby.half-islandLobby.axis):edge
        const a1=at(a,d),b1=at(b,d)
        if(tint===0xffdb91)grip.quad(a0,a1,b1,b0,tint,undefined,.4,(b-a)*6)
        else stone.quad(a0,a1,b1,b0,tint,[a0,a1,b1,b0].map(light))
        if(d<edge)break
        a0=a1;b0=b1
      }
    }
    const back=14.14*s,fascia=9.16*s
    solid.quad(edge(0,0,-.27),edge(L,0,-.27),edge(L,0),edge(0,0),0x6a6e71)
    if(nativeBanks.length){
      solid.quad(edge(0,0,-1.69),edge(L,0,-1.69),[L,-1.69,back],[0,-1.69,back],0x4a4845)
    }
    for(const [a,b,l,h] of [[-1.7,-.5,.24,.71],[-.5,1.63,.71,.87],[1.63,4.13,.87,.19]])
      lining.quad([0,a,back],[L,a,back],[L,b,back],[0,b,back],0x665e61,[l,l,h,h],L/4,(b-a)/4)
    solid.quad([0,4.13,back],[L,4.13,back],[L,4.13,fascia],[0,4.13,fascia],ink)
    for(const y of [1.71,1.98,2.1])box(L/2,y,back-s*.11,L,.054,.072,ink)
    for(let x=1;x<L;x+=4)box(x,1.6,back-s*.087,.054,.67,.22,0x404141)
    box(L/2,3.32,fascia,L,.81,.3,ink)
    const plane=(x:number,y:number,d=0):Point=>[x,y,fascia-s*d]
    function band(lo:number,hi:number,c:number){
      solid.quad(plane(0,lo,.155),plane(L,lo,.155),plane(L,hi,.155),plane(0,hi,.155),c)
    }
    band(3.39,3.706,bandWhite)
    band(3.706,4.022,bandRed)
    band(4.022,4.128,ink)
    for(let x=6;x<L;x+=13)
      board(signs,plane(x+s*3.18,3.39,.166),plane(x-s*3.18,3.39,.166),.632,s<0?'north':'south')
    for(let x=12;x<L;x+=13)
      board(signs,plane(x+s*.478,3.39,.166),plane(x-s*.478,3.39,.166),.316,'escape')
    const count=Math.ceil(L/1.49)
    for(let i=0;i<count;i++){
      const a=i*L/count,b=(i+1)*L/count
      const glow=.90+.11*Math.cos(i*.74)
      const south=s>0&&overlook
      const panel=(x:number,y:number,seam=0):Point=>{
        if(!south)return plane(x,y)
        const {glass,floor}=south(x),t=(y-4.13)/2.59
        return [x,4.13+t*(floor-.128-4.13)-seam,fascia+(glass-fascia)*t*t]
      }
      for(const [low,top,l,r] of [[4.13,4.57,1.42,.77],[4.57,5.55,.77,.53],[5.55,6.38,.53,.74],[6.38,6.72,.74,1.28]]){
        solid.quad(panel(a,low),panel(b,low),panel(b,top),panel(a,top),ivory,[l*glow,l,r,r*glow])
        if(south)solid.quad(panel(a,low,.007),panel(a+.014,low,.007),
          panel(a+.014,top,.007),panel(a,top,.007),0xaba9a4)
      }
      if(south){
        const lip=(x:number,h:number):Point=>[x,h,south(x).glass]
        solid.quad(lip(a,9.93),lip(b,9.93),lip(b,10.72),lip(a,10.72),ink)
        continue
      }
      box(a,4.15,fascia,.009,2.57,.013,0xb2b1ad)
      const upper=(x:number,y:number):Point=>[x,y,s*8.25]
      solid.quad(plane(a,6.72),plane(b,6.72),upper(b,6.72),upper(a,6.72),0x302d2e)
      mirror.quad(upper(a,6.72),upper(b,6.72),upper(b,10.72),upper(a,10.72),
        0x474846,[.49,.72,glow,glow*.84])
      box(a,6.72,s*8.25,.025,4,.038,0x212321)
    }
    for(const y of [6.68,7.77,9.78])if(y<7||s<0||!overlook)
      box(L/2,y,s*(y<7?9.16:8.25),L,.09,.16,0x474848)
    for(const x of tapiolaScreens)box(x,3.84,6.03*s,.19,.31,6.36,0x141519)
  }
  lining.quad([0,10.72,-9.17],[L,10.72,-9.17],[L,10.72,9.17],[0,10.72,9.17],0x564f49,
    [.52,.45,.75,.66],L/4,4)
  for(const [x,lo,hi,bottom,top] of tapiolaEndLining(station,nativeBanks,overlook)){
    const low=bottom<3?.34:.53,high=top<3?.46:top<6?.71:.36
    lining.quad([x,bottom,lo],[x,bottom,hi],[x,top,hi],[x,top,lo],top>5.4?0xbbbcba:0x555957,
      [low,low,high,high],(hi-lo)/2,(top-bottom)/2)
  }

  if(overlook)for(const x of [0,L])liftEnd(solid,signs,island,L,half(x),x===0)
  domeCanopy(solid,L,high,columns)
  for(const x of columns){
    for(const k of [-1,1])block(x+.56*k,0,1.012)
    box(x,0,0,2.11,.12,1.71,steel)
    box(x,.119,0,2.06,.672,1.66,ink)
    box(x,.79,0,2.06,1.687,1.66,0xbbbbbc)
    box(x,2.477,0,2.15,.66,1.74,ink)
    box(x,2.507,0,2.156,.136,1.75,0xf6fcff)
    for(const s of [-1,1]){
      const z=s*.879
      board(signs,[x-s,2.649,z],[x+s,2.649,z],.389,'name')
      box(x+.584*s,.78,s*.856,.55,1.51,.053,0x777777)
      box(x+.584*s,1.15,s*.9,.12,.485,.053,0xaf2527)
      board(signs,[x-.396*s,1.94,.864*s],[x+.276*s,1.94,.864*s],.15,'fire')
      box(x+1.092*s,.008,0,.21,2.99,1.329,ink)
      board(signs,[x+1.206*s,.524,.614*s],[x+1.206*s,.524,-.614*s],2.386,'guide')
      for(const d of [-1,1])box(x+s*1.029,3.136,.782*d,.046,7.57,.042,steel)
      for(const [a,b,l,h] of [[3.136,3.426,1.48,.962],[3.426,4.8,.962,.64],[4.8,6.58,.64,.56],
        [6.58,8.35,.56,.67],[8.35,10.14,.67,.91],[10.14,10.72,.91,1.33]]){
        for(const cross of [false,true]){
          const p=(v:number,y:number):Point=>cross?[x+s*1.03,y,.8*v]:[x+v,y,.803*s]
          solid.quad(p(-1,a),p(1,a),p(1,b),p(-1,b),ivory,[l,l,h,h])
          for(const d of [-1,1]){
            const [u,,v]=p(.962*d,a)
            box(u,a,v,cross?.042:.06,b-a,cross?.06:.042,0xeeeeea)
          }
          if(a>3.14)box(x+(cross?s*1.03:0),a,cross?0:.803*s,cross?.021:2,.009,cross?1.6:.021,0xbab9b5)
        }
      }
    }
  }
  for(const x of benches){
    for(let i=-3;i<=3;i++)block(x+i*.67,0,.737)
    const width=4.37
    for(const s of [-1,1]){
      const edge=(u:number,h:number,z:number):Point=>[x+u,h,z*s]
      solid.quad(edge(-2.16,.01,.46),edge(2.16,.01,.46),edge(2.16,.388,.243),edge(-2.16,.388,.243),
        0xa59c96,[.65,.65,.38,.38])
      if(s>0)solid.quad(edge(2.16,.01,-.46),edge(2.16,.01,.46),edge(2.16,.388,.243),edge(2.16,.388,-.243),0xa8a299)
      if(s>0)solid.quad(edge(-2.16,.01,-.46),edge(-2.16,.01,.46),edge(-2.16,.388,.243),edge(-2.16,.388,-.243),0x98928c)
      box(x,.391,.418*s,width,.047,.622,ink)
      for(let j=0;j<8;j++){
        const m=(j-3.5)*.546
        solid.quad(edge(m-.259,.43,.187),edge(m+.259,.43,.187),edge(m+.259,.934,.067),
          edge(m-.259,.934,.067),0x44484a,[.33,.33,.79,.79])
        box(x+m,.915,.064*s,.525,.042,.041,ink)
        box(x+m,.438,.455*s,.512,.018,.542,0x333841)
        if(j%2===0){
          box(x+m-.262,.441,.659*s,.028,.239,.026,ink)
          box(x+m-.262,.674,.412*s,.027,.029,.527,ink)
        }
      }
    }
  }
  return obstacles
}

export type EndStrip = [x:number,lo:number,hi:number,bottom:number,top:number]
type Opening=[lo:number,hi:number,bottom:number,top:number]


export function tapiolaEndLining(station:Station,banks:readonly Bank[],overlook?:ReturnType<typeof gallerySection>):EndStrip[]{
  const out:EndStrip[]=[]
  if(!banks.length)return out
  const frame=stationFrame(station)
  for(const [x,key,sign] of [[0,'westLower',-1],[frame.length,'eastLower',1]] as const){
    const bank=banks.find(b=>b.id===key)
    if(!bank)throw Error('Tapiola end needs its actual stair bank')
    const half=frame.half(x),[a,,b]=frame.world([x,0,0]),[c,,d]=frame.world([x,0,1])
    const u=c-a,v=d-b
    const delta=([X,,Z]:Point)=>(X-a)*v-(Z-b)*u
    const from=delta(bank.low),to=delta(bank.high),portion=from/(from-to)
    if(!(portion>0&&portion<1))throw Error('Tapiola stair misses packed end plane')
    const p:Point=[bank.low[0]+(bank.high[0]-bank.low[0])*portion,0,bank.low[2]+(bank.high[2]-bank.low[2])*portion]
    const run=Math.hypot(bank.high[0]-bank.low[0],bank.high[2]-bank.low[2])
    const y=escalatorHeight(portion*run,run,bank.high[1]-bank.low[1])
    const lateral=(p[0]-a)*u+(p[2]-b)*v
    const wing=overlook?bankWidth(bank.lanes)/2+.065:3.23
    const holes:Opening[]=[[-half-4.705,-half,-1.50,4.16],[half,half+4.705,-1.50,4.16],
      [lateral-wing,lateral+wing,y-.35,overlook?10.27:y+3.51]]
    if(overlook){
      const {glass,rock,floor}=overlook(x)
      holes.push([glass,rock,floor,floor+3.13],[-8.08,-2.433,floor-.13,floor+3.47])
    }
    const B=-1.70,T=10.725,O=14.17
    const edges=(n:number[])=>[...new Set(n)].sort((a,b)=>a-b)
    const yy=edges([B,T,...holes.flatMap(([, ,a,b])=>[a,b])])
    const zz=edges([-O,O,...holes.flatMap(([a,b])=>[a,b])])
    for(let j=1;j<yy.length;j++)for(let i=1;i<zz.length;i++){
      const z=(zz[i-1]+zz[i])*.5,y=(yy[j-1]+yy[j])*.5
      if(holes.some(([a,b,c,d])=>z>a&&z<b&&y>c&&y<d))continue
      out.push([x+sign*.008,zz[i-1],zz[i],yy[j-1],yy[j]])
    }
  }
  return out
}
