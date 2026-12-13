import {replacedIds as tori} from '../landmarks/tori/index.js'
import {replacedIds as ateneum} from '../landmarks/ateneum/index.js'
import {replacedIds as metro} from '../core/vuorikatu.js'
import * as T from 'three'
import {bytes,SIZE} from '../core/spatial.js'
import {replacedIds as ympyra} from '../landmarks/ympyra/index.js'
import {replacedIds} from '../landmarks/skyline/index.js'

// Carry the surveyed roof profile all the way to the fog, and use the same
// colour choice as the close material. No flattened wall around a landmark.
function simplified(weather){
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  mat.customProgramCacheKey=()=> 'islands-4'
  mat.onBeforeCompile=shader=>{
    const v='varying vec3 rcPosition,rcNormal; \n'
    Object.assign(shader.uniforms,weather.u)
    shader.vertexShader=v+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      rcPosition=position;rcNormal=normal;
    `)
    shader.fragmentShader=v+'uniform vec3 skyMid; uniform float night,snow;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      if(abs(rcNormal.y)<.29){
        vec2 st=vec2(dot(rcPosition.xz,vec2(-rcNormal.z,rcNormal.x)),rcPosition.y)/vec2(3.2,3.37);
        vec2 aa=clamp(fwidth(st)*.55,.001,.48);
        vec2 lightwell=1.-smoothstep(vec2(.26,.285)-aa,vec2(.26,.285)+aa,abs(fract(st)-.5));
        float w=lightwell.x*lightwell.y;
        vec3 window=mix(vec3(.085,.146,.204),skyMid,.26);
        diffuseColor.rgb=mix(diffuseColor.rgb,window,.69*w);
        float lit=fract(dot(floor(st),vec2(.27123,.318716)));
        totalEmissiveRadiance+=night*smoothstep(.72,.86,lit)*w*vec3(.69,.406,.19);
      }else if(rcNormal.y>.29){
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.73,.803,.86),snow*.86);
      }
    `)
  }
  return mat
}

export function distantCity(data,weather,flora,swatch,metal){
  const root=new T.Group(),trees=new T.Group(),byKey=new Map()
  const color=new T.Color(),material=simplified(weather)
  function record(key){
    if(byKey.has(key))return byKey.get(key)
    const [i,k]=key.split('_').map(Number)
    const row={key,x:(i+.5)*SIZE,z:(k+.5)*SIZE}
    byKey.set(key,row)
    return row
  }
  for(const [key,items] of Object.entries(data.skyline)){
    const row=record(key)
    const pos=[],rgb=[]
    for(const [base,top,kind,ring,id,seed,facade,floors,raw,colour] of items){
      if(replacedIds.includes(id)||ympyra.includes(id)||metro.includes(id)||ateneum.includes(id)||tori.includes(id))continue
      const info={id,kind,seed:seed||0,facade,floors,base,top,colour}
      const wall=swatch(info),roof=metal(info)
      if(raw){
        const src=bytes(raw,Int16Array)
        for(let i=0;i<src.length;i+=9){
          const a=src[i+3]-src[i],b=src[i+4]-src[i+1],c=src[i+5]-src[i+2]
          const d=src[i+6]-src[i],e=src[i+7]-src[i+1],f=src[i+8]-src[i+2]
          const nx=b*f-c*e,ny=c*d-a*f,nz=a*e-b*d
          color.setHex(ny*ny>.094*(nx*nx+nz*nz)?roof:wall)
          for(let j=0;j<9;j+=3){
            pos.push(src[i+j]*.01+row.x,src[i+j+1]*.01,src[i+j+2]*.01+row.z)
            rgb.push(color.r,color.g,color.b)
          }
        }
        continue
      }
      const n=ring.length/2,pts=[]
      color.setHex(wall)
      for(let i=0;i<n;++i){
        const j=(i+1)%n,x=ring[i*2],z=ring[i*2+1],a=ring[j*2],b=ring[j*2+1]
        pos.push(x,base,z, x,top,z, a,top,b, x,base,z, a,top,b, a,base,b)
        pts.push(new T.Vector2(x,z))
        for(let v=0;v<6;v++)rgb.push(color.r,color.g,color.b)
      }
      color.setHex(roof)
      for(const face of T.ShapeUtils.triangulateShape(pts,[])){
        for(const v of face){
          pos.push(pts[v].x,top,pts[v].y)
          rgb.push(color.r,color.g,color.b)
        }
      }
    }
    if(!pos.length)continue
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    g.computeVertexNormals();g.computeBoundingSphere()
    row.building=new T.Mesh(g,material)
    root.add(row.building)
  }
  const species=['birch','pine','linden','spruce']
  for(const [key,payload] of Object.entries(data.crowns||{})){
    const row=record(key),a=bytes(payload,Int16Array),p=[]
    for(let i=0;i<a.length;i+=5){
      p.push([row.x-96+a[i]*.01,a[i+1]*.01,row.z-96+a[i+2]*.01,a[i+3]*.01,species[a[i+4]],a[i]*1511+a[i+2]])
    }
    row.canopy=flora.makeTile(p,2)
    trees.add(row.canopy)
  }
  function show(row,enable){
    if(row.building)row.building.visible=enable
    if(row.canopy)row.canopy.visible=enable
  }
  return {root,trees,byKey,hide(key){const row=byKey.get(key);if(row)show(row,false)},
    update(x,z,active,distance){
      for(const r of byKey.values())show(r,!active.has(r.key)&&(r.x-x)**2+(r.z-z)**2<distance*distance)
    }}
}
