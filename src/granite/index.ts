import * as T from 'three'
import type {Tile} from '../core/spatial.js'
import type {Season} from '../view/weather.js'

type RockTile=Pick<Tile,'i'|'k'|'x'|'z'|'h'|'ground'|'factor'|'dim'|'blocked'|'plants'|'key'>

// RC v1. Keep metre cells only when *every* ground texel is eligible.
// The east landing works and the new north shore of the zoo are excluded.
function exposure(tile:RockTile){
  const {i,k,h,ground,factor,dim,blocked}=tile
  const zoo=i>=9&&i<=13&&k>=-4&&k<=-3
  const east=i>=18&&i<=24&&k>=-2&&k<=1
  const rocks=(i===15||i===16)&&k===-3
  if(!zoo&&!east&&!rocks)return null
  const mask=new Uint8Array(192*192)
  for(let z=0;z<192;z++)for(let x=0;x<192;x++){
    const X=x+tile.x,Z=z+tile.z,p=z*193+x
    if(zoo&&(X<1860||Z< -755||X>2612&&Z< -648||X>2210&&X<2440&&Z< -590))continue
    if(east&&(X<3568||X<3680&&Z> -12&&Z<107||X>=3680&&X<4170&&Z>65))continue
    if(Math.max(h[p],h[p+1],h[p+193],h[p+194])<=20)continue
    if([p,p+1,p+193,p+194].some(n=>blocked[n>>3]&(1<<(n&7))))continue
    let rock=true,natural=true
    const base=(1+z*factor)*dim+1+x*factor
    for(let b=0;b<factor;b++)for(let a=0;a<factor;a++){
      const id=ground[base+a+b*dim]
      if(id!==4)rock=false
      if(id>4)natural=false
    }
    if(!natural)continue
    let strength=rock?255:0
    // West-facing ledges below the oil tank. Avoid interpreting the DEM
    // drop to offshore -1.6 m as evidence of a cliff.
    if(!rock&&X<3655&&X>=3570&&Z< -22&&Z>=-246){
      const left=Math.max(0,x-4),right=Math.min(192,x+5)
      const lo=h[z*193+left],hi=h[z*193+right]
      const rise=(hi-Math.max(34,lo))/(right-left)
      if(rise>29&&hi>210)strength=Math.min(255,115+4*(rise-29))
      // Follow the narrow exposed toe only where the bank behind rises.
      if(Z< -60&&Z> -192&&lo<=55&&h[z*193+Math.min(192,x+11)]>255)strength=255
    }
    mask[z*192+x]=strength
  }
  for(const [x,,z] of tile.plants){
    const u=Math.floor(x-tile.x),v=Math.floor(z-tile.z)
    if(u>=0&&u<192&&v>=0&&v<192)mask[u+192*v]=0
  }
  // Suppress isolated fragments along material boundaries.
  const clean=mask.slice()
  let count=0
  for(let p=0;p<mask.length;p++)if(mask[p]){
    const n=Number(p%192===0||mask[p-1]>0)+Number(p%192===191||mask[p+1]>0)+
      Number(p<192||mask[p-192]>0)+Number(p>=192*191||mask[p+192]>0)
    if(n<2)clean[p]=0
    else count++
  }
  return count?clean:null
}

// Use the same diagonals, sampling stride and float positions as view/terrain.
// Depth bias only. No added silhouette, collision or shifted shoreline.
function patches(tile:RockTile,step:number,mask:Uint8Array){
  const pos:number[]=[],norm:number[]=[],faces:number[]=[],indices=new Uint16Array(193*193)
  const {h}=tile
  function vertex(x:number,z:number){
    const p=z*193+x
    if(indices[p])return indices[p]-1
    pos.push(tile.x+x,h[p]*.01,tile.z+z)
    const dx=h[p+(x<192?step:0)]-h[p-(x?step:0)]
    const dz=h[p+(z<192?193*step:0)]-h[p-(z?193*step:0)]
    const up=200*step,len=Math.hypot(dx,up,dz)
    norm.push(-dx/len,up/len,-dz/len)
    indices[p]=pos.length/3
    return indices[p]-1
  }
  for(let z=0;z<192;z+=step)for(let x=0;x<192;x+=step){
    let keep=false
    for(let b=z;b<z+step&&!keep;b++)for(let a=x;a<x+step;a++)if(mask[b*192+a])keep=true
    if(!keep)continue
    const a=vertex(x,z),b=vertex(x+step,z),c=vertex(x,z+step),d=vertex(x+step,z+step)
    faces.push(a,c,b,b,c,d)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(norm,3))
  geo.setIndex(faces)
  return geo
}

const head=`
varying vec3 ledge;
uniform sampler2D mineral, coverage;
uniform vec2 corner;
uniform float frost, amber;
float grains(vec2 p){return texture2D(mineral,p/256.).r;}
float seam(float x,float width){
  float aa=max(.0001,fwidth(x));
  return (1.-smoothstep(width*.3,width+aa,abs(x)))*width/(width+.38*aa);
}
`
const stone=`
  vec2 uv=(ledge.xz-corner)/192.;
  float cover=texture2D(coverage,uv).r;
  float eligible=texelFetch(coverage,clamp(ivec2(uv*192.),ivec2(0),ivec2(191)),0).r;
  // Project along an oblique axis and across the dipping foliation.
  vec2 q=vec2(dot(ledge.xz,vec2(.52,.854)),dot(ledge.xz,vec2(.854,-.52))*.88+ledge.y*.69);
  float mass=grains(q*.21),grain=grains(q*8.),mica=grains(q*97.);
  vec2 warp=vec2(grains(q*.53),mass)+.13*vec2(grains(q*1.6),grains(q*2.1));
  vec2 r=q+warp*vec2(.25,.36);
  float layer=grains(r*vec2(.36,2.4));
  float streak=grains(r*vec2(1.7,23.));
  vec2 fissure=r+.036*vec2(grain,grains(q*5.))+.012*mica;
  float fault=grains(fissure*vec2(.38,.17))-.48;
  float split=grains(fissure*vec2(.13,.53)+21.)-.56;
  float joint=max(seam(fault,.004),seam(split,.005)*smoothstep(.24,.59,mass));
  joint*=smoothstep(.04,.31,layer*.64+grain*.36);
  float lip=seam(fault-.023,.016);
  float quartz=seam(layer-.68,.026)*smoothstep(.34,.72,mass);
  vec3 tone=mix(vec3(.135,.137,.151),vec3(.39,.29,.238),smoothstep(.16,.88,layer*.43+mass*.57));
  tone*=.45+.38*streak+.34*grain+.45*mica;
  tone+=vec3(.11,.097,.083)*smoothstep(.70,.89,mica);
  tone*=.64+.36*smoothstep(.08,.27,mica);
  tone+=vec3(.19,.168,.132)*quartz+lip*.072;
  float wet=1.-smoothstep(.48,.97,ledge.y+.21*grain+.09*mass);
  float colony=grains(q*1.52)*.46+grain*.19+mass*.27+mica*.08;
  float moss=smoothstep(.595,.668,colony)*(1.-wet);
  tone=mix(tone,mix(vec3(.24,.25,.143),vec3(.32,.204,.084),amber)*(.68+.74*grain),moss*.86);
  // Small steps break up the tide line without adding loose geometry.
  float ledgeJoint=seam(grains(r*vec2(1.7,2.1))-.5,.026)*wet;
  tone*=1.-.73*max(joint,ledgeJoint*.82);
  tone*=mix(vec3(1.),vec3(.26,.32,.36),wet);
  float relief=(layer-.5)*.061+(grain-.5)*.015-.027*(1.-smoothstep(.0,.021,abs(fault)));
  vec2 reliefGrad=vec2(dFdx(relief),dFdy(relief));
  vec3 dxRock=dFdx(-vViewPosition),dyRock=dFdy(-vViewPosition);
  float snowpack=smoothstep(.65,.94,ledgeUp+.24*(grain-.5)+.19*(mass-.5));
  diffuseColor.rgb=mix(tone,vec3(.77,.82,.89)*(.86+.24*grain),frost*snowpack*(1.-wet));
  if(ledge.y<=.205||eligible==0.||cover<.39+grain*.17+mass*.19)discard;
`

export function createGranite(){
  let seed=54787
  const pixels=new Uint8Array(256*256)
  for(let i=0;i<pixels.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    pixels[i]=seed>>>24
  }
  const map=new T.DataTexture(pixels,256,256,T.RedFormat)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=map.needsUpdate=true
  const shared={mineral:{value:map},frost:{value:0},amber:{value:0}}
  function makeTile(tile:RockTile,level:0|1|2){
    const mask=exposure(tile)
    if(!mask)return null
    const tex=new T.DataTexture(mask,192,192,T.RedFormat)
    tex.minFilter=tex.magFilter=T.LinearFilter
    tex.needsUpdate=true
    const mat=new T.MeshLambertMaterial({polygonOffset:true,polygonOffsetFactor:0,polygonOffsetUnits:-1,depthWrite:false})
    mat.customProgramCacheKey=()=>'line12-granite-v1'
    mat.onBeforeCompile=s=>{
      Object.assign(s.uniforms,shared,{corner:{value:new T.Vector2(tile.x,tile.z)},coverage:{value:tex}})
      const vary='varying float ledgeUp;\n'
      s.vertexShader=vary+'varying vec3 ledge;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nledge=position;ledgeUp=normal.y;')
      s.fragmentShader=vary+head+s.fragmentShader.replace('#include <color_fragment>',stone)
        .replace('#include <normal_fragment_maps>',`
          #include <normal_fragment_maps>
          vec3 aRock=cross(dyRock,normal),bRock=cross(normal,dxRock);
          float detRock=dot(dxRock,aRock);
          vec3 slopeRock=aRock*reliefGrad.x+bRock*reliefGrad.y;
          normal=normalize(normal-sign(detRock)*slopeRock/max(abs(detRock),1.e-7));
        `)
    }
    const group=new T.Group(),mesh=new T.Mesh(patches(tile,1<<level,mask),mat)
    mesh.receiveShadow=true
    mesh.renderOrder=1
    group.name='Kallio '+tile.key
    group.add(mesh)
    mat.addEventListener('dispose',()=>tex.dispose())
    group.userData.dispose=()=>{mesh.geometry.dispose();mat.dispose()}
    return group
  }
  function update({season}:{season:Season}){
    shared.frost.value=season==='winter'?1:0
    shared.amber.value=season==='autumn'?1:0
  }
  return {makeTile,update,dispose:()=>map.dispose()}
}
