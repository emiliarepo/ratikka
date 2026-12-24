import {bandRed,bandWhite,signPaper} from '../../parts/platforms/symbols.js'
import {Group,Mesh,MeshBasicMaterial,type Texture} from 'three'
import {random} from '../../../core/random.js'
import {islandOpenings} from './vestibule.js'
import {aaltoSeating} from '../aalto/furniture.js'
import {Batch,finishEach,stationFrame,type Obstacle,type Point,type Station} from '../../parts/platforms/frame.js'
import {batchArtwork,finishes,paint,signPanels,signs} from '../../parts/platforms/finishes.js'
import {exitBoard,fitText,signSymbol,stationName} from '../../parts/platforms/wayfinding.js'

const sides=[-1,1],cap=5.24,slot=3.64,ridge=7.06,black=0x141519,metal=0xa7acb1
type Frame=ReturnType<typeof stationFrame>

export function keilaStone(polished=false){
  return batchArtwork(512,512,function*(c){
    const noise=random(465)
    c.fillStyle=polished?'#fcf8eb':'#aaa59d';c.fillRect(0,0,512,512)
    for(let i=0;i<8;i++)for(let j=0;j<16;j++){
      const n=Math.floor(polished?212+noise()*26:199+noise()*50)
      c.fillStyle='rgb('+n+','+n+','+n+')'
      c.fillRect(i*64,j*32,polished?62.91:63.4,polished?30.91:31.4)
    }
    for(let i=0;i<16000;i++){
      if(i%1500===0)yield
      c.fillStyle=i%2?'#ffffff24':'#241b1813'
      c.fillRect(noise()*512,noise()*512,noise()*5,noise()*2)
    }
  })
}

function lightWeave(frame:Frame,walls:Batch,high:boolean){
  const n=Math.round((frame.length-4)/1.44),pitch=(frame.length-4)/n
  const tubes:Point[][]=[]
  const wire=(x:number,y:number,z:number)=>{
    walls.quad([x-.006,y,z],[x+.006,y,z],[x+.006,ridge,z],[x-.006,ridge,z],0x38373a)
  }
  for(let i=0;i<n;i++){
    const x=2+(i+.5)*pitch
    walls.box(x,6.53,0,.045,.086,slot*2,0x28272a)
    for(let j=0;j<5;j++){
      const z=(j-2)*1.17
      const axis=(i*17+j*31+Math.floor(i*j*.83))%7
      if(axis===6)continue
      const h=4.89+.31*((i*7+j*3)%4)
      const dx=axis<3?.69:0,dy=axis===5?.65:0,dz=axis===3||axis===4?.57:0
      const a:Point=[x-dx,h-dy,z-dz],b:Point=[x+dx,h+dy,z+dz]
      tubes.push([a,b])
      const r=high?.018:.023
      for(const [u,v,w] of dx?[[0,r,0],[0,0,r]]:dy?[[r,0,0],[0,0,r]]:[[r,0,0],[0,r,0]]){
        const edge=([x,y,z]:Point,k:number):Point=>[x+k*u,y+k*v,z+k*w]
        walls.quad(edge(a,-1),edge(b,-1),edge(b,1),edge(a,1),0xfff7ee,[2.5,2.1,2.1,2.5])
      }
      wire(...b)
      if(!dy)wire(...a)
    }
  }
  return paint(2048,256,c=>{
    c.fillStyle='#000';c.fillRect(0,0,2048,256)
    for(const [[x,,z],[u,,v]] of tubes){
      c.fillStyle='#fffbf6'
      c.fillRect(x*2048/frame.length,128-v*32-1.6,Math.max(3,(u-x)*2048/frame.length),Math.max(3,(v-z)*32))
    }
  })
}

function polish(group:Group,frame:Frame,reflection:Texture){
  const slab=group.children.at(-1)
  if(!(slab instanceof Mesh&&slab.material instanceof MeshBasicMaterial))throw Error('Missing granite floor')
  const [x,,z]=frame.world([0,0,0]),[u,,v]=frame.world([frame.length,0,0])
  const axis=[(u-x)/frame.length,(v-z)/frame.length]
  const profile=[frame.length,frame.half(0),frame.half(frame.length),cap]
  const material=slab.material
  material.onBeforeCompile=shader=>{
    shader.uniforms.weave={value:reflection}
    shader.uniforms.islandAxis={value:axis}
    shader.uniforms.islandSize={value:profile}
    shader.vertexShader='uniform vec2 islandAxis; varying vec3 graniteRay;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 delta = position + modelViewMatrix[3].xyz * mat3(modelViewMatrix);
      graniteRay = vec3(dot(delta.xz,islandAxis),delta.y,dot(delta.zx,islandAxis*vec2(1.,-1.)));
      `)
    shader.fragmentShader='uniform sampler2D weave; uniform vec4 islandSize; varying vec3 graniteRay;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',`
      vec2 deck = vMapUv * 4.8;
      vec2 ray = graniteRay.xz / max(.05,-graniteRay.y);
      float grain = texture2D(map, vMapUv).g;
      vec2 hit = deck + ray * islandSize.w + (grain-.75)*vec2(.24,.14);
      float width = mix(islandSize.y,islandSize.z,clamp(hit.x/islandSize.x,0.,1.))-.24;
      float end = (mix(.45,islandSize.x-.45,step(0.,ray.x))-deck.x)/(ray.x+.00001);
      float inRoom = smoothstep(4.5,6.1,end);
      float side = (sign(ray.y)*width-deck.y) / (ray.y+.00001);
      float band = min(end,side) + (grain-.75)*.14;
      float fascia = smoothstep(2.04,2.34,band)*(1.-smoothstep(2.86,3.15,band));
      float lit = smoothstep(3.55,3.76,abs(hit.y))*(1.-smoothstep(5.2,5.5,side));
      vec2 uv = vec2(hit.x/islandSize.x, .5+hit.y*.125);
      vec3 lines = texture2D(weave,uv, .65).rgb*(1.-smoothstep(3.4,3.65,abs(hit.y)));
      vec3 signLight = mix(vec3(.84,.9,1.),vec3(.86,.06,.025),smoothstep(2.49,2.7,band));
      float gloss = (.05+.33*pow(1.-abs(normalize(graniteRay).y),2.))*grain;
      vec3 ceiling = lines*1.65 + lit*vec3(.42,.42,.49);
      float jamb = abs(fract((deck.y+end*ray.y)/1.8)-.5);
      vec3 endGlass = vec3(.162,.181,.196)*smoothstep(0.,.9,end)*smoothstep(.01,.12,jamb);
      outgoingLight += gloss*(mix(endGlass,ceiling,inRoom) + fascia*signLight);
      #include <opaque_fragment>
      `)
  }
}

function* paving(frame:Frame,tiles:Batch,obstacles:Obstacle[]){
  const {length,half,local}=frame
  const seats=obstacles.map(o=>({x:local([o.x,0,o.z])[0],r:o.radius}))
  const light=([x,,z]:Point)=>{
    const shade=Math.max(0,...seats.map(o=>Math.exp(-((x-o.x)**2+z*z)/(o.r+.14)**2)))
    const edge=half(x)-Math.abs(z)
    const spill=3.63*Math.exp(-((Math.min(x,length-x)-.67)**2)/.73)*(1-Math.min(1,Math.max(0,Math.abs(z)-3.36)))
    return (1-.76*shade)*(.82+spill+.22*Math.cos(x*.94+z*.3)**2+1.15*Math.exp(-((edge-1.62)**2)/2.3))
  }
  const n=Math.round(length/.6)
  for(const s of sides)for(let i=0;i<n;i++){
    yield
    const a=length*i/n,b=length*(i+1)/n
    const p=(x:number,d:number):Point=>[x,0,d<0?0:s*(half(x)-d)]
    const bands=[0,.07,1.04,1.17,1.82,2.7,3.64,3.68,4.76,5.8,6.52,-1]
    const edge=i%10<7?0xc0b9a9:0x706461
    const tint=[0xa7a29b,edge,0xf5c73a,0x57585b,0x56595c,0x494b51,0xd1d2c8,0x45464c,0x44464b,0x37363b,0x2d3034]
    for(let j=0;j<bands.length-1;j++){
      yield
      const l=bands[j],r=bands[j+1],points=[p(a,l),p(b,l),p(b,r),p(a,r)] as const
      tiles.quad(...points,tint[j],points.map(light))
    }
  }
}

export function* createKeilaniemiPlatform(station:Station,line:readonly Station[],quality:'light'|'high',
    maps:ReturnType<typeof finishes>,obstacles:Obstacle[]){
  const group=new Group(),frame=stationFrame(station),{length,world,half}=frame
  group.name=station.fi
  group.userData.stationId=station.id
  const high=quality==='high',atlas=signs(station,line),stone=keilaStone()
  const walls=new Batch(world,undefined,{floor:0}),rock=new Batch(world,maps.stone),
    floors=Batch.platformFloor(world,stone,([x,,z])=>[x/4.8,z/4.8])
  const sign=atlas.face
  const fixtures:Obstacle[]=[]
  function block(x:number,z:number,radius:number){
    const [a,,c]=world([x,0,z]);fixtures.push({stationId:station.id,x:a,z:c,radius})
  }
  const seats=aaltoSeating(frame,walls,group,station,line,block)
  const wayOut=signPanels<number>((c,row,h)=>{
    const south=row>=2,accessible=row%2===1,half=h/2
    stationName(c,0,half,station.fi,station.sv)
    c.fillStyle=signPaper;c.fillRect(0,half,1024,half)
    const names=south?['A, F','Keilaniementie','Kägeluddsvägen','Keilasatama','Kägelhamnen']:
      ['B, G','Keilaportti','Kägelporten','Keilaranta','Kägelstranden']
    const col=accessible?510:446
    exitBoard(c,half,half,[names[0],names[1],names[2]],'↑',0,col,half,accessible?true:'escalator')
    c.fillStyle='#192127';c.textAlign='left';c.textBaseline='alphabetic'
    c.font='650 '+half*.37+'px Manrope,Arial';fitText(c,names[3],col,h*.72,1020-col-h)
    c.font='450 '+half*.37+'px Manrope,Arial';fitText(c,names[4],col,h*.918,1020-col-h)
    signSymbol(c,'escapeUp',1024-h,half,half)
    signSymbol(c,'escape',1024-half,half,half)
  })
  const glass=new Batch(world)
  yield* paving(frame,floors,fixtures)
  obstacles.push(...fixtures)
  const reflection=lightWeave(frame,walls,high)
  walls.quad([0,ridge,-slot],[length,ridge,-slot],[length,ridge,slot],[0,ridge,slot],0x07070a)
  const bays=Math.round(length/1.5)
  for(const s of sides){
    yield
    const p=(x:number,y:number,d:number):Point=>[x,y,s*(half(x)-d)]
    const channel=(x:number,y:number):Point=>[x,y,s*slot]
    for(let i=0;i<bays;i++){
      yield
      const a=length*i/bays,b=length*(i+1)/bays
      const strip=(y:number,d:number,h:number,e:number,color:number,lo=1,hi=lo)=>{
        walls.quad(p(a,y,d),p(b,y,d),p(b,h,e),p(a,h,e),color,[lo,lo,hi,hi])
      }
      strip(-1.32,0,0,0,0x606468)
      rock.quad(p(a,-1.7,-4.7),p(b,-1.7,-4.7),p(b,4.1,-4.7),p(a,4.1,-4.7),0x171719,[.78,.53,.46,.38],.44,1.35)
      strip(4.1,-4.7,4.1,.04,0x141215)
      strip(4.1,.04,2.35,.18,black)
      strip(2.35,.18,2.35,.27,0xffe6c6,1.43)
      strip(2.35,.27,2.41,.27,black)
      strip(2.41,.26,2.65,.26,bandWhite)
      strip(2.65,.26,2.89,.26,bandRed)
      strip(2.89,.27,2.942,.27,black)
      strip(2.942,.27,2.942,.11,0x303138)
      const g=.95+.038*Math.cos(i*.81)
      strip(2.942,.11,3.42,.11,0xf3eeed,1.21,g)
      strip(3.42,.11,4.47,.11,0xe8e3e1,g,.74)
      strip(4.47,.11,cap,.11,0xdad7d8,.84,.71)
      walls.quad(channel(a,cap),channel(b,cap),p(b,cap,.11),p(a,cap,.11),0xeeebeb,[g,g,1.16,1.16])
      walls.quad(channel(a,cap),channel(b,cap),channel(b,ridge),channel(a,ridge),0x101014)
      if(high){
        walls.quad(channel(a,cap-.005),channel(a+.009,cap-.005),p(a+.009,cap-.005,.11),p(a,cap-.005,.11),0x716e70)
        walls.quad(p(a,2.942,.116),p(a+.008,2.942,.116),p(a+.008,cap,.116),p(a,cap,.116),0xaaa7a6)
      }
      if(i%3===1){
        walls.box(a,cap-.025,s*(slot-.084),.16,.11,.14,black)
        walls.box(a,cap-.036,s*(slot-.084),.073,.012,.082,0xfff7de)
      }
    }
    const names=Math.round(length/13)
    for(let i=0;i<names;i++){
      yield
      const x=(i+.5)*length/names
      sign(p(x+s*2.4,2.41,.273),p(x-s*2.4,2.41,.273),.48,atlas.ribbon(s,x,0))
      if(i>0&&i%2){
        const u=i*length/names
        sign(p(u+s*1.87,2.41,.273),p(u-s*1.87,2.41,.273),.48,atlas.diagram)
      }
    }
    const n=Math.round(length/4),x=(2*Math.round((n/2-1.5)/2)+1.5)*length/n
    const z=s*(half(x)-3.5)
    walls.box(x,3.84,s*(half(x)-2.84),.1,.084,5.48,0x37373c)
    for(const k of [-1,1]){
      yield
      const v=z+k*1.22
      walls.quad([x-.012,3.92,v],[x+.012,3.92,v],[x+.012,cap,v+1.04*s],[x-.012,cap,v+1.04*s],metal)
    }
  }
  for(const x of [0,length]){
    yield
    const f=x===0?1:-1,end=x+f*.45,edge=half(end)-.11
    const origin=frame.local(station.entrances.find(e=>e.label===(x===0?'B':'A'))!.landing)[2]
    const {bank,divider,lift,panels}=islandOpenings
    const panel=(l:number,r:number,y:number,h:number,colour:number,offset=0)=>{
      const u=end+offset*f
      walls.quad([u,y,l],[u,y,r],[u,h,r],[u,h,l],colour,[.6,.68,1.24,1.04])
    }
    const l=origin+bank,r=origin+lift
    panel(-edge,edge,cap,ridge,black)
    panel(l,r,3.43,cap,0x151c1d)
    walls.quad([end,3.45,l],[end,3.45,r],[end-f*.75,3.45,r],[end-f*.75,3.45,l],0x383536)
    // Return the opening's jambs to the passage walls behind the glass.
    for(const z of [l,r])walls.quad([end,0,z],[end-f*.9,0,z],[end-f*.9,3.45,z],[end,3.45,z],black)
    for(const [a,b] of [[-edge,l],[r,edge]]){
      yield
      const count=Math.ceil((b-a)/.76)
      for(let i=0;i<count;i++){
        const u=a+i*(b-a)/count,v=a+(i+1)*(b-a)/count
        panel(u,v,0,cap,0x141616)
        panel(u+.012,v-.012,.15,cap,0x242526,.01)
        panel(u+.022,v-.03,.22,.33,0x111215,.023)
        const [px,,pz]=world([end,0,(u+v)/2])
        obstacles.push({stationId:station.id,x:px,z:pz,radius:(v-u)*.5})
      }
      panel(a,b,2.52,3.05,0x111317,.046)
      for(const [y,h,ink] of [[2.545,2.785,bandWhite],[2.785,3.025,bandRed]]){
        const u=end+.062*f
        walls.quad([u,y,a],[u,y,b],[u,h,b],[u,h,a],ink)
      }
    }
    for(let i=0;i<8;i++){
      yield
      const a=l+i*(r-l)/8,b=a+(r-l)/8
      panel(a+.012,b-.012,3.44,cap-.04,i%4===0||i>5?0x363e41:0x262b30,.013)
      panel(a+.033,b-.026,3.51,3.68,0x141819,.023)
      panel(a+.031,a+.042,3.57,cap-.04,0x879597,.024)
      panel(a+.018,b-.032,4.79,4.804,0x647677,.025)
      panel(a+.16,b-.15,3.29,3.77,i%3===0?0x232b30:0x171b1c,.019)
    }
    for(const d of panels){
      yield
      const z=origin+d,far=end-f*.84
      if(d===panels[0]||d===divider||d===panels.at(-1))walls.box(end-.29*f,0,z,.58,3.45,.086,black)
      walls.box(end,0,z,.135,2.59,.094,black)
      walls.box(end+f*.08,.02,z,.019,2.55,.032,0x818b8b)
      walls.box(far,0,z,.081,2.48,.086,0x181a1b)
      for(const h of [.015,2.4])walls.box((end+far)/2,h,z,.84,.079,.079,black)
      walls.box(far+f*.12,.79,z,.04,.76,.128,0xa2aaa8)
      for(const h of [.88,1.42])walls.box(far+f*.12,h,z,.064,.03,.19,metal)
      for(const k of sides){
        const u=z+k*.062
        walls.box(end+f*.036,.013,u,.127,2.46,.036,0x1a1918)
        walls.box(end+f*.064,2.37,u,.128,.088,.047,0x727574)
        if(high)for(let i=1;i<=9;i++)walls.box(end-i*.077*f,1.02,u,.028,.023,.009,metal)
        glass.quad([end,.08,u],[far,.08,u],[far,2.41,u],[end,2.41,u],0x58777a,[.55,.47,1.21,.82])
      }
      for(const k of [.1,.45,.79]){
        const [px,,pz]=world([end-k*f,0,z])
        obstacles.push({stationId:station.id,x:px,z:pz,radius:.075})
      }
    }
    for(const [i,[start,finish]] of [[bank,divider],[divider,lift]].entries()){
      yield
      const a=origin+start,b=origin+finish,ux=end+f*.097
      const p=(height:number,t:number):Point=>[ux,height,f>0?b-t*(b-a):a+t*(b-a)]
      const row=(x?2:0)+i
      panel(a,b,2.51,3.06,black,.063)
      walls.box(end-.015*f,2.53,(a+b)/2,.145,.49,b-a-.02,0x2a2a2c)
      const inner=(y:number,t:number):Point=>[end-f*.11,y,f>0?a+t*(b-a):b-t*(b-a)]
      sign(inner(2.545,0),inner(2.545,1),.48,atlas.ribbon(f,a,0))
      wayOut.face(p(2.545,0),p(2.545,1),.48,row)
      glass.quad(p(3.06,0),p(3.06,1),p(3.44,1),p(3.44,0),0x6f8587)
      walls.box(end,2.489,(a+b)/2,.183,.022,b-a-.1,0xfffaeb)
      walls.box(end,2.455,(a+b)/2,.073,.035,.87,0x202327)
      for(const post of [a+.24,b-.24])walls.box(end,3.05,post,.075,.42,.065,0x282728)
    }
  }
  const panes=yield* glass.finishing(group,.39)
  const releases=yield* finishEach([walls,rock,floors],group)
  releases.push(yield* atlas.finishing(group,world),yield* wayOut.finishing(group,world))
  polish(group,frame,reflection)
  return {group,centre:frame.centre,dispose(){
    releases.forEach(done=>done())
    panes();seats();stone.dispose();reflection.dispose()
  }}
}
