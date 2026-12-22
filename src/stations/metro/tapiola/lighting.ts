import {Texture,type Group} from 'three'
import {boardRow} from './boards.js'
import type {eastPassage} from './public-plan.js'
import {bankWidth,islandLift,islandLobby} from './layout.js'
import {paint,polished} from '../../parts/platforms/finishes.js'
import {Batch,type Point,type stationFrame} from '../../parts/platforms/frame.js'

export function eastGlass(group:Group,labels:Texture,a:Point,b:Point,passage:ReturnType<typeof eastPassage>){
  const {middle,axis,half}=passage
  const screen=new Batch(p=>p,labels,undefined,([x,y,z])=>[
    (x-middle[0])*axis[0]+(z-middle[1])*axis[1],y-a[1],
  ])
  const up=([x,y,z]:Point):Point=>[x,y+3.47,z]
  screen.quad(a,b,up(b),up(a),0xffffff)
  const {v,height}=boardRow('toMetro')
  return polished(screen,group,[...axis],`
    vec2 p=vMapUv;
    vec3 r=normalize(eyeRay);
    float glow=smoothstep(2.94,3.54,p.y);
    float seam=1.-smoothstep(.003,.012+fwidth(p.x),abs(mod(p.x,1.52)-.76));
    float low=1.-smoothstep(.12,1.76,p.y);
    outgoingLight=vec3(.39,.379,.357)+vec3(.36,.43,.59)*glow-.106*low;
    outgoingLight*=.86+.07*cos(2.224*(p.x-1.42));
    float t=p.x/max(.001,-r.x);
    vec2 signFace=vec2(${half.toFixed(5)}-r.z*t,p.y+r.y*t);
    vec2 uv=vec2((3.35-signFace.x)/6.34,(signFace.y-2.424)/.542);
    if(r.x<0.&&t>0.&&min(uv.x,uv.y)>0.&&max(uv.x,uv.y)<1.){
      vec3 reflection=texture2D(map,vec2(uv.x,${v}+uv.y*${height})).rgb;
      outgoingLight=mix(outgoingLight,reflection,.21+.25*pow(1.-abs(r.z),2.));
    }
    float ceiling=(3.4-p.y)/max(r.y,.001);
    float crossing=p.x+r.x*ceiling;
    float light=abs(abs(${half.toFixed(5)}-r.z*ceiling)-1.4);
    float span=abs(mod(crossing-1.42+1.4125,2.825)-1.4125);
    float inRange=step(.02,r.y)*step(.1,crossing)*step(crossing,${passage.length});
    outgoingLight+=vec3(.29)*inRange*(1.-smoothstep(.15,.55,light))*(1.-smoothstep(.019,.12,span));
    outgoingLight*=(1.-seam*.18)*mix(.28,1.,step(.077,p.y));
  `)
}

const pearl=0xf6f2ec,lampPitch=3.3,lampSpacing=2.79
export function islandFinishes(frame:ReturnType<typeof stationFrame>,rock:Texture,[gx,,gz]:Point){
  const speckle=typeof document==='undefined'?new Texture():paint(512,512,c=>{
    const pixels=c.createImageData(512,512)
    let seed=381
    for(let i=0;i<pixels.data.length;i+=4){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      const n=(seed>>>24)/255
      const v=224+58*(n-.5)-(n<.14?67:0)
      pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=v
      pixels.data[i+3]=255
    }
    c.putImageData(pixels,0,0)
    c.fillStyle='rgba(62,60,55,.24)'
    for(let i=0;i<512;i+=256){c.fillRect(0,i,512,1);c.fillRect(i,0,1,512)}
  })
  const {world,length}=frame,[x,deck,z]=world([0,0,0]),[u,,v]=world([length,0,0])
  const axis=[(u-x)/length,(v-z)/length]
  const floor=Batch.platformFloor(world,speckle,([x,,z])=>[x/1.8,z/1.8])
  const lobby=new Batch(p=>p,speckle,undefined,([a,,b])=>[
    ((a-x)*axis[0]+(b-z)*axis[1])/1.8,
    ((b-z)*axis[0]-(a-x)*axis[1])/1.8])
  const hall=new Batch(p=>p,speckle,undefined,([x,,z])=>[
    ((x-gx)*axis[0]+(z-gz)*axis[1])/1.8,
    ((z-gz)*axis[0]-(x-gx)*axis[1])/1.8])
  const mirror=new Batch(world,rock,undefined,([x,y])=>[x/6,y/6])
  const shaftGlass=new Batch(world,rock,undefined,([,y,z])=>[z/6,y/6])
  const entranceGlass=new Batch(p=>p,speckle,undefined,([a,y,b])=>[
    ((b-z)*axis[0]-(a-x)*axis[1])/6,(y-deck)/6])
  const lining=new Batch(world,rock)
  const gloss=new Batch(p=>p,speckle,undefined,([a,y,b])=>[
    (a-x)*axis[0]+(b-z)*axis[1],y-deck])
  const bowls=`
      float pitch = ${lampPitch};
      float spacing = ${lampSpacing};
      float row = floor(lamp.y/spacing+.5);
      float phase = .5*mod(row,2.);
      float bowl = length(vec2((fract((lamp.x-45.)/pitch+phase)-.5)*pitch,lamp.y-row*spacing));
  `
  function finish(group:Group,labels:Texture){
    const west=boardRow('westArrival'),east=boardRow('eastArrival')
    const releaseGloss=polished(gloss,group,axis,`
      vec2 p = vMapUv;
      vec3 r = normalize(eyeRay);
      float dir = p.x < 45. ? 1. : -1.;
      float front = dir>0. ? ${islandLobby.westFoot+islandLobby.depth} : ${islandLobby.eastFoot-islandLobby.depth};
      float wing = ${bankWidth(3)/2+.065};
      float t = (front-p.x)*dir/max(.001,r.x*dir);
      vec2 uv = vec2(.5+dir*(sign(r.z)*wing-r.z*t)/(2.*wing),(p.y+r.y*t-2.692)/.556);
      float grazing = pow(1.-abs(r.z),2.);
      outgoingLight = vColor.rgb*vec3(.86,.95,.94);
      if(r.x*dir>0. && t>0. && min(uv.x,uv.y)>0. && max(uv.x,uv.y)<1.){
        float row = dir>0. ? ${west.v} : ${east.v};
        vec3 signLight = texture2D(stationSign,vec2(uv.x,row+uv.y*${west.height})).rgb;
        outgoingLight = mix(outgoingLight,signLight,.33+.38*grazing);
      }
      float high = 10.214-p.y;
      float hit = abs(wing-abs(r.z)*high/max(.001,r.y));
      float ribbon = 1.-smoothstep(.028,.16,abs(hit-2.5));
      float glint = 1.-smoothstep(.03,.27,high);
      outgoingLight += vec3(.38,.41,.42)*(glint+ribbon*step(.01,r.y)*(.63+.27*grazing));
    `,1,labels)
    const backing=lining.finish(group)
    const concourse=polished(hall,group,axis,`
      vec2 p = vMapUv*1.8;
      vec2 ray = eyeRay.xz / max(.06,-eyeRay.y);
      float noise = .09*(texture2D(map,vMapUv*1.73).r-.68)+.021*sin(41.*p.x+sin(25.*p.y));
      vec2 hit = p+ray*(3.092+noise);
      float gallery = step(3.,p.x)*step(p.x,115.)*step(abs(p.y),1.762);
      float pool = .86+.12*cos(6.283*(p.x-1.25)/2.5);
      float fade = 1.-smoothstep(.71,1.76,abs(p.y))*.41;
      float lamp = (1.-smoothstep(.05,.52,abs(mod(hit.x,2.5)-1.25)))*
                   (1.-smoothstep(.19,.62,abs(abs(hit.y)-.95)));
      outgoingLight *= mix(vec3(.94),vec3(1.,.945,.84)*pool*fade,gallery);
      outgoingLight += vec3(.12,.115,.104)*lamp*gallery;
    `)
    const releaseLobby=polished(lobby,group,axis,`
      vec2 p = vMapUv*1.8;
      vec2 ray = eyeRay.xz / max(.06,-eyeRay.y);
      float noise = .042*(texture2D(map,vMapUv*1.73).r-.68)+.01*sin(51.*p.x+sin(25.*p.y));
      vec2 hit = p+ray*(3.395+noise);
      float grazing = pow(1.-abs(normalize(eyeRay).y),2.);
      bool east = p.x>45.;
      float start = east?101.64:-20.95;
      vec2 fixture = abs(mod(hit-vec2(start+.72,east?-6.97:-1.82)+vec2(.72,1.39),vec2(1.44,2.78))-vec2(.72,1.39));
      float lamps = (1.-smoothstep(.028,.24,fixture.x))*(1.-smoothstep(.23,.52,fixture.y));
      lamps *= step(start,hit.x)*step(hit.x,east?108.19:-9.13)*step(abs(hit.y),8.56);
      vec2 down = vec2(-.121,.99265);
      vec2 right = vec2(down.y,-down.x);
      vec2 run = p-vec2(104.9,10.38);
      float extent = dot(run,down);
      float side = dot(run,right);
      float tunnel = smoothstep(0.,3.4,extent)*(1.-smoothstep(24.,28.,extent))*(1.-smoothstep(3.28,3.8,abs(side)));
      float row = dot(hit-vec2(104.9,10.38),down)-4.88;
      float lamp = abs(abs(dot(hit-vec2(104.9,10.38),right))-1.4);
      float ribbon = (1.-smoothstep(.19,.62,lamp))*(1.-smoothstep(.03,.24,abs(mod(row+1.4125,2.825)-1.4125)));
      float lit = (.47+.087*cos(2.224*(extent-4.88)))*(1.-.62*smoothstep(1.23,3.27,abs(side)));
      vec2 front = p+ray*(2.695+noise);
      float band = abs(dot(front-vec2(104.9,10.38),down)-3.46);
      float led = tunnel*(1.-smoothstep(.04,1.08,band))*(1.-smoothstep(2.74,3.44,abs(dot(front-vec2(104.9,10.38),right))));
      float edge = min(abs(front.x+16.96),abs(front.x+9.28))*step(p.x,45.)+abs(front.x-101.88)*step(45.,p.x);
      led += (1.-smoothstep(.02,.92,edge))*(1.-smoothstep(2.34,3.05,abs(front.y-.34)));
      float track = abs(abs(hit.y-.34)-2.51);
      float line = (1.-smoothstep(.03,.27,track))*step(start,hit.x)*step(hit.x,east?108.: -8.97);
      float wall = east?abs(p.x-104.9):abs(p.x+16.93);
      float light = .81-.32*smoothstep(2.44,4.41,wall);
      outgoingLight *= mix(vec3(1.,.977,.95)*light,vec3(1.,.941,.83)*lit,tunnel);
      outgoingLight += vec3(.5,.46,.39)*((lamps+line)*(1.-tunnel)+.62*ribbon*tunnel)*(.21+.47*grazing);
      outgoingLight += vec3(.37,.2,.16)*led*(.15+.39*grazing);
    `)
    const releaseFloor=polished(floor,group,axis,`
      vec2 p = vMapUv*1.8;
      vec2 dir = eyeRay.xz / max(.06,-eyeRay.y);
      float noise = .09*(texture2D(map,vMapUv*1.73).r-.68)+.021*sin(41.*p.x+sin(25.*p.y));
      vec2 hit = p+dir*(3.52+noise);
      float inside = smoothstep(0.,2.,hit.x)*(1.-smoothstep(88.,90.,hit.x));
      float dist = abs(hit.y)-9.;
      vec3 ribbon = mix(vec3(.71,.81,1.),vec3(.98,.06,.02),smoothstep(.2,.8,dist));
      vec3 sheen = ribbon*(1.-smoothstep(.07,1.12,abs(dist)))*inside;
      vec2 lamp = p+dir*(8.45+noise);
      ${bowls}
      sheen += vec3(.46,.395,.32)*(1.-smoothstep(.32,1.93,bowl))*
        step(0.,lamp.x)*step(lamp.x,90.)*step(abs(row),2.);
      vec2 pillar = p+dir*(1.85+noise);
      float face = abs(mod(pillar.x-.5,15.)-7.5);
      float panel = (1.-smoothstep(.12,1.,abs(face-1.11)))*(1.-smoothstep(.33,1.37,abs(pillar.y)));
      sheen += mix(vec3(.8,.19,.09),vec3(.19,.42,.98),smoothstep(0.,1.4,face))*panel*step(19.,pillar.x)*step(pillar.x,72.);
      float grazing = pow(1.-abs(normalize(eyeRay).y),2.);
      vec2 front = p+dir*(3.04+noise);
      float endSign = abs(min(front.x,90.-front.x)-8.8);
      vec3 endBand = mix(vec3(.86,.06,.02),vec3(.69,.75,.9),smoothstep(.2,.8,endSign));
      sheen += endBand*(1.-smoothstep(.18,1.08,endSign))*(1.-smoothstep(2.9,3.35,abs(front.y-.34)));
      outgoingLight += sheen*(.082+.248*grazing);
    `)
    const releasePane=polished(mirror,group,axis,`
      vec2 p = vMapUv*6.;
      float depth = (8.46-p.y)/max(.001,eyeRay.y);
      vec2 lamp = vec2(p.x,-8.25)+vec2(eyeRay.x,-eyeRay.z)*depth;
      ${bowls}
      float hit = step(0.,depth)*step(0.,lamp.x)*step(lamp.x,90.)*step(abs(row),2.);
      outgoingLight += vec3(.135,.13,.115)*hit*(1.-smoothstep(1.11,1.31,bowl));
    `)
    const releaseFront=polished(entranceGlass,group,axis,`
      vec2 p = vMapUv*6.;
      float depth = (8.46-p.y)/max(.001,eyeRay.y);
      vec2 lamp = vec2(8.735,p.x)+vec2(abs(eyeRay.x),eyeRay.z)*depth;
      ${bowls}
      float reflection = (1.-smoothstep(1.05,1.39,bowl))*step(abs(row),2.)*step(0.,depth)*step(lamp.x,81.);
      float grazing = pow(1.-abs(normalize(eyeRay).x),2.);
      outgoingLight = vec3(.024,.043,.039)+vec3(.28,.28,.24)*reflection+vec3(.06,.069,.083)*grazing;
      diffuseColor.a = clamp(.33+reflection*.33+grazing*.35,.27,.87);
    `,.4)
    const releaseShaft=polished(shaftGlass,group,axis,`
      vec2 p = vMapUv*6.;
      float depth = (8.46-p.y)/max(.001,eyeRay.y);
      vec2 lamp = vec2(${islandLift.front},p.x)+vec2(abs(eyeRay.x),eyeRay.z)*depth;
      ${bowls}
      float reflection = (1.-smoothstep(1.05,1.39,bowl))*step(abs(row),2.);
      outgoingLight += vec3(.061,.069,.081)+vec3(.195,.183,.16)*reflection;
      outgoingLight += vec3(.041,.045,.054)*pow(1.-abs(normalize(eyeRay).x),2.);
    `)
    return ()=>{releaseGloss();releaseShaft();releaseFront();concourse();releaseLobby();backing();releaseFloor();releasePane();speckle.dispose()}
  }
  return {floor,mirror,lining,hall,lobby,shaftGlass,entranceGlass,gloss,finish}
}

export function escalatorCanopy(solid:Batch,ceiling:(s:number,d:number,h:number)=>Point,
                                a:number,b:number,high:boolean){
  const n=high?24:12
  const centre=(a+b)/2
  const slope=(ceiling(b,0,0)[1]-ceiling(a,0,0)[1])/(b-a)
  const radius=.517,run=radius/Math.hypot(1,slope)
  for(const d of [-1.104,0,1.104]){
    const face=ceiling(centre,d,.197)
    const rim=(i:number,h:number)=>{
      const theta=i*2*Math.PI/n
      return ceiling(centre+run*Math.cos(theta),d+radius*Math.sin(theta),h)
    }
    for(let i=0;i<n;i++){
      const left=rim(i,.197),right=rim(i+1,.197)
      const glow=.64+.26*Math.abs(d+Math.sin((i+.5)*2*Math.PI/n)*radius)
      solid.quad(left,right,face,face,pearl,[glow,glow,.81,.81])
      solid.quad(left,right,rim(i+1,.129),rim(i,.129),0xb6b8b7,[.93,.84,.48,.56])
    }
    solid.quad(ceiling(centre,d-.045,.129),ceiling(centre,d+.045,.129),
      ceiling(centre,d+.045,0),ceiling(centre,d-.045,0),0x6a6967)
  }
}

export function domeCanopy(solid:Batch,length:number,high:boolean,columns:number[]){
  const pitch=lampPitch,n=high?28:16
  const rim=[
    [.035,.96,.29],[.32,.914,.21],[.62,.765,.18],[.87,.508,.16],[1.04,.185,.23],
    [1.052,.07,.29],[1.046,0,.49],[.989,0,.73],[.965,.017,1.11],
    [.95,.055,.88],[.91,.197,.61],[.72,.46,.54],[.39,.68,.59],[.035,.74,.57],
  ]
  const box=solid.box.bind(solid)
  const {westFoot,eastFoot,depth,axis,half}=islandLobby
  for(let i=-12;i<=12;i++){
    const x=length/2+i*pitch
    const spans=x<westFoot+depth||x>eastFoot-depth?[[-8.15,axis-half],[axis+half,8.15]]:[[-8.15,8.15]]
    for(const [a,b] of spans){
      box(x,10.02,(a+b)/2,.083,.086,b-a,0x53504d)
      if(high)box(x+.133,10.05,(a+b)/2,.052,.054,b-a,0x696460)
    }
    for(const k of [-1,1]){
      const z=lampSpacing*k*1.52
      box(x,9.956,z,.18,.063,.17,0xfffcf5)
      box(x,9.909,z,.064,.046,.069,0xfffcf5)
    }
  }
  for(const row of [-2,-1,0,1,2]){
    const z=row*lampSpacing,bound=row===-2?4.25:row===2?1.31:10.1
    for(const k of [-1,1]){
      box(length/2,9.91,z+k*.54,length-bound*2,.068,.084,0x797470)
      box(length/2,9.83,z+k*.54,length-bound*2,.084,.025,0x625e5a)
    }
    for(let i=0;i<27;i++){
      const x=length/2+(i-13+(row%2===0?.5:0))*pitch
      if(x<bound||x>length-bound||row===0&&columns.some(c=>Math.abs(x-c)<2.33))continue
      const speaker=[3,10,16,23].includes(i),y=8.46
      box(x,y+.91,z,.084,9.91-y-.91,.084,0x938f86)
      box(x,9.86,z,.048,.045,1.25,0xbbbaba)
      const vertex=(j:number,k:number):Point=>{
        const angle=j*Math.PI*2/n,[r,h]=rim[k]
        return [x+1.23*r*Math.cos(angle),y+h,z+1.23*r*Math.sin(angle)]
      }
      for(let j=0;j<n;j++){
        for(let k=0;k<rim.length-1;k++){
          const a=rim[k][2],b=rim[k+1][2],shade=k<6?.9+.16*Math.cos(j*2*Math.PI/n):1
          solid.quad(vertex(j,k),vertex(j+1,k),vertex(j+1,k+1),vertex(j,k+1),
            speaker&&k===12?0x636468:pearl,[a*shade,a*shade,b*shade,b*shade])
        }
      }
      box(x,y+.645,z,.105,.32,.105,0x939595)
    }
  }
}

export function marker(solid:Batch,x:number){
  type Ring=[y:number,across:number,forward:number,width:number,depth:number]
  function carve(rows:Ring[],colour:number|number[]=pearl,n=18,flute=0){
    function p([y,u,v,w,d]:Ring,i:number):Point{
      const a=i*Math.PI*2/n,f=1+flute*Math.cos(a*11)*Math.max(0,1.56-y)
      const l=u+Math.cos(a)*w*f,r=v+Math.sin(a)*d*f
      return [x-r*.985+l*.173,y,r*.173+l*.985]
    }
    for(let i=0;i<n;i++)for(let j=1;j<rows.length;j++){
      const a=rows[j-1],b=rows[j]
      const shade=(u:number,v:number)=>{
        const angle=u*Math.PI*2/n
        const l=rows[Math.max(0,v-1)],r=rows[Math.min(rows.length-1,v+1)]
        const tilt=(l[3]-r[3])/(.04+Math.abs(l[0]-r[0]))
        const drape=2.2*flute*Math.cos(angle*11)*Math.max(0,1.56-rows[v][0])
        const direct=.53+.21*Math.sin(angle+.35)+.12*Math.min(1,Math.max(-2,tilt))
        return direct+drape+.18*Math.max(0,Math.cos(angle-.4))**6
      }
      const paint=(u:number,v:number)=>typeof colour==='number'?colour:
        colour[Math.abs(Math.round(Math.sin(u*.75+v*.45)*2+Math.cos(u*.4-v)*4)+v)%colour.length]
      const ink=typeof colour==='number'?colour:[paint(i,j-1),paint(i+1,j-1),paint(i+1,j),paint(i,j)] as const
      solid.quad(p(a,i),p(a,i+1),p(b,i+1),p(b,i),ink,
        [shade(i,j-1),shade(i+1,j-1),shade(i+1,j),shade(i,j)])
    }
  }
  for(const k of [-1,1]){
    const u=k*.21,v=.081*k
    carve([[0,u,v+.105,.141,.236],[.05,u,v+.105,.151,.242],[.125,u,v+.092,.148,.221],
      [.19,u,v+.054,.128,.16],[.27,u,v,.111,.11],[.32,u,v,.116,.107],[.368,u,v,.099,.098],
      [.397,u,v,.115,.115],[.425,u,v,.103,.101],[.464,u,v,.113,.11],[.494,u,v,.097,.097],
      [.628,u-.009*k,v,.112,.116],[.872,u-.021*k,v,.105,.117],[1.33,k*.15,0,.137,.138]])
  }
  carve([[1.024,0,0,.042,.063],[1.024,0,0,.49,.342],[1.046,0,0,.51,.352],[1.124,.01,0,.494,.341],
    [1.451,.02,0,.381,.264],[1.72,.026,0,.312,.221],[1.92,.013,0,.319,.208],
    [2.148,0,0,.404,.239],[2.242,-.021,0,.44,.227],[2.355,-.03,0,.341,.174],
    [2.414,0,0,.145,.154],[2.61,0,0,.137,.134]],pearl,44,.16)
  carve([[2.399,.003,.129,0,0],[2.418,.003,.129,.117,.123],[2.509,.002,.122,.201,.19],
    [2.612,0,.098,.263,.232],[2.681,0,.085,.293,.267],[2.767,0,.065,.306,.259],
    [2.831,0,.058,.312,.281],[2.932,0,.043,.31,.277],[3.046,0,.018,.28,.266],
    [3.18,0,-.013,.16,.17],[3.217,0,-.019,0,0]],0xf8f8f6,28)
  for(const k of [-1,1]){
    carve([[2.721,.118*k,.311,.043,.034],[2.735,.118*k,.313,.068,.036],
      [2.758,.118*k,.306,.064,.023],[2.785,.116*k,.303,.041,.018]],0xd9d8d5)
    carve([[2.741,.117*k,.318,.053,.028],[2.747,.117*k,.322,.058,.028],
      [2.754,.117*k,.321,.036,.027]],0xaaa9a8)
    carve([[2.779,.121*k,.315,.054,.021],[2.805,.13*k,.305,.086,.036],
      [2.824,.129*k,.298,.07,.031]],pearl)
    carve([[2.599,.287*k,-.007,.014,.028],[2.667,.303*k,-.019,.044,.058],
      [2.751,.319*k,-.018,.034,.057],[2.809,.293*k,-.031,.016,.034]])
  }
  carve([[2.607,0,.324,.028,.022],[2.64,0,.357,.066,.048],[2.683,0,.364,.044,.04],
    [2.79,0,.326,.025,.023]])
  carve([[2.493,0,.304,.047,.009],[2.526,0,.329,.082,.026],[2.541,0,.327,.072,.022]],0xf4eeeb)
  carve([[2.532,0,.326,.073,.021],[2.541,0,.332,.083,.024],[2.548,0,.332,.056,.019]],0x9e9b97)
  carve([[2.544,0,.331,.074,.022],[2.564,0,.328,.061,.032],[2.581,0,.319,.042,.021]],pearl)
  carve([[2.63,0,-.136,.249,.121],[2.809,0,-.074,.322,.239],[2.928,0,-.005,.331,.31],
    [3.034,0,.003,.321,.313],[3.135,0,-.012,.262,.256],[3.217,0,-.03,.168,.174],
    [3.259,0,-.043,.051,.041],[3.263,0,-.044,0,0]],0xe5e4e0,28)
  carve([[2.333,-.275,0,.045,.086],[2.276,-.387,.018,.126,.159],
    [2.061,-.554,.05,.162,.151],[2.047,-.56,.058,.18,.16],[2.01,-.582,.064,.166,.146],
    [1.838,-.705,.101,.117,.118],[1.77,-.684,.117,.106,.113],[1.575,-.467,.179,.121,.113],
    [1.518,-.369,.207,.097,.096],[1.427,-.341,.208,0,0]])
  for(let i=0;i<4;i++){
    const y=1.417+i*.048
    carve([[y,-.308,.225,.083,.042],[y+.021,-.251,.225,.126,.057],
      [y+.047,-.24,.222,.098,.054]],pearl,12)
  }
  carve([[2.017,.552,.128,.03,.044],[2.052,.541,.127,.164,.133],[2.137,.501,.103,.224,.153],
    [2.214,.437,.056,.194,.16],[2.311,.331,.022,.148,.114],[2.35,.289,0,0,0]])
  carve([[2.038,.653,.103,.032,.054],[2.101,.653,.136,.128,.113],[2.178,.666,.161,.121,.112],
    [2.391,.708,.241,.104,.089],[2.564,.751,.323,.078,.073]])
  const glaze=[0x006ace,0x0aaa71,0xffdb0b,0xef421b,0xe6e1d8,0xffb400,0x1042aa,0x4ab624,0xf5f2e7]
  carve([[2.527,.759,.323,.087,.067],[2.558,.752,.328,.085,.075],
    [2.598,.76,.325,.104,.079],[2.631,.759,.33,.111,.075],
    [2.667,.756,.329,.122,.07],[2.714,.759,.326,.124,.068],
    [2.738,.759,.335,.106,.051]],glaze,18)
  for(let i=0;i<5;i++){
    const u=.755+.054*(i-2),t=i===0?-.066:(i-2)*.012,h=2.922-.03*(i-2)**2
    carve([[2.719,u,.322,.034,.057],[h-.035,u+t,.36,.025,.027],[h,u+t,.359,0,0]],glaze[i],10)
  }
}
