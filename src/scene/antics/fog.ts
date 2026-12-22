import * as T from 'three'

/** Steam on the inside of windows. A pane keeps its own shape and takes this instead of glass. */
export function createFog(){
  const shared={fogged:{value:0},clock:{value:0},shine:{value:1}},made:T.Material[]=[]
  /** `front` turns a point of the pane into metres right, up and behind the nose. Only the leading car has a driver
   * who wipes, over an ellipse around the eye. `wipe` is its middle, right and up. */
  function pane(front?:T.Matrix4,wipe?:readonly [number,number]){
    const material=new T.MeshBasicMaterial({color:0xffffff,transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
    material.forceSinglePass=true
    material.customProgramCacheKey=()=>'steamed window'
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,shared,{front:{value:front??new T.Matrix4().makeTranslation(0,0,99)},wipe:{value:new T.Vector2(...wipe??[0,-99])}})
      shader.vertexShader='varying vec3 panePoint,cabPoint;\nuniform mat4 front;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\npanePoint=position;cabPoint=(front*vec4(position,1.)).xyz;')
      shader.fragmentShader=`varying vec3 panePoint,cabPoint;
uniform float fogged,clock,shine;
uniform vec2 wipe;
float speck(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float cloud(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(speck(i),speck(i+vec2(1,0)),f.x),mix(speck(i+vec2(0,1)),speck(i+vec2(1,1)),f.x),f.y);}
`+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  float along=panePoint.z+panePoint.x*.83,high=panePoint.y;
  vec2 at=vec2(along,high);
  // The glass steams up from the bottom and the edges, in patches.
  float mist=clamp(fogged*1.75-.75*(.45*cloud(at*vec2(2.1,1.7)+7.)+.35*clamp((high-1.2)/1.4,0.,1.)+.2*cloud(at*9.)),0.,1.);
  // Beads that grow, run down and leave a clear track.
  float lane=floor(along*19.),dice=speck(vec2(lane,3.)),side=abs(fract(along*19.)-.5+.18*sin(high*13.+dice*40.));
  float fall=fract(high*.31+clock*(.018+.035*dice)+dice*7.);
  float track=step(.66,dice)*(1.-smoothstep(.1,.24,side))*smoothstep(0.,.03,fall)*(1.-smoothstep(.3,.62,fall));
  float bead=step(.66,dice)*(1.-smoothstep(.0,.3,length(vec2(side,fall*9.-.12))));
  // Somebody has drawn a face here and there.
  vec2 face=vec2((fract(along/3.7)-.5)*3.7,high-1.72)+vec2(.03*sin(high*31.),0.);
  float line=.013+.004*cloud(at*60.),r=length(face);
  float drawn=1.-smoothstep(line,line+.012,abs(r-.155));
  drawn=max(drawn,1.-smoothstep(line,line+.012,length(vec2(max(0.,abs(face.y-.045)-.022),abs(face.x)-.055))));
  drawn=max(drawn,step(face.y,-.02)*(1.-smoothstep(line,line+.012,abs(length(face-vec2(0.,.02))-.095))));
  drawn*=step(.42,speck(vec2(floor(along/3.7),9.)));
  // The driver wipes with a sleeve, in arcs.
  vec2 hand=(cabPoint.xy-wipe)/vec2(.74,.41);
  float arc=length(hand+.07*vec2(cloud(at*5.),cloud(at*5.+3.))-.035);
  float wiped=step(cabPoint.z,3.5)*(1.-smoothstep(.86,1.06,arc))*(1.-.09*smoothstep(.45,.9,arc)*(.5+.5*sin(length(cabPoint.xy-wipe+vec2(.0,.9))*95.)));
  float rest=1.-max(max(.75*track,.72*drawn*fogged),wiped);
  diffuseColor.rgb=vec3(.70,.735,.75)*shine*(.93+.1*cloud(at*3.))+bead*.12;
  diffuseColor.a=mist*rest*(.44+.26*cloud(at*vec2(1.3,.9)+3.)+.05*speck(floor(at*210.)));`)
    }
    made.push(material)
    return material
  }
  return {shared,pane,dispose(){for(const m of made)m.dispose();made.length=0}}
}

/** Loose steam as soft quads that face the camera. */
export function createSteam(count:number){
  const size=128,canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const c=canvas.getContext('2d')
  if(c)for(let i=0;i<34;i++){
    const a=i*2.39996,far=size*.27*Math.sqrt(i/34),x=size/2+far*Math.cos(a),y=size/2+far*Math.sin(a),r=size*(.1+.1*((i*37%17)/17))
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,'rgba(255,255,255,.17)');g.addColorStop(1,'rgba(255,255,255,0)')
    c.fillStyle=g;c.fillRect(0,0,size,size)
  }
  const map=new T.CanvasTexture(canvas),geometry=new T.PlaneGeometry(1,1),alpha=new T.InstancedBufferAttribute(new Float32Array(count),1)
  geometry.setAttribute('puff',alpha)
  const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false})
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float puff;varying float puffed;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npuffed=puff;')
    shader.fragmentShader='varying float puffed;\n'+shader.fragmentShader.replace('#include <map_fragment>','diffuseColor.a*=texture2D(map,vMapUv).a*puffed;')
  }
  const mesh=new T.InstancedMesh(geometry,material,count)
  mesh.name='Löyly';mesh.frustumCulled=false;mesh.renderOrder=6
  const matrix=new T.Matrix4(),spin=new T.Quaternion(),turn=new T.Quaternion(),scale=new T.Vector3(),z=new T.Vector3(0,0,1)
  let used=0
  return {
    mesh,material,
    begin(){used=0},
    puff(at:T.Vector3,wide:number,strength:number,roll:number,camera:T.Camera){
      if(used>=count||strength<.004)return
      turn.copy(camera.quaternion).multiply(spin.setFromAxisAngle(z,roll))
      mesh.setMatrixAt(used,matrix.compose(at,turn,scale.setScalar(wide)))
      alpha.setX(used++,strength)
    },
    end(){mesh.count=used;mesh.instanceMatrix.needsUpdate=alpha.needsUpdate=true},
    dispose(){geometry.dispose();material.dispose();map.dispose();mesh.dispose();mesh.removeFromParent()},
  }
}
