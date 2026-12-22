import {type Group,Mesh,MeshBasicMaterial} from 'three'
import {model,species} from '../../../town/flora/trees.js'
import {random} from '../../../town/flora/atlas.js'
import {paint} from '../../parts/platforms/finishes.js'
import type {Tile} from '../../../town/ground/spatial.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'

export const campusRoofs=['bhsy103336794Y','bhsy1033367950']
const x0=-6684.32,z0=-1636.27,dx=-.9200008,dz=.39191648
const sill=8.49,inset=.21,left=.5667,right=25.47,crown=13.68,rise=5.57,lean=2.65
const width=25.924,tip=17.82,depth=15.23,concreteEnd=28.906
const along=(x:number,z:number)=>(x-x0)*dx+(z-z0)*dz
const inside=(x:number,z:number)=>(z-z0)*dx-(x-x0)*dz
const project=([u,y,v]:Point):Point=>[x0+u*dx-v*dz,y,z0+u*dz+v*dx]

export const windowEnd=(right-left)/(concreteEnd-left)
export function windowExtension({x,z,bearing}:{x:number;z:number;bearing:number}){
  return (inside(x,z)-inset)/(Math.sin(bearing)*dx-Math.cos(bearing)*dz)
}

export function windowSection(p:{x:number;z:number;bearing:number}){
  const u=along(p.x,p.z),s=Math.sin(p.bearing),c=Math.cos(p.bearing)
  const normal=s*dx-c*dz,drift=(c*dx+s*dz)*lean/normal
  const peak=Math.max(0,Math.min((u-left)/(crown-left-drift),(right-u)/(right-crown+drift)))
  const taper=Math.max(0,(u-right)/(concreteEnd-right))
  const wall=sill-(sill-3.68)*taper
  return {wall,overhang:lean*peak/normal,height:wall+rise*peak}
}

export function skylightCut(x?:number,z?:number,size=0){
  if(x!==undefined&&z!==undefined&&(x> -6684||x+size< -6709||z> -1626||z+size< -1644))return ''
  return `{vec2 q=worldPos.xz-vec2(${x0},${z0});
    float u=dot(q,vec2(${dx},${dz})),v=dot(q,vec2(${-dz},${dx}));
    if(v>0.0&&u>v*${tip/depth}&&u<${width}-v*${(width-tip)/depth})discard;}`
}

export function fitSkylightTile(tile:Tile){
  if(tile.key!=='-35_-9')return tile
  const h=tile.h.slice()
  for(let x=-6711;x<=-6681;x++)for(let z=-1645;z<=-1622;z++){
    const u=along(x,z),v=inside(x,z)
    if(v< -3||u<v*tip/depth-2.5||u>width-v*(width-tip)/depth+2.5)continue
    const i=x-tile.x+(z-tile.z)*193
    h[i]=Math.min(h[i],Math.round(799+u+Math.max(0,v)*.92))
  }
  return {...tile,h}
}

function plantRoom(group:Group){
  const sheet=typeof document==='undefined'?undefined:paint(512,512,c=>{
    const r=random(7950)
    c.fillStyle='#fffcf8';c.fillRect(0,0,512,512)
    for(let i=0;i<4700;i++){
      c.fillStyle=i%4?'#48220d0d':'#93462114'
      c.fillRect(r()*512,r()*550-50,1+r()**4*18,1+r()**2*96)
    }
  })
  const b=new Batch(project,sheet,undefined,([u,y,v])=>[(u-v)/6,(y-7.8)/6])
  const corners=[[27.24,.13,13.07],[47.49,.14,13.88],[40.2,13.65,14.55],[17.23,18.82,13.02]]
  const roof=corners.map(([u,v,y]):Point=>[u,y,v])
  b.quad(roof[0],roof[1],roof[2],roof[3],0x725244)
  for(const [i,[u,v,y]] of corners.entries()){
    const [x,z,h]=corners[(i+1)%4],n=Math.ceil(Math.hypot(x-u,z-v)/3.45)
    const panel=(a:number,l:number):Point=>[u+a*(x-u),7.8+l*(y+(h-y)*a-7.8),v+a*(z-v)]
    for(let j=0;j<n;j++)for(let k=0;k<5;k++){
      const l=j/n,r=(j+1)/n,f=k/5,t=(k+1)/5,glow=.43+.19*Math.sin(j+3*i)**2+.085*k
      const vent=i===0&&k===2&&j===0||i===3&&k===1&&j===n-1
      b.quad(panel(l,f),panel(r,f),panel(r,t),panel(l,t),0xa96343,
        [glow*.84,glow*.97,glow+.054,glow+.091])
      const edge=(a:number,l:number)=>{
        const p=panel(a,l)
        p[0]+=(z-v)*.0006;p[2]-=(x-u)*.0006
        return p
      }
      b.quad(edge(l,f),edge(l+.018/n,f),edge(l+.018/n,t),edge(l,t),0x6a3622)
      b.quad(edge(l,t),edge(r,t),edge(r,t-.0034),edge(l,t-.0034),0x6a3622)
      if(!vent)continue
      const a=l+.37/n,e=l+.79/n
      b.quad(edge(a,f),edge(e,f),edge(e,t),edge(a,t),0x211c1a)
      for(let m=0;m<17;m++){
        const w=t-m*.0115
        b.quad(edge(a,w),edge(e,w),edge(e,w-.0034),edge(a,w-.0034),0x633e31)
      }
    }
  }
  const done=b.finish(group)
  return ()=>{done();sheet?.dispose()}
}

export function reflectLindens(group:Group,pavilion=false){
  const window=group.children.at(-1)
  if(typeof document==='undefined'||!(window instanceof Mesh&&window.material instanceof MeshBasicMaterial))return
  const {limbs,cards}=model(species.indexOf('linden'))
  const leaves=paint(512,512,c=>{
    c.lineCap='round'
    c.strokeStyle='#322e27'
    for(const [a,b,w] of limbs){
      c.lineWidth=Math.max(.65,w*760)
      c.beginPath();c.moveTo(256+500*a.x,510-500*a.y);c.lineTo(256+500*b.x,510-500*b.y);c.stroke()
    }
    const r=random(315)
    for(const {p,w,h,angle} of cards){
      c.fillStyle=r()<.5?'#263731':'#34453d'
      for(let j=0;j<90;j++){
        c.beginPath()
        c.ellipse(256+500*(p.x+w*(r()-.5)),510-500*(p.y+h*(r()-.5)),.82+r()*2,1.8+r()*4,angle,0,Math.PI*2)
        c.fill()
      }
    }
  })
  const shaderBody=pavilion?`
    bool end=glazing.z>35.48+.129*glazing.x;
    vec3 n=end?normalize(vec3(-.129,0.,1.)):glazing.z<-.01&&abs(glazing.x)<3.27?vec3(0.,0.,-1.):vec3(1.,0.,0.);
    vec3 dir=normalize(sight);
    float incidence=dot(n,dir);
    if(incidence<0.){
      vec3 mirror=reflect(dir,n);
      vec3 shade=mix(vec3(.015,.019,.027),vec3(.18,.28,.39),smoothstep(.06,.68,mirror.y));
      vec3 facade=glazing+mirror*((47.58+.128*glazing.x-glazing.z)/max(.002,mirror.z-.128*mirror.x));
      if(facade.x< -6.83&&facade.x> -31.4&&facade.y<10.65&&mirror.z>.0){
        vec2 st=fract(facade.xy/vec2(1.82,3.54));
        float window=step(.16,st.x)*step(st.x,.84)*step(.27,st.y)*step(st.y,.78);
        shade=mix(vec3(.104,.043,.028),vec3(.021,.028,.034),window);
      }
      vec3 p=glazing+mirror*(end?(54.-glazing.z)/max(.002,mirror.z):(21.-glazing.x)/max(.002,mirror.x));
      float a=end?p.x:p.z;
      float trees=end?step(-5.,a)*step(a,9.):step(15.,a)*step(a,49.);
      vec4 leaves=texture2D(campusLeaves,vec2(fract((a-1.6)/13.7),p.y/14.3));
      shade=mix(shade,leaves.rgb,leaves.a*trees*step(.0,p.y)*step(p.y,14.3));
      outgoingLight=shade;
      diffuseColor.a=.61+.25*pow(1.+incidence,2.);
    }else{
      diffuseColor.a=.09+.17*pow(1.-incidence,2.);
    }`:`
    vec3 n=normalize(vec3(0.,${lean},-${rise}));
    vec3 dir=normalize(sight);
    float incidence=dot(n,dir);
    if(incidence<0.){
      vec3 mirror=reflect(dir,n);
      vec2 p=glazing.xy+mirror.xy*(glazing.z+7.37)/max(.001,-mirror.z);
      float row=floor(p.x/10.25+.5);
      float tree=mix(9.8,12.5,smoothstep(1.0,2.0,row));
      vec2 uv=vec2((p.x-row*10.25)/tree+.5,(p.y-8.2)/tree);
      vec4 branches=texture2D(campusLeaves,uv);
      float canopy=step(0.,uv.y)*step(uv.y,1.)*step(.0,-mirror.z)*step(abs(uv.x-.5),.5);
      vec3 sky=mix(vec3(.026,.049,.062),vec3(.23,.33,.41),smoothstep(.18,.95,mirror.y));
      outgoingLight=mix(sky,branches.rgb,branches.a*canopy);
      diffuseColor.a=.68+.148*pow(1.+incidence,2.)+.121*canopy;
    }else{
      diffuseColor.a=.16+.18*pow(1.-incidence,2.);
    }`
  window.material.customProgramCacheKey=()=>shaderBody
  window.material.onBeforeCompile=shader=>{
    shader.uniforms.campusLeaves={value:leaves}
    const vars='varying vec3 sight,glazing;\n'
    shader.vertexShader=vars+shader.vertexShader.replace('#include <begin_vertex>',pavilion?`
      #include <begin_vertex>
      sight=position+modelViewMatrix[3].xyz*mat3(modelViewMatrix);
      glazing=position;`:`
      #include <begin_vertex>
      vec2 axis=vec2(${dx},${dz});
      vec3 delta=position+modelViewMatrix[3].xyz*mat3(modelViewMatrix);
      sight=vec3(dot(delta.xz,axis),delta.y,dot(delta.zx,axis*vec2(1.,-1.)));
      vec3 p=position-vec3(${x0},0.,${z0});
      glazing=vec3(dot(p.xz,axis),p.y,dot(p.zx,axis*vec2(1.,-1.)));`)
    shader.fragmentShader=vars+'uniform sampler2D campusLeaves;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',shaderBody+'\n#include <opaque_fragment>')
  }
  return leaves
}

export function campusSkylight(group:Group){
  const frame=new Batch(project),glass=new Batch(project)
  const room=plantRoom(group)
  const pane=(u:number,t:number,offset=0):Point=>[u,sill+rise*t,inset+lean*t+offset]
  const top=(u:number)=>Math.min((u-left)/(crown-left),(right-u)/(right-crown))
  const foot:Point=[tip,8.52,depth],peak=pane(crown,1)
  frame.box(width/2,7.63,.085,width,.86,.27,0xa29988)
  frame.box(width/2,8.28,.085,width,.012,.29,0x6b685e)
  frame.box(width/2,sill-.022,.11,width,.078,.36,0xc0c3bc)
  for(let i=1;i<15;i++)frame.box(i*width/15,7.94,-.053,.014,.53,.012,0x615c52)
  for(const [start,end] of [[left,crown],[right,crown]]){
    const edge=start===left?0:width
    const a=pane(start,0),b:Point=[edge,sill,0]
    frame.quad(b,foot,peak,a,0x51392f,[.74,.61,1.3,1])
    frame.quad([edge,7.59,0],[tip,7.59,depth],foot,b,0x786357)
    frame.quad([edge,7.68,0],b,a,[start,7.68,inset],0x62544b)
    const side=(u:number,d:number,dy=0):Point=>[u,sill+rise*top(u)+dy,inset+lean*top(u)+d]
    frame.quad(side(start,-.12),side(end,-.12),side(end,-.12,.18),side(start,-.12,.18),0xbfc6bf)
    frame.quad(side(start,-.12,.18),side(end,-.12,.18),side(end,.17,.18),side(start,.17,.18),0xe6e1d7)
    frame.quad(side(start,-.12),side(end,-.12),side(end,.17),side(start,.17),0x393431)
    const n=7
    for(let i=0;i<n;i++){
      const u=start+(end-start)*i/n,v=start+(end-start)*(i+1)/n,l=i/n,h=(i+1)/n
      const shade=.79+.08*Math.sin(i+start)
      glass.quad(pane(u,0),pane(v,0),pane(v,h),pane(u,l),0x7db0c5,[.41,.4,shade+.42,shade+.42])
      if(i===n-1&&edge)continue
      const rail=(t:number,w:number,d:number)=>pane(v+w,t,d)
      for(const d of [-.013,.028]){
        frame.quad(rail(0,-.021,d),rail(0,.021,d),rail(h,.021,d),rail(h,-.021,d),d>0?0x778389:0x242a2d)
      }
      for(const w of [-.016,.016])frame.quad(rail(0,w,-.013),rail(h,w,-.013),rail(h,w,.058),rail(0,w,.058),0x485159)
      for(let j=1;j<=4&&j*.2<h-.04;j++){
        const t=j*.2
        frame.box(v,sill+rise*t-.025,inset+lean*t+.067,.209,.05,.05,0x41494b)
        for(const k of [-1,1])frame.box(v+.093*k,sill+rise*t-.026,inset+lean*t+.029,.05,.052,.1,0x909597)
      }
    }
  }
  for(const t of [.4,.8]){
    const a=left+(crown-left)*t,b=right+(crown-right)*t
    frame.quad(pane(a,t,-.009),pane(b,t,-.009),pane(b,t+.004,-.009),pane(a,t+.004,-.009),0x454f51)
  }
  const done=frame.finish(group),clear=glass.finish(group,.33)
  const leaves=reflectLindens(group)
  return ()=>{room();done();clear();leaves?.dispose()}
}
