import type {atelier} from './atelier.js'

// All light is local to the model. Neither floodlights nor interior lights
// need a shadow pass or affect the lighting budget of surrounding tiles.
export function lighting(materials: ReturnType<ReturnType<typeof atelier>['finish']>){
  const {stone,warm,dim,cold,opal}=materials
  if(!stone || !warm || !dim || !cold || !opal)throw new TypeError('Incomplete station lighting materials')
  const dusk={value:0}
  stone.onBeforeCompile=shader=>{
    shader.uniforms.stationDusk=dusk
    shader.vertexShader='varying vec3 station;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n station=position;')
    shader.fragmentShader=`
      varying vec3 station;
      uniform float stationDusk;
      float pool(vec2 uv){return 1./(1.+dot(uv,uv));}
      float fleck(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=station;
      float y=p.y;
      float tower=1.-smoothstep(4.5,5.1,max(abs(p.x-4.49),abs(p.z+32.02)));
      float granite=float(vColor.r>vColor.g*1.25 && vColor.r>.157);
      // Broken courses of rose granite, with mortar fading below pixel size.
      vec2 uv=vec2((p.x+p.z)*.746,y*1.72);
      vec2 span=max(fwidth(uv),vec2(.0001));
      uv.x+=floor(uv.y)*.5;
      vec2 joint=abs(fract(uv+.5)-.5);
      vec2 line=1.-smoothstep(vec2(0.),span+.016,joint);
      float strength=1.-smoothstep(.09,.47,span.y);
      float grain=fleck(floor(vec2(p.x+p.z,y)*76.));
      float block=fleck(floor(uv));
      float portal=1.-smoothstep(10.85,11.02,abs(p.x+47.5));
      float ashlar=1.-portal*step(-2.,p.z)*step(12.73,y);
      float speck=1.-smoothstep(.012,.042,max(span.x,span.y));
      float tooling=(grain-.5)*.165*speck+ashlar*((block-.5)*.133-.21*max(line.x,line.y));
      diffuseColor.rgb*=1.+granite*strength*tooling;
      // The four faces of the clock tower have the same coursing. Integrate
      // each joint over the pixel footprint, then converge on its mean tint.
      vec2 delta=abs(p.xz-vec2(4.49,-32.02));
      float across=min(delta.x,delta.y)-2.61;
      vec2 repeatSize=vec2(.475,.73);
      vec2 local=vec2(across,y-5.1095);
      vec2 fw=max(fwidth(local),vec2(.0001));
      if(abs(max(delta.x,delta.y)-4.22)<.001 && abs(across)<1.42 && y>5.06 && y<40.55){
        vec2 d=abs(fract(local/repeatSize+.5)-.5)*repeatSize;
        vec2 w=vec2(.026,.019);
        vec2 coverage=clamp((.5*(fw+w)-d)/fw,vec2(0.),min(vec2(1.),w/fw));
        coverage=mix(coverage,w/repeatSize,smoothstep(.48*repeatSize,repeatSize,fw));
        diffuseColor.rgb*=1.-max(.43*coverage.x,.59*coverage.y);
      }
      diffuseColor.rgb*=mix(.68,1.,smoothstep(3.66,5.53,y));
      // Falloff on the arch, paired figures, tower piers and copper lantern.
      float dx=abs(p.x+47.5);
      float halo=pool(vec2((dx-15.)*.57,(y-10.95)*.43))*smoothstep(-2.,3.,p.z);
      float arch=pool(vec2((length(vec2(dx,max(0.,y-12.75)))-8.75)*.6,(y-15.)*.078))*smoothstep(-3.,.5,p.z);
      float wash=pool(vec2((y-39.)*.08,0.))*tower;
      float facade=(.07+.14*arch+.58*halo+.18*wash);
      totalEmissiveRadiance+=stationDusk*facade*vColor.rgb*vec3(1.,.844,.63);
    `)
  }
  for(const mat of [warm,dim,cold]){
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 pane;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\n pane=position;')
      shader.fragmentShader='varying vec3 pane;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        // Broad reflections and the silhouettes of interior piers. Keep the
        // changes slow enough to hold together from a moving vehicle.
        float x=pane.x+pane.z,y=pane.y;
        float shift=x+.11*y;
        float pier=smoothstep(.04,.08,abs(fract(shift*.162)-.49));
        float reveal=.36+.64*pier;
        float sky=smoothstep(.31,.77,fract(.12*x+.036*y));
        float arcade=1.-smoothstep(.067,.12,abs(fract(.158*x)-.71));
        float hall=1.-smoothstep(5.5,6.35,abs(pane.x+47.5));
        float rake=abs(y-12.31-4.9*sqrt(max(0.,1.-pow(abs(pane.x+47.5)/6.7,2.))));
        float vault=1.-.6*hall*(1.-smoothstep(.17,.43,rake))*step(-2.,pane.z);
        float lintel=1.-.34*step(8.7,y)*(1.-smoothstep(.04,.29,abs(y-10.63)));
        totalEmissiveRadiance*=reveal*vault*lintel*(.24+1.66*vColor.g);
        diffuseColor.rgb*=mix(.67,1.22,sky)*vault*(1.-.25*arcade);
      `)
    }
  }
  return (night: number)=>{
    dusk.value=night
    stone.emissive.setHex(0xffdbc3).multiplyScalar(.009+.003*night)
    warm.emissive.setHex(0xffb565).multiplyScalar(.72*night)
    dim.emissive.setHex(0xfac393).multiplyScalar(.175*night)
    cold.emissive.setHex(0x779aba).multiplyScalar(.046*night)
    opal.emissive.setHex(0xffebbd).multiplyScalar(.14+1.67*night)
  }
}
