import {Mesh,MeshBasicMaterial,type Group,type Texture} from 'three'
import type {Plan} from '../access/passage.js'
import {vestibuleBay} from './vestibule.js'

export function reflectGrille(group:Group,map:Texture,axis:Plan,sign:number,origin:Plan,surface:'glass'|'stone'|'lobby'){
  const glass=surface==='glass',lobby=surface==='lobby'
  const slab=group.children.at(-1)
  if(!(slab instanceof Mesh&&slab.material instanceof MeshBasicMaterial))throw Error('Missing ticket hall floor')
  const material=slab.material
  material.onBeforeCompile=shader=>{
    shader.uniforms.grille={value:map}
    shader.uniforms.ticketAxis={value:[...axis,sign]}
    shader.uniforms.stationOrigin={value:origin}
    shader.vertexShader='uniform vec3 ticketAxis; uniform vec2 stationOrigin; varying vec3 localPos; varying vec3 stoneRay;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 delta = position + modelViewMatrix[3].xyz * mat3(modelViewMatrix);
      vec2 loc = position.xz-stationOrigin;
      localPos = vec3(dot(loc,ticketAxis.xy),position.y,dot(loc.yx,ticketAxis.xy*vec2(1.,-1.))*ticketAxis.z);
      stoneRay = vec3(dot(delta.xz,ticketAxis.xy),delta.y,dot(delta.zx,ticketAxis.xy*vec2(1.,-1.))*ticketAxis.z);
      `)
    shader.fragmentShader='uniform sampler2D grille; varying vec3 localPos; varying vec3 stoneRay;\n'+shader.fragmentShader.replace(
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
      outgoingLight += (.24+.66*gloss)*(glow+vec3(.014,.036,.074)*edge);
      if (localPos.y>5.5 && abs(n.z)>.94 && localPos.z>17.) {
        vec2 window = localPos.xy + r.xy*((10.-localPos.z)/min(-.01,r.z));
        float upright = smoothstep(.016,.043,abs(fract(window.x/2.06)-.5));
        float transom = smoothstep(.01,.07,abs(window.y-9.17));
        float sky = smoothstep(7.,10.4,window.y)*(1.-smoothstep(10.85,11.06,window.y));
        outgoingLight += vec3(.32,.43,.58)*upright*transom*sky*(.25+.46*gloss);
      }
      #include <opaque_fragment>
      `:`
      vec2 ray = stoneRay.xz/max(.05,-stoneRay.y);
      float grain = texture2D(map,vMapUv).g;
      vec2 ceiling = vMapUv + (${lobby?4.95:3.45}*ray+(grain-.7)*.115)/4.8;
      vec3 lamps = texture2D(grille,ceiling,1.35).rgb;
      lamps = lamps*.65+smoothstep(.16,.85,lamps)*2.;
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
      #include <opaque_fragment>
      `)
  }
  material.customProgramCacheKey=()=> 'Keilaniemi '+surface
}
