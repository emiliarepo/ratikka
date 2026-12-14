import * as T from 'three'

// Repeated sections share one cube per batch. Only the three silhouettes use
// shadow maps. Width goes right as seen from outside, depth points outwards.
export function detailKit(group,night){
  const matrix=new T.Matrix4(),tint=new T.Color()
  const trim=new T.MeshStandardMaterial({roughness:.67})
  const lit=new T.MeshBasicMaterial({toneMapped:false})
  const glass=new T.MeshPhongMaterial({transparent:true,opacity:.31,depthWrite:false,
    side:T.DoubleSide,specular:0x9ebdce,shininess:64})
  glass.forceSinglePass=true
  // Use local positions on the shared unit cube. Keep the indirect shop and
  // platform light on the architecture, with no scene lights or extra passes.
  trim.customProgramCacheKey=()=> 'redi-sections-v1'
  trim.onBeforeCompile=shader=>{
    shader.uniforms.dusk=night
    shader.vertexShader='varying vec3 localPoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nlocalPoint=(instanceMatrix*vec4(position,1.)).xyz;')
    shader.fragmentShader='varying vec3 localPoint; uniform float dusk;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',`
      vec3 p=localPoint;
      float bounce=0.;
      if(p.y<10.5){
        float shop=step(19.55,p.x)*step(p.x,23.)*step(-68.,p.z)*step(p.z,88.);
        float lobby=step(p.x,-20.56)*step(-23.6,p.x)*step(-24.,p.z)*step(p.z,-2.);
        float front=max(shop,lobby);
        float inside=max(shop*smoothstep(20.1,20.64,p.x),lobby*smoothstep(21.1,21.64,-p.x));
        float pool=.48+.52*pow(.5+.5*cos(p.z*1.47),2.);
        bounce=front*.2+inside*(.67+pool*.87);
        if(p.z> -23. && p.z<35. && p.x<19.55 && p.x> -23.6)
          bounce+=.22*smoothstep(3.,10.,p.y)+.062;
        outgoingLight+=diffuseColor.rgb*vec3(1.,.72,.42)*bounce*(.32+.88*dusk);
        outgoingLight+=vec3(.11,.062,.025)*inside*pool;
      }else if(p.y<18.4 && p.z< -4. && p.z> -23. && p.x<20.){
        outgoingLight+=diffuseColor.rgb*vec3(.59,.61,.52)*(.22+.59*dusk);
      }
      // Fine sheet seams fade with distance.
      if(p.y>10.5 && p.y<25.1 && p.x>19. && p.x<90. && (p.z< -23. || p.z>35.)){
        float joint=1.-smoothstep(.007,.018,abs(fract(p.y*.51)-.5));
        outgoingLight*=1.-.41*joint*(1.-smoothstep(.035,.18,fwidth(p.y)));
      }
      #include <opaque_fragment>`)
  }
  glass.customProgramCacheKey=()=> 'redi-glazing-v1'
  glass.onBeforeCompile=shader=>{
    shader.uniforms.dusk=night
    shader.fragmentShader='uniform float dusk;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',`
      vec3 eyeDir=normalize(vViewPosition);
      vec3 ray=inverseTransformDirection(reflect(-eyeDir,normal),viewMatrix);
      float rim=1.-abs(dot(eyeDir,normal));
      float azimuth=atan(ray.x,ray.z)*6.;
      float roof=.05+.21*fract(floor(azimuth)*.73);
      float sky=smoothstep(roof-.018,roof+.018,ray.y);
      vec2 pane=fract(vec2(azimuth*8.,ray.y*21.));
      float office=smoothstep(.15,.23,min(pane.x,pane.y));
      vec3 mirror=mix(vec3(.016,.038,.047)+vec3(.075,.085,.092)*office,
                      vec3(.34,.54,.67),sky);
      outgoingLight=outgoingLight*.34+mirror*(1.-dusk*.94);
      diffuseColor.a=clamp(diffuseColor.a*.64+rim*rim*.39,.08,.72);
      #include <opaque_fragment>`)
  }
  const windows=[],lamps=[],boards=[]
  const parts=[]
  function part(x,y,z,w,h,d,color,dx=1,dz=0,list=parts){
    matrix.set(dx*w,0,-dz*d,x, 0,h,0,y, dz*w,0,dx*d,z, 0,0,0,1)
    list.push(...matrix.elements,...tint.set(color).toArray())
  }
  function instances(data,material,name,range){
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),material,data.length/19)
    // Keep fine sections at the tail. Changing the instance count sheds
    // shelves, ties and fine trim without another draw or buffer upload.
    const tiers=[[],[],[]]
    for(let i=0;i<data.length;i+=19){
      const w=Math.hypot(data[i],data[i+2]),h=data[i+5],d=Math.hypot(data[i+8],data[i+10])
      const longest=Math.max(w,h,d),area=w*h+w*d+h*d
      const tier=material!==trim||area>4||longest>11?0:longest>=2.1&&area>.49?1:2
      tiers[tier].push(i)
    }
    let count=0
    mesh.userData.counts=tiers.map(tier=>{
      for(const i of tier){
        mesh.setMatrixAt(count,matrix.fromArray(data,i))
        mesh.setColorAt(count++,tint.fromArray(data,i+16))
      }
      return count
    })
    mesh.name=name
    mesh.userData.range=range
    mesh.receiveShadow=material===trim
    group.add(mesh)
    data.length=0
  }
  // Coordinates use bottom and top levels in N2000. Offset is the outer face.
  function wall(x,z,dx,dz){
    const section=(list)=>(u,w,lo,hi,out,d,color)=>{
      part(x+dx*u-dz*(out-d/2),(lo+hi)/2,z+dz*u+dx*(out-d/2),w,hi-lo,d,color,dx,dz,list)
    }
    const panel=section(parts),lamp=section(lamps),pane=section(windows)
    function label(u,w,lo,hi,out,key){
      panel(u,w+.08,lo-.04,hi+.04,out,.12,0x212933)
      boards.push([x+dx*u-dz*(out+.008),z+dz*u+dx*(out+.008),dx,dz,w,lo,hi,key])
    }
    return {panel,lamp,pane,label,x,z,dx,dz}
  }
  function flush(name,range){instances(parts,trim,name,range)}
  function finish(){
    instances(windows,glass,'Lasiseinät',420)
    instances(lamps,lit,'Valonauhat',560)
    const signs=signMesh(boards)
    signs.userData.range=600
    group.add(signs)
    return {
      update(){
        lit.color.setScalar(.87+.13*night.value)
        glass.opacity=.36-.16*night.value
      },
      dispose(){
        trim.dispose();lit.dispose();glass.dispose()
        signs.material.map?.dispose()
        signs.material.dispose()
      }
    }
  }
  return {wall,part,flush,finish}
}

// One local typographic atlas, no network fonts or photographic materials.
// Collision and survey tests also construct the geometry without a DOM.
const labels={
  station:['Kalasatama   Fiskehamnen','#df3924','#fff'],
  metro:['M','#eb341f','#fff'],
  entry:['M   Kalasatama   Fiskehamnen','#df3924','#fff'],
  east:['2   Itäkeskus  →','#183354','#fff'],
  west:['1   Tapiola  →','#183354','#fff'],
  exit:['↗   Ulos  Ut   •   REDI','#222a30','#ffe289'],
  pharmacy:['✚  APTEEKKI','#164d40','#a1ffc3'],
  sport:['STADIUM   •   JYSK','#22374a','#fff'],
  grocery:['K–SUPERMARKET','#26364b','#ffb54d'],
  fashion:['H&M','#412627','#ff6b52'],
  shop:['NORMAL     •     Clas Ohlson','#273f43','#d4fff5'],
  cafe:['KAHVILA','#412d28','#ffe2ad'],
  directory:['RAVINTOLAT    ↗    2','#2e3536','#fff0d6'],
  street:['Hermannin rantatie','#1e3342','#fff'],
  bistro:['BISTRO','#523027','#ffd29a'],
  info:['ⓘ   Infopiste    •    Information','#152e36','#ffffff']
}
function signMesh(boards){
  const names=Object.keys(labels)
  let map=null
  if(typeof document!=='undefined'){
    const canvas=document.createElement('canvas')
    canvas.width=1024;canvas.height=512
    const ctx=canvas.getContext('2d')
    for(const [i,[text,bg,fg]] of Object.values(labels).entries()){
      const x=i%2*512,y=Math.floor(i/2)*64
      ctx.fillStyle=bg;ctx.fillRect(x,y,512,64)
      ctx.save()
      ctx.translate(x+256,y+33)
      ctx.font='bold 56px Arial, sans-serif'
      ctx.textAlign='center';ctx.textBaseline='middle'
      ctx.scale((text==='M'?385:462)/ctx.measureText(text).width,text==='M'?1.24:1)
      ctx.fillStyle=fg;ctx.fillText(text,0,0)
      ctx.restore()
    }
    map=new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=4
  }
  const pos=[],uv=[],idx=[]
  for(const [x,z,dx,dz,w,lo,hi,key] of boards){
    const i=names.indexOf(key),k=pos.length/3
    for(const [a,b] of [[0,0],[1,0],[1,1],[0,1]]){
      pos.push(x+dx*w*(a-.5),b?hi:lo,z+dz*w*(a-.5))
      uv.push(((i%2)*512+3+506*a)/1024,1-(Math.floor(i/2)*64+61-58*b)/512)
    }
    idx.push(k,k+1,k+2,k,k+2,k+3)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(idx);g.computeVertexNormals()
  const mesh=new T.Mesh(g,new T.MeshBasicMaterial({map,toneMapped:false}))
  mesh.name='Kalasatama – Fiskehamnen'
  return mesh
}
