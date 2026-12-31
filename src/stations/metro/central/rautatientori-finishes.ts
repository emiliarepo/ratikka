import {Mesh,MeshBasicMaterial,type Group} from 'three'
import {Fn,abs,dot,exp,float,fract,max,min,mix,positionLocal,smoothstep,vec2,vec3} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {dress,ink,painted} from '../../../render/dress.js'
import {steady} from '../../../render/gpu/nodes.js'
import {litFascia} from '../../parts/platforms/illumination.js'
import {carriageLight,lampFace} from '../../parts/platforms/gleam.js'
import {Batch,finishEach,type Point} from '../../parts/platforms/frame.js'
import {adverts} from '../../parts/adverts/index.js'
import {paint} from '../../parts/platforms/finishes.js'
import {glazed,rawConcrete,trodden} from '../../parts/platforms/surfaces.js'
import {initialLevel} from '../../../render/levels.js'
import type {PlatformInterior} from '../../parts/platforms/interior.js'
import {exitBanks,metroRed,stationName,platformStrip} from '../../parts/platforms/wayfinding.js'

const white=0xffffff,ultra=initialLevel.passes===3
type Paint=CanvasRenderingContext2D
type F=Node<'float'>

function glaze(c:Paint){
  c.fillStyle='#85796e'
  c.fillRect(0,0,512,512)
  for(let i=0;i<32;i++)for(let j=0;j<20;j++){
    const v=224+Math.round(11*Math.cos(23*i+38*j)+8*Math.sin(i*81+j*5))
    const y=j*25.6
    c.fillStyle='rgb('+v+','+(v-4)+','+(v-11)+')'
    c.fillRect(i*16,y,15,24.8)
    c.fillStyle='rgba(255,255,255,.52)'
    c.fillRect(i*16+1,y+1,3,23)
    c.fillStyle='rgba(54,44,37,.14)'
    c.fillRect(i*16+13,y,2,24.8)
  }
}

function ribs(c:Paint){
  for(let i=0;i<32;i++)for(const [j,color] of [0x62,0x71,0xe7,0xfc,0xcc,0xb3,0x90,0x66].entries()){
    c.fillStyle='rgb('+color+','+color+','+color+')'
    c.fillRect(i*8+j,0,1,16)
  }
}

function guide(c:Paint,{station,line}:PlatformInterior){
  function rect(x:number,y:number,w:number,h:number,tone:string){
    c.fillStyle=tone
    c.fillRect(x,y,w,h)
  }
  function disc(x:number,y:number,r:number,tone:string){
    c.fillStyle=tone
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()
  }
  const blue='#086597',ink='#153147',paper='#fbfaf5'
  rect(0,0,1024,256,paper)
  rect(0,0,192,256,blue)
  disc(95,102,72,paper)
  c.textAlign='center'
  c.fillStyle=blue
  c.font='bold 142px Georgia'
  c.fillText('i',96,149)
  c.fillStyle=paper
  c.font='bold 23px Arial'
  c.fillText('Rautatientori',96,218,170)
  rect(203,0,821,39,metroRed)
  c.fillStyle=paper
  c.textAlign='left'
  c.fillText('M     Metro    ·    Rautatientori    Järnvägstorget    Central Railway Station',219,28,776)
  const dx=771/line.length
  rect(229+dx/2,135,771-dx,6,metroRed)
  for(const [i,s] of line.entries()){
    const x=229+(i+.5)*dx,y=i%2?184:86,here=s.id===station.id
    disc(x,138,here?15:9,here?ink:metroRed)
    disc(x,138,5,paper)
    c.fillStyle=ink
    c.textAlign='center'
    c.font='bold 14px Arial';c.fillText(s.fi,x,y,dx*1.95)
    c.font='13px Arial';c.fillText(s.sv,x,y+14,dx*1.95)
  }
  rect(203,221,821,35,blue)
  c.fillStyle=paper;c.font='bold 19px Arial'
  c.fillText('Ulos  A–S       Rautatieasema       Järnvägsstation       Railway station',613,244)
}

export function finishes(room:PlatformInterior){
  const {world}=room.frame
  const ceramic=paint(512,512,glaze),metal=paint(256,16,ribs),map=paint(1024,256,c=>guide(c,room))
  const names=paint(1536,256,c=>{
    const [exit]=exitBanks(room.station)
    for(const dir of [0,1]){
      const y=dir*128
      stationName(c,y,64,room.station.fi,room.station.sv,1536,29)
      platformStrip(c,y+64,64,exit,undefined,dir===1,1536,14.5)
    }
  })
  const tile=new Batch(world,ceramic),flute=new Batch(world,metal)
  const signs=new Batch(world,names),post=new Batch(world,map),ads=adverts(world,room.station.id)
  const paving=Batch.platformFloor(world,room.maps.floor,([x,,z])=>[x/2.4,z/2.4])
  function ribbon(a:Point,b:Point,right:boolean,h=.56){
    const top=(p:Point):Point=>[p[0],p[1]+h,p[2]]
    signs.quad(a,b,top(b),top(a),white,undefined,1,126/256,(right?1:129)/256)
  }
  function guideBoard(a:Point,b:Point,h:number){
    post.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],white,undefined,1,254/256,1/256)
  }
  function* finishing(){
    const dispose=yield* finishEach([tile,flute,signs,post,paving],room.group),papers=yield* ads.finishing(room.group)
    for(const mesh of room.group.children)if(mesh instanceof Mesh&&mesh.material instanceof MeshBasicMaterial){
      if(mesh.material.map===metal||mesh.material.map===ceramic)mesh.material.userData.lining=mesh.material.map===metal?'metal':'tile'
    }
    return ()=>{
      papers()
      for(const d of dispose)d()
      for(const t of [ceramic,metal,names,map])t.dispose()
    }
  }
  return {tile,flute,ribbon,guideBoard,advert:ads.frame,paving,finishing}
}

/** In island metres the strips run across the vault in forty equal bays.
 * Use the nearest point of each strip, with diffuse return from the
 * warm lining below it and a cooler wash on the rough vault above. */
export function lightIsland(group:Group,frame:PlatformInterior['frame'],stone:PlatformInterior['maps']['stone']){
  const [x,y,z]=frame.world([0,0,0]),[u,,v]=frame.world([1,0,0]),[a,,b]=frame.world([0,0,1])
  const det=(u-x)*(b-z)-(v-z)*(a-x),pitch=frame.length/40
  const strips=(along:F,across:F)=>{
    const dx=fract(along.div(pitch).add(.5)).sub(.5).mul(pitch)
    const inner=min(abs(across.sub(1.93)),abs(across.sub(6.07))).sub(1.04)
    return {dx,dz:max(0,min(inner,abs(across.sub(10.94)).sub(1.67)))}
  }
  const axis=[(u-x),(v-z)]
  const light=(kind:'floor'|'tile'|'metal'|'rock'|'plain')=>Fn(()=>{
    const floor=kind==='floor'
    const offset=positionLocal.xz.sub(vec2(x,z))
    const along=dot(offset,vec2(b-z,x-a)).div(det).toVar()
    const beside=dot(offset,vec2(z-v,u-x)).div(det).toVar(),across=abs(beside).toVar()
    const h=positionLocal.y.sub(y).toVar()
    const {dx,dz}=strips(along,across)
    const rise=float(3.527).sub(h)
    const radius=rise.abs().mul(.36).add(.36)
    const distance=dx.pow2().add(dz.pow2())
    const pool=radius.pow2().div(radius.pow2().add(distance)).pow2()
    const ends=smoothstep(0,7,min(along,float(frame.length).sub(along)))
    const aisle=smoothstep(12.9,16.9,across).oneMinus().mul(ends.mul(.63).add(.37))
    const returnLight=mix(vec3(.22,.24,.31),vec3(.48,.37,.27),smoothstep(.15,2.4,h).oneMinus())
    const spill=vec3(1,.93,.8).mul(pool).mul(smoothstep(-.4,.4,rise).mul(1.4).add(.33))
    const edge=abs(across.sub(frame.half(0)-.063))
    const strip=vec3(.57,.65,.79).div(edge.pow2().add(h.sub(2.48).pow2().mul(.25)).add(.52))
    const bounce=returnLight.add(strip).add(spill).mul(aisle.mul(.91).add(.09)).toVar()
    if(floor)return (ultra?trodden(painted.mul(vec3(1.29,1.41,1.55)),8):painted).mul(bounce).mul(ultra?.72:.59).add(carriageLight())
    if(ultra&&kind==='rock')bounce.addAssign(vec3(.23,.21,.185).mul(smoothstep(3.3,4.4,h)))
    const surface=!ultra||kind==='plain'?painted:kind==='rock'?rawConcrete():glazed(kind,vec2(along,beside),h,3.527,axis,(at,blur)=>{
      const lamp=strips(at.x,abs(at.y)),far=lamp.dx.pow2().add(lamp.dz.pow2())
      return exp(far.div(blur.mul(blur)).negate()).mul(float(.12).div(blur)).mul(2.2)
    })
    const foot=smoothstep(.02,.85,h).mul(.62).add(.38)
    // The opposite track wall picks up the white advertising boxes. The
    // dark intervals between them reveal the curvature of the tunnel.
    const acrossTrack=smoothstep(13.15,16.3,across)
    const panel=fract(along.div(18.6)).sub(.25).abs()
    const advert=smoothstep(.19,.32,panel).oneMinus().mul(smoothstep(-1.3,1.3,h)).mul(smoothstep(2.2,4.7,h).oneMinus())
    const returnGlow=vec3(.041,.045,.056).mul(advert.add(.24)).mul(acrossTrack)
    const lit=surface.mul(bounce).mul(foot).add(returnGlow)
    return mix(lit,lampFace(painted.mul(3.2)),smoothstep(1.5,1.9,ink.g))
  })()
  const paving=light('floor'),shell=light('plain'),walls=litFascia(shell)
  const linings=ultra?{tile:light('tile'),metal:light('metal'),rock:light('rock')}:undefined
  for(const mesh of group.children){
    if(!(mesh instanceof Mesh&&mesh.material instanceof MeshBasicMaterial))continue
    const m=mesh.material
    if(m.map&&!m.userData.platformFloor&&!m.userData.lining&&m.map!==stone)continue
    steady(dress(m,{colorNode:m.userData.platformFloor?paving:m.map?linings?.[m.userData.lining as 'tile'|'metal'|undefined??'rock']??shell:walls}))
  }
}
