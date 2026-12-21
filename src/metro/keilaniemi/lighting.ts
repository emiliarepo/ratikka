import {Mesh,MeshBasicMaterial,type Group,type Texture} from 'three'
import {batchArtwork} from '../stations/finishes.js'
import {stationName} from '../stations/wayfinding.js'
import {paintPending,type Point,type Station} from '../stations/frame.js'
import type {Plan} from '../access/passage.js'
import {platformLifts,streetLifts,ticketHall,vestibuleBay} from './vestibule.js'

export function liftReflection({fi,sv}:Station){
  return batchArtwork(768,576,c=>{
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

export function reflectGrille(group:Group,map:Texture,axis:Plan,sign:number,origin:Plan,surface:'glass'|'stone'|'lobby',source:{street:Point}|{shaftS:number;hall:number;deck:number;high:number;washPlane:Point;reflection:Texture;directory:Texture}){
  const landings='street' in source?undefined:source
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
      bool corridor = deck && abs(n.z)>.995 && abs(abs(localPos.z-liftFaces.z)-2.28)<.04;
      strength *= corridor ? .51 : (aisle && localPos.x<${corner}.1 ? smoothstep(.35,.91,gloss) : 0.);`:`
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
      float facing = ray.x-washPlane.z*ray.y;
      if (!deck && abs(facing)>.02) {
        float h = (washPlane.x+washPlane.z*(localPos.z-washPlane.y)-localPos.x)/facing;
        float offset = localPos.z+ray.y*h-washPlane.y;
        float width = ticketAxis.z<0.?2.54:1.635;
        float image = (1.-smoothstep(width-.18,width+.22,abs(offset)))*(1.-smoothstep(.15,.55,abs(h-2.63)));
        vec3 strip = mix(vec3(1.,.98,.96),vec3(.98,.04,.031),smoothstep(2.57,2.77,h+(grain-.71)*.54));
        outgoingLight += strip*image*gloss*.72;
      }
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
    paintPending(map)
    shader.uniforms.grille={value:map}
    shader.uniforms.ticketAxis={value:[...axis,sign]}
    shader.uniforms.stationOrigin={value:origin}
    if('street' in source)shader.uniforms.pavingAxis={value:source.street}
    if(landings){
      paintPending(landings.reflection)
      paintPending(landings.directory)
      shader.uniforms.streetY={value:landings.high}
      shader.uniforms.washPlane={value:landings.washPlane}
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
    shader.fragmentShader='uniform vec3 ticketAxis,pavingAxis,washPlane; uniform sampler2D liftMirror; uniform vec2 lightWell,hallPier,directoryPos; uniform sampler2D directoryMirror; uniform float deckY,streetY; uniform vec4 liftFaces; uniform sampler2D grille; varying vec3 localPos; varying vec3 stoneRay;\n'+shader.fragmentShader.replace(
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
      if (localPos.y<deckY+4. && localPos.x>7. && abs(n.z)>.995) {
        float band = abs(localPos.y-deckY-1.42);
        outgoingLight *= .68+.54*smoothstep(.04,1.26,band);
        outgoingLight += glow*.63+vec3(.012,.012,.008);
      }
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
      if (abs(n.z)>.94 && localPos.z>22.66 && localPos.x<38. && r.z<-.01) {
        float elevation = localPos.y-streetY;
        vec2 pane = localPos.xy + r.xy*((10.-localPos.z)/r.z);
        pane.y -= streetY;
        float upright = smoothstep(.013,.05,abs(fract(pane.x/2.06)-.5));
        float transom = smoothstep(.03,.09,abs(pane.y-2.83));
        float light = smoothstep(.12,3.8,pane.y)*(1.-smoothstep(4.79,4.96,pane.y));
        float structure = .34+.59*step(.14,abs(fract(pane.x/5.33)-.5));
        float trim = smoothstep(.45,1.05,abs(pane.y-2.61));
        vec3 daylight = vec3(.13,.21,.33)*light*upright*transom*structure*trim;
        float sun = smoothstep(-.4,.15,elevation);
        outgoingLight *= mix(1.25,.42,sun);
        outgoingLight += daylight*(.23+.82*gloss)+vec3(.11,.25,.47)*exp(-abs(elevation-4.81)*10.);
        if (abs(r.x)>.01){
          float t = (20.-localPos.x)/r.x;
          vec2 image = localPos.zy + t*r.zy - vec2(20.,streetY+2.94);
          float panel = (1.-smoothstep(2.4,2.54,abs(image.x)))*(1.-smoothstep(.17,.226,abs(image.y)));
          outgoingLight += mix(vec3(.8,.87,1.),vec3(.94,.025,.008),smoothstep(-.014,.016,image.y))*step(.0,t)*panel*.33;
        }
      }
      ${reflection}
      #include <opaque_fragment>
      `:`
      vec2 ray = stoneRay.xz/max(.05,-stoneRay.y);
      float grain = texture2D(map,vMapUv).g;
      vec2 pavingRay = ${lobby?'pavingAxis.xy*ray.x + vec2(-pavingAxis.y,pavingAxis.x)*pavingAxis.z*ray.y':'ray'};
      vec2 ceiling = vMapUv + (${lobby?4.95:height}*pavingRay+(grain-.7)*.231)/4.8;
      vec3 lamps = texture2D(grille,ceiling,1.35).rgb;
      lamps = lamps*.28+smoothstep(.091,.83,lamps)*1.17;
      vec2 joint = abs(fract(vMapUv*vec2(8.,16.))-.5);
      vec2 grad = max(vec2(.003),fwidth(vMapUv)*vec2(8.,16.));
      vec2 gap = vec2(.5)-joint;
      vec2 seam = 1.-smoothstep(vec2(.0),vec2(.008,.015)+grad*.8,gap);
      seam *= min(vec2(1.),vec2(.023,.045)/grad);
      outgoingLight += vec3(.081,.077,.072)*max(seam.x,seam.y)*(1.-smoothstep(3.,11.,length(ray)));
      float gloss = smoothstep(.1,.8,grain)*(.16+.27*(1.-abs(normalize(stoneRay).y)));
      outgoingLight += gloss*lamps;
      ${lobby?`
      float dist = min(abs(localPos.x),abs(localPos.x-${vestibuleBay.toFixed(2)}));
      float wash = (1.-smoothstep(.72,1.56,dist)) * (1.-smoothstep(.22,2.13,abs(localPos.z-.19)));
      float border = smoothstep(0.,2.52,abs(localPos.z));
      outgoingLight *= .54+.46*border;
      outgoingLight += vec3(.49,.41,.26)*wash;
      float sun = -localPos.z/min(-.01,ray.y);
      float u = localPos.x+ray.x*sun+(grain-.71)*.25;
      float mullion = smoothstep(.01,.14,abs(fract((u+2.17)/2.17)-.5));
      float pane = smoothstep(0.,1.4,sun)*(1.-smoothstep(3.1,5.25,sun));
      outgoingLight += vec3(.25,.33,.41)*gloss*mullion*pane;
      vec2 landing = vMapUv*4.8;
      float shade = min(abs(landing.y-23.),abs(landing.x-22.));
      outgoingLight *= .54+.46*smoothstep(.04,1.57,shade);
      for(int i=0;i<2;i++){
        float panel = (mix(20.,21.75,float(i))-landing.x)/max(.01,pavingRay.x);
        float centre = mix(20.,14.81,float(i));
        float w = abs(landing.y+panel*pavingRay.y-centre);
        float image = (1.-smoothstep(2.07,2.52,w))*(1.-smoothstep(.15,.55,abs(panel-2.85)));
        vec3 strip = mix(vec3(1.,.98,.96),vec3(.98,.04,.031),smoothstep(2.68,3.,panel+(grain-.71)*.56));
        outgoingLight += strip*image*gloss*.43;
      }
      `:''}
      ${reflection}
      #include <opaque_fragment>
      `)
  }
  material.customProgramCacheKey=()=> 'Keilaniemi '+surface
}
