import * as T from 'three'
import {localLights, type LightCity, type LightTime} from './lamps.js'
import type {Sky} from '../weather.js'
import {createDistantSun,type CasterCity} from './distance.js'
import {cinemaVertex,createCinema,type CinemaFrame} from './cinema.js'
import {cityDepth,reversed} from '../depth.js'
import {field, gather, settle, smooth, extract, blur, composite} from './shaders.js'

// The stage owns the lights, reflection camera, exposure and drawing buffer.
// Only the main camera goes through this chain.
export function createOptics(renderer:T.WebGLRenderer, scene:T.Scene, camera:T.PerspectiveCamera,
                             sky:Sky, city?:LightCity&CasterCity) {
  const size = new T.Vector2()
  const gl = renderer.getContext()
  const samples:unknown = 'getInternalformatParameter' in gl && renderer.extensions.has('EXT_color_buffer_float') &&
    gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)
  const supported = samples instanceof Int32Array && samples.includes(4)
  const hdr = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType, samples: 4, depthTexture: cityDepth(renderer)
  })
  // The canvas has fixed-point depth, too coarse when reversed. Without the
  // passes below, the city is drawn here as if it were the canvas.
  const plain = reversed(renderer) ? new T.WebGLRenderTarget(1, 1, {
    samples: 4, colorSpace: T.SRGBColorSpace, internalFormat: 'RGBA8', depthTexture: cityDepth(renderer)
  }) : null
  if (plain) Object.assign(plain, {isXRRenderTarget: true})
  const buffer = () => new T.WebGLRenderTarget(1, 1, {type:T.HalfFloatType, depthBuffer:false})
  const raw = buffer(), lighting = buffer(), bright = buffer(), wide = buffer(), glow = buffer()
  const near = buffer(), indirect = buffer(), spread = buffer(), halo = buffer()
  const targets = [hdr, raw, lighting, bright, wide, glow, near, indirect, spread, halo]
  const source:T.IUniform<T.Texture|null> = {value:null}
  const spill:T.IUniform<T.Texture|null> = {value:null}
  const visibility:T.IUniform<T.DepthTexture|null> = {value:null}
  const cinema = createCinema(sky)
  const u = {
    ...cinema.u, halo:{value:halo.texture},
    image: {value:hdr.texture}, depthMap: {value:hdr.depthTexture},
    raw: {value:raw.texture}, lighting: {value:lighting.texture}, bloom: {value:glow.texture}, indirect: {value:indirect.texture},
    source, spill, hasSpill: {value:0}, stride: {value:1},
    pixel: {value:new T.Vector2()}, clipRange: {value:new T.Vector2()},
    frustum: {value:new T.Vector4()}, sunEye: {value:new T.Vector3()},
    sunClip: {value:new T.Matrix4()}, visibility,
    scattering: {value:0}, exposure: {value:1},
    night: sky.u.night, dusk: sky.u.dusk, sunlight: sky.u.sunlight,
    high:sky.u.high, lowSun:sky.u.lowSun, air:sky.u.air, airTint:sky.u.airTint,
    adaptation:sky.u.adaptation, film:sky.u.film, amber:sky.u.amber, vertical:{value:new T.Vector4()},
    distantSun:{value:null} as T.IUniform<T.DepthTexture|null>, distantClip:{value:new T.Matrix4()}, distant:{value:0}, haze:sky.u.haze,
    beam:{value:new T.Color()}, skyFill:{value:new T.Color()}, groundFill:{value:new T.Color()}, fillEye:{value:new T.Vector3()}
  }
  const distance = createDistantSun(renderer,sky,city)
  const lights = localLights(renderer,camera,city,u)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0],3))
  const pass = (fragmentShader:string, defines:Record<string,number|string> = {}, vertexShader = `varying vec2 vUv;
    void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position,1.); }`) => new T.ShaderMaterial({
    uniforms:u, defines, fragmentShader, depthTest:false, depthWrite:false,
    blending:T.NoBlending, vertexShader
  })
  const fields = [pass(field,{TAPS:5,STEPS:8}),pass(field,{TAPS:6,STEPS:9,WINDOW_LIGHT:1}),pass(field,{TAPS:16,STEPS:24,WINDOW_LIGHT:1,FAR_STEPS:16})]
  const collect = [pass(gather,{TAPS:14,REACH:'5.2'}),pass(gather,{TAPS:34,REACH:'9.'})], resolve = pass(settle)
  const denoise = pass(smooth), highlight = pass(extract), filter = pass(blur), finish = [pass(composite,{SMEAR:6},cinemaVertex),pass(composite,{SMEAR:16},cinemaVertex)]
  const copy = pass('uniform sampler2D source; varying vec2 vUv; void main(){ gl_FragColor=texture2D(source,vUv); }')
  const triangle = new T.Mesh(geometry,finish[0])
  triangle.frustumCulled = false
  const screen = new T.OrthographicCamera()
  let tier = 0

  function resize() {
    renderer.getDrawingBufferSize(size)
    const w = Math.max(1,size.x), h = Math.max(1,size.y)
    u.pixel.value.set(1/w,1/h)
    const scale = [3,2.5,1.6][tier-1]
    hdr.setSize(w,h)
    lighting.setSize(Math.ceil(w/scale),Math.ceil(h/scale))
    raw.setSize(lighting.width,lighting.height)
    bright.setSize(Math.ceil(w/4),Math.ceil(h/4))
    wide.setSize(Math.ceil(w/8),Math.ceil(h/8))
    glow.setSize(wide.width,wide.height)
    const q = tier === 3 ? 2 : tier === 2 ? 4 : Infinity
    near.setSize(Math.max(1,Math.ceil(w/q)),Math.max(1,Math.ceil(h/q)))
    indirect.setSize(near.width,near.height)
    const far = tier >= 2 ? 24 : Infinity
    spread.setSize(Math.max(1,Math.ceil(w/far)),Math.max(1,Math.ceil(h/far)))
    halo.setSize(spread.width,spread.height)
  }

  // The targets come back at the next use. Three keeps them until told otherwise.
  function release() {
    if (!tier) return
    tier = 0
    for (const target of targets) target.dispose()
    distance.release()
    lights.release()
  }

  function canvas() {
    if (plain) {
      renderer.getDrawingBufferSize(size)
      plain.setSize(Math.max(1,size.x),Math.max(1,size.y))
    }
    return plain
  }

  function draw(material:T.ShaderMaterial,target:T.WebGLRenderTarget|null) {
    triangle.material = material
    renderer.setRenderTarget(target)
    renderer.render(triangle,screen)
  }

  // Use the same target as the next frame. A different format or sample
  // count can trigger a second round of pipeline compilation on Metal.
  const scissor=new T.Vector4()
  function warmStreet(quality:number) {
    const target=renderer.getRenderTarget(),test=renderer.getScissorTest()
    const shadow=renderer.shadowMap,{autoUpdate,needsUpdate}=shadow
    renderer.getScissor(scissor)
    try {
      shadow.autoUpdate=shadow.needsUpdate=false
      if(!target)renderer.setRenderTarget(supported&&quality>=1?hdr:canvas())
      renderer.setScissor(0,0,1,1)
      renderer.setScissorTest(true)
      renderer.render(scene,camera)
    } finally {
      renderer.setRenderTarget(target)
      renderer.setScissor(scissor)
      renderer.setScissorTest(test)
      shadow.autoUpdate=autoUpdate
      shadow.needsUpdate=needsUpdate
    }
  }

  function render(ctx:LightTime&CinemaFrame,quality=2,blur=false) {
    if (!supported || quality < 1 || renderer.getRenderTarget()) {
      if (quality < 1) release()
      const target = renderer.getRenderTarget() ? null : canvas()
      if (!target) {
        renderer.render(scene,camera)
        return
      }
      try {
        renderer.setRenderTarget(target)
        renderer.render(scene,camera)
        u.source.value = target.texture
        draw(copy,null)
      } finally {
        renderer.setRenderTarget(null)
      }
      return
    }
    const next = quality >= 3 ? 3 : quality >= 2 ? 2 : 1
    renderer.getDrawingBufferSize(size)
    if (tier !== next || size.x !== hdr.width || size.y !== hdr.height) {
      if (!tier) plain?.dispose()
      tier = next
      resize()
    }
    try {
      const reach = distance.update(camera,quality>=2&&u.film.value>0&&sky.sun.shadow.intensity>0,quality>=3?4096:2048)
      renderer.setRenderTarget(hdr)
      renderer.render(scene,camera)
      const p = camera.projectionMatrix.elements
      u.frustum.value.set(1/p[0],1/p[5],p[8],p[9])
      u.clipRange.value.set(camera.near,camera.far)
      u.exposure.value = renderer.toneMappingExposure
      const world = camera.matrixWorld.elements
      u.vertical.value.set(world[1],world[5],world[9],world[13])
      const sun = u.sunEye.value.copy(sky.u.sunDir.value).transformDirection(camera.matrixWorldInverse)
      const shadow = sky.sun.shadow
      const depth = shadow.map?.depthTexture
      const active = renderer.shadowMap.enabled && shadow.intensity > 0 && depth?.compareFunction != null
      u.visibility.value = active ? depth : null
      const fade = T.MathUtils.smoothstep(-sun.z,.12,.58)
      u.scattering.value = active ? fade * sky.u.sunBright.value * (1-sky.u.mist.value*.75) * (1+.56*sky.u.lowSun.value) : 0
      u.sunClip.value.multiplyMatrices(shadow.matrix,camera.matrixWorld)
      u.distantSun.value = distance.map
      u.distant.value = active && distance.map ? reach : 0
      if(u.distant.value){
        u.distantClip.value.multiplyMatrices(distance.matrix,camera.matrixWorld)
        u.beam.value.copy(sky.sun.color).multiplyScalar(sky.sun.intensity)
      }
      u.skyFill.value.copy(sky.fill.color).multiplyScalar(sky.fill.intensity)
      u.groundFill.value.copy(sky.fill.groundColor).multiplyScalar(sky.fill.intensity)
      u.fillEye.value.copy(sky.fill.position).transformDirection(camera.matrixWorldInverse)
      // The lamp pass reads the car's frame.
      cinema.update(ctx,camera,u.film.value>0,blur)
      lights.draw(ctx,hdr.width,hdr.height)
      draw(fields[tier-1],raw)
      draw(denoise,lighting)
      if(u.film.value>0){
        draw(collect[tier===3?1:0],near)
        u.source.value = near.texture
        draw(resolve,indirect)
      }
      draw(highlight,bright)
      u.source.value = bright.texture
      u.stride.value = 1
      draw(filter,wide)
      u.source.value = wide.texture
      u.stride.value = 1.35
      draw(filter,glow)
      if(u.film.value>0){
        u.source.value = glow.texture
        u.stride.value = 1.5
        draw(filter,spread)
        u.source.value = spread.texture
        draw(filter,halo)
      }
      draw(finish[tier===3?1:0],null)
    } finally {
      renderer.setRenderTarget(null)
    }
  }

  function dispose() {
    lights.dispose()
    distance.dispose()
    plain?.dispose()
    for (const resource of [...targets,...fields,...collect,copy,resolve,denoise,highlight,filter,...finish,geometry]) resource.dispose()
  }
  return {supported,render,warmStreet,resize,release,dispose}
}
