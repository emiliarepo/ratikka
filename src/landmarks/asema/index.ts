import * as T from 'three'
import {atelier,PI,cos,sin,stone,shade,slate,seam,bronze,plinth,type Point3} from './atelier.js'
import {lighting} from './light.js'
import {clocks} from './clock.js'
import {portal} from './portal.js'
import {railFrontage} from './hall-frontage.js'
import {wings} from './wings.js'

export const replacedIds=['b739621','b873275','b873276','b873277','b873278']

// RATU 324. Survey axes rotated into local metres, +z towards Kaivokatu.
// All levels retain the city model's N2000 datum.
export function createAsema(openPublicHall=false){
  const group=new T.Group()
  group.name='Helsingin päärautatieasema'
  group.position.set(-200,0,-100)
  group.rotation.y=.052
  const g=atelier(group),clock=clocks(g,group)
  const {wall,face,panel,block,ring,loft}=g
  const {roof,gallery,platforms,west,east,hotel,hotelEntrance,windowBay}=wings(g)

  wall(-47.5,0)
  portal(g,clock,true,openPublicHall)
  // Barrel vault and its north lunette.
  for(let i=0;i<32;i++){
    const p=(j: number,z: number): Point3=>[10.93*cos(j*PI/32),12.75+11.46*sin(j*PI/32),z]
    face(slate,p(i,1.49),p(i+1,1.49),p(i+1,-37.32),p(i,-37.32))
    face(shade,p(i,-37.32),p(i+1,-37.32),[0,12.75,-37.32])
    face(seam,p(i,1.58),p(i,-37.34),[p(i,0)[0],p(i,0)[1]+.067,-37.34],
      [p(i,0)[0],p(i,0)[1]+.067,1.58])
  }
  if(openPublicHall){
    // The decorative original used an opaque plug behind the real
    // south arch. Its side/rear skins, foundation and near roof return
    // remain painted; only the walk-height leaf slots and concealed
    // ceiling cap above the verified extant vault become open.
    const l=-10.94,r=10.94,y=1.39,h=12.76,a=-1.62,b=-37.33
    let at=l
    for(const leaf of railFrontage.leaves){
      const x=leaf.x-railFrontage.archCenter,d=railFrontage.leafHalf
      panel((at+x-d)/2,x-d-at,y,h,a,stone)
      panel(x,2*d,y,4.15,a,stone)
      panel(x,2*d,7.12,h,a,stone)
      at=x+d
    }
    panel((at+r)/2,r-at,y,h,a,stone)
    panel(0,r-l,y,h,b,stone)
    face(stone,[l,y,b,.56],[l,y,a],[l,h,a],[l,h,b,.56])
    face(stone,[r,y,a],[r,y,b,.56],[r,h,b,.56],[r,h,a])
    face(stone,[l,y,b,.58],[r,y,b,.58],[r,y,a,.82],[l,y,a,.82])
    face(stone,[l,h,-23.25],[r,h,-23.25],[r,h,b],[l,h,b])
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
    block(0,14.61,1.44,4.68,.116,-.14,plinth)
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
    // The original solid backing block crosses the middle of the real
    // hall. Split only its face at the room's measured side-wall envelope;
    // keep both wing masses, the bottom and the entire rear skin. The independent vault
    // remains the visible outer roof.
    const sides:[number,number]=[-12.20,11.42]
    const a=110.22/2
    block((-a+sides[0])/2,sides[0]+a,1.35,15.59,-.78,-24.76,stone,true)
    block((a+sides[1])/2,a-sides[1],1.35,15.59,-.78,-24.76,stone,true)
    block((sides[0]+sides[1])/2,sides[1]-sides[0],1.35,15.59,-24.70,-24.76,stone,true)
    block((sides[0]+sides[1])/2,sides[1]-sides[0],1.35,4.12,-.78,-24.76,stone,true)
  }else block(0,110.22,1.35,15.59,-.78,-24.76,stone,true)
  for(const s of [-1,1]){
    gallery(s*32.85,28.76,7,15.85,3.55)
    gallery(s*51.41,7.86,2,15.86,3.55)
    roof(s*32.81,45.8,0,16.3,15.91,5, s<0?0x879ba2:slate)
  }
  wall(-104.02,-24.19,PI/2)
  gallery(0,23.33,6,15.78,3.54)
  wall(-106.53,-44.84,PI/2)
  portal(g,clock)
  block(0,17.1,1.46,21.74,-2.62,-25,stone,true)
  roof(0,17.14,-.27,24.71,21.84,.87)
  wall(-93.96,-53.65,PI)
  for(let i=-1;i<=1;i++)windowBay(i*2.85,1.94,15.77,19.92,.04,i)
  block(0,14.67,20.87,21.03,.12,-.19,seam)
  wall(-47.5,-28)
  roof(0,69,0,25.29,15.03,1.95)
  block(41,17.91,1.41,15.02,-.08,-26.44,stone,true)
  platforms()
  west()
  east()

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

  const time=clock.hands(),light=lighting(g.finish())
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
