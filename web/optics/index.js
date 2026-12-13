import * as T from 'three'
import {localLights} from './lamps.js'
import {field, smooth, extract, blur, composite} from './shaders.js'

// The stage owns the lights, reflection camera, exposure and drawing buffer.
// Only the main camera goes through this chain.
export function createOptics(renderer, scene, camera, sky, city) {
  const size = new T.Vector2()
  const gl = renderer.getContext()
  const supported = renderer.extensions.has('EXT_color_buffer_float') &&
    gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES).includes(4)
  const hdr = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType, samples: 4, depthTexture: new T.DepthTexture(1, 1)
  })
  const buffer = () => new T.WebGLRenderTarget(1, 1, {type:T.HalfFloatType, depthBuffer:false})
  const raw = buffer(), lighting = buffer(), bright = buffer(), wide = buffer(), glow = buffer()
  const targets = [hdr, raw, lighting, bright, wide, glow]
  const u = {
    image: {value:hdr.texture}, depthMap: {value:hdr.depthTexture},
    raw: {value:raw.texture}, lighting: {value:lighting.texture}, bloom: {value:glow.texture},
    source: {value:null}, stride: {value:1},
    pixel: {value:new T.Vector2()}, clipRange: {value:new T.Vector2()},
    frustum: {value:new T.Vector4()}, sunEye: {value:new T.Vector3()},
    sunClip: {value:new T.Matrix4()}, visibility: {value:null},
    scattering: {value:0}, exposure: {value:1},
    night: sky.u.night, sunlight: sky.u.sunlight
  }
  const lights = localLights(renderer,camera,city,u)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0],3))
  const pass = (fragmentShader, defines = {}) => new T.ShaderMaterial({
    uniforms:u, defines, fragmentShader, depthTest:false, depthWrite:false,
    blending:T.NoBlending,
    vertexShader:`varying vec2 vUv;
    void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position,1.); }`
  })
  const fields = [pass(field,{TAPS:8,STEPS:12}),pass(field,{TAPS:18,STEPS:32})]
  const denoise = pass(smooth), highlight = pass(extract), filter = pass(blur), finish = pass(composite)
  const triangle = new T.Mesh(geometry,finish)
  triangle.frustumCulled = false
  const screen = new T.Camera()
  let tier = 0

  function resize() {
    renderer.getDrawingBufferSize(size)
    const w = Math.max(1,size.x), h = Math.max(1,size.y)
    u.pixel.value.set(1/w,1/h)
    const scale = tier === 1 ? 3 : 2
    hdr.setSize(w,h)
    lighting.setSize(Math.ceil(w/scale),Math.ceil(h/scale))
    raw.setSize(lighting.width,lighting.height)
    bright.setSize(Math.ceil(w/4),Math.ceil(h/4))
    wide.setSize(Math.ceil(w/8),Math.ceil(h/8))
    glow.setSize(wide.width,wide.height)
  }

  function draw(material,target) {
    triangle.material = material
    renderer.setRenderTarget(target)
    renderer.render(triangle,screen)
  }

  function render(ctx,quality=2) {
    if (!supported || quality < 1 || renderer.getRenderTarget()) {
      renderer.render(scene,camera)
      return
    }
    const next = quality >= 2 ? 2 : 1
    renderer.getDrawingBufferSize(size)
    if (tier !== next || size.x !== hdr.width || size.y !== hdr.height) {
      tier = next
      resize()
    }
    try {
      renderer.setRenderTarget(hdr)
      renderer.render(scene,camera)
      const p = camera.projectionMatrix.elements
      u.frustum.value.set(1/p[0],1/p[5],p[8],p[9])
      u.clipRange.value.set(camera.near,camera.far)
      u.exposure.value = renderer.toneMappingExposure
      const sun = u.sunEye.value.copy(sky.u.sunDir.value).transformDirection(camera.matrixWorldInverse)
      const shadow = sky.sun.shadow
      const active = renderer.shadowMap.enabled && shadow.map?.depthTexture?.compareFunction != null
      u.visibility.value = active ? shadow.map.depthTexture : null
      const fade = T.MathUtils.smoothstep(-sun.z,.12,.58)
      u.scattering.value = active ? fade * sky.u.sunBright.value * (1-sky.u.mist.value*.75) : 0
      u.sunClip.value.multiplyMatrices(shadow.matrix,camera.matrixWorld)
      lights.draw(ctx,hdr.width,hdr.height)
      draw(fields[tier-1],raw)
      draw(denoise,lighting)
      draw(highlight,bright)
      u.source.value = bright.texture
      u.stride.value = 1
      draw(filter,wide)
      u.source.value = wide.texture
      u.stride.value = 1.35
      draw(filter,glow)
      draw(finish,null)
    } finally {
      renderer.setRenderTarget(null)
    }
  }

  function dispose() {
    lights.dispose()
    for (const resource of [...targets,...fields,denoise,highlight,filter,finish,geometry]) resource.dispose()
  }
  return {supported,render,resize,dispose}
}
