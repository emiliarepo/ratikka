import type {Vector3Tuple as Point} from 'three'
import type {Batch} from '../artic/geometry.js'
import {stockGeometry,type ClassicStock} from '../metro-stock.js'
import {seatShell} from '../m300/model.js'
import {screenCase} from '../metro-screens/index.js'
import {classicRows} from './geometry.js'
import {sides,chrome} from './body.js'

const shell=0xff4b19, lining=0xefe9e1, trim=0x99928a

export function saloon(kit:Batch,stock:ClassicStock,doors:number[],end:number){
  const {box,rod,strip}=kit
  const modern=stock==='M200',rows=classicRows(stock),start=stockGeometry(stock).cab.partitionZ
  const centre=(start+end)/2,length=end-start
  box(0x625e58,0,1.076,centre,3.015,.048,length,'glow')
  box(modern?0xedece7:0xd9bfae,0,3.295,centre,3.03,.061,length,'glow')
  if(!modern)for(let n=-17;n<=17;n++)box(0x757270,n*.029,1.101,centre,.009,.001,length,'glow')
  for(const z of doors){
    box(0x868179,0,1.102,z,3.142,.004,1.48,'glow')
    for(let n=-12;n<=12;n++)box(0x605e58,0,1.105,z+n*.055,3.022,.002,.023,'glow')
  }
  for(const side of sides){
    const support=(a:Point,b:Point,r=.019)=>rod(chrome,a,b,r,'glow',6)
    const lamp=side*1.01
    box(trim,lamp,3.236,centre,.304,.071,length,'glow')
    box(modern?0xfef5dc:0xf8fdff,lamp,3.193,centre,modern?.271:.226,.025,length-.032,'glow')
    box(0x72695f,side*.742,3.24,centre,.026,.068,length,'glow')
    box(lining,side*1.329,3.217,centre,.356,.108,length,'glow')
    support([side*.541,3.077,start],[side*.541,3.077,end],.022)
    for(let z=start+.96;z<end;z+=1.46){
      box(trim,lamp,3.182,z,.241,.011,.029,'glow')
      box(trim,side*.596,3.262,z,1.16,.009,.008,'glow')
    }
    for(const z of doors){
      box(lining,side*1.322,3.112,z,.375,.148,1.715,'glow')
      const overhead=(y:number):Point[]=>sides.map(a=>[side*1.132,y,z+side*a*.762])
      strip(0xffffff,overhead(3.045),overhead(3.179),'print',[112/768,0,1,.25])
      for(const dir of sides){
        const dz=z+dir*.762
        box(trim,side*1.461,2.073,dz,.064,1.894,.04,'glow')
        box(0x777675,side*1.447,1.19,dz,.113,.163,.098,'glow')
        if(modern){
          const line=(y:number):Point[]=>[.539,1.413].map(x=>[side*x,y,dz])
          strip(0x9ca9a8,line(1.69),line(2.897),'glass')
          support([side*.539,2.897,dz],[side*1.413,2.897,dz],.013)
        }
      }
      screenCase(kit,stock,side,z)
    }
    for(const [j,{z,dir}] of rows.entries()){
      const x=side*.959,w=modern?.921:.952
      box(modern?0x737776:0x716e67,x,1.303,z,.764,.397,.38,'glow')
      if(!modern)for(let i=-3;i<=3;i++)box(0x393834,side*.575,1.267,z+i*.034,.012,.203,.012,'glow')
      box(0x554e49,x,1.389,z,w-.027,.108,.445,'glow')
      seatShell(strip,x,z,dir,w,modern)
      if(j>0&&dir>0&&j!==2&&j!==8)continue
      const u=z-dir*.255,vertical=side*.541
      support([side*.606,2.244,u],[side*1.415,2.244,u])
      support([side*.81,2.118,u],[side*.81,2.244,u],.027)
      support([side*1.347,2.118,u],[side*1.347,2.244,u],.027)
      support([vertical,2.309,u],[vertical,3.24,u])
      const bend=(k:number):Point=>[side*(.606-.065*Math.sin(k*Math.PI/6)),2.309-.065*Math.cos(k*Math.PI/6),u]
      for(let k=0;k<3;k++)support(bend(k),bend(k+1))
      rod(0x6a6b69,[vertical,3.042,u],[vertical,3.118,u],.032,'glow')
    }
    if(modern){
      for(const z of [8.892,9.392,9.892]){
        box(shell,side*1.428,1.849,z,.129,.728,.467,'glow')
        box(shell,side*1.312,1.659,z,.096,.398,.459,'glow')
      }
      support([side*1.03,1.1,10.268],[side*1.03,3.245,10.268])
    }
  }
  if(!modern){
    box(0x74706b,0,1.291,end-.27,2.744,.372,.485,'glow')
    box(shell,0,1.54,end-.316,2.744,.13,.526,'glow')
    box(shell,0,1.852,end-.116,2.744,.668,.136,'glow',.085)
    for(const s of sides){
      const x=s*1.333
      rod(chrome,[x,1.58,end-.581],[x,3.2,end-.581],.023,'glow')
    }
  }
}

/** The floor of the cab. */
export function cab({box}:Batch,stock:ClassicStock,front:number){
  const {partitionZ}=stockGeometry(stock).cab
  // Keep the slab inside the sloped lower nose and its curved corners.
  const floorFront=front+.06
  box(0x343238,0,1.068,(floorFront+partitionZ)/2,3.025,.072,partitionZ-floorFront,'glow')
}
