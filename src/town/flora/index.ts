import type {CanvasTexture,IUniform} from 'three'

export type Plant=readonly [x:number,y:number,z:number,height:number,species:string,seed:number,id?:string]
export interface FloraFrame {time?:number;season?:Season;wind?:number}
type Uniforms={canopyLight:IUniform<Vector3>; floraEye:IUniform<Vector3>; floraShrubRadius:IUniform<number>} & Record<'floraTime'|'floraWind'|'floraBroadleaf'|'floraDepth',IUniform<number>>
import {
  Color, DoubleSide, Group, InstancedMesh, Matrix4, MeshDepthMaterial,
  MeshLambertMaterial, RGBADepthPacking, ShaderChunk, Vector3
} from 'three'
import { random } from '../../core/random.js'
import { atlas, type Season } from './atlas.js'
import { seasonal, growth } from './seasons.js'
import { crown, species, model, geometry, distant } from './trees.js'

const far=species.length-1
const woody=(id:number)=>id<4||id>=7

function material(map:CanvasTexture<HTMLCanvasElement>,level:number,uniforms:Uniforms,depth=false,transition:0|1|2|3=0) {
  const params={map,side:DoubleSide,alphaTest:[.38,.29,.2][level]}
  const mat=depth?new MeshDepthMaterial({...params,depthPacking:RGBADepthPacking}):
    new MeshLambertMaterial({...params,vertexColors:true})
  mat.customProgramCacheKey=()=> 'flora-'+level+(transition?'-'+transition:'')
  mat.onBeforeCompile=shader=>{
    const {floraEye,floraShrubRadius,...paintUniforms}=uniforms
    Object.assign(shader.uniforms,paintUniforms)
    if(transition){shader.uniforms.floraEye=floraEye;shader.uniforms.floraShrubRadius=floraShrubRadius}
    shader.vertexShader='uniform float floraTime, floraWind;\n'+(transition?'uniform vec3 floraEye; uniform float floraShrubRadius; varying float floraFade;\n':'')+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 origin = instanceMatrix[3].xyz;${transition?`\n        float fadeEnd = ${transition===3?'floraShrubRadius':'floraEye.y'}; floraFade = smoothstep(max(0., fadeEnd - 20.), fadeEnd, distance(origin.xz, floraEye.xz));`:''}
        float phase = dot(origin.xz, vec2(.43,.29));
        // Seeded rotation and a small lean vary the silhouette while keeping the foot fixed.
        transformed.z += .035*sin(phase)*position.y*position.y;
        float bend = sin(phase + floraTime*1.35) + .36*sin(phase*2.7 + floraTime*3.1 + position.y*6.);
        transformed.x += floraWind * .009 * bend * position.y * position.y;
        ${level===0?depth?'':`
          // Cells 7 and 15 are bark. A crown's autumn or snow colour must not stain it.
          if (uv.x > .75 && mod(floor((1.-uv.y)*4.),2.) > .5) vColor.rgb = color.rgb * dot(instanceColor.rgb, vec3(.3,.59,.11));
        `:`
          // Red carries the atlas index in addition to the instance tint.
          float cell = floor(instanceColor.r*.5);
          vMapUv = (vMapUv + vec2(mod(cell,4.), 1.-floor(cell*.25)))*.25;
          ${depth?'':'vColor.r = color.r * (instanceColor.r - 2.*cell);'}
        `}
        ${level?`
          // Mirror the same atlas projection at both distances.
          transformed.x = position.x * (fract(phase) < .5 ? -1. : 1.) + (transformed.x-position.x);
          // A tree's bearing depends on eye position only. Panning inside
          // the tram must not spin the crown or move its foot.
          vec2 eye = cameraPosition.xz - origin.xz;
          vec2 front = eye * inversesqrt(max(.0001,dot(eye,eye)));
          transformed.xz = vec2(front.y,-front.x)*transformed.x + front*transformed.z;
          ${depth?'':`// Project all slices onto one rounded envelope.
          vec3 offset = mat3(modelViewMatrix) * (mat3(instanceMatrix) * transformed);
          float height = length(instanceMatrix[1].xyz);
          vNormal = vec3(offset.xy/height - .44*viewMatrix[1].xy, .32);`}
        `:''}
      `)
    if(transition) shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      // Reject fully covered instances before rasterisation.
      if (${transition!==2?'floraFade >= 1.':'floraFade <= 0.'}) gl_Position = vec4(2.,2.,2.,1.);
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
    if(transition) {
      // Static screen-door coverage keeps the cutouts opaque/depth-tested
      // and gives the near crown and its proxy complementary coverage.
      shader.fragmentShader='varying float floraFade;\n'+shader.fragmentShader
        .replace('#include <alphatest_fragment>',`
          #include <alphatest_fragment>
          float threshold = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056,.00583715))));
          if (${transition!==2?'threshold < floraFade':'threshold >= floraFade'}) discard;
        `)
    }
    if(depth) return
    // Far trees are one picture. Only the birch has a trunk pale enough to take a tint.
    if(level) shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      float birch = step(vMapUv.x,.25) * step(.25,vMapUv.y) * step(vMapUv.y,.5);
      float white = birch * smoothstep(.55,.75,min(texel.g,texel.b)/max(.35,texel.a));
      diffuseColor.rgb *= mix(vColor.rgb, vec3(dot(vColor.rgb, vec3(.3,.59,.11))), white);
    `)
    shader.fragmentShader='uniform vec3 canopyLight; uniform float floraBroadleaf, floraDepth;\n'+shader.fragmentShader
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
        if (floraDepth > 0.) {
          // Gaps between the sprays and the underside of the crown see little light.
          float spray = dot(texel.rgb/max(.35,texel.a), vec3(.3,.59,.11));
          float gap = smoothstep(.03,.2,spray);
          float height = ${level?'fract(vMapUv.y*4.)':'.7'};
          float open = mix(.8,1.12,gap) * mix(.9,1.05,smoothstep(.12,.85,height));
          reflectedLight.directDiffuse *= mix(1., open, floraDepth);
          reflectedLight.indirectDiffuse *= mix(1., open, floraDepth);
        }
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
          if (floraDepth > 0.) {
            // Light passes from leaf to leaf, so summer shade stays a deep green.
            // Needles are darkest and need the most. The snow on them is bright enough.
            float cell = floor(vMapUv.x*4.) + 4.*floor((1.-vMapUv.y)*4.) - ${level?'8.':'0.'};
            float needles = step(2.,cell) * step(cell,3.);
            float snow = smoothstep(.3,.6,dot(texel.rgb/max(.35,texel.a), vec3(.3,.59,.11)));
            vec3 lift = mix(vec3(1.9,2.1,1.4), vec3(4.4,4.6,2.5), needles);
            reflectedLight.indirectDiffuse *= mix(vec3(1.), lift, floraDepth * (1.-snow) * step(cell,4.) * max(1.-openSky, .2*needles));
          }
        #endif
      `)
      // Zero alpha marks foliage for the lamp pass. Nothing blends with it.
      // Drawn straight to the canvas, it would let the page show through.
      .replace('#include <opaque_fragment>',`
        #include <opaque_fragment>
        #ifndef TONE_MAPPING
          gl_FragColor.a = 0.;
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
  const map=atlas(models,()=>season)
  const canopyLight={value:new Vector3(1.34,1.36,1.38)}
  const uniforms:Uniforms={canopyLight,floraEye:{value:new Vector3(0,0,0)},floraShrubRadius:{value:0},floraTime:{value:0},floraWind:{value:1},floraBroadleaf:{value:1},floraDepth:{value:0}}
  const materials=[0,1,2].map(level=>material(map,level,uniforms))
  const depth=material(map,0,uniforms,true)
  const near=material(map,0,uniforms,false,1)
  const nearDepth=material(map,0,uniforms,true,1)
  const proxy=material(map,2,uniforms,false,2)
  const cardDepth=material(map,2,uniforms,true),proxyDepth=material(map,2,uniforms,true,2)
  const small=material(map,2,uniforms,false,3)
  const shapes=[...models.map(geometry),distant(true),distant(false)]
  const tiles=new Map<Group,{dispose:()=>void,recolour:()=>void}>()

  const matrix=new Matrix4(),tint=new Color(),scale=new Vector3()
  // Samples are consumed in a fixed order so tint, size and season stay
  // reproducible at every level of detail.
  function colour(seed:number,id:number,level:number,out:Color) {
    const r=random(Math.imul(seed,2654435761))
    for(let i=0;i<3;i++) r()
    const light=.87+r()*.28
    const [sr,sg,sb]=seasonal(id,season,seed)
    // Red also carries the atlas cell at distance, so keep it below 2.
    const red=light*(.86+r()*.41)*sr
    out.setRGB(level?Math.min(1.97,red)+crown[id]*2:red,light*sg,light*(.92+r()*.33)*sb)
  }

  function makeTile(plants:readonly Plant[],level=0,blend:boolean|'small'=false) {
    const group=new Group(), buckets=new Map<number,[Plant,number][]>()
    for(const plant of plants) {
      const id=species.indexOf(plant[4] as typeof species[number])
      if(id<0 || !(plant[3]>0)) continue
      const key=level?far+level:id
      const bucket=buckets.get(key)
      if(bucket) bucket.push([plant,id])
      else buckets.set(key,[[plant,id]])
    }
    // Pack per-instance species IDs (1B) and seeds (4B) instead of retaining
    // full JS Plant tuple arrays for hundreds of thousands of resident crowns.
    const meshes:[InstancedMesh,Uint8Array,Int32Array][]=[]
    for(const [key,items] of buckets) {
      const count=items.length
      // Far trees turn towards whoever looks, so towards the sun they cast a whole crown.
      const card=level===2&&blend!=='small'
      const mesh=new InstancedMesh(shapes[key],blend==='small'?small:blend?(level===0?near:proxy):materials[level],count)
      const ids=new Uint8Array(count),seeds=new Int32Array(count)
      mesh.castShadow=card || level===0 && (woody(key)||key===4)
      mesh.receiveShadow=level===0
      if(mesh.castShadow) mesh.customDepthMaterial=card?(blend?proxyDepth:cardDepth):blend?nearDepth:depth
      for(let i=0;i<count;i++){
        const [plant,id]=items[i]
        const [x,y,z,h,,seed]=plant
        ids[i]=id
        seeds[i]=seed
        const r=random(Math.imul(seed,2654435761))
        const g=growth(id,seed)
        const base=h*(.84+r()*.33)*(level?models[id].width:1)
        // Consume the same samples at every level to preserve tree colour.
        const w=base*g[0],d=base*(.86+r()*.28)*g[2]
        const angle=r()*Math.PI*2
        const a=level?0:angle
        matrix.makeRotationY(a).scale(scale.set(w,h*g[1],level?w:d)).setPosition(x,y,z)
        mesh.setMatrixAt(i,matrix)
      }
      mesh.computeBoundingSphere()
      if(mesh.boundingSphere)mesh.boundingSphere.radius+=2
      group.add(mesh)
      meshes.push([mesh,ids,seeds])
    }
    const recolour=()=>{
      for(const [mesh,ids,seeds] of meshes) {
        for(let i=0;i<ids.length;i++){colour(seeds[i],ids[i],level,tint);mesh.setColorAt(i,tint)}
        if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true
      }
    }
    recolour()
    const disposeTile=()=>{
      if(!tiles.delete(group)) return
      for(const [mesh] of meshes) mesh.dispose()
      group.clear()
    }
    tiles.set(group,{dispose:disposeTile,recolour})
    group.userData.dispose=disposeTile
    return group
  }

  function update({time,season:next,wind}:FloraFrame={}) {
    if(typeof time==='number'&&Number.isFinite(time)) uniforms.floraTime.value=time
    if(typeof wind==='number'&&Number.isFinite(wind)) uniforms.floraWind.value=wind
    if(next && next!==season) {
      uniforms.floraBroadleaf.value=next==='winter'?0:1
      season=next
      map.needsUpdate=true
      for(const tile of tiles.values()) tile.recolour()
    }
  }

  function dispose() {
    for(const tile of [...tiles.values()]) tile.dispose()
    for(const resource of [...shapes,...materials,depth,near,nearDepth,proxy,cardDepth,proxyDepth,small,map]) resource.dispose()
  }
  return {makeTile,update,dispose,canopyLight,depth:uniforms.floraDepth,eye:(x:number,z:number,radius:number,shrubRadius=0)=>{uniforms.floraEye.value.set(x,radius,z);uniforms.floraShrubRadius.value=shrubRadius}}
}
