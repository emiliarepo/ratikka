import * as T from 'three'
import {detailKit} from './detail.js'
import {arcade} from './arcade.js'
import {stationDetail} from './station.js'

// Helsinki LoD2, registry footprints and OSM. Survey notes and credit in docs/redi.md.
// Local axes follow the metro east and Hermannin rantatie south.
const angle=Math.atan2(.222,.975), C=Math.cos(angle), S=Math.sin(angle)
export const replacedIds=['b872803','b882093','b882094','b882095','b752501',
  'b878119','b879858','b876083','b794099','b876802']
export const replacedWays=['w1069670013','w18382890','w35467085','w63774256','w63774258',
  'w442600425','w525240095','w525116750','w525240097','w1069671584','w1069671585']

// Roof edges rounded to decimetres. Keep the east shoulder of Majakka below its crown.
const towers=[
  [97.6,[[21.8,35.2],[46.8,35.2],[42.3,67],[17.6,65.2]]],
  [111,[[20.1,-55.5],[47.4,-51.6],[47.4,-28.7],[18.3,-28.7]]],
  [120.5,[[60.9,-70.4],[63.7,-70.5],[63.9,-73],[87.2,-70.5],[87.3,-41.2],[60.9,-44.9]]],
  [131.7,[[113.2,-69.2],[136.3,-65.9],[137.6,-33.9],[113.2,-37.4]]],
  [119.5,[[137.6,-65.4],[142.5,-64.6],[139.7,-33.6],[137.6,-33.9]]],
  [124.5,[[181.8,-54.1],[203.6,-54.1],[202.6,-47.5],[213.7,-45.9],[210.4,-23.4],[178.2,-28.1]]]
]
const stone=0xbcb8af, chalk=0xe7e6dd, steel=0x46525b, bronze=0xad7550, glass=0x537888
const residential=1, retail=2, screen=3, light=4, station=5

// Metre coordinates on each elevation. Filter small mullions before they alias.
// The component uses the same solar twilight blend as ordinary city windows.
function material(night){
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.65})
  m.onBeforeCompile=s=>{
    s.uniforms.rediNight=night
    const varying='varying vec3 vBay;\n'
    s.vertexShader=varying+'attribute vec3 bay;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvBay=bay;')
    s.fragmentShader=varying+`
      uniform float rediNight;
      float randomBay(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
    `+s.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 uv=vBay.xy;
      float kind=vBay.z;
      float px=max(.001,length(fwidth(uv)));
      if(kind>3.5 && kind<4.5){
        outgoingLight+=diffuseColor.rgb*(.55+rediNight*2.);
      }else if(kind>2.5 && kind<3.5){
        outgoingLight*=.79+.21*cos(uv.x*17.)*(1.-smoothstep(.07,.31,px));
      }else if(kind>.5){
        bool home=kind<1.5;
        bool shop=kind>1.5 && kind<2.5;
        vec2 cell=uv/vec2(home?1.54:1.88,home?3.15:4.6);
        vec2 f=fract(cell);
        float room=randomBay(floor(cell*vec2(.5,1.)));
        float detail=1.-smoothstep(.09,.8,px);
        float frame=max(step(f.x,.054),step(f.y,.04))*detail;
        float sky=clamp(normalize(vViewPosition).y*-.85+.48,.05,1.);
        vec3 reflection=mix(vec3(.027,.047,.061),vec3(.46,.64,.76),sky*sky);
        outgoingLight=outgoingLight*(home?vec3(.055,.105,.15)+vec3(.09,.15,.18)*room:vec3(.25+room*.4))+reflection*(1.-rediNight*.91)*.54;
        float lit=home?step(.73,room)*rediNight:(shop?.32+.62*rediNight:.14+.36*rediNight);
        float inner=mix(.33,1.,smoothstep(.05,.95,f.y));
        if(shop){
          // A second rhythm behind the front mullions suggests counters and partitions.
          float shopBay=fract(cell.x*.72+room*.23);
          float counter=step(uv.y,4.35+room*.65)*step(.19,shopBay);
          float strip=1.-smoothstep(.03,.095,abs(uv.y-7.15));
          inner*=.44+.56*step(.14,shopBay);
          inner+=strip*.95;
          outgoingLight*=.79+.21*step(.14,shopBay);
          outgoingLight*=1.-counter*.38;
          inner*=1.-counter*.52;
        }
        outgoingLight+=vec3(1.,.58,.26)*lit*inner*(.3+room);
        if(home){
          float ribbon=1.-smoothstep(.13,.16,f.y);
          float panel=step(.86,randomBay(vec2(floor(cell.x),floor(cell.y/8.))));
          float blind=smoothstep(.71+.2*room,.76+.2*room,f.y);
          outgoingLight*=.73+.27*smoothstep(.0,.32,min(f.y,1.-f.x));
          outgoingLight+=vec3(.11,.12,.12)*blind*(1.-rediNight);
          float enamel=max(ribbon,panel*.8);
          outgoingLight=mix(outgoingLight,reflectedLight.directDiffuse+reflectedLight.indirectDiffuse,enamel);
        }
        outgoingLight=mix(outgoingLight,vec3(.036,.054,.072)*(1.-rediNight*.8),frame);
      }
      #include <opaque_fragment>`)
  }
  return m
}

const rect=(x,z,w,d)=>[[x,z],[x+w,z],[x+w,z+d],[x,z+d]]
function contains(p,x,z){
  let inside=false
  for(let i=0,j=p.length-1;i<p.length;j=i++){
    const [a,b]=p[i],[c,d]=p[j]
    if((b>z)!==(d>z)&&x<a+(c-a)*(z-b)/(d-b))inside=!inside
  }
  return inside
}

export function createRedi(){
  const group=new T.Group(),night={value:0},mat=material(night),solids=[]
  group.name='REDI'
  group.position.set(1742,0,-1942)
  group.rotation.y=-angle
  const kit=detailKit(group,night)
  let xyz=[],rgb=[],bay=[],indices=[]
  const tint=new T.Color()
  function batch(name,range=Infinity){
    const g=new T.BufferGeometry()
    for(const [key,data] of Object.entries({position:xyz,color:rgb,bay}))
      g.setAttribute(key,new T.Float32BufferAttribute(data,3))
    g.setIndex(indices)
    g.computeVertexNormals()
    const mesh=new T.Mesh(g,mat)
    mesh.name=name
    mesh.userData.range=range
    mesh.receiveShadow=true
    mesh.castShadow=range===Infinity
    group.add(mesh)
    xyz=[];rgb=[];bay=[];indices=[]
  }
  // Clockwise on the plan with south down. Top and bottom have independent normals.
  function prism(p,lo,hi,color,kind=0,roof=color,open=false){
    tint.set(color)
    if(lo<5&&hi>4)solids.push([p,lo,hi])
    for(let i=0;i<p.length;i++){
      const [x,z]=p[i],[a,b]=p[(i+1)%p.length],u=Math.hypot(a-x,b-z),k=xyz.length/3
      if(open&&x===a)continue
      xyz.push(x,lo,z,x,hi,z,a,hi,b,a,lo,b)
      bay.push(0,lo,kind,0,hi,kind,u,hi,kind,u,lo,kind)
      for(let j=0;j<4;j++)rgb.push(tint.r,tint.g,tint.b)
      indices.push(k,k+1,k+2,k,k+2,k+3)
    }
    const faces=T.ShapeUtils.triangulateShape(p.map(([x,z])=>new T.Vector2(x,z)),[])
    for(const y of [lo,hi]){
      tint.set(y===hi?roof:color)
      const k=xyz.length/3
      for(const [x,z] of p){
        xyz.push(x,y,z);rgb.push(tint.r,tint.g,tint.b);bay.push(0,0,kind===light?light:0)
      }
      for(const [a,b,c] of faces)indices.push(k+a,k+(y===hi?c:b),k+(y===hi?b:c))
    }
  }
  function box(x,z,w,d,...args){prism(rect(x,z,w,d),...args)}
  // Sign folds are convex polygons in the same frame as the door head.
  function facet({x,z,dx,dz},poly,out,color){
    const k=xyz.length/3
    tint.set(color)
    for(const [u,y] of poly){
      xyz.push(x+dx*u-dz*out,y,z+dz*u+dx*out)
      rgb.push(tint.r,tint.g,tint.b);bay.push(0,0,light)
    }
    const faces=T.ShapeUtils.triangulateShape(poly.map(([u,y])=>new T.Vector2(u,y)),[])
    for(const [a,b,c] of faces)indices.push(k+a,k+b,k+c)
  }
  function expand(p,factor){
    const x=p.reduce((s,v)=>s+v[0],0)/p.length,z=p.reduce((s,v)=>s+v[1],0)/p.length
    return p.map(([a,b])=>[x+(a-x)*factor,z+(b-z)*factor])
  }
  for(const [i,[h,p]] of towers.entries()){
    prism(p,18,h-2.2,i===1?0xb7d0d5:chalk,residential)
    prism(expand(p,1.012),h-2.2,h-.48,steel,screen)
    prism(expand(p,1.023),h-.48,h,chalk,0,0x939fa1)
    prism(expand(p,.58),h,h+.06,steel)
    // Projecting balcony ribbons interrupt the tall glass faces.
    for(let y=31.5;y<h-3;y+=6.3)prism(expand(p,1.026),y-.26,y,chalk)
  }
  batch('Kalasataman tornit')
  for(const [i,[height,plan]] of towers.entries()){
    if(i===4)continue
    for(const [j,[x,z]] of plan.entries()){
      const [a,b]=plan[(j+1)%plan.length],length=Math.hypot(a-x,b-z)
      if(length<8)continue
      const {panel}=kit.wall(a,b,(x-a)/length,(z-b)/length)
      const lo=i===0?22.8:25.7
      for(const u of [.31,length-.31])panel(u,.62,lo,height-.5,.37,.45,chalk)
      const count=Math.round(length/(i===0?4.7:6))
      for(let k=1;k<count;k++){
        panel(k*length/count,i===0?.73:.28,lo,height-2.2,.27,.39,i===1?0x9caeae:chalk)
      }
      if(i<2||j%2===0){
        for(let y=28.35;y<height-2.35;y+=3.15){
          panel(length/2,length,y-.32,y,.43,.49,i===1?0xabb9b8:chalk)
          if(i!==0&&j%2===0){
            panel(length*.29,length*.52,y,y+.86,.48,.12,0x617984)
            panel(length*.29,length*.52,y+.85,y+.92,.53,.2,stone)
          }
        }
      }
      panel(length/2,length,height-2.27,height-2.12,.54,.67,steel)
    }
  }
  kit.flush('Tornit – parvekkeet',930)

  // Four retail islands leave Kalasatamankatu open at street level.
  const shops=[
    [[20,-68],[87,-68],[87,-41],[93,-40],[93,-3],[20,-3]],
    [[107,-38],[113,-37],[113,-68],[209,-68],[207,-3],[107,-3]],
    [[20,-3],[93,-3],[93,73],[88,73],[88,110],[63,108],[20,88]],
    [[107,-3],[206,-3],[163,71],[138,82],[136,113],[113,112],[113,77],[107,76]]
  ]
  for(const [i,p] of shops.entries()){
    const top=[24.95,25.7,13.2,14.4][i]
    // Keep occupancy on the original exterior. Behind the glazed line a
    // continuous 2.4 m recess lets displays sit inside the building.
    const inset=i%2===0?p.map(([x,z])=>[x===20?22.4:x,z===-68?-65.6:z]):p
    prism(inset,-1,8.35,glass,retail)
    solids[solids.length-1]=[p,-1,8.35]
    prism(inset,8.35,8.8,steel)
    prism(inset,8.8,10.45,bronze,screen)
    const edge=i<2?-23:35
    const trimmed=p.map(([x,z])=>[x,i<2?Math.min(z,edge):Math.max(z,edge)])
    prism(trimmed,10.45,top,i<2?stone:bronze,screen,0x818e73)
  }
  for(const [x,z,w,d,h] of [[20,35,67,52,22.8],[63,73,25,34,29.2],[113,77,23,35,30],[141,35,22,33,30]]){
    box(x,z,w,d,13,h,stone,screen,0x88927c)
  }
  // Bryga above both transport levels.
  box(20,-23,187,58,17.8,18.65,stone,0,0x809458)
  box(20,0,73,34,18.65,22.8,0x929893,screen,0x798859)
  box(-36,-24,12.6,22,-1,10.5,glass,retail)
  solids[solids.length-1]=[rect(-36,-24,15,22),-1,10.5]
  box(-36,-24,15,22,18.42,18.9,steel)
  box(-41,-17,5,8,-1,10.5,stone,screen)
  // Roof courts, inset lawns and the long public promenade.
  box(94,-3,111,5,18.65,18.77,0xc3b295)
  box(94,2,4,30,18.65,18.77,0xc3b295)
  for(const x of [103,130,157,184]){
    prism([[x,6],[x+19,6],[x+13,18],[x-3,18]],18.65,19.04,stone,0,0x617a45)
    box(x,22,17,1.3,18.65,19.18,bronze)
    for(let i=0;i<4;i++){
      const a=x+i*4.2,z=10+(i%2)*3
      box(a,z,.26,.26,19,21.1,steel)
      prism([[a-1.6,z],[a-.9,z-1.4],[a+1.4,z-.9],[a+1.7,z+.8],[a,z+1.5]],
        20.25,22.4+i%2,i%2?0x627742:0x51683e)
    }
  }
  for(const [x,z,y] of [[48,39,22.8],[68,80,29.2],[117,84,30],[144,41,30],[57,8,22.8]]){
    box(x,z,11,16,y,y+.23,steel)
    for(let i=0;i<5;i++)box(x+.4,z+.4+3.1*i,10.2,2.7,y+.23,y+.65,glass,station)
  }
  batch('Kauppakeskus ja Bryga')

  // Junatie. Keep the two lanes of tram track and both roadways underneath clear.
  function through(x,z,w,d,lo,hi,color){box(x,z,w,d,lo,hi,color,0,color,true)}
  through(-38,-2,260,37,11.42,12.58,stone)
  through(-38,-2,260,37,12.58,12.8,0x494c50)
  for(const z of [-2,15.8,34.45])through(-38,z,260,.55,12.8,13.69,stone)
  for(const z of [6.8,10.2,21.3,24.7]){
    for(let x=-37;x<219;x+=12)box(x,z,5,.14,12.8,12.825,chalk)
  }
  for(const x of [-23,14]){
    for(const z of [1,16,31]){
      box(x,z,1.55,3,-1,10.55,stone)
      box(x-.8,z-.7,3.15,4.4,10.55,11.42,stone)
    }
  }
  for(const z of [-1.6,4,10,16,22,28,33.85])through(-38,z,58,1.05,10.44,11.42,0x777d7d)
  // Two platform edges outside a continuous clear train box.
  through(-78,-22.6,285,19.5,10.5,11.91,stone)
  for(const z of [-15.95,-12.1]){
    through(-78,z-1.42,285,2.84,11.91,12.06,steel)
    for(const offset of [-.76,.76])through(-78,z+offset-.045,285,.09,12.06,12.2,0xa9a9a7)
  }
  for(const z of [-22.55,-10.07])box(-77,z,128,4.6,11.91,13.25,stone)
  // Skylights above the two platforms flank a solid acoustic ceiling.
  box(-77,-18.27,97,8.52,17.87,18.42,0x8c9393)
  for(const z of [-22.95,-9.75])box(-77,z,97,4.68,17.89,18.02,0x9ab3bb,light)
  for(const x of [-68,-48,14])box(x,-16,1.8,5,-1,10.5,stone)
  batch('Junatie ja Kalasataman metroasema')

  arcade(kit,facet)
  batch('REDI – taitetut kirjaimet',560)
  stationDetail(kit)
  const detail=kit.finish()

  for(const mesh of group.children){
    if(!Number.isFinite(mesh.userData.range))continue
    if(mesh.isInstancedMesh)mesh.computeBoundingSphere()
    else{
      mesh.geometry.computeBoundingSphere()
      mesh.boundingSphere=mesh.geometry.boundingSphere
    }
  }
  return {group,update(ctx,camera){
    night.value=ctx.night
    detail.update()
    const eye=camera?.position
    if(eye){
      const dx=eye.x-1742,dz=eye.z+1942,u=C*dx+S*dz,v=C*dz-S*dx
      for(const m of group.children){
        if(!Number.isFinite(m.userData.range))continue
        const {center,radius}=m.boundingSphere
        const distance=Math.hypot(u-center.x,v-center.z)-radius
        m.visible=distance<m.userData.range
        if(m.isInstancedMesh)m.count=m.userData.counts[distance>240?0:distance>90?1:2]
      }
    }
  },blocks(x,z,y=4){
    const dx=x-1742,dz=z+1942,u=C*dx+S*dz,v=C*dz-S*dx
    if(u< -79||u>215||v< -74||v>114)return false
    return solids.some(([p,lo,hi])=>y>=lo&&y<hi&&contains(p,u,v))
  },dispose(){
    for(const m of group.children){
      if(m.isInstancedMesh)m.dispose()
      m.geometry.dispose()
    }
    detail.dispose()
    mat.dispose()
  }}
}
