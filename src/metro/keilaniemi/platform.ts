import {Group,Mesh,MeshBasicMaterial,type Texture} from 'three'
import {aaltoSeating} from '../aalto/furniture.js'
import {Batch,stationFrame,type Obstacle,type Point,type Station} from '../stations/frame.js'
import {finishes,paint,signs} from '../stations/finishes.js'
import {exitBoard,signSymbol,stationName} from '../stations/wayfinding.js'

const sides=[-1,1],cap=5.24,slot=3.64,ridge=7.06,black=0x141519,metal=0xa7acb1
type Frame=ReturnType<typeof stationFrame>

export function keilaStone(){
  return paint(512,512,c=>{
    let seed=465
    const noise=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
    c.fillStyle='#aaa59d';c.fillRect(0,0,512,512)
    for(let i=0;i<8;i++)for(let j=0;j<16;j++){
      const n=Math.floor(199+noise()*50)
      c.fillStyle='rgb('+n+','+n+','+n+')'
      c.fillRect(i*64,j*32,63.4,31.4)
    }
    for(let i=0;i<16000;i++){
      c.fillStyle=i%2?'#ffffff24':'#241b1813'
      c.fillRect(noise()*512,noise()*512,noise()*5,noise()*2)
    }
  })
}

function lightWeave(frame:Frame,walls:Batch,high:boolean){
  const n=Math.round((frame.length-4)/1.44),pitch=(frame.length-4)/n
  const tubes:Point[][]=[]
  const wire=(x:number,y:number,z:number)=>{
    if(high)walls.quad([x-.006,y,z],[x+.006,y,z],[x+.006,ridge,z],[x-.006,ridge,z],0x38373a)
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
      vec3 endGlass = vec3(.115,.145,.16)*smoothstep(0.,.9,end);
      outgoingLight += gloss*(mix(endGlass,ceiling,inRoom) + fascia*signLight);
      #include <opaque_fragment>
      `)
  }
}

function paving(frame:Frame,tiles:Batch,obstacles:Obstacle[]){
  const {length,half,local}=frame
  const seats=obstacles.map(o=>({x:local([o.x,0,o.z])[0],r:o.radius}))
  const light=([x,,z]:Point)=>{
    const shade=Math.max(0,...seats.map(o=>Math.exp(-((x-o.x)**2+z*z)/(o.r+.14)**2)))
    const edge=half(x)-Math.abs(z)
    return (1-.76*shade)*(.82+.22*Math.cos(x*.94+z*.3)**2+1.15*Math.exp(-((edge-1.62)**2)/2.3))
  }
  const n=Math.round(length/.6)
  for(const s of sides)for(let i=0;i<n;i++){
    const a=length*i/n,b=length*(i+1)/n
    const p=(x:number,d:number):Point=>[x,0,d<0?0:s*(half(x)-d)]
    const bands=[0,.07,1.04,1.17,1.82,2.7,3.64,3.68,4.76,5.8,6.52,-1]
    const edge=i%10<7?0xc0b9a9:0x706461
    const tint=[0xa7a29b,edge,0xf5c73a,0x57585b,0x56595c,0x494b51,0xd1d2c8,0x45464c,0x44464b,0x37363b,0x2d3034]
    for(let j=0;j<bands.length-1;j++){
      const l=bands[j],r=bands[j+1],points=[p(a,l),p(b,l),p(b,r),p(a,r)] as const
      tiles.quad(...points,tint[j],points.map(light))
    }
  }
}

export function createKeilaniemiPlatform(station:Station,line:readonly Station[],quality:'light'|'high',
    maps:ReturnType<typeof finishes>,obstacles:Obstacle[]){
  const group=new Group(),frame=stationFrame(station),{length,world,half}=frame
  group.name=station.fi
  group.userData.stationId=station.id
  const high=quality==='high',atlas=signs(station,line),stone=keilaStone()
  const walls=new Batch(world,undefined,{floor:0}),rock=new Batch(world,maps.stone),
    floors=new Batch(world,stone,undefined,([x,,z])=>[x/4.8,z/4.8]),labels=new Batch(world,atlas.map)
  function sign(a:Point,b:Point,h:number,row:number){
    labels.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],0xffffff,
      [1.12,1.12,1.19,1.19],1,.97/atlas.rows,(row+.015)/atlas.rows)
  }
  const fixtures:Obstacle[]=[]
  function block(x:number,z:number,radius:number){
    const [a,,c]=world([x,0,z]);fixtures.push({stationId:station.id,x:a,z:c,radius})
  }
  const seats=aaltoSeating(frame,walls,group,station,line,block)
  const exits=paint(1536,324,c=>{
    c.scale(1.5,1.5)
    for(const i of [0,1]){
      const y=i*108
      stationName(c,y,54,station.fi,station.sv)
      const main=i?['A','Keilaniementori','Kägeluddstorget'] as const:['B','Keilaportti','Kägelporten'] as const
      const side=i?['F','Keilasatama','Kägelhamnen'] as const:['G','Keilaranta  ·  15','Kägelstranden  ·  15'] as const
      signSymbol(c,'lift',0,y+54,51,54)
      signSymbol(c,'access',52,y+54,51,54)
      exitBoard(c,y+54,54,main,'↑',104,460)
      exitBoard(c,y+54,54,side,'↑',564,460)
    }
  })
  const wayOut=new Batch(world,exits)
  paving(frame,floors,fixtures)
  obstacles.push(...fixtures)
  const reflection=lightWeave(frame,walls,high)
  walls.quad([0,ridge,-slot],[length,ridge,-slot],[length,ridge,slot],[0,ridge,slot],0x07070a)
  const bays=Math.round(length/1.5)
  for(const s of sides){
    const p=(x:number,y:number,d:number):Point=>[x,y,s*(half(x)-d)]
    const channel=(x:number,y:number):Point=>[x,y,s*slot]
    for(let i=0;i<bays;i++){
      const a=length*i/bays,b=length*(i+1)/bays
      const strip=(y:number,d:number,h:number,e:number,color:number,lo=1,hi=lo)=>{
        walls.quad(p(a,y,d),p(b,y,d),p(b,h,e),p(a,h,e),color,[lo,lo,hi,hi])
      }
      strip(-1.32,0,0,0,0x606468)
      rock.quad(p(a,-1.32,-4.7),p(b,-1.32,-4.7),p(b,4.1,-4.7),p(a,4.1,-4.7),0x272429,[.78,.53,.46,.38],.44,1.35)
      strip(4.1,-4.7,4.1,.04,0x141215)
      strip(4.1,.04,2.18,.18,black)
      strip(2.18,.18,2.18,.27,0xffe6c6,1.43)
      strip(2.18,.27,2.25,.27,black)
      strip(2.25,.26,2.565,.26,0xf7fbff,1.08)
      strip(2.565,.26,2.89,.26,0xe0201c)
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
      const x=(i+.5)*length/names
      sign(p(x+s*3.13,2.25,.273),p(x-s*3.13,2.25,.273),.64,atlas.ribbon(s,x,0))
      if(i>0&&i%2){
        const u=i*length/names
        sign(p(u+s*1.87,2.25,.273),p(u-s*1.87,2.25,.273),.64,atlas.diagram)
      }
    }
    const n=Math.round(length/4),x=(2*Math.round((n/2-1.5)/2)+1.5)*length/n
    const z=s*(half(x)-3.5)
    walls.box(x,3.84,s*(half(x)-2.84),.1,.084,5.48,0x37373c)
    for(const k of [-1,1]){
      const v=z+k*1.22
      walls.quad([x-.012,3.92,v],[x+.012,3.92,v],[x+.012,cap,v+1.04*s],[x-.012,cap,v+1.04*s],metal)
    }
  }
  for(const x of [0,length]){
    const f=x===0?1:-1,end=x+f*.45,edge=half(end)-.11
    const centre=frame.local(station.entrances.find(e=>e.label===(x===0?'B':'A'))!.landing)[2]+.3
    const panel=(l:number,r:number,y:number,h:number,colour:number,offset=0)=>{
      const u=end+offset*f
      walls.quad([u,y,l],[u,y,r],[u,h,r],[u,h,l],colour,[.6,.68,1.24,1.04])
    }
    panel(-edge,edge,cap,ridge,black)
    panel(-edge,edge,2.54,cap,0x38404a)
    for(const [a,b] of [[-edge,centre-1.44],[centre+1.44,edge]]){
      const count=Math.ceil((b-a)/1.16)
      for(let i=0;i<count;i++){
        const l=a+i*(b-a)/count,r=a+(i+1)*(b-a)/count
        panel(l,r,0,2.54,0x374b56)
        panel(l+.065,r-.065,.19,2.52,i%3?0x526576:0x647987,.014)
        panel(l+.065,r-.065,.19,.56,0x3f515e,.019)
        panel(l+.135,l+.219,.21,2.49,0x819ca4,.022)
        panel(r-.135,r-.11,.2,2.49,0x303a44,.021)
        walls.box(end+.064*f,.79,r-.095,.062,.64,.035,metal)
        panel(l+.12,l+.156,.2,2.51,0xafbdc4,.023)
        panel(l+.065,r-.065,1.12,1.152,0xd6e0e0,.021)
        blockEnd((l+r)/2,(r-l)*.5)
      }
    }
    function blockEnd(z:number,r:number){
      const [a,,b]=world([end,0,z]);obstacles.push({stationId:station.id,x:a,z:b,radius:r})
    }
    for(let j=-6;j<6;j++){
      const l=j*edge/6
      panel(l+.025,l+edge/6-.025,3.24,cap-.025,j%3?0x596566:0x55626d,.012)
      panel(l+.05,l+edge/6-.05,3.32,3.51,0x9ca5a5,.017)
      panel(l+.07,l+edge/6-.07,4.52,4.56,0x454954,.017)
      if(j%2)panel(l+.22,l+.245,3.55,cap-.05,0x919495,.017)
    }
    for(const k of sides){
      walls.box(end+.036*f,0,centre+k*1.47,.2,2.53,.125,metal)
      walls.box(end+.15*f,.02,centre+k*1.47,.043,2.47,.044,0xf2f5ee)
      panel(k*3.1,k*edge,2.567,2.88,0xf6faff,.09)
      panel(k*3.1,k*edge,2.88,3.19,0xdb1c1c,.09)
    }
    const p=(y:number,z:number):Point=>[end+.1*f,y,z*f]
    wayOut.quad(p(2.567,3.1),p(2.567,-3.1),p(3.19,-3.1),p(3.19,3.1),0xffffff,
      [1.12,1.12,1.12,1.12],1,.49,x?.005:.505)
    walls.box(end+.085*f,2.513,0,.2,.05,edge*2,black)
    walls.box(end+.13*f,2.505,centre,.093,.008,2.86,0xfffcde)
  }
  const releases=[walls,rock,labels,wayOut,floors].map(b=>b.finish(group))
  polish(group,frame,reflection)
  return {group,centre:frame.centre,dispose(){
    releases.forEach(done=>done())
    seats();exits.dispose();atlas.map.dispose();stone.dispose();reflection.dispose()
  }}
}
