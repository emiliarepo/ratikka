import {Matrix4} from 'three'
import {transform,type Part} from './kit.js'

export interface Dog {side:number;rise:number;sniff:boolean}

const coats=[0xc77636,0x332929,0xe9c890]
const ink=0x211c1e
export function dogs(part:Part){
  const oval=part(96,({ball})=>ball(0xffffff,0,0,0,1,1,1))
  const bar=part(48,({box})=>box(0xffffff,0,0,0,1,1,1))
  const body=new Matrix4(),head=new Matrix4()
  return (base:Matrix4,id:number,dog:Dog,distance:number,waiting:boolean)=>{
    const breed=id%3,coat=coats[breed],short=breed===0,ears=breed===1
    const scale=short?.73:ears?.94:1.13
    const {side,rise,sniff}=dog,sit=waiting&&!sniff
    const stride=waiting?0:Math.sin(distance*9)
    const hip=short?.23:.36,h=hip+(sit?-.07:.012*Math.abs(stride))
    transform(base,side,rise,-.78,0,0,0,scale,scale,scale,body)
    oval(body,coat,0,h,0,sit?.42:0,0,0,.142,.16,.34)
    oval(body,short?0xffefda:coat,0,h+.04,-.2,0,0,0,.15,.18,.16)
    for(const s of [-1,1]){
      for(const end of [-1,1]){
        const back=sit&&end===1,len=back?.105:hip
        oval(body,coat,s*.085,len/2,end*.195-(back?.12:0),back?1.2:s*end*stride*.48,0,0,.048,back?.16:len*.54,.054)
      }
    }
    oval(body,coat,0,h+.055,.353,.94,Math.sin(distance*7)*.4,0,.052,.17,.055)
    const neck=h+.13
    oval(body,0xe64b27,0,neck,-.23,0,0,0,.15,.045,.145)
    transform(body,0,neck,-.23,sniff?-1.24:.08,0,0,1,1,1,head)
    oval(head,coat,0,.113,-.065,0,0,0,.142,.143,.15)
    oval(head,short?0xfff1da:coat,0,.068,-.21,0,0,0,.092,.073,.105)
    oval(head,ink,0,.092,-.302,0,0,0,.047,.034,.029)
    for(const s of [-1,1]){
      oval(head,ink,.073*s,.154,-.187,0,0,0,.019,.022,.018)
      oval(head,ears?0x171618:0x9f542d,s*.122,breed===2?.091:.24,0,0,0,-s*.29,.052,.116,.066)
    }
    const x=side-.29,y=rise+neck*scale-1,z=-.78-.23*scale+.23
    bar(base,0xc33620,.29+x/2,1+y/2,-.23+z/2,Math.atan2(-y,z),Math.atan2(x,Math.hypot(y,z)),0,.022,.022,Math.hypot(x,y,z))
  }
}
