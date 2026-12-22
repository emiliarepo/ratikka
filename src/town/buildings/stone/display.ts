import * as T from 'three'

// Unlabelled display cases behind the bronze frames. The room is sampled
// behind the glass and the sky is sampled in front, so the two slip in
// opposite directions during a pass. No baked light or external textures.
export interface DisplayCase {
  x:number;y:number;z:number;nx:number;nz:number;w:number;h:number;arch:number;id:number
}

export function displays(){
  const plane=new T.PlaneGeometry()
  const night={value:0}
  const mat=new T.MeshBasicMaterial()
  mat.customProgramCacheKey=()=> 'kivitalo-display-1'
  mat.onBeforeCompile=s=>{
    s.uniforms.evening=night
    s.vertexShader='varying vec3 ray,code; varying vec2 pane;\n'+s.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      pane=uv;
      code=instanceColor;
      vec3 v=cameraPosition-(instanceMatrix*vec4(position,1.)).xyz;
      ray=vec3(dot(v,normalize(instanceMatrix[0].xyz)),v.y,dot(v,instanceMatrix[2].xyz));
    `)
    s.fragmentShader='uniform float evening; varying vec3 ray,code; varying vec2 pane;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      float arch=code.x;
      float radius=abs(2.*pane.x-1.);
      if(pane.y>1.-arch*(1.-sqrt(max(0.,1.-radius*radius))))discard;
      vec2 dir=clamp(ray.xy/max(.4,ray.z),vec2(-2.),vec2(2.));
      vec2 room=pane-dir*.31;
      float u=fract(room.x*.77+code.y);
      float v=room.y;
      float frame=step(.945,u);
      float glow=smoothstep(.03,.46,v)*(1.-smoothstep(.76,1.,v));
      vec3 gold=mix(vec3(.26,.142,.074),vec3(.39,.283,.166),code.y);
      vec3 c=vec3(.012,.009,.006)+gold*(.31+evening)*glow*(1.-.61*frame);
      float top=.34+.055*floor(3.*fract(floor(u*16.)*.73+code.y));
      float shape=step(v,top)*step(.18,v)*step(.12,fract(u*16.));
      if(code.z>.5){
        c*=1.-.61*shape;
        if(abs(v-.175)<.016||abs(v-.47)<.012)c*=.22;
      }else{
        c*=1.-.63*step(v,.32)*step(.07,u)*step(u,.91);
      }
      vec2 lamp=vec2(u-.48,v-.73);
      c+=gold*(1.4+evening)*exp(-dot(lamp,lamp)*125.);
      if(length(lamp*vec2(1.,2.))<.054)c+=vec3(.88,.52,.22);
      float edge=pow(1.-clamp(normalize(ray).z,0.,1.),2.);
      float block=floor(dir.x*4.);
      float sky=smoothstep(.04,.10,-dir.y-.16*fract(block*.71));
      vec3 reflection=mix(vec3(.021,.055,.076),vec3(.21,.32,.41),sky);
      c+=reflection*(.39+edge)*(1.-.76*evening);
      diffuseColor.rgb=c;
    `)
  }
  function make(list:readonly DisplayCase[]){
    if(!list.length)return
    const m=new T.InstancedMesh(plane,mat,list.length)
    const matrix=new T.Matrix4(),code=new T.Color()
    list.forEach(({x,y,z,nx,nz,w,h,arch,id},i)=>{
      m.setMatrixAt(i,matrix.set(nz*w,0,nx,x,0,h,0,y,-nx*w,0,nz,z,0,0,0,1))
      m.setColorAt(i,code.setRGB(arch,(id%13)/13,id%2))
    })
    return m
  }
  return {make,update(ctx:{night?:number}){night.value=ctx.night??0},dispose(){plane.dispose();mat.dispose()}}
}
