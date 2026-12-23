import * as T from 'three'
import {Batch, porcelain, xyz, type LinePose} from '../../../render/mesh.js'

// Absolute lateral distances from the track axis, then the two edge heights.
// The legacy linear colours are still used on bridge spans.
const bridgeSection = [
  [.413, .468, -.013, -.013, 0x64564c],
  [.468, .500, -.011, -.011, 0x211d1e],
  [.500, .510, -.008,  .001, 0x7e736d],
  [.510, .559,  .001,  .001, 0xb7bdbe],
  [.559, .567,  .001, -.008, 0x8c9393],
  [.567, .612, -.011, -.011, 0x473e38],
  [.413, .413, -.014, -.086, 0x5e4d44],
  [.612, .612, -.086, -.011, 0x5b4b42]
] as const

// Filter the groove and bevels in the shader on a continuous surface.
// Separate millimetre-wide faces leave gaps and change normals within a
// single pixel at grazing angles. Keep the running crown and seam heights.
const section = [
  [.413, .510, -.013,  .001],
  [.510, .559,  .001,  .001],
  [.559, .612,  .001, -.011],
  [.413, .413, -.013, -.086],
  [.612, .612, -.086, -.011]
] as const

// Batch has one independent vertex per face corner. Reuse its RGB slot for
// transverse mm, chainage and a negative tag. Leave indices and normals alone.
export function railPair(batch:Batch, a:LinePose, b:LinePose, from:number, to:number, bridge:boolean){
  for(const sign of [-1,1]){
    if(bridge){
      for(const [l,r,y,h,ink] of bridgeSection)batch.stripe(a,b,sign*l,sign*r,y,ink,h)
      continue
    }
    const phase=sign<0?37:0
    for(const [l,r,y,h] of section){
      const wall=l===r, tag=wall?-2:-1
      const u=1000*(wall?-y:l), v=1000*(wall?-h:r)
      const i=batch.p.length/3
      batch.vertex(xyz(a,sign*l,y),{r:u,g:from+phase,b:tag})
      batch.vertex(xyz(a,sign*r,h),{r:v,g:from+phase,b:tag})
      batch.vertex(xyz(b,sign*r,h),{r:v,g:to+phase,b:tag})
      batch.vertex(xyz(b,sign*l,y),{r:u,g:to+phase,b:tag})
      batch.i.push(i,i+1,i+2,i,i+2,i+3)
    }
  }
}

function grain(){
  let seed=8731
  const pixels=new Uint8Array(128*128)
  for(let i=0;i<pixels.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)|0
    pixels[i]=seed>>>24
  }
  const map=new T.DataTexture(pixels,128,128,T.RedFormat)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

const profile = /* glsl */ `
  uniform sampler2D railGrain;
  uniform vec2 railWeather;
  // Convolve each long band with a pixel footprint, including across
  // separate bevel triangles. Fade fine scratches through the mip chain.
  float stripCoverage(float x,float width,float left,float right){
    return clamp((min(x+.5*width,right)-max(x-.5*width,left))/width,0.,1.);
  }
`
const finish = /* glsl */ `
  float x=vColor.r, s=vColor.g;
  float width=max(1.6,fwidth(x));
  float rust=texture2D(railGrain,vec2(x*.036,s*1.7)/128.).r;
  float grit=texture2D(railGrain,vec2(x*.23,s*119.)/128.).r;
  float score=texture2D(railGrain,vec2(x*.42,s*2.7)/128.).r;
  float wet=railWeather.x, snowCover=railWeather.y;
  float gloss=1.;
  if(vColor.b>=0.){
    diffuseColor.rgb*=vColor.rgb;
  }else if(vColor.b< -1.5){
    // Bitumen seam below the shoulder, darkening into the pavement.
    diffuseColor.rgb=vec3(.047,.036,.031)*mix(1.,.32,smoothstep(11.,43.,x))*(.69+.62*grit);
    gloss=.02;
  }else{
    float groove=stripCoverage(x,width,468.,500.);
    float crown=stripCoverage(x,width,510.,559.);
    float bevel=stripCoverage(x,width,500.,567.)-crown;
    float lip=stripCoverage(x,width,446.,468.);
    float seal=stripCoverage(x,width,413.,425.)+stripCoverage(x,width,599.,612.);
    float contact=stripCoverage(x,width,425.,446.)+stripCoverage(x,width,567.,599.);
    float rim=stripCoverage(x,width,459.,466.);
    float bed=stripCoverage(x,width,477.,493.);
    float facing=abs(dot(normalize(vViewPosition),normal));
    float sweep=1.-smoothstep(6.,25.,abs(x-532.+(rust-.5)*6.+facing*4.));
    float detail=1.-smoothstep(4.,14.,width);
    float wear=mix(.53,sweep,detail);
    vec3 steel=mix(vec3(.135,.145,.151),vec3(.426,.453,.467),wear);
    steel*=1.+detail*(.12*(score-.5)+.10*(rust-.5)+.08*(1.-facing));
    vec3 oxide=mix(vec3(.065,.056,.052),vec3(.137,.091,.065),rust)*(.69+.62*grit);
    vec3 seam=vec3(.042,.036,.034)*(.63+.74*grit);
    vec3 checkFace=mix(oxide,vec3(.134,.13,.119),.64);
    vec3 colour=seam*seal+oxide*contact+checkFace*lip+vec3(.126,.133,.137)*rim
      +vec3(.003,.002,.002)*groove+vec3(.005,.004,.003)*bed
      +vec3(.115,.111,.105)*bevel+steel*crown;
    colour*=1.-wet*(.28-.22*crown);
    colour+=vec3(.14,.155,.17)*snowCover*(contact+seal)*smoothstep(.32,.85,rust);
    diffuseColor.rgb=mix(colour,vec3(.108,.105,.1),smoothstep(14.,52.,width));
    gloss=(.018+crown*(.32+.19*wet)+.08*lip)*detail;
  }
`

export function railFinish(){
  const material=porcelain(), noise=grain(), weather=new T.Vector2()
  material.customProgramCacheKey=()=>'ura-1'
  material.onBeforeCompile=shader=>{
    shader.uniforms.railWeather={value:weather}
    shader.uniforms.railGrain={value:noise}
    shader.fragmentShader=profile+shader.fragmentShader
      .replace('#include <color_fragment>','')
      .replace('#include <normal_fragment_maps>',finish+'\nspecularStrength*=gloss;')
  }
  material.addEventListener('dispose',()=>noise.dispose())
  return {material,update(ctx:{weather:string,wet?:number,season:string}){
    weather.set(ctx.wet??(ctx.weather==='rain'?1:0),ctx.season==='winter'?1:0)
  }}
}
