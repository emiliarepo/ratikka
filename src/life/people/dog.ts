import {Matrix4} from 'three'
import {sides,transform,type Instance,type Part} from './kit.js'
import type {Stance} from './body/pose.js'

export interface Dog {side:number;rise:number;sniff:boolean}

const coats=[0xffeed9,0xb87843,0xd59c53,0x443938]
const ink=0x211c1e,white=0xffffff

export function dogs(part:Part,shade:Instance){
  // Sections run from brisket to rump. The underline rises behind the rib cage.
  const trunk=part(8,({loft})=>loft(white,[
    [-.32,.045,.086],[-.275,.111,.16],[-.19,.146,.195,.015],[-.08,.14,.175,.006],
    [.055,.11,.122,-.032],[.13,.098,.101,-.045],[.22,.128,.139,-.004],[.285,.099,.12],[.32,.048,.067],
  ],12,0,0,0,Math.PI/2))
  const oval=part(96,({ball})=>ball(white,0,0,0,1,1,1))
  const taper=part(128,({loft})=>loft(white,[[-.05,.48,.48],[.08,.64,.64],[.68,1,1],[.98,.83,.83],[1.06,.37,.37]],8))
  const ear=part(16,({loft})=>loft(white,[[0,.061,.05],[.075,.047,.034],[.15,.007,.012]],7))
  const bar=part(40,({box})=>box(white,0,0,0,1,1,1))
  const body=new Matrix4(),head=new Matrix4(),tail=new Matrix4()
  function bone(frame:Matrix4,colour:number,x:number,y:number,z:number,u:number,v:number,r:number,w=r){
    taper(frame,colour,x,y,z,Math.atan2(v-z,u-y),0,0,r,Math.hypot(u-y,v-z),w)
  }
  /** `hand` is where the hand with the lead is, in metres in the frame of the person. */
  return (base:Matrix4,id:number,dog:Dog,distance:number,waiting:boolean,[hx,hy,hz]:Stance['palms'][number],far=false)=>{
    const breed=id%4,coat=coats[breed],terrier=breed===0,spitz=breed===1,hound=breed===3
    const scale=terrier?.67:spitz?.91:hound?1.18:1.12
    const {side,rise,sniff}=dog,sit=waiting&&!sniff
    const phase=distance*7/scale,stride=waiting?0:Math.sin(phase)
    const hip=terrier?.29:hound?.5:.404,h=hip+.014*Math.abs(stride)
    const width=hound?.74:spitz?1.11:1
    transform(base,side,rise,-.78,0,0,0,scale,scale,scale,body)
    shade(body,undefined,0,.041,0,0,0,0,.76,1,.94)
    if(!far)for(const z of [-.21,.19])shade(body,undefined,0,.043,z,0,0,0,.38,1,.34)
    const drop=sit?hip-.147:0
    trunk(body,coat,0,h-drop*.5,0,Math.atan2(drop,.42),0,0,width,spitz?1.13:1,sit?1.15:1)
    for(const s of sides)for(const end of sides){
      const rear=end>0,fold=rear&&sit,x=s*.083*width
      const lift=waiting?0:.068*Math.max(0,s*end*Math.cos(phase))
      const footZ=fold?.024:end*.212+s*end*stride*.127
      const jointY=fold?.076:h*(rear?.34:.46)+lift
      const jointZ=fold?.262:footZ*.56+end*.092+(rear?.062:.04)
      const shoulderY=h-(rear?drop:0),shoulderZ=end*(sit?.168:.19)
      if(far){
        bone(body,coat,x,.015,footZ,shoulderY,shoulderZ,.052,.066)
        continue
      }
      const kneeY=fold?.094:shoulderY*.7+lift*.5,kneeZ=rear?(fold?.055:.143+stride*s*.05):jointZ
      bone(body,coat,x,kneeY,kneeZ,shoulderY+.058,shoulderZ,.069*width,rear?.111:.084)
      bone(body,coat,x,jointY,jointZ,kneeY+.026,kneeZ,.045*width,rear?.061:.051)
      bone(body,coat,x,.031+lift,footZ,jointY+.02,jointZ,.032*width,.036)
      oval(body,terrier?0xe1b383:coat,x,.031+lift,footZ-.024,0,0,0,.04*width,.033,.066)
    }
    transform(body,0,h-drop+.044,.26,0,Math.sin(distance*7)*.34,0,1,1,1,tail)
    const tip=spitz?.055:terrier?.255:.405
    const curl=spitz?.264:terrier?.25:sit?.016:hound?-.355:-.09
    const mid=spitz?.17:terrier?.122:sit?-.06:hound?-.14:.014
    bone(tail,coat,0,mid,.19,0,0,spitz?.083:hound?.029:.056)
    bone(tail,coat,0,curl,tip,mid,.19,spitz?.087:hound?.021:.045)
    if(spitz)bone(tail,0xffe6c6,0,.17,-.014,curl,tip,.063)
    const neckY=sniff?h*.58:h+.149,neckZ=sniff?-.39:-.267
    const faceY=sniff?.152:neckY+.111,faceZ=sniff?-.515:-.332
    bone(body,coat,0,faceY,faceZ,h,-.176,.126*width,.132)
    oval(body,0xb72d20,0,neckY,neckZ,sniff?1.04:-.53,0,0,.118*width,.026,.12)
    transform(body,0,faceY,faceZ,sniff?-.45:.045,0,0,width,hound?.82:1,1,head)
    const muzzle=hound?.276:terrier?.173:.208
    oval(head,coat,0,0,0,0,0,0,.12,.119,.133)
    oval(head,spitz||terrier?0xffeedc:coat,0,-.041,-muzzle*.62,0,0,0,.075,.057,muzzle*.57)
    oval(head,ink,0,-.016,-muzzle*1.14,0,0,0,.034,.027,.026)
    for(const s of sides){
      if(!far)oval(head,ink,.064*s,.023,-.11,0,0,0,.018,.02,.018)
      const colour=terrier?0x85451e:spitz?0xab501f:hound?ink:0x9b5729
      if(spitz||terrier)ear(head,colour,.071*s,.065,.016,terrier?-.55:.14,0,-s*.24,1,spitz?1:.69,1)
      else oval(head,colour,.114*s,hound?.036:-.039,.016,hound?.89:.19,0,s*.14,.033,hound?.071:.117,.064)
    }
    // A slack lead falls below the straight line between the hand and collar.
    const dx=side-hx,dy=rise+neckY*scale-hy,dz=-.78+neckZ*scale-hz
    const steps=far?1:5
    let y=hy
    for(let i=1;i<=steps;i++){
      const t=i/steps,next=hy+dy*t-.4*t*(1-t),u=next-y
      bar(base,0xb62f1d,hx+dx*(t-.5/steps),(y+next)/2,hz+dz*(t-.5/steps),Math.atan2(-u,dz/steps),Math.atan2(dx/steps,Math.hypot(u,dz/steps)),0,.013,.013,Math.hypot(dx/steps,u,dz/steps)+.003)
      y=next
    }
  }
}
