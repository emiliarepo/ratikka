import {
  Color, DoubleSide, Group, InstancedMesh, Matrix4, MeshDepthMaterial,
  MeshLambertMaterial, RGBADepthPacking, ShaderChunk
} from 'three'
import { paint, random } from './atlas.js'
import { model, geometry, distant } from './trees.js'

const species=['birch','linden','pine','spruce','bush','grass','flower']

function material(map,level,uniforms,depth=false) {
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
    if(!depth) shader.fragmentShader=shader.fragmentShader
      .replace('#include <normal_fragment_begin>',
        ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;',''))
  }
  return mat
}

export function createFlora() {
  let season='summer'
  const models=species.map((_,i)=>model(i))
  const map=paint(models,season)
  const uniforms={floraTime:{value:0},floraWind:{value:1}}
  const materials=[0,1,2].map(level=>material(map,level,uniforms))
  const depth=material(map,0,uniforms,true)
  const shapes=[...models.map(geometry),distant(true),distant(false)]
  const tiles=new Set()

  function makeTile(plants,level=0) {
    const group=new Group(), buckets=new Map()
    for(const plant of plants) {
      const id=species.indexOf(plant[4])
      if(id<0 || !(plant[3]>0)) continue
      const key=level?6+level:id
      if(!buckets.has(key)) buckets.set(key,[])
      buckets.get(key).push([plant,id])
    }
    const matrix=new Matrix4(),tint=new Color()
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
        const a=level===2?0:angle
        matrix.makeRotationY(a).scale({x:w,y:h,z:d}).setPosition(x,y,z)
        mesh.setMatrixAt(i,matrix)
        const light=.82+r()*.34
        tint.setRGB(light*(.81+r()*.51)+(level?id*2:0),light,light*(.88+r()*.44))
        mesh.setColorAt(i,tint)
      })
      mesh.computeBoundingSphere()
      mesh.boundingSphere.radius+=2
      group.add(mesh)
    }
    tiles.add(group)
    group.userData.dispose=()=>{
      if(!tiles.delete(group)) return
      for(const mesh of group.children) mesh.dispose()
      group.clear()
    }
    return group
  }

  function update({time,season:next,wind}={}) {
    if(Number.isFinite(time)) uniforms.floraTime.value=time
    if(Number.isFinite(wind)) uniforms.floraWind.value=wind
    if(next && next!==season) {
      paint(models,next,map)
      season=next
    }
  }

  function dispose() {
    for(const tile of tiles) tile.userData.dispose()
    for(const resource of [...shapes,...materials,depth,map]) resource.dispose()
  }
  return {makeTile,update,dispose}
}
