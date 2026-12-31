import {complete} from '../../../core/works.js'
// Elielinaukio 5 / Töölönlahdenkatu 1. APRT, 2003. Dimensions are
// in the station survey frame. Four upper levels over the rail ends and
// the six-storey glass curtain above the square have separate rhythms.
import * as T from 'three'
import {batch} from '../laiturikatos/frame.js'
import {number} from '../../../render/gpu/nodes.js'
import {glazing,signage} from './glass.js'
import {onMains} from '../../../render/dress.js'

const iron=0x46525b, bronze=0x524847,metal=0xa7b0ae,dark=0x343e45,
 limestone=0xcfccbb,sill=0x758080,cedar=0xb08a65

export const wings=[[-166.4,-150.35],[-137.54,-120.13],[-103.89,-83.07]]
export function createEliel(supports: readonly (readonly [x: number,z: number,radius: number])[]){
  return complete(elielSteps(supports))
}

export function* elielSteps(supports: readonly (readonly [x: number,z: number,radius: number])[]){
  const group=new T.Group()
  group.name='Elielinaukio 5'
  group.position.set(-200,0,-100)
  group.rotation.y=.052
  const dusk=number()
  const enamel=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:7,specular:0x15181b})
  const light=onMains(new T.MeshBasicMaterial({vertexColors:true}))
  const print=signage()
  const frame=batch(group,enamel),{box,quad}=frame,windows=batch(group,glazing(dusk)),
    lamps=batch(group,light),letters=batch(group,print)
  let seed=91
  const next=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>8)/16777216
  function pane(x: number,z: number,endX: number,endZ: number,lo: number,hi: number,tint: number,mate=-1){
    const j=2*(mate<0?Math.floor(800*next()):mate)
    windows.quad([x,lo,z],[endX,lo,endZ],[endX,hi,endZ],[x,hi,z],tint,[j,0,j+.998,0,j+.998,1,j,1])
  }
  function word(x: number,y: number,z: number,w: number,h: number,uv: readonly [number,number,number,number]=[0,.5,1,1]){
    const [l,b,r,t]=uv
    letters.quad([x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z],0xffffff,[l,b,r,b,r,t,l,t])
  }
  function floor(x0: number,x1: number,z0: number,z1: number,a: number,b: number,col: number){
    box((x0+x1)/2,(a+b)/2,(z0+z1)/2,x1-x0,b-a,z1-z0,col)
  }
  // Each facade uses real thin spandrels, recessed glazing, outer ledges
  // and a second line of mullions with a narrower leading edge.
  function office(x: number,z: number,b: number,n: number,out: number,alongX=true,rows=4,base=11.54,spacing=3.56){
    const step=(b-(alongX?x:z))/n
    const a=alongX?x:z
    const part=(u: number,y: number,v: number,w: number,h: number,d: number,c: number)=>alongX?
      box(u,y,z+out*v,w,h,d,c):box(x+out*v,y,u,d,h,w,c)
    const mid=(b+a)/2,wide=b-a
    for(let i=0;i<rows;i++){
      const lo=base+i*spacing,hi=lo+spacing
      const start=lo+.61,end=hi-1.42
      part(mid,(hi+end)*.5,.11,wide,hi-end,.22,0x69716f)
      part(mid,lo+.278,.135,wide,.574,.27,0x8c9390)
      part(mid,lo+.589,.17,wide,.066,.36,metal)
      part(mid,end-.005,.144,wide,.115,.315,dark)
      part(mid,hi-.048,.165,wide,.093,.37,i===rows-1?limestone:sill)
      for(let j=0;j<n;j++){
        const u=a+step*j
        const hue=[0x476367,0x6a8583,0x375261,0x73938d,0x526c76][Math.floor(next()*5)]
        if(alongX)pane(u,z+out*.05,u+step,z+out*.05,start,end,hue)
        else pane(x+out*.05,u,x+out*.05,u+step,start,end,hue)
        part(u,start+(end-start)*.5,.094,.069,end-start,.10,iron)
        if(j%2===0)part(u,hi-.677,.23,.024,1.22,.045,0x4a5254)
        if(j%4===0)part(u,lo+.26,.148,.026,.55,.04,0x626e71)
      }
    }
  }

  // The offices cantilever over four platform pairs. The roof is comb
  // shaped with two lower courts open to the tracks above the podium.
  const west=-166.4,east=-83.07,north=-231.3,south=-194
  floor(west,east,north,south,10.96,11.53,dark)
  floor(west,east,-209.92,south,11.52,25.79,iron)
  floor(west,east,-210.12,south,25.79,25.89,0x737b77)
  for(const [a,b] of wings){
    floor(a,b,north,-209.94,11.50,25.84,0x687275)
    office(a,north,b,Math.round((b-a)/1.44),-1)
    if(a!==west)office(a,north,-210,14,-1,false)
    if(b!==east)office(b,north,-210,14,1,false)
    floor(a,b,north,-209.98,25.84,25.93,0x9ca49e)
    box((a+b)*.5,26,north,b-a,.16,.28,limestone)
    for(const x of [a,b]){
      box(x,25.97,-220.6,.19,.25,21.5,metal)
      box(x,18.75,north,.222,14.45,.38,0xc0c7bf)
    }
  }
  for(const [a,b] of [[-150.35,-137.54],[-120.13,-103.89]]){
    const x=(a+b)*.5,w=b-a
    floor(a,b,north,-210.1,11.49,14.45,0x566367)
    office(a,-210.12,b,Math.round(w/1.49),-1)
    const z=-231.05
    for(let n=0;n<10;n++){
      const l=a+w/10*n
      pane(l,z,l+w/10,z,11.56,14.09,0x40525c)
      box(l,12.85,z-.09,.06,2.52,.083,iron)
    }
    box(x,14.4,z-.13,w,.43,.28,0x535f68)
    for(let i=0;i<7;i++)box(x,14.64,-211.9-i*2.83,w,.08,.28,metal)
  }
  office(east,north,south,26,1,false)
  office(west,north,south,26,-1,false)
  office(-123.64,south,east,26,1)
  for(const z of [-218.32,-204.47]){
    box(-166.96,14.85,z,1.28,21.95,2.51,0x7d8480)
    for(let i=0;i<6;i++)pane(-167.616,z-1.19,-167.616,z+1.19,5.32+i*3.57,8.48+i*3.57,0x415964)
  }
  yield
  // Plant enclosures and roof lanterns taken from the municipal roofline.
  for(const [l,r,a,b,h] of [[-162.66,-150.35,-229.2,-195.1,31.03],
     [-137.53,-87.34,-209.9,-200.8,30.27],[-120.1,-103.89,-218.66,-210,27.18]]){
    const x=(l+r)/2,w=r-l,z=(a+b)/2,top=h-.15
    floor(l,r,a,b,25.84,h,0x737874)
    box(x,top+.11,z,w+.14,.14,b-a+.18,0xafb7ad)
    for(let t=l+.2;t<r;t+=1.36)for(const d of [a-.026,b+.026])
      box(t,(h+25.79)/2,d,.046,h-25.81,.061,0x505c5b)
    for(let t=a+.25;t<b;t+=1.42)box(l-.018,(h+25.79)/2,t,.04,h-25.82,.05,iron)
    if(w>16)for(let f=0;f<6;f++)box(x+1,h-.55-f*.24,b+.07,9,.126,.17,iron)
  }
  for(let n=0;n<9;n++){
    const x=-161.1+8.37*n
    box(x,26.24,-197.69,2.14,.86,1.65,0x637378)
    box(x,26.67,-197.69,2.2,.1,1.75,metal)
  }

  // Walk-through undercroft. Piers are locked to the same support list
  // as the collision query and centred clear of track and platform lips.
  floor(west,-147.1,north,-189.3,3.35,10.96,0x62645f)
  floor(-147.1,-104.5,-198.8,-194,3.35,10.96,0x7e8379)
  for(let i=0;i<18;i++){
    const x=-146.1+i*2.25
    pane(x,-198.88,x+2.18,-198.88,4.44,7.23,0x526363)
    box(x+.015,5.83,-198.96,.07,2.78,.11,dark)
    box(x+1,7.44,-198.94,2.24,.4,.32,dark)
    if(i%4===0)lamps.box(x+.96,7.41,-199.112,1.07,.08,.04,0xffdb94)
  }
  for(let j=0;j<21;j++)box(-165+j*3.96,10.9,-212.59,.23,.27,36.8,0x55595a)
  for(const [x,z,r] of supports){
    box(x,7.29,z,r*2,6.42,r*2,0xa9aea3)
    box(x,4.46,z,1.28,.75,1.28,0x414848)
    box(x,10.24,z,1.67,.66,1.67,0x8a928b)
    box(x-.558,6.14,z,.031,2.46,.63,0x607a8a)
    for(const h of [5.15,7.54,9.3])box(x,h,z,r*2+.018,.035,r*2+.018,0x65706d)
  }
  for(const x of [-144,-127.9,-111.9,-95.8,-84]){
    box(x,10.58,-212.65,1.41,.63,37.22,0x78817d)
    for(let z=-201;z>=-230;z-=5.1)for(const d of [-1,1]){
      box(x+1.16*d,10.71,z,.28,.22,3.35,dark)
      lamps.box(x+1.16*d,10.55,z,.195,.13,3.18,0xffe8c1)
    }
  }
  yield
  // Forecourt arcade. The western set of glazed shopfronts ends before
  // the public passage bay between the hotel and track 11.
  for(let i=0;i<8;i++){
    const x=-122.3+i*2.18
    pane(x,south+.062,x+2.127,south+.062,4.38,8.24,0x3c545c)
    pane(x,south+.062,x+2.127,south+.062,8.34,10.82,0x7f8174)
    box(x,7.7,south+.131,.081,6.42,.235,iron)
  }
  box(-114.38,8.38,south+.25,18.43,.39,.62,0x798486)
  box(-103.52,10.39,south+.11,40.31,.57,.97,0x5d7073)
  for(const x of [-99.88,-89.42]){
    box(x,10.294,-194.21,.06,1.35,.67,metal)
    lamps.box(x-1.36,9.935,-195.13,2.7,.095,.34,0xffebb2)
  }
  // Edge girder and service grille spanning the railway portal.
  box(-114.97,10.69,-231.29,63.95,1.4,.51,0x3e494c)
  for(let j=0;j<5;j++)box(-114.97,10.04+.26*j,-231.61,64,.068,.25,0x8a948f)
  for(let j=0;j<=32;j++)box(-83.1-1.99*j,10.65,-231.69,.087,1.58,.22,metal)
  for(let i=0;i<2;i++){
    for(let j=0;j<12;j++){
      const x=-166.27+j*1.59
      pane(x,north-.11,x+1.56,north-.11,4.86+i*3.3,6.81+i*3.3,0x475f65)
    }
  }

  yield
  // Six floors of full-height glass above the Elielinaukio setback.
  floor(-166.45,-123.6,-194.01,-185.7,3.23,11.3,0x3c4749)
  const left=-171.94,right=-123.59,front=-182.32,mid=(left+right)*.5,width=right-left
  floor(left,right,-190.42,front-.22,11.38,33.38,0x6b888c)
  floor(-166.37,-127.76,-195.09,-190.42,11.38,32.28,0x688082)
  box(mid,11.18,-186.35,width,.49,8.17,0xb6b8aa)
  for(let j=0;j<=20;j++)box(mid,10.919,-182.52-.383*j,width-.16,.053,.29,cedar)
  for(let j=0;j<22;j++)lamps.box(left+1.04+2.19*j,10.861,-183.66,.25,.068,.25,0xffe9cf)
  for(let j=0;j<6;j++){
    const lo=11.42+j*3.645,hi=lo+3.645
    for(let i=0;i<12;i++){
      const step=width/12,x=left+i*step
      box(x+.491,lo+1.8,front,.968,3.54,.48,i%4===1?0x8ba9ae:0x96b6bb)
      const u=x+1.021,v=x+step-.06
      const tint=[0x859e9f,0xacc4bb,0x799497,0x9cac9f,0x899f9d][Math.floor(next()*5)]
      pane(u,front-.004,v,front-.004,lo+.28,hi-.19,tint)
      box((u+v)/2,lo+2.98,front+.04,v-u,.11,.15,iron)
      box((u+v)/2,lo+.37,front+.075,v-u,.54,.24,0x487282)
      box((u+v)/2,lo+1.8,front+.068,.075,3.22,.127,0x586e73)
      for(const q of [u,v])box(q,lo+1.8,front+.13,.066,3.49,.29,dark)
      // Glazed maintenance screens stand proud of the curtains.
      box(x+.418,lo+1.8,front+.257,.053,3.56,.058,0x77989a)
    }
    box(mid,hi-.084,front+.03,width,.178,.58,j%2?0xd7d8ca:0xb6c1bb)
    box(mid,lo+.07,front+.118,width,.089,.42,0x4b6169)
    for(const dir of [-1,1]){
      const x=dir<0?left:right
      for(let i=0;i<4;i++){
        const z=front-2.02*i
        pane(x+.041*dir,z,x+.041*dir,z-2.02,lo+.18,hi-.14,0x497282)
        box(x+.079*dir,lo+1.8,z,.184,3.49,.077,iron)
      }
      box(x,hi-.06,-186.3,.28,.19,8.32,0xc4c9bd)
    }
  }
  box(mid,33.38,-186.35,width+.2,.21,8.37,0x95a3a0)
  box(-130.5,33.51,front-.26,11,.16,.19,iron)
  for(let i=0;i<16;i++)box(-135.65+i*.66,34.016,front-.238,.048,.96,.066,metal)
  word(-130.5,34.045,front-.184,10.93,1.305)
  for(let i=0;i<3;i++){
    const x=left+8.2+i*7.13
    box(x,35.18,-183.26,.048,3.51,.048,metal)
    for(let j=0;j<6;j++){
      const z=-183.22+Math.sin(j*.83+i*.52)*.145,w=.285,u=x+j*w
      const q=-183.22+Math.sin((j+1)*.83+i*.52)*.145
      const y=36.85-.035*j
      quad([u,y-1.11,z],[u+w,y-1.14,q],[u+w,y-.03,q],[u,y,z],i===1?0x617c77:0x36786d)
    }
  }

  yield
  // Layered canopy, steel reveals, an upper gallery, café and twin doors.
  for(let i=0;i<24;i++){
    const a=-166.23+1.775*i
    pane(a,-185.63,a+1.745,-185.63,4.2,7.04,0x425855)
    pane(a,-185.63,a+1.745,-185.63,7.43,10.79,0x9b947e)
    box(a,7.48,-185.57,.087,6.6,.14,dark)
    box(a+.82,7.25,-185.57,1.77,.18,.28,metal)
  }
  const main=-137.64
  box(-145,7.28,-184.12,43,.36,3.25,limestone)
  for(let i=0;i<20;i++)box(-145,7.034,-185.51+.155*i,42.89,.058,.103,cedar)
  for(let i=0;i<26;i++){
    const x=-166.25+1.71*i
    pane(x,-182.435,x+1.664,-182.435,7.5,8.52,0x587584,9)
    box(x,8.005,-182.392,.069,1.11,.092,iron)
  }
  box(-145,8.6,-182.397,43,.062,.105,iron)
  box(main,7.174,-183.89,10.95,.88,3.81,bronze)
  box(main+4.17,5.28,-183.53,2.36,3.46,3.15,bronze)
  box(main-5.22,5.34,-184.18,.54,3.01,2.94,bronze)
  box(main-.96,5.29,-184.37,6.56,3.1,1.42,0x34413e)
  for(let i=0;i<6;i++){
    const x=main-4.1+i*1.138
    pane(x,-183.556,x+1.12,-183.556,4.09,6.68,0x526463)
    for(const y of [4.16,6.615])box(x+.55,y,-183.53,1.08,.054,.084,iron)
    box(x,5.4,-183.48,.078,2.65,.116,0x222e30)
    if(i===2||i===3)box(x+(i===2?.99:.12),5.24,-183.355,.048,.737,.063,limestone)
  }
  for(let i=0;i<5;i++)lamps.box(main+1.86-i*1.57,6.686,-182.8,.068,.066,1.41,0xfff0cc)
  word(main-.37,7.16,-181.954,5.46,.623)
  word(-151.06,6.38,-185.481,2.04,.89,[.018,.04,.235,.47])
  word(main+4.16,5.71,-181.93,1.56,.49,[.276,.03,.795,.49])
  box(main+.1,4.072,-182.29,5.04,.043,2.28,0x4d5450)
  for(const x of [-147.16,-131.06]){
    for(let i=0;i<14;i++){
      box(x-.5+.074*i,4.34,-183.49,.059,.67,1.04,0x937259)
    }
    box(x,4.64,-183.49,1.06,.15,1.04,0x594637)
    for(let i=0;i<29;i++){
      const u=x+(next()-.5)*.81,z=-183.49+(next()-.5)*.83
      const top=4.83+next()*.59
      box(u,(4.67+top)/2,z,.138,top-4.67,.145,i%2?0x6e8e55:0x446443)
      box(u,top,z,.148,.165,.141,i%3?0xaba5cd:0xe9dbaf)
    }
  }
  yield
  // Pavement edge and cafe canopy at the base of the glazing.
  for(let i=0;i<11;i++){
    const x=-165.6+i*1.77
    box(x,4.24,-185.61,1.739,.347,.26,0x474843)
    box(x,4.47,-185.31,1.615,.096,.571,metal)
    lamps.box(x,6.92,-185.13,1.32,.045,.113,0xffdb9c)
  }
  for(const x of [-162.29,-157.77,-153.18,-148.31]){
    box(x,4.08,-184.48,.453,.11,.448,dark)
    box(x,4.481,-184.48,.079,.81,.079,dark)
    box(x,4.918,-184.48,.733,.072,.77,0x94684b)
    for(const dir of [-1,1]){
      const q=x+dir*.814
      box(q,4.62,-184.48,.45,.054,.43,cedar)
      for(const u of [-.194,.194])box(q+u,4.277,-184.48,.034,.69,.411,dark)
      for(let j=0;j<3;j++)box(q+.204*dir,4.744+j*.106,-184.48,.043,.074,.435,cedar)
    }
  }
  for(let i=0;i<9;i++){
    const x=-165+i*4.86
    box(x,9.01,-184.52,.695,1.31,.718,metal)
    box(x,8.31,-184.52,.813,.28,.795,0x3a4947)
  }
  box(-149.76,7.22,-182.31,12.58,.08,.54,dark)
  for(let i=0;i<9;i++){
    const x=-165.2+i*5.04
    for(const s of [-1,1]){
      const side=x+s*1.43
      box(side,7.83,-183.47,.049,.696,.43,metal)
      box(side,8.196,-183.47,.44,.066,.5,0xab997b)
    }
  }
  yield
  const solids=yield* frame.finishing()
  solids.name='Kiviverhous ja runko'
  solids.castShadow=true
  ;(yield* windows.finishing()).name='Lasiseinät ja ikkunat'
  ;(yield* lamps.finishing()).name='Sisäänkäynnin valot'
  ;(yield* letters.finishing()).name='Elielinaukio 5 • opasteet'
  function update({night=0}: {night?: number}){
    dusk.value=night
    light.color.setScalar(.68+night*.44)
    print.color.setScalar(.92+night*.23)
  }
  function blocks(u: number,v: number){
    if(u< -173||u> -82||v< -232||v> -180)return false
    return (u> -163.59&&u< -146.92&&v< -183.8&&v> -185.66)||
      (u> -143.4&&u< -131.9&&v< -183.21&&v> -186.2)||
      (u> -134.99&&u< -131.85&&v< -181.72&&v> -184.3)||
      (Math.abs(v+183.5)<.83&&Math.min(Math.abs(u+147.16),Math.abs(u+131.06))<.8)
  }
  function dispose(){
    print.map?.dispose()
    for(const mesh of group.children){
      if(!(mesh instanceof T.Mesh))continue
      const geometry:unknown=mesh.geometry,material:unknown=mesh.material
      if(geometry instanceof T.BufferGeometry)geometry.dispose()
      if(material instanceof T.Material)material.dispose()
    }
    group.clear()
  }
  return {group,update,blocks,dispose}
}
