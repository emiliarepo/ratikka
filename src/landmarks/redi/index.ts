import * as T from 'three'
import {detailKit,type Wall} from './detail.js'
import {arcade} from './arcade.js'
import {stationDetail} from './station.js'
import {passages,porticoes,southCorner,type Plan} from './passages.js'
import {bryga} from './bryga.js'

// Helsinki LoD2, registry footprints and OSM. Survey notes and credit in docs/redi.md.
// Local axes follow the metro east and Hermannin rantatie south.
const angle=Math.atan2(.222,.975), C=Math.cos(angle), S=Math.sin(angle)
export const replacedIds=['b872803','b882093','b882094','b882095','b752501',
  'b878119','b879858','b876083','b794099','b876802']
export const replacedWays=['w1069670013','w18382890','w35467085','w63774256','w63774258',
  'w442600425','w525240095','w525116750','w525240097','w1069671584','w1069671585']

// Roof edges rounded to decimetres. Keep the east shoulder of Majakka below its crown.
const towers:[number,Plan[]][]=[
  [97.6,[[21.8,35.2],[46.8,35.2],[42.3,67],[17.6,65.2]]],
  [111,[[20.1,-55.5],[47.4,-51.6],[47.4,-28.7],[18.3,-28.7]]],
  [120.5,[[60.9,-70.4],[63.7,-70.5],[63.9,-73],[87.2,-70.5],[87.3,-41.2],[60.9,-44.9]]],
  [131.7,[[113.2,-69.2],[136.3,-65.9],[137.6,-33.9],[113.2,-37.4]]],
  [119.5,[[137.6,-65.4],[142.5,-64.6],[139.7,-33.6],[137.6,-33.9]]],
  [124.5,[[181.8,-54.1],[203.6,-54.1],[202.6,-47.5],[213.7,-45.9],[210.4,-23.4],[178.2,-28.1]]]
]
const stone=0xbcb8af, chalk=0xe7e6dd, steel=0x46525b, bronze=0xad7550, glass=0x537888
const residential=1, retail=2, screen=3, light=4, station=5, office=6

// Metre coordinates on each elevation. Filter small mullions before they alias.
// The component uses the same solar twilight blend as ordinary city windows.
function material(night:{value:number}){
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
      }else if(kind>5.5){
        // Recessed paired windows in the pale wings around the park.
        vec2 cell=vec2(uv.x/3.92,(uv.y-14.4)/3.84);
        vec2 f=abs(fract(cell)-.5);
        vec2 aa=max(fwidth(cell),vec2(.002));
        float unit=randomBay(floor(cell));
        float pier=mod(floor(cell.x),5.)==0.?.17:.36;
        vec2 pane=1.-smoothstep(vec2(pier,.32)-aa,vec2(pier,.32)+aa,f);
        float reveal=pane.x*pane.y;
        float glass=smoothstep(.011-aa.x,.011+aa.x,f.x);
        vec3 sky=mix(vec3(.038,.066,.079),vec3(.16,.27,.31),unit);
        vec3 fill=sky*(.52+.48*glass)*(1.-rediNight*.9);
        fill+=vec3(.75,.49,.25)*rediNight*step(.69,unit)*glass;
        outgoingLight=mix(outgoingLight*(.93+.07*unit),fill,reveal);
      }else if(kind>2.5 && kind<3.5){
        outgoingLight*=.79+.21*cos(uv.x*17.)*(1.-smoothstep(.07,.31,px));
      }else if(kind>.5 && kind<1.5){
        // Residential UVs count panes and storeys. The fraction identifies the elevation.
        float face=floor((kind-1.)*128.+.5);
        vec2 unit=floor(uv*vec2(.5,1.))+vec2(face*17.,face);
        float room=randomBay(unit);
        // Long winter-garden elevations have fewer solid piers than the ends.
        bool terrace=face==10.||face==19.||face==44.||face==26.;
        float groupWidth=terrace?6.:face==43.?4.:2.;
        float pane=randomBay(floor(uv)+face*9.);
        vec2 f=fract(uv),edge=min(f,1.-f);
        vec2 aa=max(vec2(.001),.55*fwidth(uv));
        float nearPane=1.-smoothstep(.07,.46,px);
        float nearRoom=1.-smoothstep(.24,1.1,px);
        vec3 eye=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
        vec3 wall=inverseTransformDirection(normal,viewMatrix);
        float front=max(.18,dot(eye,wall));
        // Recessed returns, ceiling and curtains behind a continuous outer glass skin.
        vec2 slope=vec2(dot(eye,cross(wall,vec3(0.,1.,0.))),eye.y)/front;
        vec2 back=fract(uv*vec2(.5,1.))-slope*(.13+.14*room);
        float side=min(back.x,1.-back.x);
        float reveal=1.-smoothstep(-.02,.04,min(side,min(back.y,1.-back.y)));
        float curtain=1.-smoothstep(.02,.07,side-.32*max(0.,room-.42));
        float shade=smoothstep(.34+.68*pane,.39+.68*pane,f.y)*step(.57,room);
        vec3 daylight=outgoingLight;
        vec3 interior=vec3(.042,.083,.093)+vec3(.115,.13,.124)*room;
        interior+=nearPane*(curtain*vec3(.26,.225,.178)+shade*.34);
        interior*=1.-nearPane*(.68*reveal+.16*(1.-f.y));
        vec3 reflected=reflect(-eye,wall);
        float horizon=reflected.y+.045*(pane-.5)*nearPane;
        float skyline=smoothstep(-.15,.22,horizon);
        float ridge=.026*sin(38.*reflected.x)+.041*sin(21.*reflected.z);
        float city=1.-smoothstep(ridge-.025,ridge+.025,horizon);
        vec3 sky=mix(vec3(.045,.069,.079),vec3(.33,.51,.63),skyline);
        sky*=1.-.34*city*nearPane;
        sky*=1.-.38*smoothstep(.24,.92,reflected.y);
        vec3 glazing=daylight*interior+sky*(.26+.43*(1.-front)+.06*room)*(1.-.92*rediNight);
        float lamp=step(.73,randomBay(unit+17.))*rediNight;
        glazing+=vec3(.92,.54,.25)*lamp*(.17+.59*room)*(1.-.76*reveal-.21*shade);
        vec2 seam=1.-smoothstep(vec2(.019,.056)-aa,vec2(.019,.056)+aa,edge);
        float offset=mod(uv.x,groupWidth);
        float pier=1.-smoothstep(.055-aa.x,.055+aa.x,min(offset,groupWidth-offset));
        float apron=1.-smoothstep(.33-aa.y,.33+aa.y,f.y);
        vec3 enamel=mix(vec3(.39,.55,.61),vec3(.81,.88,.87),room);
        if(terrace||face==43.||face==25.){
          glazing=mix(glazing,daylight*enamel+sky*.08*(1.-rediNight),apron*(terrace?.65:.41));
        }
        vec3 average=daylight*vec3(.22,.31,.35)+sky*.18*(1.-rediNight)+vec3(.11,.06,.03)*rediNight;
        glazing=mix(glazing,daylight*.086,seam.x*nearPane);
        outgoingLight=mix(average,mix(glazing,daylight,max(pier,seam.y)),nearRoom);
      }else if(kind>1.5){
        bool shop=kind>1.5 && kind<2.5;
        vec2 cell=uv/vec2(1.88,4.6);
        vec2 f=fract(cell);
        float room=randomBay(floor(cell*vec2(.5,1.)));
        float detail=1.-smoothstep(.09,.8,px);
        float frame=max(step(f.x,.054),step(f.y,.04))*detail;
        float sky=clamp(normalize(vViewPosition).y*-.85+.48,.05,1.);
        vec3 reflection=mix(vec3(.027,.047,.061),vec3(.46,.64,.76),sky*sky);
        outgoingLight=outgoingLight*(vec3(.25+room*.4))+reflection*(1.-rediNight*.91)*.54;
        float lit=(shop?.32+.62*rediNight:.14+.36*rediNight);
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
        outgoingLight=mix(outgoingLight,vec3(.036,.054,.072)*(1.-rediNight*.8),frame);
      }
      #include <opaque_fragment>`)
  }
  return m
}

const rect=(x:number,z:number,w:number,d:number):Plan[]=>[[x,z],[x+w,z],[x+w,z+d],[x,z+d]]
function contains(p:Plan[],x:number,z:number){
  let inside=false
  for(let i=0,j=p.length-1;i<p.length;j=i++){
    const [a,b]=p[i],[c,d]=p[j]
    if((b>z)!==(d>z)&&x<a+(c-a)*(z-b)/(d-b))inside=!inside
  }
  return inside
}

const authoredMetro=new WeakMap<object,Readonly<{root:T.Group;rail:T.Mesh;far:T.Mesh;near:readonly T.Object3D[]}>>()
export function originalRediMetro(source:object,scene:T.Scene,landmarks:T.Group){
  const owner=authoredMetro.get(source)
  if(!owner||owner.root.parent!==landmarks||[owner.rail,owner.far,...owner.near].some(p=>p.parent!==owner.root))return
  let mounted=false
  for(let p:T.Object3D|null=landmarks;p;p=p.parent)if(p===scene){mounted=true;break}
  if(!mounted)return
  const names=new Set([owner.root.name,owner.rail.name,owner.far.name])
  let duplicate=false
  scene.traverse(p=>{if(names.has(p.name)&&p!==owner.root&&p!==owner.rail&&p!==owner.far)duplicate=true})
  if(!duplicate)return owner
}

export function createRedi(daylight=false,streetA=false,northLift=false,southLift=false,extended=false,stream=false){
  const group=new T.Group(),night={value:0},mat=material(night),solids:[Plan[],number,number][]=[]
  group.name='REDI'
  group.position.set(1742,0,-1942)
  group.rotation.y=-angle
  const kit=detailKit(group,night)
  let xyz:number[]=[],rgb:number[]=[],bay:number[]=[],indices:number[]=[]
  const tint=new T.Color()
  function batch(name:string,range=Infinity){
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
    return mesh
  }
  // Clockwise on the plan with south down. Top and bottom have independent normals.
  function prism(p:Plan[],lo:number,hi:number,color:number,kind=0,roof=color,grade?:(u:number)=>number,openTop=false){
    tint.set(color)
    if(lo<5&&hi>4)solids.push([p,lo,hi])
    for(let i=0;i<p.length;i++){
      const [x,z]=p[i],[a,b]=p[(i+1)%p.length],u=Math.hypot(a-x,b-z),k=xyz.length/3
      const left=grade?.(x)??hi,right=grade?.(a)??hi
      xyz.push(x,lo,z,x,left,z,a,right,b,a,lo,b)
      bay.push(0,lo,kind,0,left,kind,u,right,kind,u,lo,kind)
      for(let j=0;j<4;j++)rgb.push(tint.r,tint.g,tint.b)
      indices.push(k,k+1,k+2,k,k+2,k+3)
    }
    const faces=T.ShapeUtils.triangulateShape(p.map(([x,z])=>new T.Vector2(x,z)),[])
    for(const y of openTop?[lo]:[lo,hi]){
      tint.set(y===hi?roof:color)
      const k=xyz.length/3
      for(const [x,z] of p){
        xyz.push(x,y===hi&&grade?grade(x):y,z);rgb.push(tint.r,tint.g,tint.b);bay.push(0,0,kind===light?light:0)
      }
      for(const [a,b,c] of faces)indices.push(k+a,k+(y===hi?c:b),k+(y===hi?b:c))
    }
  }
  function box(x:number,z:number,w:number,d:number,lo:number,hi:number,color:number,kind=0,roof=color){
    prism(rect(x,z,w,d),lo,hi,color,kind,roof)
  }
  // Sign folds are convex polygons in the same frame as the door head.
  function facet({x,z,dx,dz}:Wall,poly:Plan[],out:number,color:number){
    const k=xyz.length/3
    tint.set(color)
    for(const [u,y] of poly){
      xyz.push(x+dx*u-dz*out,y,z+dz*u+dx*out)
      rgb.push(tint.r,tint.g,tint.b);bay.push(0,0,light)
    }
    const faces=T.ShapeUtils.triangulateShape(poly.map(([u,y])=>new T.Vector2(u,y)),[])
    for(const [a,b,c] of faces)indices.push(k+a,k+b,k+c)
  }
  function expand(p:Plan[],factor:number):Plan[]{
    const x=p.reduce((s,v)=>s+v[0],0)/p.length,z=p.reduce((s,v)=>s+v[1],0)/p.length
    return p.map(([a,b])=>[x+(a-x)*factor,z+(b-z)*factor])
  }
  // Keep the surveyed roof elevations, including Majakka's lower eastern shoulder.
  const tops=[6.4,8.2,8.7,9.3,0,9.6]
  const setbacks=[.81,.75,.73,.68,0,.65]
  const finishes=[0xf1f0e7,0xd4e1df,0xe3e9e7,0xc3d3d4,0xc3d3d4,0xe9ebe4]
  const bays=(i:number,length:number)=>Math.max(1,Math.round(length/[3.7,3.2,3.05,2.86,2.86,3.24][i]))
  for(const [i,[h,p]] of towers.entries()){
    const top=h-tops[i],first=bay.length
    const floors=Math.round((top-18)/3.15)
    prism(p,18,top-.38,finishes[i],residential)
    // Fit a whole number of paired windows to each face without adding vertices.
    for(let j=0;j<p.length;j++){
      const k=first+j*12,n=2*bays(i,bay[k+6]),id=residential+(8*i+j)/128
      bay.splice(k,12,0,0,id,0,floors,id,n,floors,id,n,0,id)
    }
    prism(expand(p,1.016),top-.38,top,chalk,0,0x88999d)
    if(i===4)continue
    const penthouse=expand(p,setbacks[i])
    prism(penthouse,top,h-.48,0x507684,screen)
    prism(expand(p,.91),h-.48,h-.21,0x967e60)
    prism(expand(p,.93),h-.21,h,chalk,0,0x99a6a6)
    prism(expand(p,.46),h,h+.06,steel)
    if(i<3)continue
    const rim=expand(p,.86)
    for(const [j,[x,z]] of rim.entries()){
      const [a,b]=rim[(j+1)%rim.length],length=Math.hypot(a-x,b-z)
      if(length<8)continue
      // Sloping roof supports, in the same shadow batch as the tower.
      for(const u of [.22,.78])for(const lean of [-.095,.095]){
        const first=xyz.length
        // The two legs of each V have neighbouring feet, not coincident faces.
        const foot=u+Math.sign(lean)*.165/Math.max(Math.abs(a-x),Math.abs(b-z))
        box(x+(a-x)*foot-.16,z+(b-z)*foot-.16,.32,.32,top,h-.48,chalk)
        for(let k=first;k<xyz.length;k+=3)if(xyz[k+1]===h-.48){
          xyz[k]+=(a-x)*lean
          xyz[k+2]+=(b-z)*lean
        }
      }
    }
  }
  batch('Kalasataman tornit')
  // Keep the original load-bearing shell and platform owner for native
  // access. Only the decorative tower trim can leave this group.
  function balconies(){
    for(const [i,[height,plan]] of towers.entries()){
      const top=height-tops[i],floors=Math.round((top-18)/3.15),roof=expand(plan,setbacks[i])
      for(const [j,[x,z]] of plan.entries()){
        const [a,b]=plan[(j+1)%plan.length],length=Math.hypot(a-x,b-z)
        if(length<8)continue
        const {panel}=kit.wall(a,b,(x-a)/length,(z-b)/length)
        const count=bays(i,length),span=length/count
        const width=[.81,.51,.46,.32,.32,.54][i]
        // Start above the soffit and seat the mullions 3 cm into the cap.
        for(const u of [width/2,length-width/2])panel(u,width,18.03,top-.35,.29,.29,finishes[i])
        const balcony=(i===5&&j===4)||(i===2&&j===3)||(i===1&&j===2)||(i===3&&j===2)
        for(let k=1;k<count;k++){
          if((balcony&&k%3!==0)||(i===5&&j===3&&k%2!==0))continue
          const w=i===0||k%3===0?width:width*.46
          panel(k*span,w,18.03,top-.35,.18,.18,finishes[i])
        }
        if(balcony||i===0||i===5||i===3){
          for(let k=1;k<floors;k++){
            const y=18+(top-18)*k/floors
            panel(length/2,length,y-.19,y+.14,balcony?.37:.14,balcony?.4:.18,finishes[i])
          }
        }
        if(i===5||i===0){
          panel(length/2,length,18.03,19.12,.32,.32,chalk)
          panel(length/2,length,18.97,19.19,.33,.38,0x829396)
        }
        if(i===4)continue
        const [u,v]=roof[j],[r,t]=roof[(j+1)%roof.length],w=Math.hypot(r-u,t-v)
        const attic=kit.wall(r,t,(u-r)/w,(v-t)/w)
        for(let k=0;k<count;k++)attic.panel((k+.5)*w/count,.21,top,height-.48,.16,.22,chalk)
      }
    }
    const trim=kit.flush('Tornit – parvekkeet',930,'wall')
    trim.computeBoundingSphere()
    return trim
  }
  let trim=stream?undefined:balconies()

  // Four retail islands leave Kalasatamankatu open at street level.
  const shops:Plan[][]=[
    [[20,-68],[87,-68],[87,-41],[93,-40],[93,-3],[20,-3]],
    [[107,-38],[113,-37],[113,-68],[209,-68],[207,-3],[107,-3]],
    [[20,-3],[93,-3],[93,73],[88,73],[88,110],[63,108],[20,88]],
    [[107,-3],[206,-3],[163,71],[138,82],[136,113],[113,112],[113,77],[107,76]]
  ]
  for(const [i,p] of shops.entries()){
    const top=[26.22,25.66,13.2,14.4][i]
    // Keep occupancy on the original exterior. Behind the glazed line a
    // continuous 2.4 m recess lets displays sit inside the building.
    const inset:Plan[]=i%2===0?p.map(([x,z])=>[x===20?22.4:x,z===-68?-65.6:z]):p
    if(extended&&i===2)inset.splice(0,1,[22.4,-2.12],[65,-2.12],[65,-3])
    const opening=(plan:Plan[]):Plan[]=>extended&&i===0?
      [...plan.slice(0,-1),[65,plan.at(-1)![1]],[65,-30],[plan[0][0],-30]]:plan
    const foot=opening([...inset])
    const mezzanine=opening([...inset])
    if(extended){
      if(i===0){
        foot.splice(4,2,[93,-21.55],[65,-21.55])
        box(65,-16.45,28,13.45,-1,8.35,glass,retail)
      }
      if(i===2)mezzanine.splice(0,4,[22.4,-2.12],[22.87,-2.12],[22.87,10.15],[93,10.15])
      if(i===3){
        foot.push([107,52.15],[136.4,52.15],[136.4,38.85],[107,38.85])
        mezzanine.push([107,52.15],[136.4,52.15],[136.4,38.85],[132.15,38.85],[132.15,3.85],[107,3.85])
      }
    }
    const split=extended&&(i===2||i===3)
    prism(foot,-1,split?7.81:8.35,glass,retail)
    solids[solids.length-1]=[p,-1,8.35]
    if(split)prism(mezzanine,7.81,8.35,glass,retail)
    prism(mezzanine,8.35,8.8,steel)
    prism(mezzanine,8.8,10.45,bronze,screen)
    // The upper walls stop at the two elevated corridors. Intersect the
    // oblique east face with the cut instead of pulling the corner south.
    const trimmed:Plan[]=i<2?p.map(([x,z])=>[x,Math.min(z,-22.14)]):
      p.map(([x,z])=>[x===206?southCorner:x,Math.max(z,35)])
    if(extended&&i===3){
      trimmed.splice(0,1,[136.4,35])
      trimmed.push([107,52.15],[136.4,52.15])
    }
    if(i<2){
      prism(opening(trimmed),10.45,14.4,bronze,screen)
      prism(opening(trimmed),14.4,top,stone,office,0x93978a)
    }else prism(trimmed,10.45,top,bronze,screen,0x93978a)
  }
  if(extended)box(20,-30,45,7.86,17.87,26.22,stone,office,0x93978a)
  // Start at the copper coping, including both Kalasatamankatu returns.
  // The southwest wing steps up on a distinct footprint at its south end.
  prism([[20,35],[87,35],[87,73],[63,73],[63,87],[20,87]],13.2,22.8,stone,screen,0xc4b49e)
  for(const [x,z,w,d,h] of [[63,73,25,34,29.2],[113,77,23,35,30],[141,35,22,33,30]]){
    box(x,z,w,d,x<100?13.2:14.4,h,stone,x<100?screen:office,0x94988e)
  }
  const releasePark=bryga(group,kit,prism)
  porticoes(kit,extended)
  kit.flush('Bryga – katokset ja runko',610,'openEnds')
  if(streetA)solids.push([rect(-36,-24,15,22),-1,10.5])
  else{
    box(-36,-24,12.6,22,-1,10.53,glass,retail)
    solids[solids.length-1]=[rect(-36,-24,15,22),-1,10.5]
  }
  box(-36,-24,15,22,18.42,18.9,steel)
  box(-41,-17,5,8,-1,10.53,stone,screen)
  // The metro stays under its own lower sound enclosure between the two
  // pedestrian bridges, clear of the higher planted deck to the south.
  box(20,-22.14,31,18.86,17.87,18.42,steel,0,0x97a8a9)
  box(51,-19.23,156,10.44,17.55,17.89,steel,0,0x9ca9a9)
  for(const [x,z,y] of [[67,57,22.8],[68,80,29.2],[117,84,30],[144,41,30]]){
    box(x,z,11,16,y,y+.23,steel)
    for(let i=0;i<5;i++)box(x+.4,z+.4+3.1*i,10.2,2.7,y+.23,y+.65,glass,station)
  }
  // Flare the piers below the 10.44 m beams. Seat the platform bases
  // inside the metro slab without moving the boarding surface.
  for(const x of [-23,14]){
    for(const z of [1,16,31]){
      box(x,z,1.55,3,-1,10.41,stone)
      box(x-.8,z-.7,3.15,4.4,10.41,11.415,stone)
    }
  }
  // The playable platforms supply their own uninterrupted wearing surface.
  if(daylight){
    const platform=(a:number,b:number,l:number,r:number)=>prism(rect(a,l,b-a,r-l),11.88,13.3,stone,0,stone,undefined,true)
    if(streetA){
      // This aperture is outside the boarding edge and follows the stair
      // shoulder up through the native north deck's 1.39 m thick slab.
      platform(-77,-30.56,-22.55,-17.63)
      platform(-30.56,-22.95,-20.80,-17.63)
      platform(-22.95,51,-22.55,-17.63)
    }else platform(-77,51,-22.55,-17.63)
    platform(-77,51,-10.42,-5.47)
  }else for(const z of [-22.55,-10.07])box(-77,z,128,4.6,11.88,13.25,stone)
  // Skylights above the two platforms flank a solid acoustic ceiling.
  box(-77,-18.27,97,8.52,17.87,18.42,0x8c9393)
  for(const z of [-22.95,-9.75])box(-77,z,97,4.68,17.89,18.02,0x9ab3bb,light)
  for(const x of [-68,-48,14])box(x,-16,1.8,5,-1,10.53,stone)
  const metroShell=batch('Kauppakeskus ja Bryga')
  const decks=passages(group,streetA,southLift,extended)

  arcade(kit,facet,streetA,extended)
  batch('REDI – taitetut kirjaimet',560)
  const beforeStation=group.children.length
  stationDetail(kit,daylight,streetA,streetA&&northLift,streetA&&southLift,extended)
  const metroNear=Object.freeze(group.children.slice(beforeStation))
  const detail=kit.finish()

  const near:{mesh:T.Mesh,sphere:T.Sphere,range:number,counts?:number[]}[]=[]
  for(const mesh of group.children){
    if(!(mesh instanceof T.Mesh))continue
    const {range,counts}=mesh.userData
    if(!Number.isFinite(range))continue
    const bounds=mesh instanceof T.InstancedMesh?mesh:mesh.geometry
    bounds.computeBoundingSphere()
    if(bounds.boundingSphere)near.push({mesh,sphere:bounds.boundingSphere,range,counts})
  }
  const result={group,update(ctx:{night:number},camera?:{position:{x:number,z:number}}){
    night.value=ctx.night
    detail.update()
    const eye=camera?.position
    if(eye){
      const dx=eye.x-1742,dz=eye.z+1942,u=C*dx+S*dz,v=C*dz-S*dx
      if(stream){
        const distance=Math.hypot(u-70,v)
        if(!trim&&distance<1190){
          trim=balconies()
          trim.updateMatrixWorld(true)
        }else if(trim&&distance>1380){
          trim.removeFromParent()
          trim.geometry.dispose()
          trim.dispose()
          trim=undefined
        }
        if(trim?.boundingSphere){
          const d=Math.hypot(u-trim.boundingSphere.center.x,v-trim.boundingSphere.center.z)-trim.boundingSphere.radius
          trim.visible=d<930
          trim.count=trim.userData.counts[d>240?0:d>90?1:2]
        }
      }
      for(const {mesh,sphere:{center,radius},range,counts} of near){
        const distance=Math.hypot(u-center.x,v-center.z)-radius
        mesh.visible=distance<range
        if(counts&&mesh instanceof T.InstancedMesh)mesh.count=counts[distance>240?0:distance>90?1:2]
      }
    }
  },blocks(x:number,z:number,y=4){
    const dx=x-1742,dz=z+1942,u=C*dx+S*dz,v=C*dz-S*dx
    if(u< -79||u>215||v< -74||v>114)return false
    return solids.some(([p,lo,hi])=>y>=lo&&y<hi&&contains(p,u,v))
  },dispose(){
    for(const m of group.children){
      if(m instanceof T.InstancedMesh)m.dispose()
      if(m instanceof T.Mesh)m.geometry.dispose()
    }
    releasePark()
    authoredMetro.delete(result)
    decks.dispose()
    detail.dispose()
    mat.dispose()
  }}
  // Record the already-built original rail, structural shell, and station
  // detail batches. The two visual tiers are never alternative scene roots.
  if(daylight&&streetA&&metroNear.length)
    authoredMetro.set(result,Object.freeze({root:group,rail:decks.mesh,far:metroShell,near:metroNear}))
  return result
}
