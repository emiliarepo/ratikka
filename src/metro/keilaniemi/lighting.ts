import {Mesh,MeshBasicMaterial,type Group,type Texture} from 'three'
import {paint} from '../stations/finishes.js'
import {stationName} from '../stations/wayfinding.js'
import type {Station} from '../stations/frame.js'
import type {Plan} from '../access/passage.js'
import {platformLifts,streetLifts,ticketHall,vestibuleBay} from './vestibule.js'

export function liftReflection({fi,sv}:Station){
  return paint(768,576,c=>{
    c.fillStyle='#192832';c.fillRect(0,0,768,576)
    stationName(c,99,36,fi,sv,768)
    c.fillStyle='#fbfff9';c.fillRect(0,136,768,36)
    for(const mid of [192,576]){
      c.fillStyle='#b9ccdb';c.fillRect(mid-34,184,68,17)
      const gradient=c.createLinearGradient(0,208,0,576)
      gradient.addColorStop(0,'#bec6c4');gradient.addColorStop(.33,'#243544')
      gradient.addColorStop(.82,'#42575f');gradient.addColorStop(1,'#eaf6ff')
      c.fillStyle=gradient;c.fillRect(mid-121,208,242,368)
      for(let i=-2;i<=2;i++){
        c.fillStyle='#d2d7d4';c.fillRect(mid+55*i-7,211,14,355)
        c.fillStyle='#fffee8';c.fillRect(mid+55*i-7,211,4,355)
      }
    }
  })
}

export function reflectGrille(group:Group,map:Texture,axis:Plan,sign:number,origin:Plan,surface:'glass'|'stone'|'lobby',landings?:{shaftS:number;hall:number;deck:number;reflection:Texture;directory:Texture}){
  const glass=surface==='glass',lobby=surface==='lobby'
  const {height,corner,mapWidth}=ticketHall
  const reflection=landings?`
      vec2 reflected = ${glass?'r.xy':'vec2(ray.x,1.)'};
      float deltaZ = ${glass?'r.z':'ray.y'};
      bool deck = localPos.y < deckY + 4.;
      bool upper = !deck && localPos.z > 11.8;
      float plane = deck ? liftFaces.x-1.236 : upper ? 24.236 : liftFaces.x+1.236;
      float along = (plane-localPos.x)/(abs(reflected.x)<.001?.001:reflected.x);
      float height = reflected.y*along + ${glass?'localPos.y - (deck ? deckY : liftFaces.w)':'0.'};
      float lateral = localPos.z+deltaZ*along - (upper?liftFaces.y:liftFaces.z);
      float strength = (1.-smoothstep(2.24,2.29,abs(lateral)))*step(.0,along);
      ${glass?`bool aisle = abs(n.z)>.995 && abs(localPos.z-liftFaces.y-2.28*ticketAxis.z)<.04;
      strength *= aisle && localPos.x<${corner}.1 ? smoothstep(.35,.91,gloss) : 0.;`:`
      if (!deck && ticketAxis.z<0. && localPos.x>${corner}. && along>0.) {
        float crossing = localPos.z + ray.y*(${corner}.-localPos.x)/ray.x;
        strength *= 1.-smoothstep(1.93,2.24,abs(crossing-(upper?liftFaces.y:liftFaces.z)));
      }`}
      if (strength>.0 && height>.0 && height<${height}) {
        vec2 face = vec2(.5 + lateral*(deck?1.:-1.)*ticketAxis.z/4.56,height/3.45);
        ${glass?'':'face.x += .058*(grain-.71);'}
        vec3 reflection = texture2D(liftMirror,face,${glass?'.65':'1.55'}).rgb;
        outgoingLight = mix(outgoingLight,reflection*1.35,strength*${glass?'(.058+.61*gloss)':'gloss*.75'});
      }
      ${glass?'':`vec2 delta = localPos.xz + ${height}*ray-lightWell;
      vec2 well = abs(mat2(.9487,-.3162,.3162,.9487)*delta);
      float sheen = (1.-smoothstep(1.54,2.72,well.x))*(1.-smoothstep(1.23,2.6,well.y));
      outgoingLight += sheen*gloss*step(liftFaces.w-.12,localPos.y)*vec3(.76,.87,1.);
      if (!deck && localPos.x>23. && localPos.x<52.) {
        vec2 scatter = abs(localPos.xz - vec2(32.8,liftFaces.y));
        float spill = (1.-smoothstep(.0,3.8,scatter.y))*(1.-smoothstep(5.,16.,scatter.x));
        outgoingLight += spill*gloss*vec3(.48,.62,.75);
        vec2 post = hallPier - localPos.xz;
        float t = clamp(dot(post,ray)/max(dot(ray,ray),.01),0.,${height});
        float shadow = 1.-smoothstep(.085,.45,length(post-ray*t));
        outgoingLight = mix(outgoingLight,vec3(.33,.25,.19),shadow*gloss*.43);
        if (abs(ray.x)>.01 && localPos.x>42.) {
          float h = (directoryPos.x-localPos.x)/ray.x;
          float d = localPos.z + ray.y*h - directoryPos.y;
          float cover = (1.-smoothstep(${mapWidth/2-.06},${mapWidth/2+.24},abs(d)))*(1.-smoothstep(.59,.82,abs(h-1.42)));
          if (cover>.01) {
            vec2 uv = vec2(.5+sign(ray.x)*ticketAxis.z*d/${mapWidth},.5+(h-1.42)/${mapWidth*.4});
            vec3 mapLight = texture2D(directoryMirror,clamp(uv+.17*(grain-.71),.0,1.),3.8).rgb;
            outgoingLight = mix(outgoingLight,mapLight,cover*gloss*.94);
          }
        }
        if (ray.x<-.01 && localPos.x>38.) {
          float h = (38.-localPos.x)/ray.x;
          float width = abs(localPos.z + ray.y*h - 20.);
          float rail = smoothstep(.49,.85,abs(mod(width+.9,1.8)-.9));
          float mask = (1.-smoothstep(2.54,2.96,width))*(1.-smoothstep(.73,1.08,h));
          outgoingLight = mix(outgoingLight,vec3(.01,.025,.042)+rail*.21,mask*gloss);
        }
      }`}`:''
  const slab=group.children.at(-1)
  if(!(slab instanceof Mesh&&slab.material instanceof MeshBasicMaterial))throw Error('Missing ticket hall floor')
  const material=slab.material
  material.onBeforeCompile=shader=>{
    shader.uniforms.grille={value:map}
    shader.uniforms.ticketAxis={value:[...axis,sign]}
    shader.uniforms.stationOrigin={value:origin}
    if(landings){
      shader.uniforms.deckY={value:landings.deck}
      shader.uniforms.liftMirror={value:landings.reflection}
      shader.uniforms.lightWell={value:ticketHall.well}
      shader.uniforms.hallPier={value:ticketHall.pier}
      shader.uniforms.directoryPos={value:ticketHall.directory}
      shader.uniforms.directoryMirror={value:landings.directory}
      shader.uniforms.liftFaces={value:[landings.shaftS,streetLifts.centre,platformLifts.centre,landings.hall]}
    }
    shader.vertexShader='uniform vec3 ticketAxis; uniform vec2 stationOrigin; varying vec3 localPos; varying vec3 stoneRay;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 delta = position + modelViewMatrix[3].xyz * mat3(modelViewMatrix);
      vec2 loc = position.xz-stationOrigin;
      localPos = vec3(dot(loc,ticketAxis.xy),position.y,dot(loc.yx,ticketAxis.xy*vec2(1.,-1.))*ticketAxis.z);
      stoneRay = vec3(dot(delta.xz,ticketAxis.xy),delta.y,dot(delta.zx,ticketAxis.xy*vec2(1.,-1.))*ticketAxis.z);
      `)
    shader.fragmentShader='uniform vec3 ticketAxis; uniform sampler2D liftMirror; uniform vec2 lightWell,hallPier,directoryPos; uniform sampler2D directoryMirror; uniform float deckY; uniform vec4 liftFaces; uniform sampler2D grille; varying vec3 localPos; varying vec3 stoneRay;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',glass?`
      vec3 n = normalize(cross(dFdx(localPos),dFdy(localPos)));
      vec3 r = reflect(stoneRay,n);
      float y = (1.-vMapUv.y)*mix(3.04,4.84,step(5.5,localPos.y));
      float t = y/max(.01,r.y);
      vec2 ceiling = (localPos.xz + r.xz*t)/4.8;
      vec3 l = texture2D(grille,ceiling,1.3).rgb;
      float gloss = 1.-abs(dot(normalize(stoneRay),n));
      vec3 glow = (l*.16 + smoothstep(.33,.86,l)*.48) * smoothstep(.04,.4,r.y);
      float edge = smoothstep(.18,.68,y)*(1.-smoothstep(.75,1.22,y));
      outgoingLight += (.26+.62*gloss)*(glow+vec3(.005,.012,.02)*edge);
      if (abs(n.x)>.995 && abs(localPos.x-${corner}.)<.02) {
        float glint = min(.128,smoothstep(.092,.53,l.g)*.35)*smoothstep(.05,.33,r.y);
        outgoingLight += vec3(.55,.7,.83)*glint;
      }
      if (localPos.z>22.66 && localPos.z<22.74 && localPos.x>30. && localPos.x<${corner}.) {
        float rise = localPos.y-liftFaces.w + (localPos.x-38.)*.53;
        float metal = 1.-smoothstep(.021,.11,abs(rise-1.42));
        metal += .56*(1.-smoothstep(.03,.18,abs(rise-1.14)));
        outgoingLight += vec3(.076,.145,.215)*metal;
      }
      if (localPos.y>5.5 && abs(n.z)>.94 && localPos.z>17.) {
        vec2 window = localPos.xy + r.xy*((10.-localPos.z)/min(-.01,r.z));
        float upright = smoothstep(.016,.043,abs(fract(window.x/2.06)-.5));
        float transom = smoothstep(.01,.07,abs(window.y-9.17));
        float sky = smoothstep(7.,10.4,window.y)*(1.-smoothstep(10.85,11.06,window.y));
        outgoingLight += vec3(.32,.43,.58)*upright*transom*sky*(.25+.46*gloss);
      }
      ${reflection}
      #include <opaque_fragment>
      `:`
      vec2 ray = stoneRay.xz/max(.05,-stoneRay.y);
      float grain = texture2D(map,vMapUv).g;
      vec2 ceiling = vMapUv + (${lobby?4.95:height}*ray+(grain-.7)*.231)/4.8;
      vec3 lamps = texture2D(grille,ceiling,1.35).rgb;
      lamps = lamps*.28+smoothstep(.091,.83,lamps)*1.17;
      ${lobby?'':`vec2 joint = abs(fract(vMapUv*vec2(8.,16.))-.5);
      vec2 grad = max(vec2(.003),fwidth(vMapUv)*vec2(8.,16.));
      vec2 gap = vec2(.5)-joint;
      vec2 seam = 1.-smoothstep(vec2(.0),vec2(.008,.015)+grad*.8,gap);
      seam *= min(vec2(1.),vec2(.023,.045)/grad);
      outgoingLight += vec3(.17,.15,.13)*max(seam.x,seam.y)*(1.-smoothstep(3.,10.,length(ray)));`}
      float gloss = smoothstep(.1,.8,grain)*(.16+.27*(1.-abs(normalize(stoneRay).y)));
      outgoingLight += gloss*lamps;
      ${lobby?`
      float dist = min(abs(localPos.x),abs(localPos.x-${vestibuleBay.toFixed(2)}));
      float wash = (1.-smoothstep(.72,1.56,dist)) * (1.-smoothstep(.22,2.13,abs(localPos.z-.19)));
      float border = smoothstep(0.,2.52,abs(localPos.z));
      outgoingLight *= .54+.46*border;
      outgoingLight += vec3(.64,.36,.076)*wash;
      float sun = max(0.,-localPos.z/min(-.01,ray.y));
      float u = localPos.x+ray.x*sun+(grain-.71)*.12;
      float mullion = smoothstep(.01,.09,abs(fract((u+2.17)/2.17)-.5));
      float pane = smoothstep(0.,.61,sun)*(1.-smoothstep(4.5,5.,sun));
      outgoingLight += vec3(.36,.44,.55)*gloss*mullion*pane;
      `:''}
      ${reflection}
      #include <opaque_fragment>
      `)
  }
  material.customProgramCacheKey=()=> 'Keilaniemi '+surface
}
