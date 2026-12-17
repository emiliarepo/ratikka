import {CanvasTexture,Group,Mesh,MeshBasicMaterial,SRGBColorSpace} from 'three'
import {Batch,type Point} from '../stations/frame.js'

const centre=8.24
const black=0x29302f, steel=0x515951

function galleryNames(){
  const c=document.createElement('canvas')
  c.width=1024;c.height=256
  const p=c.getContext('2d')!
  p.fillStyle='#d74227';p.fillRect(0,0,1024,84)
  p.fillStyle='#f6f1df';p.fillRect(0,84,1024,44)
  p.fillStyle='#fffbf2';p.font='700 63px system-ui';p.fillText('M',23,68)
  p.font='600 44px system-ui';p.fillText('Aalto-yliopisto   Aalto-universitetet',111,61,891)
  p.fillStyle='#243338';p.font='500 33px system-ui';p.fillText('Aalto University  ·  A Bloc',111,116)
  p.fillStyle='#303638';p.fillRect(0,128,1024,128)
  p.textAlign='center'
  p.fillStyle='#f6eee0';p.font='600 49px system-ui';p.fillText('Kioski  ·  Kiosk',512,212)
  const texture=new CanvasTexture(c)
  texture.colorSpace=SRGBColorSpace
  texture.anisotropy=4
  return texture
}

// Verstas' A Bloc photograph shows a crisp metro-orange glazed frontage
// opposite a much warmer retail display. Only recreate what the game
// gallery actually passes; these are faces, not new door links or shops.
export function aaltoGallery(group:Group,world:(p:Point)=>Point){
  const front=new Batch(world),glass=new Batch(world),atlas=galleryNames(),letters=new Batch(world,atlas)
  const box=front.box.bind(front)
  function pane(batch:Batch,d:number,k:number,x:number,w:number,base:number,head:number,tint:number,light?:number[],v=1,dy=0){
    const l=x+k*w/2,r=x-k*w/2
    batch.quad([l,base,d],[r,base,d],[r,head,d],[l,head,d],tint,light,1,v,dy)
  }
  for(const k of [-1,1]){
    const retail=k===1,d=k*(retail?4.69:4.28)
    const s=centre+(retail?.37:-.13)
    const trim=k*.11
    // Recesses have tall charcoal side jambs and visibly lit lintel
    // undersides, but the wall at the back remains opaque and solid.
    box(s,2.77,d-trim,5.48,retail?.39:.53,.33,black)
    box(s,2.701,d-k*.178,5.23,.055,.16,retail?0xffead0:0xcdd1ca)
    for(const dir of [-1,1])box(s+dir*2.661,0,d-trim,.115,2.81,.34,black)
    box(s,0,d-k*.06,5.34,.19,.25,retail?0x8c8677:0x555a57)
    pane(letters,d-k*.293,k,s+(retail?.10:0),retail?2.45:5.09,2.84,retail?3.12:3.231,
      0xffffff,[1.12,1.12,1.12,1.12],.486,retail?.007:.507)

    if(retail){
      pane(front,d-k*.006,k,s,5.25,.18,2.68,0xaba493,[.76,.81,1.25,1.21])
      pane(front,d-k*.024,k,s,4.91,2.12,2.62,0xdfd7c3,[.9,.94,1.21,1.22])
      for(let j=0;j<3;j++){
        const x=s+(j-1)*1.61
        box(x,.24,d-k*.075,1.48,1.81,.14,j===2?0xa9a48d:0x8e8f7e)
        for(let i=0;i<4;i++){
          const y=.43+i*.42
          box(x,y,d-k*.145,1.42,.042,.20,0xdbd1bd)
          for(let l=0;l<9;l++){
            const t=(l*13+i*5+j*3)%11
            const color=[0xb19274,0xc0ad89,0xe0d4b8,0x9ca28f,0xa79880,0xb6b8a4,0x908476][t%7]
            const w=.063+.016*(t%3),h=.14+.029*(t%5)
            box(x+(l-4)*.143,y+.042,d-k*(.181+.013*(t%3)),w,h,.128,color)
          }
        }
        box(x+.16,2.17,d-k*.058,.92,.19,.06,j===1?0x9d8c71:0x84795c)
      }
      box(s-2.21,.23,d-k*.174,.41,.69,.18,steel)
      pane(front,d-k*.274,k,s-2.21,.32,.6,.87,0x8b9b8b,[.93,.99,1.19,1.14])
    }else{
      pane(front,d-k*.008,k,s,5.24,.19,2.68,0x474f4b,[.46,.63,.94,.82])
      for(let j=0;j<4;j++){
        const x=s+(j-1.5)*1.29
        pane(front,d-k*.029,k,x,1.24,.195,2.66,j%3===0?0x536568:0x384849,[.54,.59,.9,.76])
        box(x,1.04,d-k*.059,1.19,.023,.052,0x858d83)
        box(x,2.48,d-k*.070,1.20,.029,.064,0xcac9b8)
      }
      // A low-key customer information case behind the glazing.
      box(s-1.52,1.26,d-k*.051,.77,.94,.045,0x233d47)
      pane(front,d-k*.084,k,s-1.52,.68,1.31,2.15,0xd4dbcf)
      for(let i=0;i<5;i++)box(s-1.52,1.49+i*.106,d-k*.088,.55,.013,.012,i===4?0x3e798c:0x9aaba3)
    }
    const grid=retail?5:4
    for(let i=0;i<=grid;i++){
      const x=s+(i-grid/2)*5.27/grid
      box(x,.16,d-k*.281,.044,2.55,.105,steel)
    }
    // A restrained reflection gradient on real layered geometry. It
    // recedes into the shelves instead of turning the glass into a wall.
    pane(glass,d-k*.318,k,s,5.23,.194,2.692,retail?0xb7d2c2:0xb8c7c9,[.04,.12,.67,.91])
  }
  const done=front.finish(group),sign=letters.finish(group)
  const sheen=glass.finish(group),mesh=group.children.at(-1)
  if(mesh instanceof Mesh&&mesh.material instanceof MeshBasicMaterial){
    mesh.material.transparent=true
    mesh.material.opacity=.24
    mesh.material.depthWrite=false
  }
  return ()=>{done();sign();sheen();atlas.dispose()}
}
