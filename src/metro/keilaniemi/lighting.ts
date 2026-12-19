import {Mesh,MeshBasicMaterial,type Group,type Texture} from 'three'
import type {Plan} from '../access/passage.js'
import {platformLifts,streetLifts,vestibuleBay} from './vestibule.js'

export function reflectGrille(group:Group,map:Texture,axis:Plan,sign:number,origin:Plan,surface:'glass'|'stone'|'lobby',landings?:{shaftS:number;hall:number;deck:number}){
  const glass=surface==='glass',lobby=surface==='lobby'
  const reflection=landings?`
      vec2 reflected = ${glass?'r.xy':'vec2(ray.x,1.)'};
      float deltaZ = ${glass?'r.z':'ray.y'};
      bool deck = localPos.y < deckY + 4.;
      bool upper = !deck && localPos.z > 11.8;
      float plane = deck ? liftFaces.x-1.236 : upper ? 24.236 : liftFaces.x+1.236;
      float along = (plane-localPos.x)/(abs(reflected.x)<.001?.001:reflected.x);
      float height = reflected.y*along + ${glass?'localPos.y - (deck ? deckY : liftFaces.w)':'0.'};
      float lateral = localPos.z+deltaZ*along - (upper?liftFaces.y:liftFaces.z);
      float spread = .035+.004*abs(plane-localPos.x);
      float strength = (1.-smoothstep(2.23,2.38,abs(lateral)))*step(.0,along);
      if (strength>.0 && height>.0 && height<3.36) {
        float rib = smoothstep(.3,.48,abs(fract(lateral/.34)-.5));
        vec3 reflection = vec3(.37,.45,.54)*(.22+.68*rib);
        reflection *= 1.-smoothstep(1.94,2.39,height);
        reflection += vec3(.88,.96,1.)*(1.-smoothstep(.06,.13+spread,abs(height-2.53)));
        reflection += vec3(1.,.064,.037)*(1.-smoothstep(.06,.13+spread,abs(height-2.75)));
        outgoingLight = mix(outgoingLight,reflection,strength*gloss*${glass?'.56':'.84'});
      }
      ${glass?'':`      vec2 well = abs(localPos.xz + 4.55*ray-vec2(48.,13.));
      float sheen = (1.-smoothstep(1.28,2.46,well.x))*(1.-smoothstep(1.6,2.48,well.y));
      outgoingLight += sheen*gloss*step(liftFaces.w-.12,localPos.y)*vec3(.76,.87,1.);`}`:''
  const slab=group.children.at(-1)
  if(!(slab instanceof Mesh&&slab.material instanceof MeshBasicMaterial))throw Error('Missing ticket hall floor')
  const material=slab.material
  material.onBeforeCompile=shader=>{
    shader.uniforms.grille={value:map}
    shader.uniforms.ticketAxis={value:[...axis,sign]}
    shader.uniforms.stationOrigin={value:origin}
    if(landings){
      shader.uniforms.deckY={value:landings.deck}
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
    shader.fragmentShader='uniform float deckY; uniform vec4 liftFaces; uniform sampler2D grille; varying vec3 localPos; varying vec3 stoneRay;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',glass?`
      vec3 n = normalize(cross(dFdx(localPos),dFdy(localPos)));
      vec3 r = reflect(stoneRay,n);
      float y = (1.-vMapUv.y)*mix(3.36,4.84,step(5.5,localPos.y));
      float t = y/max(.01,r.y);
      vec2 ceiling = (localPos.xz + r.xz*t)/4.8;
      vec3 l = texture2D(grille,ceiling,.8).rgb;
      float gloss = 1.-abs(dot(normalize(stoneRay),n));
      vec3 glow = (l*.16 + smoothstep(.33,.86,l)*.48) * smoothstep(.04,.4,r.y);
      float edge = smoothstep(.18,.68,y)*(1.-smoothstep(.75,1.22,y));
      outgoingLight += (.24+.66*gloss)*(glow+vec3(.005,.012,.02)*edge);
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
      vec2 ceiling = vMapUv + (${lobby?4.95:3.45}*ray+(grain-.7)*.115)/4.8;
      vec3 lamps = texture2D(grille,ceiling,1.35).rgb;
      lamps = lamps*.48+smoothstep(.14,.81,lamps)*2.2;
      float gloss = smoothstep(.1,.8,grain)*(.14+.24*(1.-abs(normalize(stoneRay).y)));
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
