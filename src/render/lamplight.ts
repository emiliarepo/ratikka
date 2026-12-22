import * as T from 'three'
import {eachLamp,type LightCity,type LightTime} from './optics/lamps.js'

// Lamplight for phones, which have no room for the light pass. Every pool is
// drawn from above into one small map around the eye, and the ground and the
// walls look their own light up in it. Alpha holds the height of the highest lamp.
const SIDE=160,TEXELS=256,LAMPS=128
export interface Lamplight {lampMap:T.IUniform<T.Texture|null>;lampArea:T.IUniform<T.Vector4>}

let shared:Lamplight|undefined
export const lampUniforms=()=>shared??={lampMap:{value:null},lampArea:{value:new T.Vector4(0,0,0,0)}}

/** Light that reaches a surface at a place in the world, for its own colour. */
export const lampShader=`
  uniform sampler2D lampMap;
  // Centre, height of the eye, and one while lamps are lit.
  uniform vec4 lampArea;
  vec3 lamplight(vec3 at,vec3 n){
    if(lampArea.w<.5)return vec3(0.);
    // A wall is lit by the pool in front of it.
    vec2 uv=(at.xz+n.xz*1.1-lampArea.xy)/${SIDE}.;
    float edge=1.-smoothstep(.4,.49,max(abs(uv.x),abs(uv.y)));
    if(edge<=0.)return vec3(0.);
    vec4 pool=texture2D(lampMap,vec2(uv.x,-uv.y)+.5);
    float below=pool.a+lampArea.z-at.y;
    return pool.rgb*(edge*smoothstep(-.3,1.8,below)*mix(1.,.62,abs(n.y)<.5?1.:0.));
  }
`

/** Let a plain material of the street take the light too, where there is any. */
export function lampLit<M extends T.Material>(mat:M):M{
  mat.onBeforeCompile=shader=>{
    if(!shared)return
    Object.assign(shader.uniforms,shared)
    shader.vertexShader='varying vec3 vLampAt;\n'+shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      vLampAt=(modelMatrix*vec4(transformed,1.)).xyz;`)
    shader.fragmentShader='varying vec3 vLampAt;\n'+lampShader+shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      reflectedLight.indirectDiffuse+=diffuseColor.rgb*lamplight(vLampAt,inverseTransformDirection(normal,viewMatrix));`)
  }
  return mat
}

export function createLamplight(renderer:T.WebGLRenderer,city:LightCity,uniforms:Lamplight){
  const map=new T.WebGLRenderTarget(TEXELS,TEXELS,{type:T.HalfFloatType,depthBuffer:false})
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3))
  g.setIndex([0,1,2,2,1,3])
  const place=new T.InstancedBufferAttribute(new Float32Array(LAMPS*4),4).setUsage(T.DynamicDrawUsage)
  const light=new T.InstancedBufferAttribute(new Float32Array(LAMPS*4),4).setUsage(T.DynamicDrawUsage)
  g.setAttribute('place',place)
  g.setAttribute('light',light)
  const pools=new T.ShaderMaterial({depthTest:false,depthWrite:false,transparent:true,
    // Pools add up. The highest lamp wins the height.
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendEquationAlpha:T.MaxEquation,
    vertexShader:`attribute vec4 place,light;varying vec2 at;varying vec4 lamp;varying vec2 size;
      void main(){lamp=light;size=place.zw;at=position.xy*place.z;gl_Position=vec4((place.xy+vec2(at.x,-at.y))*${2/SIDE}*vec2(1.,-1.),0.,1.);}`,
    fragmentShader:`varying vec2 at;varying vec4 lamp;varying vec2 size;
      void main(){
        float across=dot(at,at),reach=size.x*size.x;
        if(across>reach)discard;
        float rise=lamp.w>40.?25.:2.5,fade=1.-across/reach;
        gl_FragColor=vec4(lamp.rgb*(lamp.w*fade*fade*(.42/(3.5+rise+across))),size.y);
      }`})
  const mesh=new T.Mesh(g,pools),screen=new T.Camera()
  mesh.frustumCulled=false
  // A soft round glow on every lamp head.
  const haloAt=new T.BufferAttribute(new Float32Array(LAMPS*3),3).setUsage(T.DynamicDrawUsage)
  const haloTint=new T.BufferAttribute(new Float32Array(LAMPS*3),3).setUsage(T.DynamicDrawUsage)
  const disc=new Uint8Array(64*64*4).fill(255)
  for(let i=0;i<64*64;i++){
    const d=Math.hypot(i%64-31.5,(i>>6)-31.5)/31.5
    disc[i*4+3]=255*Math.max(0,1-d)**2.6
  }
  const round=new T.DataTexture(disc,64,64)
  round.magFilter=round.minFilter=T.LinearFilter
  round.needsUpdate=true
  const halos=new T.Points(new T.BufferGeometry(),new T.PointsMaterial({map:round,size:3,vertexColors:true,
    blending:T.AdditiveBlending,transparent:true,depthWrite:false,fog:false}))
  halos.geometry.setAttribute('position',haloAt)
  halos.geometry.setAttribute('color',haloTint)
  halos.name='Lamp glow'
  halos.frustumCulled=halos.visible=false
  const old=new T.Color(),towards=new T.Vector3()
  let lit=false,ready=false
  function off(){
    halos.visible=false
    uniforms.lampArea.value.w=0
    if(!lit)return
    lit=false
    map.dispose()
  }
  /** Draw the pools around the eye. Call it outside other passes. */
  function update(eye:T.Vector3,ctx:LightTime,on:boolean){
    // The first frame draws nothing in the dark, so that dusk brings no new shaders.
    const first=!ready
    ready=true
    if(!first&&(!on||ctx.night<=.02))return off()
    let count=0,glows=0
    // Whole texels, so that a pool does not shimmer as the eye moves.
    const step=SIDE/TEXELS,cx=Math.round(eye.x/step)*step,cz=Math.round(eye.z/step)*step
    eachLamp(city,ctx,eye,true,(x,y,z,reach,watt,r,g,b)=>{
      const far=Math.max(Math.abs(x-cx),Math.abs(z-cz))
      if(count===LAMPS||watt<=.004||far>SIDE/2+reach)return
      place.setXYZW(count,x-cx,z-cz,reach,y-eye.y)
      light.setXYZW(count++,r,g,b,watt)
      if(watt<=ctx.night*20)return
      towards.set(eye.x-x,eye.y-y,eye.z-z)
      const distance=towards.length(),share=.34*ctx.night*Math.max(0,1-distance/110)
      if(share<=0)return
      towards.multiplyScalar(Math.min(.4,distance*.4)/Math.max(distance,.01))
      haloAt.setXYZ(glows,x+towards.x,y+towards.y,z+towards.z)
      haloTint.setXYZ(glows++,r*share,g*share,b*share)
    })
    if(!count&&!first)return off()
    lit=true
    place.needsUpdate=light.needsUpdate=haloAt.needsUpdate=haloTint.needsUpdate=true
    g.instanceCount=count
    halos.geometry.setDrawRange(0,glows)
    halos.visible=glows>0||first
    uniforms.lampMap.value=map.texture
    uniforms.lampArea.value.set(cx,cz,eye.y,1)
    const target=renderer.getRenderTarget(),alpha=renderer.getClearAlpha(),{autoUpdate,needsUpdate}=renderer.shadowMap
    renderer.getClearColor(old)
    renderer.shadowMap.autoUpdate=renderer.shadowMap.needsUpdate=false
    renderer.setClearColor(0,0)
    try{
      renderer.setRenderTarget(map)
      renderer.clear()
      renderer.render(mesh,screen)
    }finally{
      renderer.setRenderTarget(target)
      renderer.setClearColor(old,alpha)
      Object.assign(renderer.shadowMap,{autoUpdate,needsUpdate})
    }
  }
  return {halos,update}
}
