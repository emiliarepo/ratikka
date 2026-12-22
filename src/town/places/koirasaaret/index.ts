// Optional cell detail for the reclamation site at Koirasaaret.
import {finite,list,record} from '../../../core/rc.js'
import {Batch,linePose,paint,xyz} from '../../../render/mesh.js'
import type {LinePose,Point} from '../../../render/mesh.js'

type Kind = 'rock'|'rail'|'mesh'|'barrier'|'box'|'hut'|'stake'|'digger'|'pipes'|'sign'|'van'
type Item = [kind:Kind,x:number,y:number,z:number,yaw:number,span:number,rise:number,id:string]
function item(row:unknown):row is Item{
  if(!list(row)||row.length!==8)return false
  const [kind,x,y,z,yaw,span,rise,id]=row
  return (kind==='rock'||kind==='rail'||kind==='mesh'||kind==='barrier'||kind==='box'||
    kind==='hut'||kind==='stake'||kind==='digger'||kind==='pipes'||kind==='sign'||kind==='van')&&
    finite(x)&&x>=3700&&x<=4050&&finite(y)&&Math.abs(y)<30&&finite(z)&&z>=553&&z<=948&&
    finite(yaw)&&Math.abs(yaw)<=2*Math.PI&&finite(span)&&span>.05&&span<=15&&
    finite(rise)&&Math.abs(rise)<=5&&typeof id==='string'&&id.length>0
}

const charcoal=0x303a3e, steel=0x788589, zinc=0xb1baba, concrete=0xa69e90
const ivory=0xeee8db, amber=0xe7a329, vermilion=0xc54c29, glass=0x334955
const granite=[0x86817e,0x948e86,0x857578,0x847f78,0x696b6b,0xb0a195,0x766c66,0x918989]

// Fractured, sheared faces. Sink the heel through the graded embankment.
function stone(m:Batch,p:LinePose,r:number,h:number,n:number){
  const tone=granite[n%granite.length]
  const top:Point[]=[],foot:Point[]=[]
  for(let i=0;i<5;i++){
    const t=i*Math.PI*.4, x=Math.cos(t)*r, z=Math.sin(t)*r*.77
    foot.push(xyz(p,x,-.97*h,z))
    top.push(xyz(p,x*(.46+.055*((n+i)%6))+.13*r,h*(.63+.08*((n+3*i)%5)),z*.65))
  }
  for(let i=0;i<5;i++){
    const j=(i+1)%5
    m.quad(foot[i],foot[j],top[j],top[i],tone)
  }
  m.quad(top[0],top[1],top[2],top[3],tone)
  const start=m.p.length/3
  for(const i of [0,3,4])m.vertex(top[i],tone)
  m.i.push(start,start+1,start+2)
}

function fence(m:Batch,p:LinePose,span:number,rise:number,kind:'mesh'|'barrier'|'rail',n:number,near:boolean){
  const at=(x:number,y:number,z:number)=>xyz(p,x,y+rise*z/span,z)
  if(kind==='barrier'){
    for(const side of [-1,1]){
      const a=side*.27,b=side*.125
      m.quad(at(a,-.12,0),at(a,-.12,span),at(b,.54,span),at(b,.54,0),concrete)
      m.quad(at(b,.54,0),at(b,.54,span),at(b,.82,span),at(b,.82,0),ivory)
      for(let j=0;j<4;j++){
        const d=span*(j+.08)/4,dx=b+side*.004
        m.quad(at(dx,.54,d),at(dx,.54,d+.33),at(dx,.82,d+.57),at(dx,.82,d+.24),vermilion)
      }
    }
    m.quad(at(-.125,.82,0),at(.125,.82,0),at(.125,.82,span),at(-.125,.82,span),concrete)
    for(const z of [0,span]){
      m.quad(at(-.27,-.12,z),at(.27,-.12,z),at(.125,.82,z),at(-.125,.82,z),steel)
    }
    return
  }
  const sea=kind==='rail',height=sea?1.12:2.03
  const ink=sea?0x49585b:steel
  m.post(at(0,-.17,0),sea?.052:.036,height+.2,ink,undefined,5)
  m.beam(at(0,height,0),at(0,height,span),.071,.067,sea?0x899796:zinc)
  m.beam(at(0,.15,0),at(0,.15,span),.047,.048,ink)
  if(sea){
    for(const h of [.46,.79])m.wire(at(0,h,0),at(0,h,span),.014,ink)
    if(near)m.axis(p,0,.043,0,.21,.115,.21,steel)
  }else{
    m.axis(p,0,.05,0,.65,.19,.228,charcoal)
    for(const h of [.6,1.05,1.5])m.wire(at(0,h,0),at(0,h,span),.012,ink)
    if(near)for(let j=1;j<12;j++){
      const d=j*span/12
      m.quad(at(0,.15,d-.009),at(0,height,d-.009),at(0,height,d+.009),at(0,.15,d+.009),ink)
    }
    if(n%7===0){
      const z=span*.5,y=1.38+rise*.5
      m.axis(p,0,y,z,.052,.57,.86,0x225b75)
      for(const side of [-1,1]){
        m.axis(p,.029*side,y+.18,z,.012,.09,.75,ivory)
        for(let i=0;i<3;i++)m.axis(p,.029*side,y-.12,z+.215*(i-1),.012,.125,.13,amber)
      }
    }
  }
}

function crossing(m:Batch,p:LinePose){
  m.post(xyz(p,0,-.12),.043,2.77,zinc)
  m.axis(p,0,2.54,0,.68,.68,.068,ivory)
  for(const d of [-1,1]){
    m.axis(p,0,2.54,.038*d,.63,.63,.012,0x19578e)
    const at=(x:number,y:number,dz=.047)=>xyz(p,x*d,2.54+y,dz*d)
    m.quad(at(-.29,-.21),at(.29,-.21),at(.013,.263),at(-.013,.263),ivory)
    m.axis(p,0,2.626,.054*d,.052,.054,.012,charcoal)
    m.beam(at(0,.05,.058),at(-.025,-.054,.058),.034,.05,charcoal)
    for(const j of [-1,1]){
      m.beam(at(-.02,-.04,.058),at(.099*j,-.14,.058),.025,.027,charcoal)
      m.beam(at(.005,.024,.058),at(.093*j,-.042,.058),.018,.02,charcoal)
    }
    for(let i=-2;i<=2;i++)m.axis(p,.09*i,2.361,.055*d,.057,.024,.01,charcoal)
  }
}

function brace(m:Batch,p:LinePose){
  for(const side of [-1,1]){
    m.post(xyz(p,0,-.07,side*.57),.048,1.75,0xb18759,.043,6)
    m.axis(p,0,1.34,.31*side,.074,.073,.64,0x45534b)
  }
  m.axis(p,0,1.56,0,.079,.095,1.27,0xd1ab77)
  for(const side of [-1,1]){
    m.axis(p,side*.72,.025,0,.086,.085,1.53,steel)
    m.axis(p,0,.025,side*.72,1.35,.085,.086,steel)
  }
}

function cabin(m:Batch,p:LinePose,d:number,w:number,hut:boolean,n:number,near:boolean){
  const body=hut?0xe1ded2:[0x37657b,0x99624c,0x39716d][n%3]
  const trim=hut?0x2a5b74:charcoal
  m.axis(p,0,.08,0,w-.17,.9,d-.22,charcoal)
  m.axis(p,0,1.54,0,w,2.77,d,body)
  m.axis(p,0,2.98,0,w+.12,.14,d+.1,trim)
  for(const side of [-1,1]){
    const x=side*(w*.5+.021)
    m.axis(p,x,.33,0,.095,.15,d,trim)
    for(const end of [-1,1])m.axis(p,x,1.61,end*(d*.5-.045),.1,2.65,.105,trim)
    if(hut){
      for(let j=0;j<3;j++){
        const z=d*(j-1)/3.45
        if(j===0){
          m.axis(p,x,1.42,z,.115,2.24,1.15,trim)
          m.axis(p,x*1.04,1.89,z,.035,.92,.78,glass)
          m.axis(p,x, .144,z,.8,.36,1.29,concrete)
        }else{
          m.axis(p,x,1.8,z,.097,1.38,1.73,zinc)
          m.axis(p,x+side*.055,1.8,z,.033,1.21,1.55,glass)
          m.axis(p,x+side*.08,1.8,z,.049,1.26,.068,ivory)
          m.axis(p,x+side*.076,1.15,z,.15,.062,1.79,ivory)
        }
      }
    }else if(near){
      for(let i=1;i<19;i++)m.axis(p,x,1.62,d*(i/19-.5),.09,2.46,.125,body)
      for(const u of [-.89,-.21,.21,.89])m.axis(p,u,1.58,d*side*.501,.046,2.43,.074,zinc)
    }
  }
}

function excavator(m:Batch,p:LinePose,near:boolean){
  for(const side of [-1,1]){
    const x=side*1.1
    m.axis(p,x,.36,0,.79,1.03,4.52,charcoal)
    m.axis(p,x+side*.397,.4,0,.05,.52,3.98,steel)
    if(near)for(let j=-5;j<=5;j++)m.axis(p,x,.85,j*.39,.82,.127,.1,0x4e5050)
  }
  m.post(xyz(p,0,.85),1.31,.37,steel)
  m.axis(p,0,1.76,-.46,3.08,1.22,3.82,amber)
  m.axis(p,0,1.61,-2.39,3.1,.38,.09,charcoal)
  m.axis(p,-.88,2.66,.47,1.2,1.95,1.96,charcoal)
  m.axis(p,-.88,2.92,.47,1.24,1.31,1.99,glass)
  m.axis(p,-.88,3.62,.47,1.31,.13,2.1,ivory)
  for(const z of [-.47,.72,1.44])m.axis(p,-.88,2.95,z,1.29,1.32,.08,charcoal)
  m.post(xyz(p,-.91,3.68,.17),.12,.176,vermilion)
  for(let i=0;i<6;i++)m.axis(p,1.55,2.03,-.33-.19*i,.042,.38,.09,charcoal)
  const arm=(h:number,z:number)=>xyz(p,.59,h,z)
  const a=arm(1.63,.69),b=arm(4.87,2.1),c=arm(4.1,5.23),d=arm(.88,4.44)
  m.beam(a,b,.715,.78,amber)
  m.beam(b,c,.62,.65,amber)
  m.beam(c,d,.45,.57,amber)
  m.beam(arm(5.33,2.2),arm(4.74,5.39),.17,.17,steel)
  m.beam(arm(1.47,1.95),arm(3.43,2),.23,.23,charcoal)
  m.beam(arm(3.43,2),b,.14,.14,zinc)
  m.beam(d,arm(.19,3.5),1.21,.31,0x574b3e)
  m.beam(d,arm(.17,4.83),1.21,.35,0x716356)
}

function van(m:Batch,p:LinePose,n:number,near:boolean){
  const paint=[ivory,0xcacdd0,0x40546a,0x803e32,ivory,0x616664][n%6]
  m.axis(p,0,.69,0,1.98,.93,5.08,paint)
  m.axis(p,0,1.55,-.84,1.97,1.28,3.37,paint)
  m.axis(p,0,1.54,1.21,1.9,1,1.29,glass)
  m.axis(p,0,2.1,1.22,1.99,.16,1.36,paint)
  m.axis(p,0,.96,2.54,1.15,.42,.051,charcoal)
  for(const side of [-1,1]){
    m.axis(p,0,.39,side*2.52,2.02,.27,.12,charcoal)
    m.axis(p,.75*side,.94,2.54,.4,.21,.062,ivory)
    m.axis(p,.87*side,1.3,-2.54,.16,.71,.062,vermilion)
    m.axis(p,.96*side,1.57,1.76,.086,1,.092,paint)
    if(near){
      m.axis(p,.99*side,1.77,-.88,.047,.07,2.82,zinc)
      m.axis(p,1.05*side,1.24,1.59,.195,.28,.155,charcoal)
    }
    for(const z of [-1.6,1.6]){
      const x=.91*side
      m.axis(p,x,.28,z,.22,.79,.74,charcoal)
      if(near)m.axis(p,1.03*side,.31,z,.052,.36,.36,zinc)
    }
  }
}

function pipes(m:Batch,p:LinePose,d:number){
  for(let j=0;j<3;j++)for(let i=0;i<3-j;i++){
    const x=(i-1+j*.5)*.8,y=.49+.69*j
    for(let k=0;k<8;k++){
      const at=(u:number,z:number)=>xyz(p,x+.4*Math.cos(u*Math.PI/4),y+.4*Math.sin(u*Math.PI/4),z)
      const mid=d/2-.17
      m.quad(at(k,-mid),at(k+1,-mid),at(k+1,mid),at(k,mid),0x526067)
      for(const end of [-1,1])m.quad(at(k,end*d/2),at(k+1,end*d/2),
        at(k+1,end*(d/2-.17)),at(k,end*(d/2-.17)),0x98603f)
    }
  }
  for(const z of [-1.9,1.9])m.axis(p,0,-.03,z,2.7,.32,.19,0xa48a63)
}

export function createNiemi(){
  const mat=paint(),snow={value:0}
  // One material per kit. Keep weathering fixed in world metres as cells
  // switch detail, with wet feet on the granite and snow on top faces.
  mat.onBeforeCompile=shader=>{
    shader.uniforms.niemiSnow=snow
    shader.vertexShader='varying vec3 sitePos; varying float cap;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nsitePos=position; cap=abs(normal.y);')
    shader.fragmentShader=`
      varying vec3 sitePos;
      varying float cap;
      uniform float niemiSnow;
      float speck(vec3 p){
        vec3 a=fract(p*vec3(.1031,.1030,.0973));
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
      // Blend the corners of each cell, or posts and fences turn into checkers.
      float fleck(vec3 p){
        vec3 i=floor(p),f=smoothstep(0.,1.,p-i);
        vec2 e=vec2(0.,1.);
        vec4 low=vec4(speck(i),speck(i+e.yxx),speck(i+e.xyx),speck(i+e.yyx));
        vec4 high=vec4(speck(i+e.xxy),speck(i+e.yxy),speck(i+e.xyy),speck(i+1.));
        vec4 z=mix(low,high,f.z);
        return mix(mix(z.x,z.y,f.x),mix(z.z,z.w,f.x),f.y);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float stepM=length(fwidth(sitePos));
      float fine=(fleck(sitePos*39.)-.5)*(1.-smoothstep(.012,.065,stepM));
      float rough=(fleck(sitePos*6.)-.5)*(1.-smoothstep(.05,.26,stepM));
      float dry=smoothstep(.22,.85,sitePos.y+.08*rough);
      diffuseColor.rgb*=1.+.32*fine+.12*rough;
      diffuseColor.rgb*=mix(vec3(.33,.39,.38),vec3(1.),dry);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.73,.79,.85),
        niemiSnow*dry*smoothstep(.56,.98,cap)*(.79+.13*rough));
    `)
  }
  return {
    makeTile(tile:unknown,level:number){
      if(!record(tile)||tile.niemi===undefined)return null
      if(!list(tile.niemi))throw Error('Bad Koirasaaret scenery')
      const m=new Batch(),near=level===0
      for(const row of tile.niemi){
        if(!item(row))throw Error('Bad Koirasaaret item')
        const [kind,x,y,z,yaw,span,rise]=row
        const n=Math.abs(Math.round(x*117+z*79))
        const p=linePose(x,y,z,yaw)
        if(kind==='rock'){
          if(level<2||n%3===0)stone(m,p,span,rise,n)
        }else if(kind==='box'||kind==='hut')cabin(m,p,span,rise,kind==='hut',n,near)
        else if(kind==='digger')excavator(m,p,near)
        else if(level<2){
          if(kind==='van')van(m,p,n,near)
          else if(kind==='sign')crossing(m,p)
          else if(kind==='stake')brace(m,p)
          else if(kind==='pipes')pipes(m,p,span)
          else fence(m,p,span,rise,kind,n,near)
        }
      }
      return m.mesh(mat,'Koirasaaret',near)
    },
    update(ctx:{season:string}){snow.value=ctx.season==='winter'?1:0},
    dispose(){mat.dispose()}
  }
}
