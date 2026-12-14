interface Shader {fragmentShader:string}

// Inputs in linear scene colour. The common projection is also used for the
// side-looking tram camera. Fade guard bands instead of smearing edge pixels.
const common=`
  uniform sampler2D rlImage;
  uniform mat4 rlClip;
  uniform float rlLive;
  uniform vec3 rlHorizon,rlTop,rlViewer;
  vec3 rlSky(vec3 ray){
    return mix(mix(rlHorizon,skyMid,smoothstep(-.05,.32,ray.y)),
               rlTop,smoothstep(.22,.96,ray.y));
  }
  vec3 rlSample(vec3 fallback,vec3 point,vec2 warp,float blur){
    if(rlLive<.001||distance(rlViewer,cameraPosition)>.01)return fallback;
    vec4 projected=rlClip*vec4(point,1.);
    vec2 uv=.5+.5*projected.xy/max(.01,projected.w)+warp;
    vec2 edge=min(uv,1.-uv);
    float valid=smoothstep(.0,.085,min(edge.x,edge.y))*step(.02,projected.w);
    vec3 image=textureLod(rlImage,clamp(uv,.0,1.),blur).rgb;
    return mix(fallback,image,valid*rlLive);
  }
`

// Hook into the existing material classification and its staggered paving grid.
// Keep the original colour treatment on soil, water, ballast and snowy days.
export function paving(shader:Shader){
  const input=shader.fragmentShader
  // Leave unknown variants alone if the terrain kit changes its contract.
  if(!['float grain(vec2 p)','float moisture=.0;','moisture=.22;','moisture=.27;',
       'albedo=mix(albedo,albedo*.4+skyMid*.35,reflectivity);','#include <opaque_fragment>']
    .every(token=>input.includes(token)))return
  shader.fragmentShader=input
    .replace('float grain(vec2 p)','uniform float rlHigh,rlNight;\n'+common+'\nfloat grain(vec2 p)')
    .replace('float moisture=.0;',`
      float rlStone=.5,rlJoint=0.;
      float moisture=.0;`)
    .replace('moisture=.22;',`
      rlStone=rcHash(cell); rlJoint=edge;
      moisture=.22;`)
    .replace('moisture=.27;',`
      rlStone=rcHash(cell); rlJoint=stoneJoint(q,size,.008);
      moisture=.27;`)
    .replace('albedo=mix(albedo,albedo*.4+skyMid*.35,reflectivity);',`
      float rlFootprint=max(fwidth(p.x),fwidth(p.y));
      float rlWet=(id!=20. && moisture>.0 && distance(rlViewer,cameraPosition)<.01)
        ? rain*(1.-snow)*(1.-smoothstep(54.,125.,reach)) : .0;
      albedo=mix(albedo,albedo*.4+skyMid*.35,reflectivity*(1.-rlWet));`)
    .replace('#include <opaque_fragment>',`
      if(rlWet>.0){
        float road=step(.5,moisture);
        float tile=mix(.5,rlStone,nearBlend);
        float joint=rlJoint*nearBlend;
        // Flood shallow depressions first. Anisotropic breakup at the lip
        // gives long pools smaller islands of exposed aggregate.
        float lod=max(.0,log2(max(.001,rlFootprint*8.7)));
        vec2 fleck=textureLod(grains,(p*vec2(4.2,8.7)+patina*.43)/256.,lod).gb-.5;
        vec2 cut=mat2(.91,-.415,.415,.91)*p;
        float basin=.39*patina+.17*scatter+.18*speck+.11*fleck.x+
          .26*textureLod(grains,(cut*vec2(.78,2.1)+speck*.21)/256.,lod).a;
        float pool=smoothstep(.51,.68,basin)*mix(.46,.79,road);
        float film=smoothstep(.28,.72,basin+.12*(tile-.5));
        float grit=clamp(.82-.71*pool+.25*(.5-tile),.06,1.);
        float grazing=pow(1.-clamp(reflected.y,0.,1.),3.);
        vec2 warp=vec2(fleck.x*.015,fleck.y*.061)*grit;
        warp.y+=(tile-.5)*.021*nearBlend;
        // A short expanding capillary ring refracts the sky only where
        // water collects. The cell, time offset and centre are world-locked.
        if(pool>.01&&rlFootprint<.06){
          vec2 pos=p*1.63;
          vec3 seed=textureLod(grains,(floor(pos)+.5)/256.,0.).rgb;
          vec2 offset=fract(pos)-.5-(seed.xy-.5)*.43;
          float age=fract(t*1.6+seed.z);
          float delta=length(offset)-age*.28;
          float ring=exp(-1700.*delta*delta)*(1.-age)*smoothstep(.0,.11,age);
          warp+=offset*ring*pool*.17*(1.-smoothstep(.012,.06,rlFootprint));
        }
        vec3 env=rlSample(rlSky(reflected)*.61,worldPos,warp,grit*3.25);
        // Rough wet cobbles spread a window down the reflection. The wider
        // lobe uses the same guarded mirror and mips as the sharp centre.
        if(rlHigh>.0&&rlLive>.0){
          float spread=.007+.033*grit+.015*grazing;
          vec2 offset=vec2(.0016*fleck.x,spread);
          vec3 halo=.5*(rlSample(env,worldPos,warp-offset,2.1+grit)+
                        rlSample(env,worldPos,warp+offset,2.1+grit));
          float gloss=rlHigh*(.15+.22*grit+.21*rlNight);
          env=mix(env,halo,gloss);
          env+=max(halo-env,vec3(0.))*rlHigh*rlNight*(.53+.47*film);
        }
        float shine=mix(.132,.156,road)+.21*grazing+.255*pool;
        shine*=mix(.36,.98,film)*(1.-.84*joint);
        shine*=mix(.64+.72*tile,1.,road);
        shine*=1.+rlHigh*rlLive*(.11+.22*rlNight)*film;
        float glitter=smoothstep(.78,.96,g)*film*(1.-pool);
        vec3 damp=outgoingLight*mix(.99,.78,film);
        vec3 wetLight=mix(damp,env*vec3(.87,.95,1.),shine);
        // Only glint where the reflected sky or a window carries light.
        wetLight+=env*glitter*(.22+.33*grazing);
        outgoingLight=mix(outgoingLight,wetLight,rlWet);
      }
      #include <opaque_fragment>`)
}

export function glazing(shader:Shader){
  if(!shader.fragmentShader.includes('float az = atan'))return
  shader.fragmentShader='uniform vec3 skyMid,rlMirror;\n'+common+shader.fragmentShader
    .replace(/float az = atan[\s\S]*?if \(!gl_FrontFacing\)/,`
      vec3 pane=cameraPosition-inverseTransformDirection(eye,viewMatrix)*length(vViewPosition);
      vec3 sky=rlSky(ray);

      vec3 face=inverseTransformDirection(normal,viewMatrix);
      float side=smoothstep(.72,.994,abs(dot(rlMirror,face)));
      // Allow the back of an articulated section to look in a slightly
      // different direction. Keep the near reflection pinned to the pane.
      vec2 warp=vec2(0.,.0009*sin(pane.y*9.+pane.x*.8));
      vec3 streets=mix(sky,rlSample(sky,pane+ray*6.,warp,.36),side);
      streets*=mix(.35,1.,smoothstep(-.29,.04,ray.y));
      outgoingLight=outgoingLight*.24+streets*vec3(.78,.89,1.)*(.51+.45*rim);
      diffuseColor.a=min(.89,.65+rim*.27);
      if (!gl_FrontFacing)`)
}
