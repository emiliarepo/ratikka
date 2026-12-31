import {complete} from '../../../core/works.js'
import * as T from 'three'
import {atelier,PI,cos,sin,stone,shade,slate,seam,bronze,plinth,type Point3} from './atelier.js'
import {lighting} from './light.js'
import {clocks} from './clock.js'
import {portal} from './portal.js'
import {hallBacking,railFrontage} from './hall-frontage.js'
import {doors,hallShops,lobbies,lobby,rooms} from './hall-plan.js'
import {wingTop} from './wing-plan.js'
import {wings} from './wings.js'

export const replacedIds=['b739621','b873275','b873276','b873277','b873278']

// RATU 324. Survey axes rotated into local metres, +z towards Kaivokatu.
// All levels retain the city model's N2000 datum.
export function createAsema(openPublicHall=false){
  return complete(asemaSteps(openPublicHall))
}

export function* asemaSteps(openPublicHall=false){
  const group=new T.Group()
  group.name='Helsingin päärautatieasema'
  group.position.set(-200,0,-100)
  group.rotation.y=.052
  const g=atelier(group),clock=clocks(g,group)
  const {wall,face,panel,pierced,block,ring,loft}=g
  const {roof,gallery,platforms,west,east,hotel,hotelEntrance,windowBay}=wings(g)

  wall(-47.5,0)
  portal(g,clock,true,openPublicHall)
  yield
  // Barrel vault and its north lunette.
  for(let i=0;i<32;i++){
    const p=(j: number,z: number): Point3=>[10.93*cos(j*PI/32),12.75+11.46*sin(j*PI/32),z]
    face(slate,p(i,1.49),p(i+1,1.49),p(i+1,-37.32),p(i,-37.32))
    face(shade,p(i,-37.32),p(i+1,-37.32),[0,12.75,-37.32])
    face(seam,p(i,1.58),p(i,-37.34),[p(i,0)[0],p(i,0)[1]+.067,-37.34],
      [p(i,0)[0],p(i,0)[1]+.067,1.58])
  }
  // The way from the entrance hall to the long hall, in the walls on both sides of the light shaft between them.
  const arch=[(rooms.arch.u0+rooms.arch.u1)/2+47.5,(rooms.arch.u1-rooms.arch.u0)/2,4,9.6] as const
  if(openPublicHall){
    // The hall inside stands in the station model. Only the shell round it belongs here.
    const l=-10.94,r=10.94,y=1.39,h=12.76,a=-1.62,b=-37.33
    const {left,right,back}=railFrontage.stair,under=railFrontage.lobby.roof
    hallBacking(g,r,y,h,a,stone)
    pierced(l,r,y,h,b,stone,[arch])
    for(const [x0,x1,end,y0] of [[l,left,a,under],[left,right,back,y],[right,r,a,under]] as const)
      face(stone,[x0,y0,b,.58],[x1,y0,b,.58],[x1,y0,end,.82],[x0,y0,end,.82])
  }else block(0,21.88,1.39,12.76,-1.62,-37.33,stone,true)
  for(const s of [-1,1])block(s*11.54,1.22,1.48,15.92,.17,-15,shade,true)
  wall(-47.5,-37.32,PI)
  ring(0,12.76,0,9.98,.08,.08,0x557483,32,0,PI,'dim')
  ring(0,12.76,9.98,10.38,.13,.13,seam,32,0,PI)
  for(let i=-9;i<=9;i++){
    const x=i*.99
    block(x,.16,12.8,12.76+Math.sqrt(100-x*x),.28,.06,bronze)
  }
  for(let i=1;i<=9;i++)panel(0,2*Math.sqrt(99-i*i),12.78+i,12.89+i,.19,seam)
  // Narrow slots and engaged pilasters in the returns of the main pavilions.
  for(const s of [-1,1]){
    wall(-47.5+s*18.49,-4.87,-s*PI/2)
    block(0,14.61,railFrontage.lobby.roof,4.68,.116,-.14,plinth)
    for(let i=-4;i<=4;i++){
      const x=i*1.58
      block(x,.31,4.62,16.35,.124,-.086,stone)
      if(i>-3&&i<3){
        panel(x+.52,.516,7.04,12.62,.043,bronze)
        for(let j=0;j<6;j++)panel(x+.52,.285,7.2+j*.89,7.99+j*.89,.06,0x59707a,'dim')
      }
    }
    block(0,14.72,15.87,16.39,.22,-.13,stone)
    block(0,14.83,16.38,16.61,.26,-.16,seam)
  }
  wall(-47.5,-12.1)
  if(openPublicHall){
    // The solid wings end at the side walls of the entrance hall. Its own vault is the roof between them.
    const sides:[number,number]=[-12.20,11.42]
    const a=110.22/2
    // Two restaurants lie in the wings, beside the entrance hall. Its side walls open to them.
    for(const [l,r,{u0,u1}] of [[-a,sides[0],rooms.westDining],[sides[1],a,rooms.eastDining]] as const){
      const x0=u0+47.5-.3,x1=u1+47.5+.3
      block((l+r)/2,r-l,15.1,15.59,-.78,-24.76,stone,true)
      if(x0-l>1.2)block((l+x0)/2,x0-l,1.35,15.1,-.78,-24.76,stone,true)
      if(r-x1>1.2)block((r+x1)/2,r-x1,1.35,15.1,-.78,-24.76,stone,true)
      block((x0+x1)/2,x1-x0,1.35,4.1,-.78,-24.76,stone,true)
      for(const z of [-.78,-24.76])panel((x0+x1)/2,x1-x0,4.1,15.1,z,stone)
    }
    // Under the floor it begins behind the stairs to the Metro.
    block((sides[0]+sides[1])/2,sides[1]-sides[0],1.35,4.12,-3,-24.76,stone,true)
  }else block(0,110.22,1.35,15.59,-.78,-24.76,stone,true)
  for(const s of [-1,1]){
    gallery(s*32.85,28.76,7,15.85,3.55)
    gallery(s*51.41,7.86,2,15.86,3.55)
    // Inside an open station this roof ends where the vault begins.
    const trim=openPublicHall?.5:0
    roof(s*(32.81+trim/2),45.8-trim,0,16.3,15.91,5, s<0?0x879ba2:slate)
  }
  wall(-104.02,-24.19,PI/2)
  yield
  gallery(0,23.33,6,15.78,3.54)
  wall(-106.53,-44.84,PI/2)
  if(openPublicHall){
    // The west end of the long hall runs through to the doors on Asema-aukio.
    const leaves=doors.filter(d=>d.id.startsWith('west')).map(d=>[d.at+44.84,d.half,d.floor,6.9] as const)
    portal(g,clock,false,leaves)
    pierced(-8.55,8.55,1.46,21.74,-2.62,stone,leaves)
    block(8.45,.2,1.46,21.74,-2.62,-25,stone,true)
    // The shopping hallway leaves through the north wall.
    const {u0,u1}=rooms.post,from=-106.53-u0,to=-106.53-u1
    block(-8.45,.2,1.46,21.74,-2.62,from,stone,true)
    block(-8.45,.2,wingTop.rooms,21.74,from,to,stone,true)
    block(-8.45,.2,1.46,21.74,to,-25,stone,true)
    block(0,17.1,18,21.74,-2.62,-25,stone,true)
  }else{
    portal(g,clock)
    block(0,17.1,1.46,21.74,-2.62,-25,stone,true)
  }
  roof(0,17.14,-.27,24.71,21.84,.87)
  wall(-93.96,-53.65,PI)
  for(let i=-1;i<=1;i++)windowBay(i*2.85,1.94,15.77,19.92,.04,i)
  block(0,14.67,20.87,21.03,.12,-.19,seam)
  wall(-47.5,-28)
  if(openPublicHall){
    // The vault of the entrance hall stands between two halves of this roof, up to the light shaft.
    for(const s of [-1,1])roof(s*(34.5+10.94)/2,34.5-10.94,0,25.29,15.03,1.95)
    roof(0,21.9,-9.74,15.55,15.03,1.95)
    for(const [y,a,b] of [[1.41,-.08,-11.9],[1.41,-22.3,-26.44],[10.2,-11.9,-22.3]] as const)block(42.25,15.3,y,15.02,a,b,stone,true)
  }else{
    roof(0,69,0,25.29,15.03,1.95)
    block(41,17.91,1.41,15.02,-.08,-26.44,stone,true)
  }
  yield
  platforms(openPublicHall?{arch,lobbies:lobbies.map(u=>[-47.5-u,lobby.half,4,7.6] as const),
    shops:hallShops.map(({u0,u1})=>[-47.5-(u0+u1)/2,(u1-u0)/2,4,7.3] as const),front:lobby.front}:undefined)
  yield
  west(openPublicHall)
  yield
  east(openPublicHall?doors.filter(d=>d.id.startsWith('east')).map(d=>[-45-d.at,d.half,d.floor,6.4] as const):undefined)

  yield
  // Historic administration ranges enclose the courtyard on three sides.
  const pink=0xe0b595
  wall(32.96,-140.43)
  block(0,57.64,1.19,18.86,-.38,-20.77,pink,true)
  for(const [a,b,n] of [[4.14,21.78,5],[27.42,50.45,6],[56.09,61.78,2]])
    hotel((a+b)/2-32.96,b-a,n,18.91,2.1,pink)
  roof(0,57.64,0,21.31,18.93,4.76)
  for(const x of [24.6,53.27])hotelEntrance(x-32.96)
  wall(32.96,-161.67,PI)
  hotel(0,57.64,16,19,2.43,pink)
  wall(61.82,-186.01,-PI/2)
  block(0,89.87,1.2,19.51,-.47,-16.32,pink,true)
  hotel(0,91.21,24,19.54,1.9,pink)
  roof(0,91.21,0,16.89,19.56,4.19)
  yield
  wall(44.93,-187.42,PI/2)
  hotel(0,58.74,16,19.2,2.35,pink)
  wall(4.21,-195.57,-PI/2)
  block(0,69.08,1.2,19.12,-.33,-16.75,pink,true)
  hotel(0,69.08,18,19.14,2.5,pink)
  roof(0,69.08,0,17.12,19.17,4.65)
  for(const [x,w,z] of [[-4.04,16.58,-231.07],[53.35,16.97,-231.59]]){
    wall(x,z,PI)
    hotel(0,w,4,19.68,2.47,pink)
    block(0,w,1.28,19.64,-.42,-16.28,pink,true)
  }
  // Light concrete infill on the north side and the semicircular courtyard.
  wall(24.55,-215.55)
  block(0,40.81,1.26,23.94,-.32,-13.56,0xf5dfc4,true)
  for(const [z,a] of [[-229.43,PI],[-215.55,0]]){
    wall(24.55,z,a)
    for(let i=-6;i<=6;i++){
      const x=i*3.13
      windowBay(x,1.94,3.26,6.41,-.22,i,1)
      ring(x,6.42,0,1.09,-.2,-.2,0x557483,10,0,PI,'dim')
      for(let j=0;j<3;j++)windowBay(x,1.94,8+j*4.01,10.96+j*4.01,-.21,i+j*13,1)
      windowBay(x,2.96,20.31,23.65,-.21,i,1)
    }
  }
  wall(24.55,-211)
  loft([[0,1.6,0,13.07],[0,20.3,0,13.07],[0,20.6,0,0]],0xe4c3a5,32)
  for(let j=-8;j<=8;j++){
    const a=PI*j/16
    wall(24.55-13.07*sin(a),-211+13.07*cos(a),a)
    for(let i=0;i<4;i++)windowBay(0,1.39,3.4+i*4.2,6.19+i*4.2,.03,j+17*i,2)
  }

  yield
  const time=clock.hands(),light=lighting(yield* g.finishing())
  function update({hour=12,night=0}: {hour?: number; night?: number}){
    time(hour)
    light(night)
  }
  function dispose(){
    for(const child of group.children){
      if(!(child instanceof T.Mesh))continue
      const geometry:unknown=child.geometry,material:unknown=child.material
      if(geometry instanceof T.BufferGeometry)geometry.dispose()
      if(material instanceof T.Material)material.dispose()
    }
  }
  update({})
  return {group,update,dispose}
}
