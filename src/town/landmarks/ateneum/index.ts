import {normalSteps} from '../../../render/panels.js'
import {complete} from '../../../core/works.js'
import * as T from 'three'
type Point = readonly [x:number,y:number,z:number,gain?:number]
type Profile = readonly [height:number,radius:number,offset?:number]

export const replacedIds=['b739940']

// Local +x points along the square towards Mikonkatu. Depth runs into the museum.
// The origin is the north gable ridge projected down to N2000 zero.
export function createAteneum(){return complete(ateneumSteps())}
export function* ateneumSteps(){
  const group=new T.Group()
  group.name='Ateneum · Kaivokatu'
  group.position.set(-105.62,0,-43.35)
  group.rotation.y=.046
  const plaster=0xefdab6,stone=0xfff1d2,marble=0xfff1d8,shade=0xb09880
  const granite=0xaa9e98,base=0x867f7c,clay=0xc48465,red=0x814c3c
  const slate=0x758591,seam=0x52636d,bronze=0x503b34,gold=0xeeb66a
  const solid: number[]=[],bright: number[]=[],dim: number[]=[],color=new T.Color()
  let batch=solid,ox=0,oz=0,dx=1,dz=0
  function wall(x: number,z: number,u: number,v: number){ox=x;oz=z;dx=u;dz=v}
  function face(c: number,a: Point,b: Point,d: Point,e?: Point){
    color.setHex(c)
    for(const [x,y,z,gain=1] of e?[a,b,d,a,d,e]:[a,b,d])
      batch.push(ox+x*dx-z*dz,y,oz+x*dz+z*dx,color.r*gain,color.g*gain,color.b*gain)
  }
  function panel(x: number,w: number,y: number,h: number,z: number,c: number){
    const l=x-w/2,r=x+w/2
    face(c,[l,y,z],[l,h,z],[r,h,z],[r,y,z])
  }
  // An open-backed projection, from front plane z to the supporting wall at t.
  function block(x: number,w: number,y: number,h: number,z: number,t: number,c: number){
    const l=x-w/2,r=x+w/2
    panel(x,w,y,h,z,c)
    face(c,[l,y,z],[l,y,t],[l,h,t],[l,h,z])
    face(c,[r,y,t],[r,y,z],[r,h,z],[r,h,t])
    face(c,[l,h,z],[l,h,t],[r,h,t],[r,h,z])
    face(c,[l,y,t],[l,y,z],[r,y,z],[r,y,t])
  }
  function ring(x: number,y: number,r: number,h: number,z: number,b: number,c: number,start=0,end=Math.PI,n=10){
    const p=(a: number,k: number): Point=>[x+(r+k)*Math.cos(a),y+(h+k)*Math.sin(a),z]
    for(let i=0;i<n;i++){
      const a=start+(end-start)*i/n,d=start+(end-start)*(i+1)/n
      face(c,p(a,0),p(d,0),p(d,b),p(a,b))
    }
  }
  function disk(x: number,y: number,r: number,h: number,z: number,c: number){
    const p=(i: number): Point=>[x+r*Math.cos(i*Math.PI/6),y+h*Math.sin(i*Math.PI/6),z]
    for(let i=0;i<12;i++)face(c,[x,y,z],p(i+1),p(i))
  }
  function band(x: number,w: number,y: number,z: number){
    block(x,w,y,y+.18,z-.24,z,shade)
    block(x,w+.08,y+.18,y+.41,z-.43,z,stone)
    block(x,w+.1,y+.41,y+.49,z-.47,z,seam)
  }
  // Each bay is built around a hole. Both the arch soffit and the jambs
  // return to the glass plane. The portico gets a deeper reveal.
  function opening(x: number,w: number,y: number,h: number,z: number,r: number,sill: number,spring: number,rise: number,lit: boolean,large=false){
    const l=x-r,u=x+r,t=z+(large?.48:.24),c=y<4?0xe5cfad:plaster
    const a=x-w/2,b=x+w/2
    panel((a+l)/2,l-a,y,h,z,c)
    panel((b+u)/2,b-u,y,h,z,c)
    if(sill>y)panel(x,r*2,y,sill,z,c)
    for(const q of [l,u])face(shade,[q,sill,z],[q,spring,z],[q,spring,t],[q,sill,t])
    face(stone,[l,sill,z],[l,sill,t],[u,sill,t],[u,sill,z])
    const n=large?16:8
    const arc=(i: number,d: number): Point=>[x-r*Math.cos(i*Math.PI/n),spring+rise*Math.sin(i*Math.PI/n),d]
    const pane=lit?bright:dim
    batch=pane
    const tint=.86+.16*Math.cos(x*3+y)
    face(large?0x7294a4:0x55798d,[l,sill,t,.52],[l,spring,t,1.48*tint],[u,spring,t,1.3*tint],[u,sill,t,.59])
    batch=solid
    for(let i=0;i<n;i++){
      const A=arc(i,z),B=arc(i+1,z),C=arc(i,t),D=arc(i+1,t)
      face(c,A,[A[0],h,z],[B[0],h,z],B)
      face(shade,A,B,D,C)
      batch=pane
      face(0x87a9b5,[x,spring,t],D,C)
      batch=solid
    }
    const f=t-.046
    panel(x,r*2,spring-.105,spring+.025,f,bronze)
    panel(x,r*2,spring-.24,spring-.12,f,0xa5c7d4)
    for(let i=1;i<(large?8:2);i++){
      const k=i/(large?8:2)
      panel(l+2*r*k,large&&i%2===0?.14:.075,sill,spring+rise*Math.sqrt(1-(2*k-1)**2),f-.01,bronze)
    }
    panel(l+.085,.065,sill+.14,spring-.25,f,0xb6d5dc)
    panel(x,2*r,sill+(spring-sill)*.49,sill+(spring-sill)*.49+.055,f-.014,bronze)
    block(x,2*r+.39,sill-.16,sill,z-.21,z,stone)
    if(y<4){
      block(x,.31,spring+rise-.09,spring+rise+.4,z-.13,z,shade)
      return
    }
    ring(x,spring,r,rise,z-.028,.33,shade)
    ring(x,spring,r+.045,rise+.045,z-.06,.215,stone)
    for(const q of [l-.15,u+.15]){
      panel(q,.26,sill,spring,z-.05,stone)
      block(q,.41,spring-.12,spring+.04,z-.15,z,marble)
    }
    block(x,.23,spring+rise-.09,spring+rise+.33,z-.18,z,shade)
  }
  function pier(x: number,w: number,y: number,h: number,z: number){
    block(x,w,y,h,z-.14,z,stone)
    panel(x,w*.6,y+.37,h-.46,z-.15,plaster)
    block(x,w+.18,y,y+.26,z-.23,z,stone)
    block(x,w+.21,h-.35,h-.16,z-.23,z,shade)
    block(x,w+.29,h-.16,h,z-.29,z,marble)
  }
  function range(x: number,w: number,z: number,n: number,end=false){
    const step=w/n
    block(x,w,1.96,3.55,z-.14,z+.45,granite)
    block(x,w,3.55,3.8,z-.22,z,base)
    for(let i=0;i<n;i++){
      const q=x+(i+.5-n/2)*step,r=end?1.14:.76
      opening(q,step,3.8,9.45,z,r,5,7.86,.28,Math.cos(q*4)>.1)
      for(let j=0;j<7;j++){
        const span=step/2-r-.075
        for(const s of [-1,1])panel(q+s*(step-span)/2,span,4.35+j*.59,4.4+j*.59,z-.014,shade)
      }
      panel(q,step-.07,2.52,3.42,z-.16,i%2?0xa69389:0x91817b)
      panel(q,.82,2.62,3.08,z-.17,base)
      for(const y of [9.94,15.46]){
        const upper=y>14
        opening(q,step,y,upper?20.69:14.97,z,r,y+(upper?.98:.59),y+(upper?3.29:2.83),r,Math.sin(q*7+y)>-.16)
        if(upper){
          panel(q,r*2,y+.09,y+.77,z-.024,shade)
          for(let k=-2;k<=2;k++)panel(q+k*r*.36,.095,y+.11,y+.77,z-.036,stone)
        }
        if(i>0)pier(q-step/2,.36,y,y+(upper?3.29:2.83),z)
      }
      panel(q,step-.23,20.84,21.39,z-.035,clay)
      for(const k of [-1,0,1]){
        const u=q+k*step*.31
        ring(u,21.33,step*.138,.29,z-.06,.065,stone,Math.PI,2*Math.PI,6)
        block(u,.22,21.62,21.91,z-.34,z,stone)
        panel(u,.19,8.85,9.43,z-.04,shade)
      }
    }
    for(const y of [9.45,14.97,21.9])band(x,w,y,z)
    panel(x,w,20.69,21.9,z,plaster)
    for(const h of [9.45,14.97,20.56])
      face(shade,[x-w/2,h-.24,z-.016,1.44],[x-w/2,h,z-.016,.62],[x+w/2,h,z-.016,.62],[x+w/2,h-.24,z-.016,1.44])
    block(x,w,20.56,20.75,z-.22,z,stone)
    block(x,w,21.44,21.61,z-.22,z,stone)
    for(const s of [-1,1]){
      const q=x+s*(w/2-.31)
      pier(q,.55,9.94,14.97,z)
      pier(q,.55,15.46,20.55,z)
    }
  }
  // Small faceted carvings. Horizontal sections describe the folded skirts,
  // waist, shoulders and capitals, with separate arms standing off the wall.
  function carve(x: number,y: number,z: number,sections: readonly Profile[],c: number){
    const at=([h,r,u=0]: Profile,i: number): Point=>[x+u+r*Math.cos(i*Math.PI/4),y+h,z+r*Math.sin(i*Math.PI/4),.84+.16*Math.cos(i*Math.PI/4)]
    for(let j=1;j<sections.length;j++)for(let i=0;i<8;i++){
      const a=sections[j-1],b=sections[j]
      face(c,at(a,i),at(b,i),at(b,i+1),at(a,i+1))
    }
  }
  function figure(x: number,y: number,z: number){
    carve(x,y,z,[[0,.44],[.21,.47],[1.68,.29,.07],[2.12,.34],[2.45,.23],[2.95,.4],[3.09,.34],[3.18,.15],[3.35,.235],[3.62,.21],[3.7,.1]],marble)
    for(const s of [-1,1]){
      carve(x,y,z-.13,[[1.81,.06,.24*s],[2.37,.115,.47*s],[2.98,.14,.34*s],[3.06,.07,.29*s]],stone)
      face(stone,[x+s*.15,y+.18,z-.46],[x+s*.06,y+1.94,z-.31],[x+s*.29,y+.18,z-.36])
    }
    // The hem, hair and diagonal fold keep the pale figures legible in shade.
    disk(x,y+3.54,.235,.16,z-.15,shade)
    disk(x,y+3.44,.165,.195,z-.23,marble)
    face(stone,[x-.31,y+3,z-.34],[x-.17,y+3.05,z-.39],[x+.26,y+2.42,z-.31],[x+.2,y+2.25,z-.28])
    for(const k of [-.25,-.08,.12,.28])
      face(stone,[x+k-.05,y+.15,z-.47,.65],[x+k*.6+.06,y+1.91,z-.33],[x+k+.045,y+.15,z-.47])
    block(x,.75,y+3.68,y+3.86,z-.36,z+.41,stone)
  }
  function gable(x: number,w: number,y: number,h: number,z: number){
    const a=x-w/2,b=x+w/2
    face(clay,[a,y,z],[x,y+h,z],[b,y,z])
    for(const u of [a,b]){
      const k=u===a?1:-1
      face(stone,[u,y,z-.08],[x,y+h,z-.08],[x,y+h+.32,z-.08],[u,y+.32,z-.08])
      face(slate,[u,y+.32,z-.18],[x,y+h+.32,z-.18],[x,y+h+.32,z+1.5],[u,y+.32,z+1.5])
      face(red,[u+k*.65,y,z-.04],[x,y+h-.29,z-.04],[x,y+h-.12,z-.04],[u+k*.29,y,z-.04])
    }
    block(x,w,y-.25,y,z-.12,z+.9,marble)
    carve(x,y+h+.3,z+.1,[[0,.35],[.22,.25],[.5,.28],[.84,.025]],stone)
  }
  for(const s of [-1,1]){
    yield
    range(s*20.55,20.1,1.66,7)
    range(s*34.8,8.4,1.12,1,true)
    range(s*9.1,2.8,.1,1)
    gable(s*34.8,5.25,22.37,1.08,.46)
    for(const q of [32.03,37.57,7.99,10.26]){
      const z=q>30?1.12:.1
      pier(s*q,.59,9.94,14.97,z)
      pier(s*q,.59,15.46,20.56,z)
    }
    // Returns between the three depths of the frontage.
    for(const [x,z,t] of [[30.6,1.12,1.66],[10.5,.1,1.66],[7.7,-.92,.1]])
      face(plaster,[s*x,1.96,z],[s*x,22.38,z],[s*x,22.38,t],[s*x,1.96,t])
  }
  // Projecting centre. Entrance colonnade, three portrait niches and loggia.
  for(const s of [-1,1]){
    yield
    const x=s*5.95
    block(x,3.5,1.96,3.8,-1.06,0,granite)
    block(x,3.5,3.8,9.45,-.92,0,plaster)
    for(let j=0;j<9;j++)panel(x,3.5,4+j*.6,4.055+j*.6,-.94,shade)
    panel(x,3.5,9.94,22.4,-.92,plaster)
    pier(x,2.67,9.94,14.97,-.92)
    block(x,2.52,15.46,17.26,-1.38,-.9,stone)
    panel(x,2.1,15.72,16.98,-1.4,shade)
    panel(x,1.97,15.78,16.92,-1.42,plaster)
    for(const k of [-.64,.64])figure(x+k,17.26,-1.4)
    block(x,2.92,21.12,21.62,-1.83,-.91,stone)
    block(x,2.8,21.62,22.58,-1.44,-.91,clay)
    for(const k of [-1,0,1])panel(x+k*.87,.13,21.64,22.56,-1.46,stone)
  }
  for(let i=0;i<6;i++)block(0,8.6,2.03,2.34+i*.175,-3.22+i*.34,.6,granite)
  for(const x of [-2.8,0,2.8]){
    panel(x,2.8,3.2,9.45,.55,bronze)
    for(const k of [-.54,.54]){
      batch=bright
      panel(x+k,.85,3.94,6.74,.51,0x354956)
      batch=solid
      block(x+k*.36,.055,4.28,5.26,.39,.55,gold)
    }
    batch=bright
    panel(x,2.35,7.38,8.82,.5,0x486076)
    batch=solid
    block(x,2.78,6.98,7.27,-.78,.56,shade)
    for(const k of [-.54,.54]){
      panel(x+k,.87,6.04,6.12,.43,gold)
      panel(x+k,.87,3.85,3.95,.43,granite)
    }
    block(x,.09,8.53,9.45,-.48,-.38,bronze)
    batch=bright
    disk(x,8.22,.19,.28,-.48,0xffdb91)
    batch=solid
    block(x,.26,8.45,8.53,-.57,-.37,bronze)
    block(x,.16,7.88,7.97,-.57,-.37,bronze)
    opening(x,2.8,9.94,14.97,-.91,.73,10.12,12.25,.13,true)
    disk(x,13.72,.87,.94,-.96,shade)
    ring(x,13.72,.85,.92,-1,.1,stone,0,2*Math.PI,16)
    carve(x,12.94,-1.12,[[0,.34],[.23,.43],[.45,.14],[.68,.25],[.97,.23,-.05],[1.09,.01]],marble)
  }
  face(shade,[-4.2,9.45,-1.03],[4.2,9.45,-1.03],[4.2,9.45,.56],[-4.2,9.45,.56])
  for(const x of [-4.2,-1.4,1.4,4.2]){
    block(x,.48,3.2,9.45,-.93,.56,granite)
    block(x,.68,3.2,3.87,-1.04,.56,base)
    block(x,.72,8.98,9.45,-1.09,.56,stone)
    pier(x,.29,9.94,14.97,-.92)
  }
  opening(0,8.4,15.46,21.59,-.92,3.77,16.44,19.74,1.02,true,true)
  for(let i=-9;i<=9;i++)panel(i*.39,.11,15.52,16.27,-1,shade)
  for(const y of [9.45,14.97,22.58])band(0,15.4,y,-1.03)
  block(0,8.4,21.53,22.58,-1.2,-.91,red)
  gable(0,15.53,23.07,2.91,-1.57)
  // Low relief on ochre ground, with a central standing figure and paired scrolls.
  for(const s of [-1,1]){
    yield
    for(let i=1;i<6;i++){
      const x=s*i*.91,h=1.81-i*.27
      const y=23.09
      const pt=(u: number,v: number): Point=>[x+s*u,y+h*v,-1.702]
      face(stone,pt(-.53,0),pt(-.15,.42),pt(.22,.37),pt(.67,0))
      face(marble,pt(-.28,.24),pt(-.19,.7),pt(.18,.68),pt(.29,.18))
      disk(x-.03*s,y+h*.81,.14,.164,-1.72,marble)
      face(stone,pt(-.14,.65),pt(-.44,.71),pt(-.51,.59),pt(-.08,.49))
      face(marble,pt(.16,.67),pt(.44,.4),pt(.52,.14),pt(.31,.33))
      face(shade,pt(-.27,.06),pt(.07,.53),pt(-.14,.1))
    }
    ring(s*.81,24.49,.46,.39,-1.71,.095,stone,0,Math.PI*1.7)
  }
  carve(0,23.08,-1.7,[[0,.44],[.96,.21],[1.36,.41],[1.53,.125],[1.76,.22],[1.95,.03]],marble)

  // The park and courtyard elevations have the same storey datums but
  // simpler, square-headed openings and continuous string courses.
  function gallery(w: number,n: number){
    block(0,w,1.96,3.8,-.12,.3,granite)
    for(const y of [3.8,9.94,15.46]){
      const h=y<4?9.45:y<10?14.97:21.9
      band(0,w,h,0)
      const span=w/n
      for(let i=0;i<n;i++){
        const x=(i+.5-n/2)*span,r=.92,b=y+1.01,a=b+3.1
        for(const k of [-1,1]){
          const q=x+k*r
          panel(x+k*(span/2+r)/2,span/2-r,y,h,0,plaster)
          face(shade,[q,b,0],[q,b,.21],[q,a,.21],[q,a,0])
        }
        panel(x,r*2,y,b,0,plaster)
        panel(x,r*2,a,h,0,plaster)
        face(shade,[x-r,a,0],[x+r,a,0],[x+r,a,.21],[x-r,a,.21])
        face(stone,[x-r,b,0],[x+r,b,0],[x+r,b,.21],[x-r,b,.21])
        batch=Math.sin(i*9+y)>0?dim:bright
        face(0x628397,[x-r,b,.21,.6],[x-r,a,.21,1.34],[x+r,a,.21,1.3],[x+r,b,.21,.5])
        batch=solid
        panel(x,.09,b,a,.16,bronze)
        panel(x,r*2,a-.84,a-.74,.16,bronze)
        block(x,2.25,b-.14,b,-.16,0,stone)
        if(i%3===0)pier(x-span/2+.24,.48,y,h,0)
      }
    }
  }
  // Side elevations and rear service ranges.
  for(const s of [-1,1]){
    yield
    wall(s*39,26.12,0,s)
    gallery(50,14)
  }
  wall(0,51.12,-1,0)
  gallery(78,22)
  wall(0,0,1,0)
  // Hipped standing-seam roof, raised transverse galleries and central ridge.
  function roof(x: number,w: number,z: number,t: number,eave: number,peak: number,hip: number){
    const l=x-w/2,r=x+w/2,m=(z+t)/2
    const a: Point=[l,eave,z],b: Point=[r,eave,z],c: Point=[r,eave,t],d: Point=[l,eave,t]
    const u: Point=[l+hip,peak,m],v: Point=[r-hip,peak,m]
    face(slate,a,u,v,b)
    face(slate,d,c,v,u)
    face(seam,a,d,u)
    face(seam,b,v,c)
    block(x,w-hip*2,peak-.07,peak+.13,m-.14,m+.14,seam)
    for(let q=l+hip+.6;q<r-hip;q+=1.36)
      face(seam,[q,eave+.025,z],[q,peak+.025,m],[q+.057,peak+.025,m],[q+.057,eave+.025,z])
  }
  roof(0,78.6,.68,51.56,22.38,25.44,7)
  roof(0,78.6,.68,21.4,22.39,25.88,6)
  for(const s of [-1,1]){
    yield
    for(let i=0;i<5;i++){
      const q=s*(12+i*3.7)
      block(q,1.38,23.22,24.23,3.36,7,slate)
      panel(q,1.06,23.38,24.11,3.33,seam)
      block(q,1.63,24.23,24.39,3.11,7,seam)
    }
    block(s*22,1.18,24,26.89,8,9.25,seam)
    block(s*22,1.51,26.8,27.05,7.86,9.39,slate)
  }
  // Recede the ridge from the square so the stone pediment breaks the skyline.
  wall(9.7,0,0,1)
  block(16.6,33,22.38,23.2,0,19.4,slate)
  panel(16.6,33,22.38,23.2,19.4,slate)
  roof(16.6,33,0,19.4,23.2,30.59,13)
  wall(0,0,1,0)
  for(const z of [.1,33.1])panel(0,19.4,22.38,23.2,z,slate)
  for(const k of [-1,1]){
    face(slate,[0,26.3,-.08],[0,26.3,6],[k*7.77,23.39,6],[k*7.77,23.39,-.08])
    face(slate,[k*7.77,23.39,-1.57],[k*7.77,23.39,6],[k*7.77,22.58,6],[k*7.77,22.58,-1.57])
    carve(k*7.13,23.55,-1.45,[[0,.27],[.18,.32],[.55,.18],[.77,.035,-k*.21]],stone)
    // Cartouches flanking the portrait niches.
    const x=k*5.95
    disk(x,14.09,.92,.44,-1.14,red)
    disk(x,14.09,.78,.32,-1.16,clay)
    for(let i=-2;i<=2;i++)panel(x+i*.17,.08,13.97,14.2,-1.17,gold)
  }
  // Build once, in local metres. Only the emission changes with the sky.
  function* mesh(data: readonly number[]){
    const geo=new T.BufferGeometry(),pos=new Float32Array(data.length/2),rgb=new Float32Array(pos.length)
    for(let i=0;i<data.length;i+=6){
      for(let j=0;j<3;j++){
        pos[i/2+j]=data[i+j]
        rgb[i/2+j]=data[i+j+3]
      }
    }
    geo.setAttribute('position',new T.BufferAttribute(pos,3))
    geo.setAttribute('color',new T.BufferAttribute(rgb,3))
    yield
    yield* normalSteps(geo)
    const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
    const part=new T.Mesh(geo,material)
    part.castShadow=part.receiveShadow=data===solid
    group.add(part)
    return material
  }
  yield
  const masonry=yield* mesh(solid),windows=yield* mesh(bright),glass=yield* mesh(dim)
  solid.length=bright.length=dim.length=0
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=112
  const pen=canvas.getContext('2d')
  if(!pen)throw new TypeError('Canvas 2D context unavailable')
  pen.fillStyle='#ffdc96'
  pen.font='bold 54px Georgia, serif'
  pen.textAlign='center'
  pen.fillText('CONCORDIA RES PARVAE CRESCUNT',512,76,967)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const sign=new T.Mesh(new T.PlaneGeometry(8.15,.95),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
  sign.rotation.y=Math.PI
  sign.position.set(0,22.05,-1.22)
  group.add(sign)
  function update({night=0}: {night?: number}){
    windows.emissive.setHex(0xffb461).multiplyScalar(.51*night)
    glass.emissive.setHex(0x7091af).multiplyScalar(.07*night)
    masonry.emissive.setHex(0xffead3).multiplyScalar(.017+.005*night)
  }
  function dispose(){
    map.dispose()
    for(const mesh of group.children){
      if(!(mesh instanceof T.Mesh))continue
      const geometry:unknown=mesh.geometry,material:unknown=mesh.material
      if(geometry instanceof T.BufferGeometry)geometry.dispose()
      if(material instanceof T.Material)material.dispose()
    }
  }
  update({})
  return {group,update,dispose}
}
