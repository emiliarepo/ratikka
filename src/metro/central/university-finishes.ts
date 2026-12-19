import {Mesh,MeshBasicMaterial,type Group} from 'three'
import {Batch,type Point} from '../stations/frame.js'
import {paint} from '../stations/finishes.js'
import {exitBoard,stationName} from '../stations/wayfinding.js'
import type {PlatformInterior} from '../stations/interior.js'

type Draw=CanvasRenderingContext2D
function grating(c:Draw){
  c.fillStyle='#252427';c.fillRect(0,0,512,512)
  for(let i=0;i<512;i+=8){
    c.fillStyle='#646263';c.fillRect(i,0,1.9,512)
    c.fillStyle='#8c8a83';c.fillRect(0,i,512,1.1)
  }
  for(const [w,color] of [[8,'#1c1c1e'],[5,'#c7c1b6'],[2,'#efe6d4']] as const){
    c.fillStyle=color;c.fillRect(0,0,w,512);c.fillRect(0,0,512,w)
  }
}
function panels(c:Draw){
  c.fillStyle='#e2dfd8';c.fillRect(0,0,512,512)
  c.fillStyle='#46413f'
  for(let i=0;i<512;i+=6.4)for(let j=0;j<512;j+=6.4)c.fillRect(i,j,2.1,2.1)
  c.fillStyle='#968e85';c.fillRect(0,0,4,512);c.fillRect(0,0,512,4)
  c.fillStyle='#fffbec';c.fillRect(4,4,2,512);c.fillRect(4,4,512,2)
}
function gallery(c:Draw){
  c.fillStyle='#e7e5df';c.fillRect(0,0,2048,512)
  c.lineWidth=7
  for(const [i,tone] of ['#ad3123','#3d5880','#42904b','#b59942','#292828','#cf4d21','#426099','#2d2828'].entries()){
    const x=75+i*251,y=i%2?175:343
    c.strokeStyle=tone
    c.beginPath()
    if(i===2||i===7)c.arc(x+37,y-40,103,0,Math.PI*2)
    else if(i===3||i===5){
      c.moveTo(x-117,485);c.lineTo(x-117,74);c.lineTo(x+89,74)
      c.lineTo(x+89,213);c.lineTo(x+228,213)
    }else{
      c.moveTo(x-172,518-y)
      c.bezierCurveTo(x+106,415,x-101,20,x+68,57)
      c.bezierCurveTo(x+243,144,x-60,422,x+216,454)
    }
    c.stroke()
    c.fillStyle='#302e2c';c.fillRect(x+82,y+21,28,21)
  }
  for(let x=0;x<2048;x+=256){
    c.fillStyle='#6b696a';c.fillRect(x,0,4,512)
    c.fillStyle='#ffffff';c.fillRect(x+4,0,2,512)
  }
}
function safety(c:Draw){
  c.fillStyle='#171d1e';c.fillRect(0,0,512,768)
  c.fillStyle='#127453';c.fillRect(9,8,494,241)
  c.fillStyle='white';c.font='bold 198px Arial';c.fillText('↑',44,188)
  c.fillRect(304,42,121,170);c.fillStyle='#127453';c.lineWidth=18;c.strokeStyle='#127453'
  c.beginPath();c.arc(359,78,17,0,2*Math.PI);c.fill()
  c.beginPath();c.moveTo(332,90);c.lineTo(376,161);c.lineTo(347,206);c.stroke()
  c.beginPath();c.moveTo(292,134);c.lineTo(330,103);c.lineTo(400,136);c.lineTo(452,132);c.stroke()
  c.beginPath();c.moveTo(367,146);c.lineTo(331,165);c.lineTo(275,152);c.stroke()
  c.fillStyle='white';c.fillRect(8,264,496,496)
  c.fillStyle='#b42219';c.fillRect(18,274,238,238)
  c.fillStyle='#1153ac';c.fillRect(256,274,238,238)
  c.fillStyle='white';c.fillText('↓',317,453)
  c.fillRect(64,302,129,34);c.fillRect(79,345,96,74);c.fillRect(93,415,73,71)
  c.fillStyle='#182a41';c.textAlign='center'
  for(const [i,v] of ['Hätäpysäytys','Nödstopp','Emergency Stop'].entries()){
    c.font=(i?'':'bold ')+'58px Arial';c.fillText(v,256,582+i*71,468)
  }
}

export function polished(batch:Batch,group:Group,axis:number[],body:string){
  const dispose=batch.finish(group),mesh=group.children.at(-1)
  if(mesh instanceof Mesh&&mesh.material instanceof MeshBasicMaterial&&mesh.material.map){
    mesh.material.customProgramCacheKey=()=>body
    mesh.material.onBeforeCompile=shader=>{
      shader.uniforms.stationAxis={value:axis}
      shader.vertexShader='uniform vec2 stationAxis; varying vec3 eyeRay;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 delta = position + modelViewMatrix[3].xyz * mat3(modelViewMatrix);
        eyeRay = vec3(dot(delta.xz,stationAxis),delta.y,dot(delta.zx,stationAxis*vec2(1.,-1.)));
        `)
      shader.fragmentShader='varying vec3 eyeRay;\n'+shader.fragmentShader.replace(
        '#include <opaque_fragment>',body+'\n#include <opaque_fragment>')
    }
  }
  return dispose
}

export function finishes({frame:{world,half,length},maps,group}:PlatformInterior){
  const mesh=paint(512,512,grating),panel=paint(512,512,panels),pictures=paint(2048,512,gallery)
  const emergency=paint(512,768,safety)
  const grid=new Batch(world,mesh),screen=new Batch(world,panel),art=new Batch(world,pictures)
  const safetySigns=new Batch(world,emergency)
  const [x,,z]=world([0,0,0]),[u,,v]=world([length,0,0])
  const dir=[(u-x)/length,(v-z)/length]
  const stone=new Batch(world,maps.floor,undefined,([x,,z])=>[x/2.4,Math.sign(z)*(half(x)-Math.abs(z))/2.4])
  const glass=new Batch(world,maps.stone,undefined,([x,y,z])=>[Math.sign(z)*(1+x),y])
  return {grid,screen,art,safetySigns,stone,glass,finish(){
    const slabs=polished(stone,group,dir,`
      vec2 deck = vMapUv * 2.4;
      vec2 hit = deck + vec2(eyeRay.x,-eyeRay.z)*3.76/max(.08,-eyeRay.y);
      float d = abs(hit.y);
      float edge = 1.-smoothstep(.015,.84,abs(d-.18));
      float tube = (1.-smoothstep(.04,.55,abs(d-5.0)))*(1.-smoothstep(.54,1.17,abs(mod(hit.x,3.6)-1.8)));
      float inside = smoothstep(0.,2.,hit.x)*(1.-smoothstep(145.,148.,hit.x));
      float gloss = .065+.24*pow(1.-abs(normalize(eyeRay).y),2.);
      outgoingLight += vec3(.96,.95,1.)*gloss*inside*(edge+.68*tube);
    `)
    const panes=polished(glass,group,dir,`
      float side = sign(vMapUv.x);
      float reach = 11./max(.02, -eyeRay.z*side);
      vec2 surface = vec2(abs(vMapUv.x)-1.,vMapUv.y);
      vec2 hit = surface+eyeRay.xy*reach;
      float fascia = smoothstep(2.19,2.25,hit.y)*(1.-smoothstep(2.82,2.93,hit.y));
      float lamp = smoothstep(3.43,3.63,hit.y)*(1.-smoothstep(3.98,4.2,hit.y));
      float stone = (1.-smoothstep(-1.,.4,hit.y))*.42;
      float farWall = smoothstep(.5,.57,hit.y)*(1.-smoothstep(2.07,2.14,hit.y));
      float art = abs(fract((hit.y-.42+sin(hit.x*2.7)*.4)/1.1)-.5);
      float inset = 1.-smoothstep(.009,.051,art);
      float bars = 1.-smoothstep(.006,.019,abs(fract(hit.x*.71)-.5));
      float mullion = max(inset,bars);
      vec3 ribbon = mix(vec3(.32),vec3(.54,.058,.031),smoothstep(2.49,2.6,hit.y));
      float rim = 1.-smoothstep(.21,.57,abs(hit.y-4.1));
      float strip = 1.-smoothstep(.012,.19,abs(hit.y-4.417));
      outgoingLight += .24*ribbon*fascia + vec3(.11)*lamp + vec3(.11,.097,.085)*stone;
      outgoingLight += vec3(.053,.058,.068)*farWall*(1.-mullion) + vec3(.06)*rim+vec3(.11)*strip;
    `)
    const release=[slabs,panes,...[grid,screen,art,safetySigns].map(b=>b.finish(group))]
    return ()=>{release.forEach(f=>f());for(const m of [mesh,panel,pictures,emergency])m.dispose()}
  }}
}

export function mirrorCeiling(group:Group,axis:readonly number[],at:(s:number,w:number,h:number)=>Point,
  length:number,sign:number){
  const label=typeof document==='undefined'?undefined:paint(1024,128,c=>{
    stationName(c,0,64,'Helsingin yliopisto','Helsingfors universitet')
    exitBoard(c,64,64,['A–G','Kaisaniemenkatu','Kajsaniemigatan'],'↑')
  })
  const ceiling=new Batch(([s,h,w])=>at(s,w,h),label,undefined,([s,,w])=>[s,w])
  const l=-3.68,r=4.98,h=3.55
  ceiling.quad([0,h,l],[length,h,l],[length,h,r],[0,h,r],0xffffff)
  ceiling.quad([12.95,h,l],[length,h,l],[length,h,-8.4],[12.95,h,-8.4],0xffffff)
  ceiling.quad([12.95,h,r],[length,h,r],[length,h,21.7],[12.95,h,21.7],0xffffff)
  const done=polished(ceiling,group,[...axis],`
    vec2 p = vMapUv;
    vec2 tile = fract(p/.72);
    vec2 wave = vec2(sin(p.x*21.+p.y*4.),cos(p.y*22.-p.x*4.));
    vec2 bend = (tile-.5)*.092 + wave*.022 + vec2(sin(p.y*6.+p.x),cos(p.x*5.-p.y))*.025;
    vec2 ray = eyeRay.xz/max(.06,eyeRay.y)+bend;
    vec2 foot = p+ray*3.55;
    float wall = (mix(-3.68,4.98,step(0.,ray.y))-p.y)/(ray.y+.00001);
    if(p.x+wall*ray.x>12.95 || wall<0.)wall=3.55;
    wall = min(wall,3.55);
    float bank = -p.x/(ray.x+.00001);
    float red = (1.-step(17.6,foot.x))*(1.-step(4.26,abs(foot.y-.65)));
    vec3 floorTint = mix(vec3(.57,.48,.4),vec3(.46,.13,.06),red);
    vec2 spot = abs(fract((foot-vec2(.3,-.42))/vec2(2.4,1.92))-.5);
    floorTint *= 1.-red*(1.-smoothstep(.068,.095,max(spot.x,spot.y)))*.59;
    vec3 tint = mix(vec3(.04,.067,.11),vec3(.35,.34,.33),smoothstep(.1,2.8,wall));
    tint = mix(tint,floorTint,smoothstep(3.46,3.55,wall));
    if(ray.x<0. && bank<wall && abs(p.y+bank*ray.y-.65)<4.29){
      float w = p.y+bank*ray.y;
      float rail = abs(fract((w+.72)/1.44)-.5);
      tint = mix(vec3(.024,.026,.031),vec3(.54,.55,.49),smoothstep(.24,.45,rail));
      tint += vec3(.04,.68,.26)*(1.-smoothstep(.04,.52,abs(w+.48)));
      float glazing = smoothstep(.89,.99,w);
      vec3 lift = mix(vec3(.028,.033,.036),vec3(.45,.43,.38),smoothstep(.20,.29,abs(fract(w/.985)-.5)));
      tint = mix(tint,lift,glazing);
      tint += vec3(.71,.03,.01)*(1.-smoothstep(.04,.3,abs(w+2.18)));
    }
    float ds = (${sign.toFixed(3)}-p.x)/(ray.x+.00001);
    vec2 uv = vec2(.5+(.44-p.y-ds*ray.y)/7.84,(.8-ds)/.63);
    if(ds>0. && ds<wall && min(uv.x,uv.y)>0. && max(uv.x,uv.y)<1.)tint=texture2D(map,uv,1.2).rgb*1.35;
    float plate = abs(fract(p.x*.91+p.y*.41)-.5);
    tint *= .82+.22*plate+.08*wave.x;
    vec2 edge = min(tile,1.-tile);
    float seam = min(edge.x,edge.y);
    float joint = 1.-smoothstep(.002,.004+fwidth(seam),seam);
    outgoingLight = mix(vec3(.018)+tint*(.67+.12*sin(p.x*2.+p.y*3.)),vec3(.74,.67,.59),joint*.72);
  `)
  return ()=>{done();label?.dispose()}
}
