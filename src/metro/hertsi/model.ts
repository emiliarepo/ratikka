import {concourseSigns} from '../access/concourse-signs.js'
import {passageEscalators} from '../access/passage.js'
import {hertsiBelts,hertsiPublicLabel,hertsiTransport} from './access.js'
import {stationName} from '../stations/wayfinding.js'
import {CylinderGeometry,Float32BufferAttribute,Group,InstancedMesh,Matrix4,Mesh,MeshBasicMaterial,Quaternion,Vector3} from 'three'
import {Batch,type Point} from '../stations/frame.js'
import {finishes,paint} from '../stations/finishes.js'
import {
  HERTSI_BANKS,HERTSI_HALLS,HERTSI_LEVELS,HERTSI_LIFTS,HERTSI_PLATFORM_ART,
  HERTSI_PORTALS,HERTSI_SHAFT,hertsiArtEdge,hertsiFloorTiles,hertsiLocal,hertsiWorld,
} from './survey.js'

const pine=0x547b55,darkPine=0x374632,ply=0xce9b51,steel=0xc6c7c7,
  darkSteel=0x5c6166,concrete=0x90897f,tiles=0xc7bfb1,red=0xc93826,
  black=0x313435,brokenWhite=0xe6e1d6,mushroom=0x54413a,white=0xfff9e9,blue=0x31618d
const {hall,platform}=HERTSI_LEVELS, {west,east}=HERTSI_PLATFORM_ART
const maxHalf=6.17

type Surface='all'|'platform'|'AB'|'C'
type MaterialBatch=Batch

export function createHerttoniemiStudy(quality:'light'|'high',surface:Surface='all',
    fitted?:typeof hertsiArtEdge,hasCorridorRails=false){
  const high=quality==='high',group=new Group()
  const local=new Group(),transport=hertsiTransport(),fixtures=new Batch(p=>p)
  const wayfinding=concourseSigns(fixtures,'Herttoniemi','Hertonäs')
  const [x0,,z0]=hertsiWorld([0,0,0]),[x1,,z1]=hertsiWorld([1,0,0])
  local.rotation.y=Math.atan2(z0-z1,x1-x0)
  local.position.set(x0,0,z0)
  group.add(local)
  local.add(transport.dynamic)
  const belts=passageEscalators(local,surface==='C'?[]:hertsiBelts,quality)
  const resources: (()=>void)[]=[]
  group.name='Herttoniemi · architecture study'
  const maps=finishes(),solid=new Batch(hertsiWorld),floor=new Batch(hertsiWorld,maps.floor,undefined,([x,,z])=>[x/3.2,z/3.2]),
    tactile=new Batch(hertsiWorld,maps.tactile),cladding=new Batch(hertsiWorld),glass=new Batch(hertsiWorld)
  const shadeMap=paint(64,64,c=>{
    for(let i=31;i>0;i--){
      c.fillStyle='rgba(20,14,9,.028)'
      c.beginPath();c.arc(32,32,i,0,Math.PI*2);c.fill()
    }
  })
  const shadows=new Batch(hertsiWorld,shadeMap)
  function shadow(x:number,y:number,z:number,u:number,v:number){
    const h=y+.003
    shadows.quad([x-u,h,z-v],[x+u,h,z-v],[x+u,h,z+v],[x-u,h,z+v],0xffffff)
  }
  const ceramic=cladding,cPlinth=new Batch(hertsiWorld)
  function horizontal(batch:MaterialBatch,a:number,b:number,y:number,c:number,d:number,color:number,reps=2,light?:number[]){
    batch.quad([a,y,c],[b,y,c],[b,y,d],[a,y,d],color,light,Math.max((b-a)/reps,.2),Math.max((d-c)/reps,.2))
  }
  function side(batch:MaterialBatch,a:number,b:number,y0:number,y1:number,z:number,color:number,light?:number[]){
    batch.quad([a,y0,z],[b,y0,z],[b,y1,z],[a,y1,z],color,light)
  }
  function end(batch:MaterialBatch,z0:number,z1:number,y0:number,y1:number,x:number,color:number,light?:number[]){
    batch.quad([x,y0,z0],[x,y0,z1],[x,y1,z1],[x,y1,z0],color,light)
  }
  const cylinderCache=new Map<number,CylinderGeometry>(),materialCache=new Map<number,MeshBasicMaterial>()
  const fittings=new Map<string,{geometry:CylinderGeometry,material:MeshBasicMaterial,matrices:Matrix4[]}>()
  function rod(a:Point,b:Point,r:number,color:number,n=8){
    const from=new Vector3(...hertsiWorld(a)),to=new Vector3(...hertsiWorld(b)),delta=to.clone().sub(from),len=delta.length()
    if(len<.002)return
    let geometry=cylinderCache.get(n)
    if(!geometry){
      geometry=new CylinderGeometry(1,1,1,n)
      const normal=geometry.attributes.normal, rgb=[]
      for(let i=0;i<normal.count;i++){
        const a=normal.getX(i),b=normal.getY(i),c=normal.getZ(i)
        const light=.62+.28*Math.max(0,.64*a-.55*c+.33*b)+.16*Math.max(0,-a*.67-c*.71)**7
        if(n>=24){
          const angle=Math.atan2(c,a)
          const gloss=.16+.5*Math.cos(angle*3)**4+1.06*Math.sin(angle*5)**18
          rgb.push(gloss*(1+.11*c),gloss,gloss*(1-.12*c))
        }else rgb.push(light*.99,light,light*1.013)
      }
      geometry.setAttribute('color',new Float32BufferAttribute(rgb,3))
    }
    const material=materialCache.get(color)??new MeshBasicMaterial({color,vertexColors:true})
    cylinderCache.set(n,geometry);materialCache.set(color,material)
    const bucket=`${n}/${color}`
    const fittingsOfKind=fittings.get(bucket)??{geometry,material,matrices:[]}
    fittingsOfKind.matrices.push(new Matrix4().compose(
      from.clone().addScaledVector(delta,.5),
      new Quaternion().setFromUnitVectors(new Vector3(0,1,0),delta.multiplyScalar(1/len)),
      new Vector3(r,len,r)))
    fittings.set(bucket,fittingsOfKind)
  }
  const messages=[
    ['Herttoniemi   Hertonäs',red],['WC',blue],['Kioski   •   Kiosk',mushroom],
    ['Kivenlahti   Stensvik   •   Tapiola   Hagalund',0x114d85],
    ['Vuosaari   Nordsjö   •   Mellunmäki   Mellungsbacka',0x114d85],
    ['Liput   Biljetter',blue],['M   HSL   HRT',0x0076b9],
  ] as const
  const count=messages.length
  const marker=paint(1024,128*count,ctx=>{
    for(const [i,[title,base]] of messages.entries()){
      const y=i*128
      if(i===0){stationName(ctx,y,124,'Herttoniemi','Hertonäs');continue}
      ctx.fillStyle='#'+base.toString(16).padStart(6,'0')
      ctx.fillRect(0,y,1024,128)
      ctx.fillStyle='#fff'
      ctx.font='bold 75px Arial'
      ctx.textAlign='center'
      ctx.textBaseline='middle'
      ctx.fillText(title,512,y+66,966)
    }
  })
  const lettering=new Batch(hertsiWorld,marker)
  function sign(a:Point,b:Point,h:number,row:number){
    lettering.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],0xffffff,undefined,1,122/(count*128),1-(row+.976)/count)
  }
  function lamp(a:number,b:number,y:number,z:number,w:number){
    horizontal(solid,a,b,y,z-w/2,z+w/2,white,1,[2.55,2.55,2.15,2.15])
  }
  function post(x:number,y:number,z:number,head:number){
    shadow(x,y,z,.74,.66)
    rod([x,y,z],[x,head,z],.138,concrete,high?14:9)
    rod([x,y,z],[x,y+2.42,z],.167,steel,high?48:24)
    for(const dy of [.045,2.38])rod([x,y+dy,z],[x,y+dy+.026,z],.17,darkSteel)
    if(y===platform){
      solid.box(x,head-.21,z,.398,.22,.398,0x646263)
      for(const dir of [-1,1]){
        const v=z+dir*.177
        side(solid,x-.093,x+.093,y+1.35,y+1.61,v,red)
        for(let i=0;i<3;i++)side(solid,x-.066,x+.067-i*.013,y+1.53-.056*i,y+1.55-.056*i,v+.003*dir,white)
      }
    }
  }
  function bench(x:number,y:number,z:number,num:number,face:1|-1){
    const w=num*.54
    shadow(x,y,z,w*.84,.84)
    for(const dx of [-w*.4,w*.4]){
      solid.box(x+dx,y,z,.075,.36,.33,darkSteel)
      solid.box(x+dx,y+.32,z,.11,.08,.56,steel)
    }
    for(let i=0;i<num;i++){
      const a=x+(i-(num-1)/2)*.54
      for(const k of [-1,0,1])solid.box(a,y+.394,z+.156*k,.51,.065,.148,ply)
      solid.box(a,y+.406,z+face*.263,.086,.36,.046,darkSteel)
      solid.box(a,y+.48,z+face*.197,.51,.115,.06,0xcc9650)
      solid.box(a,y+.606,z+face*.227,.51,.115,.06,0xd3a267)
      solid.box(a,y+.731,z+face*.251,.51,.085,.06,0xd5a45e)
    }
  }
  function screen(x:number,y:number,z:number,along:'x'|'z',length:number,h:number){
    // Woven metal only as finer bars at High. The rail itself is solid.
    if(along==='z'){
      const half=length/2
      solid.box(x,y+.035,z,.07,.07,length,darkPine)
      solid.box(x,y+h-.056,z,.087,.055,length,pine)
      for(let f=-half;f<=half+.02;f+=(high?.145:.30))solid.box(x,y+.1,z+f,.018,h-.15,.016,darkPine)
      for(const f of [-half,0,half])solid.box(x,y,z+f,.067,h+.021,.067,pine)
    }else{
      const half=length/2
      solid.box(x,y+.035,z,length,.07,.07,darkPine)
      solid.box(x,y+h-.056,z,length,.055,.084,pine)
      for(let f=-half;f<=half+.02;f+=(high?.145:.30))solid.box(x+f,y+.1,z,.016,h-.15,.018,darkPine)
      for(const f of [-half,0,half])solid.box(x+f,y,z,.067,h+.021,.067,pine)
    }
  }
  function core(){
    const {x,z,depth,width}=HERTSI_LIFTS.AB
    const lacquer=0x673e32
    solid.box(x,hall+2.74,z,2*width+.31,.89,2*depth+.22,lacquer)
    for(const dir of [-1,1]){
      const wall=x+dir*(width+.112)
      solid.box(wall,hall,z,.051,3.55,2*depth+.23,lacquer)
      for(let j=0;j<3;j++){
        const a=z-depth+j*(depth*2/3)
        end(solid,a,a+.69,hall+.13,hall+3.46,wall+.029*dir,0x714438,[.65,.43,1.36,.74])
      }
      for(const h of [.05,2.77,3.46])solid.box(wall,hall+h,z,.092,.047,depth*2+.21,steel)
    }
    const kiosk=-1.98
    solid.box(kiosk,hall,-.62,1.44,3.33,3.32,lacquer)
    for(const dir of [-1,1]){
      const face=1.052
      const centre=kiosk+.36*dir
      side(solid,centre-.32,centre+.32,hall+.79,hall+2.42,face,0x293535,[.4,.51,1.19,.8])
      for(let j=0;j<4;j++)solid.box(centre,hall+.91+j*.38,face+.028,.59,.038,.06,steel)
    }
    solid.box(kiosk,hall+.75,1.18,1.53,.08,.28,steel)
    sign([kiosk-.67,hall+2.52,1.07],[kiosk+.67,hall+2.52,1.07],.26,5)
    const wc=z-2.27
    solid.box(x,hall,wc,3.05,3.25,2.18,lacquer)
    for(const dir of [-1,1]){
      const face=wc-1.10,centre=x+dir*.718
      solid.box(centre,hall,face,1.24,2.34,.04,darkSteel)
      side(solid,centre-.545,centre+.545,hall+.06,hall+2.28,face-.027,steel,[.49,.74,1.27,.64])
      solid.box(centre+.39,hall+.96,face-.07,.165,.034,.105,steel)
      sign([centre+.28,hall+1.49,face-.036],[centre-.28,hall+1.49,face-.036],.22,1)
    }
    for(const [u,v,axis] of [[x,z+depth,1],[x,z-depth,-1]] as const){
      const h=axis>0?hall:platform
      wayfinding.face([u,v+.116*axis],[0,-axis],h+2.30,1.64,.32,'lift')
    }
    {
      const a=-21.5,b=-16.9
      const w=b-a,m=(a+b)/2
      solid.box(m,hall,0,w,3.31,7.92,mushroom)
      for(const dir of [-1,1]){
        const face=dir*3.976
        side(solid,a+.15,b-.15,hall+.74,hall+2.42,face,0x252928)
        for(let i=0;i<5;i++){
          const y=hall+.81+.29*i
          solid.box(m,y,face+dir*.041,w-.31,.046,.09,steel)
          for(let u=a+.24;u<b-.3;u+=.294){
            const colour=[0xc9a762,0x754632,0xd1d8d1,0x35636c,0x93492b][(Math.floor((u-a)*14)+i*3)%5]
            solid.box(u,y+.046,face+dir*.045,.237,.16,.056,colour)
          }
        }
        side(glass,a,b,hall+.74,hall+2.42,face+.10*dir,0x95bfd0,[.4,1.16,.65,1.45])
        for(let u=a;u<b;u+=1.36)solid.box(u,hall+.75,face+dir*.117,.045,1.69,.06,darkSteel)
        sign([m-1.35*dir,hall+2.53,face],[m+1.35*dir,hall+2.53,face],.41,2)
      }
    }
  }
  function cPavilion(){
    const {x1,x2,z1,z2,ceiling}=HERTSI_HALLS.C
    const cap=hall+1.29
    const [,toe,c,d]=HERTSI_BANKS[2].cut
    const landing=platform+3.46
    end(solid,c,d,cap,cap+.22,x2,concrete)
    end(solid,c,d,cap+.22,ceiling,x2,0xd5e4de,[.84,.93,1.34,1.26])
    for(const z of [c,.5,d])solid.box(x2,cap,z,.087,ceiling-cap,.075,pine)
    for(const y of [cap+.23,cap+.89,ceiling-.12])solid.box(x2,y,(c+d)/2,.145,.082,d-c,pine)
    solid.quad([x2,cap,c],[x2,cap,d],[toe,landing,d],[toe,landing,c],0x827d72,[1.22,1.3,.57,.53])
    for(const x of [-108.55,-106.14,-103.81]){
      const y=cap+(landing-cap)*(x-x2)/(toe-x2)
      solid.box(x,y-.092,.5,.136,.099,d-c,concrete)
      for(const z of [-.93,1.93])solid.box(x,y-.114,z,.096,.023,1.03,white)
    }
    for(const v of [c,d]){
      solid.quad([x2,hall,v],[x2,cap,v],[toe,landing,v],[toe,platform,v],0x919392,[.81,1.01,.67,.38])
      side(solid,-110.77,x2,hall,cap+.04,v,0xd2e1dd,[.62,.76,1.13,1.09])
      for(const x of [-110.76,-109.58,x2])solid.box(x,hall,v,.065,ceiling-hall,.066,pine)
      for(const y of [hall+.05,hall+.81,cap])solid.box(-109.68,y,v,2.18,.065,.09,pine)
      const inner=HERTSI_LIFTS.C.z+Math.sign(v)*.704
      side(solid,-109.03,x2,platform,cap+.11,inner,0xc3bfb6)
      solid.quad([x2,platform,inner],[x2,cap,inner],[toe,landing,inner],[toe,platform,inner],0x999590)
    }
    solid.box(-109.78,hall+2.72,.5,2.05,.375,1.61,steel)
    for(const v of [z1,z2]){
      const a=x1+.30
      for(let i=0;i<6;i++)solid.box(a+i*.33,hall+.41,v+.09*Math.sign(v),.27,1.89,.12,0x405b36)
      const green=[0x476c37,0x688047,0x315a3d,0x91a152,0x68854a]
      for(let i=0;i<16;i++)for(let j=0;j<14;j++){
        const x=a-.077+i*.117,h=hall+.44+j*.124
        const k=(i*i+2*j+i*j)%green.length
        side(solid,x-.08,x+.086,h,h+.184,v+Math.sign(v)*(.16+.009*k),green[k],[.53,.76,1.15,.94])
      }
    }
    horizontal(solid,x1,x2,ceiling+.12,z1,z2,0x667942)
    for(const v of [z1,z2])solid.box((x1+x2)/2,ceiling-.19,v,x2-x1,.37,.11,pine)
    for(const u of [x1,x2])solid.box(u,ceiling-.19,(z1+z2)/2,.12,.37,z2-z1,pine)
  }
  function upper(section:'AB'|'C'){
    const {x1,x2,z1,z2,ceiling}=HERTSI_HALLS[section],ab=section==='AB'
    const cuts=HERTSI_BANKS.filter(b=>ab?b.id!=='C':b.id==='C').map(b=>b.cut)
    const doors=ab?[HERTSI_PORTALS.A,HERTSI_PORTALS.B]:[HERTSI_PORTALS.C1,HERTSI_PORTALS.C2]
    const ramps=doors.map((p,i)=>{
      const [x,y]=hertsiLocal(p.position), z=i===0?z2:z1
      const inner=z-Math.sign(z)*(ab?.82:.35)
      return {x,y,z,inner,span:[x-1.10,x+1.10,Math.min(inner,z),Math.max(inner,z)] as const}
    })
    for(const [a,b,c,d] of hertsiFloorTiles([x1,x2+(ab?0:6.1),z1,z2],[...cuts,...(ab?[HERTSI_SHAFT]:[]),...ramps.map(r=>r.span)])){
      const light=(v:number)=>.86+.44*Math.abs(v)/z2
      horizontal(floor,a,b,hall,c,d,tiles,3.1,[light(c),light(c),light(d),light(d)])
      horizontal(solid,a,b,hall-.23,c,d,concrete)
    }
    for(const {x,y,z,inner} of ramps){
      const near=z+Math.sign(z)*.013, join=inner-Math.sign(z)*.012
      floor.quad([x-1.10,y,near],[x+1.10,y,near],[x+1.10,hall,join],[x-1.10,hall,join],
        tiles,[1.09,1.06,.92,.97],.76,.31)
      solid.quad([x-1.10,y+.002,z],[x+1.10,y+.002,z],
        [x+1.10,y+(hall-y)*.036+.002,z+(inner-z)*.036],[x-1.10,y+(hall-y)*.036+.002,z+(inner-z)*.036],darkSteel)
    }
    horizontal(solid,x1,x2,ceiling,z1,z2,0x89847a,1,[1.32,.81,.72,1.14])
    if(ab)for(const z of [-8.85,8.85]){
      solid.box(-.96,ceiling-.61,z,x2-x1,.12,.19,darkPine)
      for(let x=x1+.4;x+2.3<x2;x+=3.1)lamp(x,x+2.3,ceiling-.627,z,.081)
    }
    for(let x=x1+.19;x<x2;x+=high?.30:.6)solid.box(x,ceiling-.115,(z1+z2)/2,.049,.107,z2-z1,0xa9a9a0)
    for(const z of ab?[-5.66,0,5.72]:[-1.85,1.92]){
      solid.box((x1+x2)/2,ceiling-.83,z,x2-x1,.094,.109,pine)
      for(let x=x1+.48;x+1.86<x2;x+=1.88){
        if(high)rod([x,ceiling-.79,z],[x+.94,ceiling-.13,z],.028,pine,4)
        rod([x+.94,ceiling-.13,z],[x+1.86,ceiling-.79,z],.028,pine,4)
      }
    }
    for(let x=x1+.72;x<x2;x+=ab?4.37:2.81){
      const cross=ceiling-.79
      solid.box(x,cross,(z2+z1)/2,.106,.094,z2-z1,0xb5b6b0)
      if(high&&ab)for(let k=-8;k<8;k+=2)rod([x,cross,k],[x,ceiling-.10,k+1],.028,0xa3a59d,4)
      if(ab){
        const pier=Math.abs(x)<.75?1.12:x
        for(const z of [-4.32,4.36])post(pier,hall,z,cross)
      }
    }
    const halfWidth=ab?1.23:1.075
    function door(q:number,z:number,label:string){
      const q0=q-halfWidth,q1=q+halfWidth
      horizontal(solid,q-.03,q+.03,hall+.002,z-.58,z+.58,darkSteel)
      for(const x of [q0,q1])solid.box(x,hall,z,.085,2.72,.13,steel)
      solid.box(q,hall+2.47,z,halfWidth*2,.24,.14,steel)
      const inward=z>0?-.033:.033
      const dir=z>0?1:-1
      const shadeY=ceiling-(ab?.32:.044)
      const w=ab?6.84:3.72
      solid.box(q,shadeY,z+dir*.84,w,.085,1.82,pine)
      for(const side of [-1,1]){
        const u=q+side*(halfWidth+.20)
        rod([u,shadeY+.11,z+dir*.03],[u,shadeY+.56,z+dir*.02],.038,pine)
        rod([u,shadeY+.54,z+dir*.02],[u,shadeY+.089,z+dir*1.52],.022,pine)
        solid.box(u,shadeY-.136,z+dir*.82,.069,.136,1.68,pine)
      }
      lamp(q-halfWidth,q+halfWidth,shadeY-.049,z+dir*.94,.129)
      wayfinding.face([q,z+dir*.121],[0,-dir],hall+2.44,halfWidth*2+.31,.464,{letter:label,fascia:true})
      wayfinding.face([q,z-dir*.128],[0,dir],hall+2.44,halfWidth*2+.31,.464,{letter:label,fascia:true})
      const pole=q+dir*(halfWidth+.35)
      solid.box(pole,hall+2.7,z,.067,1.45,.067,steel)
      solid.box(pole,hall+3.95,z,.67,.91,.67,red)
      for(const axis of [[0,1],[0,-1],[1,0],[-1,0]] as const)
        wayfinding.face([pole-.34*axis[0],z-.34*axis[1]],axis,hall+4.1,.64,.64,'metro')
      const inner=z-dir*1.85
      if(ab)horizontal(solid,q-1.21,q+1.21,hall+.005,inner-.68,inner+.68,0x373837)
      // Dark steel portal sits in the glass wall; daylight reads through
      // the actual open leaves, not a textured solid glass substitute.
      for(const x of [q0+.051,q1-.051])solid.box(x,hall+.17,z,.036,2.28,.165,darkSteel)
      solid.box(q,hall+2.38,z,halfWidth*2,.056,.22,pine)
      solid.box(q,hall+2.775,z,halfWidth*2,.052,.28,0x535e53)
      for(const x of [q0+.27,q1-.27]){
        solid.box(x,hall+2.545,z+inward*3.1,.23,.145,.045,0x368457)
        side(solid,x-.077,x+.077,hall+2.583,hall+2.602,z+inward*3.4,white,[1.15,1.15,1.15,1.15])
      }
    }
    function facade(z:number,q:number,label:string){
      for(const [a,b] of [[x1,q-halfWidth],[q+halfWidth,x2]]){
        side(glass,a,b,hall+.65,ceiling-.254,z,0x93b3b0,[.61,.74,.98,1.12])
        side(solid,a,b,hall,hall+.65,z,ab?0x536050:0x505c52)
        // The original city sheet is intentionally retained up to the
        // glazing. Lap the opaque panel and tile by 36 mm on the inside:
        // this covers the 23 mm retained rim above the slab without
        // moving the glass, the entrance or the exterior grade.
        if(!ab)cPlinth.box((a+b)/2,hall-.012,z-Math.sign(z)*.018,b-a,.120,.036,0x505c52)
        solid.box((a+b)/2,hall+1.76,z,b-a,.055,.103,pine)
        for(let x=a;x<b;x+=ab?1.86:1.25)solid.box(x,hall,z,.064,ceiling-hall,.10,pine)
      }
      side(glass,q-halfWidth,q+halfWidth,hall+2.72,ceiling-.24,z,0xaec1bb)
      door(q,z,label)
    }
    for(const [i,p] of doors.entries()){const [x]=hertsiLocal(p.position);facade(i===0?z2:z1,x,hertsiPublicLabel(p.id)!)}
    for(const x of [x1,x2])for(const [a,b] of (!ab&&x===x2?[[z1,-1.82],[2.86,z2]]:[[z1,z2]])){
      end(glass,a,b,hall+.63,ceiling-.25,x,0x9bbaaf,[.73,.79,.92,.99])
      end(solid,a,b,hall,hall+.63,x,pine)
      for(let z=a;z<b;z+=ab?1.79:1.08)solid.box(x,hall,z,.069,ceiling-hall,.062,pine)
    }
    // Main post-renovation hall: green-ended vertical bar pendants in
    // conifer-like clusters, located over the actual stairs and aisle.
    if(!ab)cPavilion()
    const areas=ab?[[-15,-7],[-7,2],[2,9]]:[]
    for(const [a,b] of areas)for(let i=0;i<(high?36:20);i++){
      const x=a+(b-a)*(((i*19+3)%47)/47), z=(z2-z1)*(((i*13+2)%43)/43-.5)*.62
      const drop=.73+(i*11%13)*.058
      const y=ceiling-drop
      rod([x,y+.39,z],[x,ceiling-.035,z],.010,darkSteel,5)
      rod([x,y-.035,z],[x,y+.39,z],.081,pine)
      rod([x,y-.178,z],[x,y-.034,z],.075,0xfff3cf,high?10:7)
      if(high)rod([x,y-.178,z],[x,y-.164,z],.081,0xffe6ad,10)
    }
    if(ab){
      core()
      for(const z of [-8.45,8.45])for(const x of [-4.39,3.72])bench(x,hall,z,5,z>0?1:-1)
      for(const wing of [-16.41,9.86]){
        screen(wing,hall,0,'z',18.76,3.11)
        for(let z=-9.2;z<9.3;z+=2.31)solid.box(wing,hall,z,.097,3.18,.106,pine)
        for(let y=.32;y<3.01;y+=.31)solid.box(wing,hall+y,0,.03,.021,18.75,darkPine)
      }
      for(const dir of [-1,1]){
        const x=dir>0?1.27:-7.9,z=dir*2.85
        rod([x,hall,z],[x,hall+1.12,z],.064,steel,24)
        solid.box(x,hall+.94,z,.28,.36,.19,darkSteel)
        side(solid,x-.122,x+.122,hall+1.014,hall+1.252,z+.103*dir,0x134860)
        side(solid,x-.072,x+.072,hall+1.13,hall+1.216,z+.106*dir,0x7dc7dc)
        solid.box(x,hall+1.29,z,.285,.031,.207,0x00a095)
        horizontal(solid,x-.46,x+.46,hall+.004,z-.53,z+.53,0x343737)
      }
      for(const [x,z] of [[-8.8,-7.7],[8.93,6.45]]){
        const d=Math.sign(x),u=x-d*.28
        solid.box(x,hall,z,.54,1.99,1.08,steel)
        end(solid,z-.47,z+.47,hall+.29,hall+1.86,u,0x263344)
        sign([u-d*.01,hall+1.63,z-d*.44],[u-d*.01,hall+1.63,z+d*.44],.187,6)
        end(solid,z-.36,z+.36,hall+.97,hall+1.526,u-d*.015,0x87b8c2)
        for(let j=0;j<3;j++)end(solid,z-.28,z+.18,hall+1.35-j*.12,hall+1.42-j*.12,u-d*.02,white)
        solid.box(u,hall+.81,z,.19,.065,.69,black)
      }
      for(const bank of HERTSI_BANKS.filter(b=>b.id!=='C')){
        const [a,b,c,d]=bank.cut
        for(const z of [c,d])screen((a+b)/2,hall,z,'x',b-a,1.12)
        screen(bank.lower<bank.upper?a:b,hall,(c+d)/2,'z',d-c,1.12)
      }
      wayfinding.hanging([-5.96,0],[1,0],hall,3.72,'platform',['A B','Bussit','Bussar','↑'],3.12)
      wayfinding.hanging([-.31,.13],[-1,0],hall,3.59,'platform',['A B','Bussit','Bussar','↑'],3.12)
      for(const dir of [-1,1]){
        const side=dir>0?'B':'A'
        wayfinding.hanging([.02,dir*6.02],[0,dir],hall,3.23,
          [side,dir>0?'Bussit':'Hiihtomäentie',dir>0?'Bussar':'Skidbacksvägen','↑'],'platform',3.13)
      }
      rod([-.02,hall+3.46,.08],[-.02,hall+3.46,.15],.245,brokenWhite,high?32:16)
      rod([-.02,hall+3.46,.162],[.038,hall+3.54,.162],.018,black,4)
      rod([-.02,hall+3.46,.164],[-.02,hall+3.60,.164],.013,black,4)
    }
  }
  function posters(){
    const designs=[['SAARISTO','SKÄRGÅRD','#14445c','#d9884d','#f4e3b4'],['KESÄ','SOMMAR','#21534d','#b7c87b','#f4c572'],
      ['JAZZ','HELSINKI','#412f47','#c85542','#ffdbaa'],['YÖ','NATT','#222e45','#51849c','#d1d7bc']]
    const map=paint(512,1536,c=>designs.forEach(([fi,sv,ink,sky,sun],i)=>{
      const y=(3-i)*384
      c.fillStyle=sky;c.fillRect(0,y,512,384)
      c.fillStyle=sun;c.beginPath();c.arc(362,y+149,99,0,Math.PI*2);c.fill()
      for(let j=0;j<4;j++){
        c.fillStyle=[ink,sky,sun,ink][j];c.beginPath()
        c.moveTo(0,y+384)
        for(let x=0;x<=512;x+=8)c.lineTo(x,y+193+j*41+Math.sin(x*.019+i+j)*24+Math.cos(x*.043+j)*9)
        c.lineTo(512,y+384);c.fill()
      }
      c.fillStyle='#fff9e9';c.font='bold 72px Arial';c.fillText(fi,24,y+80,422)
      c.font='36px Arial';c.fillText(sv,27,y+124,290)
    }))
    resources.push(()=>map.dispose())
    const art=new Batch(hertsiWorld,map)
    for(const dir of [-1,1])for(let i=0;i<54;i++){
      const x=-111.3+2.36*i,z=dir*10.444
      if(i%9>5)continue
      solid.box(x,platform+.29,z,2.15,1.63,.085,steel)
      solid.box(x,platform+.342,z-dir*.046,2.067,1.526,.031,0x282729)
      const row=(Math.floor(i/9)+Math.floor(i/2)+(dir>0?1:0))%4
      const v=z-dir*.067
      art.quad([x+dir,platform+.38,v],[x-dir,platform+.38,v],[x-dir,platform+1.83,v],[x+dir,platform+1.83,v],
        0xffffff,[.86,.89,1.17,1.07],1,.248,.001+row*.25)
    }
    for(const dir of [-1,1])for(let i=0;i<3;i++){
      const x=-100.4+i*1.46,v=dir*2.785
      side(solid,x,x+1.01,platform+.43,platform+1.83,dir*2.802,steel)
      art.quad([x+.50+dir*.479,platform+.48,v],[x+.50-dir*.479,platform+.48,v],
        [x+.50-dir*.479,platform+1.79,v],[x+.50+dir*.479,platform+1.79,v],
        0xffffff,[.86,.89,1.17,1.07],1,.248,.001+.25*(i+(dir>0?1:0)))
    }
    resources.push(art.finish(group))
  }
  function platformFurniture(){
    for(const x of [-76.5,-35.8]){
      shadow(x,platform,0,1.25,1.11)
      solid.box(x,platform,0,1.13,1.94,.83,0x9f2522)
      for(const dir of [-1,1]){
        const z=dir*.426
        side(solid,x-.51,x+.51,platform+.46,platform+1.82,z,0x252731)
        for(let j=0;j<5;j++){
          const y=platform+.49+.257*j
          solid.box(x,y,z,.92,.035,.035,steel)
          for(let k=0;k<6;k++){
            const u=x-.38+.15*k
            solid.box(u,y+.033,z+dir*.024,.105,.17,.073,[0xc34136,0x476790,0xd3a452,0x4c9079][(j+k*3)%4])
            side(solid,u-.048,u+.048,y+.09,y+.133,z+.064*dir,brokenWhite)
          }
        }
        solid.box(x,platform+.19,z,.67,.144,.069,black)
        solid.box(x,platform+1.84,z,1.02,.079,.049,white)
      }
    }
    for(const [x,z] of [[-18.2,.52],[11.3,.28],[-90,.35]]){
      const dir=x>0?-1:1
      wayfinding.hanging([x,z],[dir,0],platform,3.54,
        x< -80?['A B','Hiihtomäentie','Skidbacksvägen','↑']:['A B','Bussit','Bussar','↑'],
        ['C','Hertta','Hertta','↑'],3.8)
    }
  }
  function lower(){
    posters()
    platformFurniture()
    const bands=high?100:64, dx=(east-west)/bands
    const boundary=fitted??hertsiArtEdge
    function floorStrip(a:number,b:number){
      const edgeA=(side:number)=>boundary(a,side),edgeB=(side:number)=>boundary(b,side)
      const levels=[0,.092,.23,.49,.79,.92,1]
      const tint=[1.4,1.32,.95,.66,.97,1.33,1.42]
      const lane=(u:number,v:number,t:number)=>u+(v-u)*t
      const brightness=(x:number)=>.96+.09*Math.sin(x*1.055)+.17*Math.exp(-((x+15)**2)/30)
      const p=(x:number,i:number):Point=>[x,platform,lane(boundary(x,-1),boundary(x,1),levels[i])]
      for(let i=1;i<levels.length;i++){
        const f=brightness(a),g=brightness(b)
        floor.quad(p(a,i-1),p(b,i-1),p(b,i),p(a,i),0xc3b7a7,[f*tint[i-1],g*tint[i-1],g*tint[i],f*tint[i]])
      }
      for(const dir of [-1,1]){
        const ribbon=(batch:Batch,inner:number,outer:number,y:number,color:number,reps:number)=>{
          const at=edgeA(dir),end=edgeB(dir)
          batch.quad([a,y,at-dir*inner],[b,y,end-dir*inner],[b,y,end-dir*outer],[a,y,at-dir*outer],
            color,undefined,(b-a)/reps,1)
        }
        ribbon(solid,.98,.013,platform+.002,0xe3d8bd,1)
        ribbon(tactile,.71,.37,platform+.004,0xfffce9,.52)
        ribbon(solid,1.04,.992,platform+.004,0xe0aa33,1)
        solid.quad([a,platform-1.14,edgeA(dir)],[b,platform-1.14,edgeB(dir)],
          [b,platform,edgeB(dir)],[a,platform,edgeA(dir)],0x716b63,[.51,.56,1,1])
      }
    }
    for(let i=0;i<bands;i++){
      const a=west+dx*i,b=a+dx
      // Finer authored slab edges must not multiply signs, posts or wall bays.
      const n=fitted?Math.ceil(dx/.5):1
      for(let j=0;j<n;j++)floorStrip(a+j*dx/n,a+(j+1)*dx/n)
      for(const dir of [-1,1]){
        const face=dir*(maxHalf+4.4),tone=i%4<2?.92:1.04
        side(solid,a,b,platform-1.38,platform+4.57,face,0x6e635d,[.39,.48,tone,tone])
        side(solid,a,b,platform+2.2,platform+2.52,face-dir*.031,red,[tone,1,1.12,.97])
        side(solid,a,b,platform+2.05,platform+2.2,face-dir*.034,brokenWhite)
        side(solid,a,b,platform+.15,platform+1.83,face-dir*.055,0x666464,[.7,.76,1,1])
        if(i%3===0)solid.box((a+b)/2,platform+.035,face-dir*.12,.063,2.03,.076,steel)
        if(i%12===2){
          const x=(a+b)/2
          sign([x+dir*1.72,platform+2.256,face-dir*.047],[x-dir*1.72,platform+2.256,face-dir*.047],.28,0)
        }
      }
    }
    // Broad square concrete coffers are an actual construction feature, not
    // a decorative flat tunnel bitmap. Omit coffers at the exposed AB wells.
    const crown=platform+4.55
    const roofBands=hertsiFloorTiles([west,east,-maxHalf-4.45,maxHalf+4.45],[...HERTSI_BANKS.map(b=>b.cut),HERTSI_SHAFT])
    for(const [a,b,c,d] of roofBands){
      horizontal(solid,a,b,crown,c,d,0x665f58,2,[.48,.67,.76,.53])
      for(let x=a+.16;x+.13<b;x+=2.76)solid.box(x,crown-.49,(c+d)/2,.24,.49,d-c,concrete)
      for(const z of [-8.38,-5.70,-2.81,0,2.81,5.70,8.38]){
        if(z>c+.11&&z<d-.11)solid.box((a+b)/2,crown-.49,z,b-a,.49,.21,concrete)
      }
    }
    for(const dir of [-1,1]){
      const z=dir>0?4.47:-3.67
      for(let x=west;x<east-.12;x+=2.46){
        const b=Math.min(east,x+2.46),length=b-x
        solid.box(x+length/2,platform+3.51,z,length,.32,1.21,0xcac1aa)
        for(const k of [-1,1])solid.box(x+length/2,platform+3.45,z+.59*k,length,.20,.052,0xf4ddba)
        horizontal(solid,x,b,platform+3.50,z-.545,z+.545,0xffebc3,1,[.71,1.06,1.01,.71])
        solid.box(x,platform+3.447,z,.071,.22,1.21,0xd7b990)
        lamp(x+.025,b-.025,platform+3.426,z,.128)
      }
    }
    for(let i=0;i<21;i++){
      const x=-91.47+5.23*i
      if(x>-16.8&&x<9.5)continue
      for(const dir of [-1,1]){
        const z=.39+dir*2.08
        post(x,platform,z,platform+3.69)
        if((i+(dir>0?0:1))%4===0){
          const bin=z-dir*.32
          rod([x,platform+.52,bin],[x,platform+.93,bin],.16,steel,24)
          rod([x,platform+.926,bin],[x,platform+.953,bin],.171,darkSteel)
          rod([x,platform+.949,bin],[x,platform+.955,bin],.131,black)
        }
      }
      if(x< -22){
        for(let j=0;j<3;j++){
          const u=x+j*1.738+.861
          solid.box(u,platform+3.516,.39,1.71,.122,4.91,0x303743)
          solid.box(u-.855,platform+3.496,.39,.018,.058,4.92,0x878d8d)
          if(j===1)horizontal(solid,u-.065,u+.065,platform+3.481,-1.96,2.74,white,1,[1.78,1.8,1.9,1.84])
        }
      }
    }
    for(const x of [-87,-66.55,-47,-25.1,14.4])for(const dir of [-1,1] as const)bench(x,platform,.35+dir*.44,4,dir===1?-1:1)
    for(const x of [-85,-63,-40,-22,14])for(const dir of [-1,1]){
      const z=.43+dir*3.23
      solid.box(x,platform+2.61,z,.145,.49,2.27,0x172b3b)
      for(const k of [-1,1]){
        solid.box(x,platform+3.10,z+k*.81,.05,.376,.05,darkSteel)
        sign([x-.076*k,platform+2.66,z-k*1.08],[x-.076*k,platform+2.66,z+k*1.08],.39,dir>0?4:3)
      }
    }
    // A render-only representation of the two straight platform tracks,
    // built along the reviewed boarding edges, not a loaded runtime railway.
    for(const dir of [-1,1]){
      const y=platform-1.1, wall=dir*(maxHalf+4.44)
      const edge=(x:number)=>hertsiArtEdge(x,dir), rail=(x:number)=>edge(x)+dir*1.68
      const x0=west-21,x1=east+18
      solid.quad([x0,y-.18,edge(x0)],[x1,y-.18,edge(x1)],[x1,y-.18,wall],[x0,y-.18,wall],
        0x423e3d,[.58,.59,.78,.62])
      if(!hasCorridorRails){
        for(let x=x0;x<x1;x+=.625)solid.box(x,y-.12,rail(x),.205,.08,2.37,0x7d7771)
        for(const side of [-.762,.762]){
          for(const [a,b] of [[x0,-110.5],[-110.5,17.42],[17.42,x1]]){
            const c=rail(a)+side,d=rail(b)+side
            solid.quad([a,y-.001,c-.038],[b,y-.001,d-.038],[b,y-.001,d+.038],[a,y-.001,c+.038],
              steel,[.81,.94,1.11,1.05])
            solid.quad([a,y-.001,c+.04],[b,y-.001,d+.04],[b,y-.081,d+.044],[a,y-.081,c+.044],darkSteel)
          }
        }
      }
      for(const finishAt of [west-15,east+14]){
        const face=wall
        solid.box(finishAt,platform+2.92,rail(finishAt),.27,.39,4.35,0x473e37)
        side(solid,Math.min(finishAt,finishAt<west?west:east),Math.max(finishAt,finishAt<west?west:east),
          platform-1.38,platform+4.49,face,0x54504b,[.62,.50,.53,.78])
        const from=finishAt<west?finishAt:finishAt-16
        horizontal(solid,from,from+16,platform+4.46,Math.min(edge(finishAt),wall),Math.max(edge(finishAt),wall),0x54504b)
      }
    }
  }
  function lowerC(){
    const [a,b]=[-102.01,-93.45],hw=2.86,roof=platform+2.87
    horizontal(floor,a,b,platform+.005,-hw,hw,tiles,2)
    horizontal(solid,a,b,roof,-hw,hw,0x726f68)
    for(const dir of [-1,1]){
      const head=-110.12
      side(solid,head,a,platform,platform+3.89,dir*hw,0x8e8b81,[.54,.64,.92,.88])
      side(solid,head,a,platform+.26,platform+2.06,dir*(hw-.05),0x92a6ad,[.66,.72,.92,.89])
      for(let x=head+.38;x<a;x+=1.36)solid.box(x,platform+.24,dir*(hw-.055),.013,1.8,.019,0x60717a)
      for(let x=a;x<b;x+=1.48){
        const e=Math.min(b,x+1.48)
        side(ceramic,x,e,platform+.087,platform+2.079,dir*hw,0x93aeb8,[.9,.86,1.03,1.1])
        for(let y=platform+.25;y<platform+2.06;y+=.21)solid.box((x+e)/2,y,dir*(hw-.015),e-x,.012,.01,0x70858d)
        for(let t=x;t<e;t+=.21)solid.box(t,platform+.128,dir*(hw-.018),.008,1.935,.012,0x78949a)
      }
      side(solid,a,b,platform+2.43,roof+.01,dir*hw,0x736d63)
      side(solid,a,b,platform+2.081,platform+2.203,dir*hw,brokenWhite)
      side(solid,a,b,platform+2.208,platform+2.46,dir*hw,red)
      sign([-101.7+dir*1.64,platform+2.224,dir*(hw-.028)],[-101.7-dir*1.64,platform+2.224,dir*(hw-.028)],.21,0)
    }
    for(let x=a+.2;x+1.7<b;x+=2.05){
      solid.box(x+.82,roof-.097,0,1.62,.077,5.17,darkSteel)
      for(let z=-2.56;z<=2.56;z+=high?.108:.285)solid.box(x+.82,roof-.128,z,1.58,.024,.016,steel)
      for(const z of [-2.49,2.49])lamp(x,x+1.63,roof-.142,z,.061)
    }
    const k=HERTSI_LIFTS.C
    for(const dir of [-1,1]){
      const y=dir>0?platform:hall
      wayfinding.face([k.x+dir*(k.depth+.12),k.z],[-dir,0],y+2.30,1.33,.291,'lift')
    }
    wayfinding.hanging([-100.42,.47],[-1,0],platform,2.99,['C','Hertta','Hertta','↑'],'platform',2.76)
    const head=k.x+k.depth-.023
    horizontal(solid,head,a,platform+2.91,-.20,1.13,darkSteel)
    for(const sign of [-1,1]){
      const lane=k.z+sign*.71
      side(solid,-109.09,a,platform,platform+2.92,lane,0xacc4cc,[.47,.65,1.12,.99])
      for(let x=-108.91;x<a;x+=.31)solid.box(x,platform,lane-sign*.009,.008,2.91,.013,0x637982)
      for(let y=.27;y<2.88;y+=.31)solid.box(-105.56,platform+y,lane-sign*.009,7.05,.008,.013,0x637982)
      lamp(head,a,platform+2.89,.5+.36*sign,.081)
    }
  }
  function bank(bank:typeof HERTSI_BANKS[number]){
    const {upper,lower,lanes}=bank
    const lo=platform+.005,hi=hall,run=upper-lower
    const steps=Math.ceil((hi-lo)/.174)
    const [a,b,c,d]=bank.cut
    const cap=upper>lower?b:a, lip=upper+Math.sign(lower-upper)*.016
    horizontal(floor,Math.min(cap,lip),Math.max(cap,lip),hall,c,d,tiles)
    for(const v of [c+.018,d-.018]){
      solid.quad([lower,lo,v],[upper,lo,v],[upper,hi,v],[lower,lo,v],0x8e8d88,[.69,.41,1.05,.69])
      solid.quad([lower,lo,v],[upper,hi,v],[upper,hi+.057,v],[lower,lo+.057,v],steel)
    }
    if(bank.id!=='C'){
      const bottom=Math.min(upper,lower),top=Math.max(upper,lower)
      const stop=upper-Math.sign(run)*.04
      end(solid,c,d,lo,hi-.012,stop,0x939694,[.54,.56,1.17,1])
      for(let x=bottom+.5;x<top;x+=1.17){
        const y=lo+(hi-lo)*(x-lower)/run
        for(const v of [c+.014,d-.014])solid.box(x,lo,v,.019,y-lo,.026,darkSteel)
      }
    }
    for(const {z,width,shape} of lanes){
      if(shape==='escalator')continue
      const z0=z-width/2,z1=z+width/2
      for(let i=0;i<steps;i++){
        const a=lower+run*i/steps,b=lower+run*(i+1)/steps
        const y=lo+(hi-lo)*i/steps, h=(hi-lo)/steps
        horizontal(solid,Math.min(a,b),Math.max(a,b),y,z0,z1,bank.id==='C'?0x4c4945:0x88847b,.7,[1.15,.88,.86,1.0])
        end(solid,z0,z1,y,y+h,b,bank.id==='C'?0x615f5d:concrete,[.52,.62,.97,.87])
        if(high)horizontal(solid,Math.min(a,b),Math.min(a,b)+.025,y+.001,z0,z1,0xbbad90)
      }
      for(const zz of [z0-.07,z1+.07]){
        solid.quad([lower,lo,zz],[upper,hi,zz],[upper,hi+.87,zz],[lower,lo+.87,zz],
          bank.id==='C'?0x93afba:0xcec9bf,[.68,.74,1.04,.94])
        rod([lower,lo+.89,zz],[upper,hi+.89,zz],.042,steel,high?24:12)
        rod([lower-.48*Math.sign(run),lo+.86,zz],[lower,lo+.89,zz],.042,steel)
        rod([upper+Math.sign(run)*.61,hi+.87,zz],[upper,hi+.89,zz],.042,steel)
      }
    }
  }

  if(surface==='all'||surface==='platform'){lower();lowerC()}
  if(surface==='all'||surface==='AB')upper('AB')
  if(surface==='all'||surface==='C')upper('C')
  for(const b of HERTSI_BANKS)if(surface==='all'||surface==='platform'||(b.id==='C'?surface==='C':surface==='AB'))bank(b)
  resources.push(wayfinding.finish(local),fixtures.finish(local))
  for(const batch of [solid,floor,ceramic,tactile,lettering])resources.push(batch.finish(group))
  if(surface==='all'||surface==='C'){
    resources.push(cPlinth.finish(group))
    group.children.at(-1)!.name='Herttoniemi C interior glazing plinth'
  }
  resources.push(shadows.finish(group,.84),()=>shadeMap.dispose(),glass.finish(group))
  const glazing=group.children[group.children.length-1] as Mesh
  const g=glazing.material as MeshBasicMaterial
  g.transparent=true;g.opacity=.16;g.depthWrite=false;glazing.renderOrder=3
  for(const {geometry,material,matrices} of fittings.values()){
    const mesh=new InstancedMesh(geometry,material,matrices.length)
    for(const [i,m] of matrices.entries())mesh.setMatrixAt(i,m)
    mesh.instanceMatrix.needsUpdate=true
    mesh.computeBoundingSphere()
    group.add(mesh)
    resources.push(()=>mesh.dispose())
  }
  return {group,dynamic:transport.dynamic,contact:transport.contact,update:belts.update,dispose(){
    transport.dispose();belts.dispose()
    group.removeFromParent()
    for(const resource of resources)resource()
    for(const map of Object.values(maps))map.dispose()
    marker.dispose()
    for(const mesh of cylinderCache.values())mesh.dispose()
    for(const material of materialCache.values())material.dispose()
    group.clear()
  }}
}
