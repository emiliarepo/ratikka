import {BufferAttribute,DoubleSide,MeshBasicMaterial} from 'three'
import {group,paint} from '../../../render/mesh.js'
import {packSurface} from '../../../render/packed.js'
import {Site} from './facade.js'
import {narinkka} from './narinkka.js'
import {urho} from './urho.js'

export const replacedIds=['b739782'] as const

// Opaque glazing, with a reflected skyline and light behind the glass.
// Both shift with the eye. No environment capture or transparency pass.
function glazing(night:{value:number}){
  const mat=new MeshBasicMaterial({side:DoubleSide,vertexColors:true})
  mat.customProgramCacheKey=()=> 'kamppi-glass-1'
  mat.onBeforeCompile=shader=>{
    shader.uniforms.kNight=night
    const varyings='varying vec3 kPos, kNormal, kEye;\n'
    shader.vertexShader=varyings+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      kPos=position;
      kNormal=normal;
      kEye=(vec4(cameraPosition-(modelMatrix*vec4(position,1.)).xyz,0.)*modelMatrix).xyz;`)
    shader.fragmentShader=varyings+'uniform float kNight;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 n=normalize(kNormal), e=normalize(kEye), ray=reflect(-e,n);
        vec2 along=vec2(n.z,-n.x);
        float incidence=abs(dot(n,e));
        float a=dot(kPos.xz,along);
        float az=dot(ray.xz,along)*16.+a*.076;
        float tower=fract(floor(az)*.318);
        float sky=smoothstep(.07,.1,ray.y-tower*.19);
        vec2 uv=vec2(a,kPos.y)-vec2(dot(e.xz,along),e.y)*2.6/max(.32,incidence);
        vec2 bay=uv/vec2(4.1,3.8);
        float band=fract(bay.y), trim=abs(fract(bay.x)-.5);
        float lit=step(.51,fract(dot(floor(bay),vec2(.367,.543))));
        float shop=1.-step(kPos.x> -67.2 && kPos.z<79.5?17.8:25.14,kPos.y);
        float warm=mix(.065+.48*lit,.58,shop)*smoothstep(.01,.12,trim);
        float lamp=step(.86,band)*step(band,.915)*step(.15,trim)*max(lit,shop);
        vec3 city=diffuseColor.rgb*(.28+.47*tower+.79*sky)+vec3(.09,.13,.16)*(1.-incidence);
        vec3 room=vec3(1.,.61,.3)*(warm*(.18+.65*incidence)+lamp*.48);
        diffuseColor.rgb=mix(city+.16*room,city*.096+room,kNight);`)
  }
  return mat
}

export function createKamppi(quality=1,metroD=false){
  const root=group('Kampin keskus')
  // EPSG:3879 E 25496317.73, N 6673002.10. Local +u points towards
  // Narinkkatori and +v towards Urho Kekkosen katu. Heights are N2000.
  root.position.set(-682.27,0,-2.1)
  root.rotation.y=Math.atan2(44.48,65.88)
  const b=new Site(quality>0),hands=narinkka(b,metroD)
  urho(b,metroD)
  const night={value:0},body=paint(),glass=glazing(night)
  const light=new MeshBasicMaterial({side:DoubleSide,vertexColors:true})
  const shell=b.shell.add(root,body,'Kamppi · tiili ja teräs',true)
  const panes=b.glass.add(root,glass,'Kamppi · lasi')
  const signs=b.lights.add(root,light,'Kamppi · opasteet ja kello')
  if(!shell||!panes||!signs)throw Error('Missing Kamppi geometry')
  for(const mesh of [shell,panes,signs])packSurface(mesh.geometry)
  signs.geometry.deleteAttribute('normal')
  const position=signs.geometry.getAttribute('position')
  if(!(position instanceof BufferAttribute))throw Error('Missing clock positions')
  const update=(n:number,seconds=0)=>{
    const t=Number.isFinite(n)?Math.min(1,Math.max(0,n)):0
    night.value=t
    body.emissive.setHex(0x7796b9).multiplyScalar(.042*t)
    light.color.setScalar(.91+.48*t)
    hands(position,seconds)
  }
  update(0)
  return {group:root,update,dispose(){
    root.removeFromParent()
    root.userData.dispose()
    body.dispose();glass.dispose();light.dispose()
  }}
}
