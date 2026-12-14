import type {CanvasTexture,IUniform} from 'three'

export type Plant=readonly [x:number,y:number,z:number,height:number,species:string,seed:number,id?:string]
export interface FloraFrame {time?:number;season?:Season;wind?:number}
type Uniforms={canopyLight:IUniform<Vector3>} & Record<'floraTime'|'floraWind'|'floraBroadleaf',IUniform<number>>
import {
  Color, DoubleSide, Group, InstancedMesh, Matrix4, MeshDepthMaterial,
  MeshLambertMaterial, RGBADepthPacking, ShaderChunk, Vector3
} from 'three'
import { paint, random, type Season } from './atlas.js'
import { model, geometry, distant } from './trees.js'

const species=['birch','linden','pine','spruce','bush','grass','flower']

function material(map:CanvasTexture<HTMLCanvasElement>,level:number,uniforms:Uniforms,depth=false) {
  const params={map,side:DoubleSide,alphaTest:[.38,.29,.2][level]}
  const mat=depth?new MeshDepthMaterial({...params,depthPacking:RGBADepthPacking}):
    new MeshLambertMaterial({...params,vertexColors:true})
  mat.customProgramCacheKey=()=> 'flora-'+level
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms)
    shader.vertexShader='uniform float floraTime, floraWind;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 origin = instanceMatrix[3].xyz;
        float phase = dot(origin.xz, vec2(.43,.29));
        // Seeded rotation and a small lean vary the silhouette while keeping the foot fixed.
        transformed.z += .035*sin(phase)*position.y*position.y;
        float bend = sin(phase + floraTime*1.35) + .36*sin(phase*2.7 + floraTime*3.1 + position.y*6.);
        transformed.x += floraWind * .009 * bend * position.y * position.y;
        ${level===0?'':`
          // Red carries the atlas index in addition to the instance tint.
          float cell = floor(instanceColor.r*.5);
          vMapUv = (vMapUv + vec2(mod(cell,4.), 1.-floor(cell*.25)))*.25;
          vColor.r = color.r * (instanceColor.r - 2.*cell);
        `}
        ${level===2?`
          vec3 right = normalize(vec3(viewMatrix[0].x,0.,viewMatrix[2].x));
          transformed.xz = right.xz * (transformed.x + transformed.z);
        `:''}
        ${level===1?`
          // A tree's bearing depends on eye position only. Panning inside
          // the tram must not spin the crown or move its foot.
          vec2 eye = cameraPosition.xz - origin.xz;
          vec2 front = eye * inversesqrt(max(.0001,dot(eye,eye)));
          transformed.xz = vec2(front.y,-front.x)*transformed.x + front*transformed.z;
        `:''}
        ${level?`
          // Project all slices onto one rounded envelope.
          vec3 offset = mat3(modelViewMatrix) * (mat3(instanceMatrix) * transformed);
          float height = length(instanceMatrix[1].xyz);
          vNormal = vec3(offset.xy/height - .44*viewMatrix[1].xy, .32);
        `:''}
      `)
    // Limit mip bleed from neighbouring cells on grazing cards in both passes.
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 dx = clamp(dFdx(vMapUv), vec2(-.025), vec2(.025));
      vec2 dy = clamp(dFdy(vMapUv), vec2(-.025), vec2(.025));
      vec4 texel = textureGrad(map, vMapUv, dx, dy);
      diffuseColor *= texel;
      // Mip filtering mixes the cutout with transparent black.
      ${depth?'':'diffuseColor.rgb /= max(.35, texel.a);'}
    `)
    if(depth) return
    shader.fragmentShader='uniform vec3 canopyLight; uniform float floraBroadleaf;\n'+shader.fragmentShader
      .replace('#include <lights_lambert_pars_fragment>',
        ShaderChunk.lights_lambert_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;',`
          // A thin, backlit spray passes some of the shadow-filtered sunlight.
          // Exclude bark and bare deciduous sprays.
          float through = saturate(-dot(directLight.direction, geometryViewDir));
          // Cells 0..4 are birch, linden, pine, spruce and shrub.
          float cell = floor(vMapUv.x*4.) + 4.*floor((1.-vMapUv.y)*4.) - ${level?'8.':'0.'};
          float needles = step(2.,cell) * step(cell,3.);
          float leaf = step(cell,4.) * max(needles, floraBroadleaf);
          float scatter = leaf * through * through * (.19 + .56*dotNL);
          vec3 irradiance = directLight.color * (dotNL + scatter*vec3(1.,.79,.37));
        `))
      .replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          // Even in rain the brightest sky is toward the sun. Keep the
          // directional component broad and let skylight reach the underside.
          vec3 sun = directionalLights[0].direction;
          float facing = dot(normal, sun);
          float openSky = saturate(.47 + .56*facing + .28*dot(normal, viewMatrix[1].xyz));
          vec3 sky = reflectedLight.indirectDiffuse;
          float grey = dot(sky, vec3(.24,.62,.14));
          reflectedLight.indirectDiffuse = mix(sky, vec3(grey), .39-.21*openSky)
              * mix(vec3(.66,.72,.95), canopyLight, openSky);
        #endif
      `)
      .replace('#include <normal_fragment_begin>',
        ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;',''))
  }
  return mat
}

export function createFlora() {
  let season:Season='summer'
  const models=species.map((_,i)=>model(i))
  const map=paint(models,season)
  const canopyLight={value:new Vector3(1.34,1.36,1.38)}
  const uniforms:Uniforms={canopyLight,floraTime:{value:0},floraWind:{value:1},floraBroadleaf:{value:1}}
  const materials=[0,1,2].map(level=>material(map,level,uniforms))
  const depth=material(map,0,uniforms,true)
  const shapes=[...models.map(geometry),distant(true),distant(false)]
  const tiles=new Map<Group,()=>void>()

  function makeTile(plants:readonly Plant[],level=0) {
    const group=new Group(), buckets=new Map<number,[Plant,number][]>()
    for(const plant of plants) {
      const id=species.indexOf(plant[4])
      if(id<0 || !(plant[3]>0)) continue
      const key=level?6+level:id
      const bucket=buckets.get(key)
      if(bucket) bucket.push([plant,id])
      else buckets.set(key,[[plant,id]])
    }
    const matrix=new Matrix4(),tint=new Color(),scale=new Vector3()
    const meshes:InstancedMesh[]=[]
    for(const [key,items] of buckets) {
      const mesh=new InstancedMesh(shapes[key],materials[level],items.length)
      mesh.castShadow=level===0 && key<5
      mesh.receiveShadow=level===0
      if(mesh.castShadow) mesh.customDepthMaterial=depth
      items.forEach(([[x,y,z,h,,seed],id],i)=>{
        const r=random(Math.imul(seed,2654435761))
        const w=h*(.84+r()*.33)*(level?models[id].width:1)
        // Consume the same samples at every level to preserve tree colour.
        const d=w*(.86+r()*.28)
        const angle=r()*Math.PI*2
        const a=level?0:angle
        matrix.makeRotationY(a).scale(scale.set(w,h,level?w:d)).setPosition(x,y,z)
        mesh.setMatrixAt(i,matrix)
        const light=.87+r()*.28
        tint.setRGB(light*(.86+r()*.41)+(level?id*2:0),light,light*(.92+r()*.33))
        mesh.setColorAt(i,tint)
      })
      mesh.computeBoundingSphere()
      if(mesh.boundingSphere)mesh.boundingSphere.radius+=2
      group.add(mesh)
      meshes.push(mesh)
    }
    const disposeTile=()=>{
      if(!tiles.delete(group)) return
      for(const mesh of meshes) mesh.dispose()
      group.clear()
    }
    tiles.set(group,disposeTile)
    group.userData.dispose=disposeTile
    return group
  }

  function update({time,season:next,wind}:FloraFrame={}) {
    if(typeof time==='number'&&Number.isFinite(time)) uniforms.floraTime.value=time
    if(typeof wind==='number'&&Number.isFinite(wind)) uniforms.floraWind.value=wind
    if(next && next!==season) {
      paint(models,next,map)
      uniforms.floraBroadleaf.value=next==='winter'?0:1
      season=next
    }
  }

  function dispose() {
    for(const disposeTile of tiles.values()) disposeTile()
    for(const resource of [...shapes,...materials,depth,map]) resource.dispose()
  }
  return {makeTile,update,dispose,canopyLight}
}
