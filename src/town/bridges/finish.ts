import type {Material,Texture} from 'three'
import {Color,DataTexture,RepeatWrapping,LinearFilter,LinearMipmapLinearFilter,Vector3} from 'three'

export type Finish='SECONDARY'|'PITKA'|'PAVERS'|'GRAIN'
export interface DeckUniforms {
  grains:{value:Texture}
  skyMid:{value:Color}
  skyTop?:{value:Color}
  sunDir?:{value:Vector3}
  sunlight?:{value:Color}
  sunBright?:{value:number}
  night?:{value:number}
  rain:{value:number}
  falling:{value:number}
  snow:{value:number}
  t:{value:number}
}

// Standalone bridge studies have no sky kit. CityView can supply weather.u
// to use the exact same noise field and lighting as the banks.
export function studyWeather(){
  const data=new Uint8Array(256*256*4)
  let seed=672036
  for(let i=0;i<data.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)|0
    data[i]=seed>>>24
  }
  const map=new DataTexture(data,256,256)
  map.wrapS=map.wrapT=RepeatWrapping
  map.magFilter=LinearFilter
  map.minFilter=LinearMipmapLinearFilter
  map.generateMipmaps=map.needsUpdate=true
  return {
    grains:{value:map},
    skyMid:{value:new Color(0x9eabb2)},
    skyTop:{value:new Color(0x527ca6)},
    sunDir:{value:new Vector3(.45,.75,.48)},
    sunlight:{value:new Color(0xfff4de)},
    sunBright:{value:.8},
    night:{value:0},
    rain:{value:0},
    falling:{value:0},
    snow:{value:0},
    t:{value:0}
  }
}

const head=`
varying vec3 worldPos,deckLane;
uniform sampler2D grains;
uniform float rain,falling,snow,t,sunBright,night;
uniform vec3 skyMid,skyTop,sunDir,sunlight;
float grain(vec2 p){return texture2D(grains,p/256.).x;}
float rcHash(vec2 q){return textureLod(grains,(mod(floor(q),256.)+.5)/256.,0.).y;}
float stoneJoint(vec2 p,vec2 size,float width){
  vec2 q=p/size;
  vec2 footprint=fwidth(q);
  q.x+=.5*mod(floor(q.y),2.);
  vec2 edge=min(fract(q),1.-fract(q))*size;
  vec2 joint=1.-smoothstep(vec2(width*.42),max(vec2(width),size*footprint),edge);
  return max(joint.x,joint.y)*(1.-smoothstep(.055,.4,max(footprint.x,footprint.y)));
}
// Integrate a stripe over the pixel, including subpixel paint at distance.
float stripeCoverage(float d,float width,float pixel){
  float w=max(.004,pixel);
  return clamp((.5*(w+width)-abs(d))/w,0.,min(width/w,1.));
}
float brokenLine(float s,float pixel){
  float d=abs(mod(s,6.)-1.5);
  return mix(stripeCoverage(min(d,6.-d),3.,pixel),.5,smoothstep(1.,4.,pixel));
}
`

const finish=`
  vec2 p=worldPos.xz;
  float reach=distance(cameraPosition,worldPos);
  float nearBlend=1.-smoothstep(27.,155.,reach);
  float id=floor(deckLane.z+.5);
  float speck=grain(p*6.2), patina=grain(p*.293), scatter=grain(p*.049);
  float g=grain(p*83.);
  float pixel=max(fwidth(p.x),fwidth(p.y));
  vec3 albedo=diffuseColor.rgb;
  float stoneTone=.5,recess=0.;
  float moisture=.0;
  if(id>0.){
    // Match terrain.ts aggregate grain and warm asphalt/stone tone across abutments.
    float wear=mix(mix(.75,1.26,g),mix(.82,1.19,speck),.39);
    float stain=.5*(scatter+patina);
    albedo*=mix(.85,1.15,stain)*wear;
    if(id==6.||id==10.||id==12.||id==19.||id==11.||id==13.){
      vec2 q=mat2(.998,.055,-.055,.998)*p;
      bool small=id==11.||id==13.;
      vec2 size=small?(id==13.?vec2(.206,.115):vec2(.163,.129)):
                id==10.?vec2(.72,.36):id==6.?vec2(.42):vec2(.45,.3);
      vec2 cell=q/size;
      cell.x+=.5*mod(floor(cell.y),2.);
      float edge=stoneJoint(q,size,small?.008:.012);
      stoneTone=rcHash(cell);
      recess=edge;
      float detail=1.+(stoneTone-.5)*(small?.49:.26);
      albedo*=mix(detail*(1.-edge*.57),1.,smoothstep(.04,.48,pixel/size.y));
      moisture=small?.27:.22;
    }else{
      float filling=grain(p*.5+grain(p*1.63)*.2);
      float grit=mix(.87+.30*g,1.,smoothstep(.015,.052,pixel));
      float clumps=(.89+.24*speck)*(.91+.19*patina);
      albedo*=mix(1.,(.86+.20*filling)*grit*clumps,nearBlend);
      albedo*=vec3(1.025,1.01,.98);
      moisture=.67;
    }
    albedo*=mix(.80,1.15,grain(p*.135+patina*.3));
    float cover=smoothstep(.16,.71,stain*.84+speck*.16);
    float snowCover=(id==7.||id==13.||id==8.||id==24.||id==25.||id==31.)?.12:.66;
    albedo=mix(albedo,vec3(.796,.839,.914),snow*cover*snowCover);
    float line=.0;
    #ifdef PITKA
      float x=abs(deckLane.x),s=deckLane.y;
      // Both banks are asphalt across the rails. Carry the bank's grain
      // through the expansion joint before easing into quieter deck wear.
      float bank=1.-smoothstep(.15,6.,min(s,75.-s));
      float filling=grain(p*.5+grain(p*1.63)*.2);
      float grit=mix(.85+.36*g,1.,smoothstep(.015,.056,pixel));
      float clumps=(.87+.28*speck)*(.9+.21*patina);
      float aggregate=mix(mix(.71,1.31,g),mix(.795,1.23,speck),.39);
      vec3 apron=diffuseColor.rgb*mix(.83,1.16,stain)*aggregate;
      apron*=mix(1.,(.85+.22*filling)*mix(1.,grit*clumps,nearBlend),nearBlend);
      apron*=mix(.77,1.17,grain(p*.135+patina*.3));
      albedo=mix(albedo,apron,bank);
      float dx=fwidth(deckLane.x),ds=fwidth(s);
      // The centre divider and lane lines share the rail bed's depth.
      line=stripeCoverage(x-.105,.10,dx);
      line+=stripeCoverage(x-3.25,.10,dx)*brokenLine(s,ds);
      line+=stripeCoverage(x-6.73,.10,dx)+stripeCoverage(x-8.97,.08,dx);
      float track=abs(x-5.0)-.79;
      albedo*=1.-.105*exp(-track*track*10.)*(.65+.7*patina);
      albedo*=1.-.24*exp(-abs(x-6.95)*4.);
    #endif
    #ifdef SECONDARY
      if(id==31.){
        // Fit to YLRE 646536/537/585/588 in oblique ten metre slices.
        // The metadata axis is straight and misses the southern bend.
        float s=deckLane.y-.4*deckLane.x;
        vec2 bend=max(vec2(s)-vec2(49.,141.),vec2(0.));
        vec2 curve=vec2(.00212327,.00198905)*bend;
        float centre=-.07983+.03501*s+dot(curve,bend);
        float slope=.03501+2.*(curve.x+curve.y);
        float x=abs(deckLane.x+centre)/length(vec2(1.-.4*slope,slope));
        float dx=fwidth(x),ds=fwidth(s);
        line=stripeCoverage(x-4.32,.11,dx)*brokenLine(s,ds);
        line+=stripeCoverage(x-.57,.10,dx);
        line*=smoothstep(2.,9.,s)*(1.-smoothstep(184.,193.,s));
        float wheel=abs(abs(x-4.32)-1.9)-.79;
        albedo*=1.-.09*exp(-wheel*wheel*9.);
      }
    #endif
    albedo=mix(albedo,vec3(.76,.74,.66)*(.76+.26*speck),clamp(line,0.,1.));
  }
  vec3 reflected=reflect(normalize(worldPos-cameraPosition),vec3(0,1,0));
  // Dries as the ground beside it does, in terrain.ts.
  float water=smoothstep(0.,.35,rain),dried=.45*(1.-rain);
  float reflectivity=water*(.16+moisture)*smoothstep(.28,.65,patina+speck*.24-dried);
  albedo=mix(albedo,albedo*.4+skyMid*.35,reflectivity);
  albedo*=1.-rain*.18*step(.01,moisture);
  diffuseColor.rgb=albedo;
`

const deckSheen=`
  if(moisture>.15){
    vec3 viewDir=normalize(cameraPosition-worldPos);
    float damp=water*smoothstep(.28,.64,patina-dried)*(1.-snow);
    float sheen=mix(moisture*.32,.82,damp)*(1.-snow*.85)*(.35+.65*nearBlend);
    float fresnel=.04+.96*pow(1.-max(viewDir.y,0.),4.);
    vec3 halfV=normalize(viewDir+sunDir);
    float spec=pow(max(halfV.y,0.),mix(18.,72.,damp));
    float litMask=smoothstep(0.,.045,dot(reflectedLight.directDiffuse,vec3(.333)));
    vec3 skyRefl=mix(skyMid,skyTop,clamp(viewDir.y*.5+.25,0.,1.));
    totalEmissiveRadiance+=sunlight*sunBright*litMask*spec*sheen*(.14+.26*fresnel);
    totalEmissiveRadiance+=skyRefl*fresnel*sheen*(.12+.16*(1.-night));
  }
`

const fallbackDeckUniforms={
  skyTop:{value:new Color(0x527ca6)},
  sunDir:{value:new Vector3(.45,.75,.48)},
  sunlight:{value:new Color(0xfff4de)},
  sunBright:{value:.8},
  night:{value:0}
}

export function deckFinish<M extends Material>(material:M,kind:Finish,uniforms:DeckUniforms){
  material.defines={...material.defines,[kind]:1}
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,fallbackDeckUniforms,uniforms)
    const lane=kind==='SECONDARY'?'lane':kind==='PITKA'?'vec3(uv.yx*3.,7.)':
      kind==='PAVERS'?'vec3(0.,0.,6.)':'vec3(0.,0.,7.)'
    shader.vertexShader=(kind==='SECONDARY'?'attribute vec3 lane;\n':'')+
      'varying vec3 worldPos,deckLane;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nworldPos=position;deckLane='+lane+';')
    shader.fragmentShader=head+shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n'+finish).replace('#include <lights_fragment_end>',
      '#include <lights_fragment_end>\n'+deckSheen)
  }
  material.userData.deckFinish=uniforms
  return material
}
