import {Mesh,MeshBasicMaterial,type Group} from 'three'
import {Batch,finishEach,type Point} from '../../parts/platforms/frame.js'
import {paint,polished} from '../../parts/platforms/finishes.js'
import {signPaper} from '../../parts/platforms/symbols.js'
import {exitBoard,fitText,stationName,signSymbol,metroRed} from '../../parts/platforms/wayfinding.js'
import {universityBank as bank} from './public-fit.js'
import type {PlatformInterior} from '../../parts/platforms/interior.js'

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
export const platformBoard={width:3.88,height:.636}
export const trackBoard={width:8,height:.62}
export const landingStrip={width:7.84,height:.619}

function boards(c:Draw){
  for(const [i,[fi,sv]] of [['Vuosaari/Mellunmäki','Nordsjö/Mellungsbacka'],['Tapiola/Kivenlahti','Hagalund/Stensvik']].entries()){
    const track=String(i+1)
    for(const landing of [false,true]){
      const y=160*(i+(landing?2:0)),left=i===1&&landing
      const {width,height}=landing?platformBoard:trackBoard
      const w=160*width/height,x=left?87:12
      c.save()
      c.translate(0,y)
      c.scale((landing?840:1536)/w,1)
      c.fillStyle=signPaper;c.fillRect(0,0,w,160)
      if(landing){
        c.fillStyle=metroRed;c.fillRect(0,0,w,79)
        c.fillStyle='white';c.font=(i?'650':'450')+' 61px Manrope,Arial'
        fitText(c,i?'Helsingin yliopisto':'Helsingfors universitet',18,61,w-36)
        signSymbol(c,left?'←':'→',left?0:w-79,81,79)
      }else stationName(c,0,79,'Helsingin yliopisto','Helsingfors universitet',w,2*width/height)
      c.fillStyle='#007ac9';c.fillRect(x,81,78,79)
      c.fillStyle='white';c.font='650 64px Manrope,Arial';c.fillText(track,x+20,144)
      c.fillStyle='#16171b';c.font='650 33px Manrope,Arial';c.fillText(fi,x+99,115)
      c.font='450 33px Manrope,Arial';c.fillText(sv,x+99,151)
      if(!landing){
        c.fillStyle=metroRed;c.fillRect(633,86,104,68);c.fillRect(747,86,104,68)
        c.fillStyle='#fff';c.font='650 52px Manrope,Arial'
        c.fillText('M1',643,139);c.fillText('M2',757,139)
      }
      c.restore()
    }
  }
  landingBoard(c,platformBoard,640)
}

export function landingBoard(c:Draw,{width,height}=landingStrip,y=0){
  const aspect=2*width/height
  stationName(c,y,79,'Helsingin yliopisto','Helsingfors universitet',1536,aspect)
  exitBoard(c,y+80,80,['A-G','Kaisaniemenkatu','Kajsaniemigatan',['tram','bus']],'↑',0,1536,1536/aspect,true)
}

function gallery(c:Draw){
  boards(c)
  for(const [i,[fi,sv,col,ink]] of [
    ['SAARISTO','Skärgården','#6094a7','#123450'],['Kesäyöt','Sommarnätter','#48294a','#e98367'],
    ['M E R I','Havet','#b8e4da','#385359'],['KASVIT','Växter','#eddfa7','#254635'],
  ].entries()){
    const x=i*384
    c.save()
    c.beginPath();c.rect(x,803,383,365);c.clip();c.translate(x,803)
    const light=c.createLinearGradient(0,0,0,365)
    light.addColorStop(0,col);light.addColorStop(.82,i%2?'#dca595':'#fff4c0')
    c.fillStyle=light;c.fillRect(0,0,384,365)
    c.fillStyle='#ffe5ad';c.beginPath();c.arc(253,168,75,0,Math.PI*2);c.fill()
    c.fillStyle=ink
    for(let j=0;j<20;j++){
      const n=(j*31)%20,u=n*21-25,h=145+Math.cos(j*11)*46
      c.beginPath()
      if(i===3)c.ellipse(u,h+41,13,91,Math.sin(j)*.81,0,Math.PI*2)
      else if(i===1)c.rect(u,h+49,23,230)
      else c.ellipse(u,h+153,116,48,Math.cos(j)*.082,0,Math.PI*2)
      c.fill()
    }
    if(i===1){
      c.fillStyle='#fff1bc'
      for(let j=0;j<81;j++)c.fillRect((j*44)%380,260+j*73%106,4,8)
    }else{
      c.fillRect(0,304,384,61)
      for(let j=0;j<70;j++){
        c.fillStyle=j%3?'#dff6ea81':ink;c.fillRect((j*91)%384,313+j*13%56,22+j%44,2)
      }
    }
    c.fillStyle=i===1?'white':ink;c.font='bold 54px Georgia';c.fillText(fi,24,71,338)
    c.font='italic 31px Georgia';c.fillText(sv,24,109)
    c.restore()
  }
  c.fillStyle='#10171b';c.fillRect(0,1168,1536,368)
  c.fillStyle='#ffe9b6';c.font='bold 108px Georgia';c.fillText('Helsinki',61,1312)
  c.font='italic 77px Georgia';c.fillText('Helsingfors',64,1410)
  c.fillStyle='#fad19c';c.fillRect(68,1451,538,3)
  for(let i=0;i<58;i++){
    const x=698+15*i,h=Math.floor(24+113*(1+Math.cos(i*.32)))
    c.fillStyle=i%4?'#5e8a91':'#a66e54';c.fillRect(x,1536-h,15,h)
    c.fillStyle='#ffecb6'
    for(let y=1551-h;y<1536;y+=22)c.fillRect(x+4,y,6,9)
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

export function finishes({frame:{world,half,length},maps,group}:PlatformInterior){
  const mesh=paint(512,512,grating),panel=paint(512,512,panels),pictures=paint(1536,1536,gallery)
  const emergency=paint(512,768,safety)
  const grid=new Batch(world,mesh),screen=new Batch(world,panel),art=new Batch(world,pictures)
  const safetySigns=new Batch(world,emergency)
  const [x,,z]=world([0,0,0]),[u,,v]=world([length,0,0])
  const dir=[(u-x)/length,(v-z)/length]
  const stone=Batch.platformFloor(world,maps.floor,([x,,z])=>[x/2.4,Math.sign(z)*(half(x)-Math.abs(z))/2.4])
  const glass=new Batch(world,maps.stone,undefined,([x,y,z])=>[Math.sign(z)*(1+x),y])
  function board(a:Point,b:Point,h:number,row:number){
    const t=(p:Point):Point=>[p[0],p[1]+h,p[2]]
    art.quad(a,b,t(b),t(a),0xffffff,undefined,row===2||row===3?840/1536:1,158/1536,(1377-160*row)/1536)
  }
  const mirror=new Batch(world,pictures,undefined,([x,,z])=>[x,z])
  const vitrine=new Batch(world,maps.stone,undefined,([,y,z])=>[z,y])
  return {grid,screen,art,safetySigns,stone,glass,mirror,vitrine,board,*finishing(centre:number){
    const offset=centre.toFixed(5)
    const slabs=polished(stone,group,dir,`
      vec2 deck = vMapUv * 2.4;
      vec2 hit = vec2(deck.x,abs(deck.y)) + vec2(eyeRay.x,-sign(deck.y)*eyeRay.z)*3.76/max(.08,-eyeRay.y);
      float d = hit.y;
      float edge = 1.-smoothstep(.015,.84,abs(d-.18));
      float tube = (1.-smoothstep(.04,.55,abs(d-5.0)))*(1.-smoothstep(.54,1.17,abs(mod(hit.x,3.6)-1.8)));
      float inside = smoothstep(0.,2.,hit.x)*(1.-smoothstep(145.,148.,hit.x));
      float gloss = .072+.29*pow(1.-abs(normalize(eyeRay).y),2.);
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
      float inset = smoothstep(.7,.82,hit.y)*(1.-smoothstep(1.81,1.96,hit.y));
      float bars = 1.-smoothstep(.006,.019,abs(fract(hit.x*.71)-.5));
      float mullion = max(inset*.37,bars);
      vec3 ribbon = mix(vec3(.32),vec3(.54,.058,.031),smoothstep(2.49,2.6,hit.y));
      float rim = 1.-smoothstep(.21,.57,abs(hit.y-4.1));
      float strip = 1.-smoothstep(.012,.19,abs(hit.y-4.417));
      vec2 neon = surface + eyeRay.xy * min(.51, .42/max(.01,-side*eyeRay.z));
      float tube = floor(neon.x/1.53);
      float bend = sin(tube*2.34)*1.03;
      float t = fract(neon.x/1.53)-.5;
      float arc = neon.y-1.42-.43*sin(tube*1.77)-bend*(t+t*t*1.35);
      float r = length(vec2(arc,1.3*max(0.,abs(t)-.427)));
      float power = step(-.65,cos(floor(surface.x/10.71)*1.47-2.));
      float pen = clamp(fwidth(arc),.002,.08);
      vec3 colour = .47+.52*cos(2.31*tube+vec3(0.,2.094,4.189));
      colour = colour*colour*colour;
      float glow = exp(-8.*r)*.13 + exp(-36.*r)*1.76;
      float spot = 1.-smoothstep(.23,.89,abs(mod(hit.x,3.6)-1.8));
      float tubeLamp = smoothstep(.008,.04,.08-abs(surface.y+eyeRay.y*1.6/max(.02,-side*eyeRay.z)-3.74));
      outgoingLight *= .31;
      outgoingLight += vec3(.24,.23,.21)*spot*tubeLamp;
      outgoingLight += power*(colour*glow+(.72+colour)*(1.-smoothstep(.004,.012+pen,r))*.012/(.012+pen));
      outgoingLight += .13*ribbon*fascia + vec3(.095)*lamp + vec3(.10,.09,.08)*stone;
      outgoingLight += vec3(.028,.031,.038)*farWall*(1.-mullion) + vec3(.06)*rim+vec3(.11)*strip;
    `)
    const end=bank.redEnd-bank.mouth
    const silver=polished(mirror,group,dir,`
      vec2 p = vMapUv-vec2(0.,${offset});
      vec2 t = fract(p/vec2(.89,.71));
      vec2 ripple = vec2(sin(29.*p.x+2.5*p.y),sin(19.*p.y+4.*p.x));
      vec2 bent = .054*(t-.5) + .015*ripple + .019*sin(p*6.+p.yx*3.);
      vec2 ray = eyeRay.xz/max(eyeRay.y,.02)+bent;
      vec2 floorAt = p+ray*3.55;
      float red = (1.-smoothstep(${(end-.1).toFixed(3)},${(end+.1).toFixed(3)},floorAt.x))*(1.-smoothstep(4.1,4.3,abs(floorAt.y)));
      vec3 tint = mix(vec3(.64,.56,.45),vec3(.35,.113,.065),red);
      vec2 grout = abs(fract(floorAt/.30)-.5);
      tint *= .90+.096*sin(2.4*floorAt.x)*cos(2.6*floorAt.y)-.07*smoothstep(.45,.5,max(grout.x,grout.y));
      float side = max(abs(floorAt.y)-12.,max(floorAt.x-14.4,-floorAt.x-${bank.mouth}));
      tint = mix(tint,vec3(.068,.056,.055)+.009*ripple.y,smoothstep(.0,1.9,side));
      float bank = (${(bank.throat+.75-bank.mouth).toFixed(3)}-p.x)/(ray.x+.00001);
      float sideAt = p.y+bank*ray.y;
      if(bank>0. && bank<3.55 && abs(sideAt)<4.26){
        float rail = abs(fract((sideAt-.23)/1.44)-.5);
        tint = mix(vec3(.03,.03,.036),vec3(.41,.36,.32),smoothstep(.31,.44,rail));
        tint += vec3(.022,.52,.24)*(1.-smoothstep(.006,.026,abs(rail-.29)));
        tint *= .66+.17*sin(157.*sideAt)+.24*sin(19.*bank);
        tint = mix(tint,vec3(.09,.08,.07)+.12*sin(32.*sideAt),smoothstep(.14,.26,sideAt));
        vec2 uv = vec2(.5-sideAt/7.84,1.-(bank-.15)/.63);
        if(min(uv.x,uv.y)>0. && max(uv.x,uv.y)<1.)
          tint = texture2D(map,vec2(uv.x,(737.+158.*uv.y)/1536.),.91).rgb*1.35;
      }
      float ds = (7.27-p.x)/(ray.x+.00001);
      float offset = p.y+ds*ray.y;
      vec2 screen = vec2(.5+(offset-sign(offset)*2.35)/3.88,1.-(ds-.414)/.636);
      if(ds>.01 && ds<3.55 && min(screen.x,screen.y)>0. && max(screen.x,screen.y)<1.){
        float row = mix(3.,2.,step(0.,offset));
        vec2 uv = vec2(.547*screen.x,1.-(160.*row+158.*(1.-screen.y))/1536.);
        if(ray.x<0.)uv = vec2(1.-screen.x,1.-(640.+158.*(1.-screen.y))/1536.);
        tint = texture2D(map,uv,1.34).rgb*1.35;
      }
      vec2 seam = min(t,1.-t);
      float joint = min(seam.x,seam.y);
      float line = 1.-smoothstep(.001,.0035+fwidth(joint),joint);
      float brightness = .88+.095*sin(floor(p.x/.89)*8.73+floor(p.y/.71)*24.1);
      outgoingLight = mix(vec3(.016)+tint*brightness,vec3(.32,.29,.26),line*.78);
    `)
    const display=polished(vitrine,group,dir,`
      vec2 gaze = eyeRay.zy/max(.25,eyeRay.x);
      float col = fract(vMapUv.x/.945);
      vec2 q = vMapUv-vec2(${offset},0.)+gaze*12.+.09*(col-.5)+.043*sin(7.*vMapUv.xy+4.*vMapUv.yx);
      vec3 tint = mix(vec3(.47,.43,.36),vec3(.032,.024,.021),smoothstep(.09,.89,q.y));
      float centre = 1.-smoothstep(3.21,4.41,abs(q.x));
      float rail = abs(fract((q.x+.37)/1.44)-.5);
      float eye = smoothstep(.7,1.08,q.y)*(1.-smoothstep(2.56,2.73,q.y));
      float side = smoothstep(.09,.23,abs(fract(q.x/2.)-.5));
      float shade = smoothstep(-.07,.1,q.x);
      float zone = smoothstep(.03,.23,abs(q.x)-.24);
      float grating = (1.-smoothstep(.023,.16,rail))*.18;
      tint = mix(tint,vec3(.028,.052,.059)+.078*side,shade*eye*centre);
      tint += vec3(.16,.15,.13)*eye*zone*grating;
      tint += vec3(.11)*centre*(1.-smoothstep(.01,.048,rail));
      tint += vec3(.01,.42,.18)*centre*(1.-smoothstep(.01,.067,rail))*(1.-smoothstep(1.81,2.4,q.y));
      tint += vec3(.51,.029,.017)*(1.-smoothstep(.13,.25,abs(q.y-2.95)))*centre;
      tint += vec3(.38)*(1.-smoothstep(.13,.26,abs(q.y-2.48)))*centre;
      float strip = 1.-smoothstep(.01,.08,abs(vMapUv.y-1.11));
      outgoingLight = tint*(.89+.027*sin(vMapUv.x*27.+vMapUv.y))+.01*col+strip*.023;
    `)
    const release=[slabs,panes,silver,display,...yield* finishEach([grid,screen,art,safetySigns],group)]
    return ()=>{release.forEach(f=>f());for(const m of [mesh,panel,pictures,emergency])m.dispose()}
  }}
}

export function mirrorCeiling(group:Group,axis:readonly number[],at:(s:number,w:number,h:number)=>Point,
  length:number,sign:number){
  const label=typeof document==='undefined'?undefined:paint(1536,160,landingBoard)
  const ceiling=new Batch(([s,h,w])=>at(s,w,h),label,undefined,([s,,w])=>[s,w])
  const {throat,wing,apronCentre,apronHalf,redEnd}=bank
  const l=apronCentre-apronHalf,r=apronCentre+apronHalf,h=3.546
  ceiling.quad([0,h,l],[throat,h,l],[throat,h,r],[0,h,r],0xffffff)
  ceiling.quad([throat,h,l-wing],[length,h,l-wing],[length,h,r+wing],[throat,h,r+wing],0xffffff)
  const done=polished(ceiling,group,[...axis],`
    vec2 p = vMapUv;
    vec2 tile = fract(p/.72);
    vec2 wave = vec2(sin(p.x*21.+p.y*4.),cos(p.y*22.-p.x*4.));
    vec2 bend = (tile-.5)*.092 + wave*.022 + vec2(sin(p.y*6.+p.x),cos(p.x*5.-p.y))*.025;
    vec2 ray = eyeRay.xz/max(.06,eyeRay.y)+bend;
    vec2 foot = p+ray*3.55;
    float wall = (mix(${l},${r},step(0.,ray.y))-p.y)/(ray.y+.00001);
    if(p.x+wall*ray.x>${throat}){
      wall += ${wing}/max(abs(ray.y),.0001);
      if(p.x+wall*ray.x<${throat})wall=(${throat}-p.x)/(ray.x+.00001);
    }
    if(p.x+wall*ray.x>${bank.mouth} || wall<0.)wall=3.55;
    wall = min(wall,3.55);
    float bank = -p.x/(ray.x+.00001);
    float red = (1.-step(${redEnd},foot.x))*(1.-step(4.26,abs(foot.y-.65)));
    vec3 floorTint = mix(vec3(.57,.48,.4),vec3(.28,.11,.076),red);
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

export function brushedSteel(group:Group){
  group.traverse(mesh=>{
    if(!(mesh instanceof Mesh&&mesh.material instanceof MeshBasicMaterial)||mesh.material.transparent||mesh.material.map)return
    mesh.material.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 steelPosition;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',`
        #include <begin_vertex>
        steelPosition = (modelMatrix*vec4(position,1.)).xyz;
        `)
      shader.fragmentShader='varying vec3 steelPosition;\n'+shader.fragmentShader.replace(
        '#include <opaque_fragment>',`
        vec3 n = normalize(cross(dFdx(steelPosition),dFdy(steelPosition)));
        vec3 d = normalize(steelPosition-cameraPosition);
        vec3 ray = reflect(d,n);
        vec3 colour = outgoingLight;
        float value = max(max(colour.r,colour.g),colour.b);
        float neutral = 1.-smoothstep(.043,.21,value-min(min(colour.r,colour.g),colour.b));
        float brushed = neutral*smoothstep(.011,.09,value)*(1.-smoothstep(.49,.81,value));
        float x = dot(steelPosition.xz+ray.xz*4.1,vec2(.89975,.43641));
        float y = steelPosition.y+.36+2.25*ray.y;
        float gloss = .59+.19*cos(1.33*x)+.13*sin(6.6*x)+.09*sin(9.71*x+.31*y);
        float bars = abs(fract(.33*x)-.5);
        float lamp = exp(-28.*bars)+.18*pow(abs(sin(y*3.77+.16*x)),21.);
        float green = exp(-8.*abs(.33-bars))*(.34+.31*cos(.83*x));
        vec3 polished = colour*gloss + vec3(.96,.91,.82)*lamp*.22 + vec3(.028,.08,.056)*green;
        polished *= 1.-.56*(1.-smoothstep(.0,.54,min(abs(steelPosition.y+22.),abs(steelPosition.y+.36))));
        outgoingLight = mix(colour,polished,brushed);
        #include <opaque_fragment>`)
    }
  })
}
