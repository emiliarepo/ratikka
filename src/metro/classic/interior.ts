import type {Vector3Tuple as Point} from 'three'
import type {Batch} from '../../tram/geometry.js'
import {stockGeometry,type ClassicStock} from '../stock.js'
import {classicRows} from './geometry.js'
import {sides,chrome,rubber,charcoal} from './body.js'

const shell=0xff4b19, lining=0xefe9e1, trim=0x99928a

export function saloon({box,rod,strip}:Batch,stock:ClassicStock,doors:number[],end:number){
  const modern=stock==='M200',start=stockGeometry(stock).cab.partitionZ
  const centre=(start+end)/2,length=end-start
  box(0x625e58,0,1.076,centre,3.015,.048,length,'glow')
  box(modern?0xedece7:0xd9bfae,0,3.295,centre,3.03,.061,length,'glow')
  for(let n=-17;n<=17;n++)box(0x757270,n*.029,1.101,centre,.009,.001,length,'glow')
  for(const z of doors){
    box(0x868179,0,1.102,z,3.142,.004,1.48,'glow')
    for(let n=-12;n<=12;n++)box(0x605e58,0,1.105,z+n*.055,3.022,.002,.023,'glow')
  }
  for(const side of sides){
    const support=(a:Point,b:Point,r=.019)=>rod(chrome,a,b,r,'glow',6)
    const lamp=side*1.01
    box(trim,lamp,3.236,centre,.304,.071,length,'glow')
    box(0xfffef5,lamp,3.193,centre,.226,.025,length-.032,'glow')
    box(lining,side*1.329,3.217,centre,.356,.108,length,'glow')
    support([side*.541,3.077,start],[side*.541,3.077,end],.022)
    for(let z=start+.96;z<end;z+=1.46){
      box(trim,lamp,3.182,z,.241,.011,.029,'glow')
      box(trim,side*.596,3.262,z,1.16,.009,.008,'glow')
    }
    for(const z of doors){
      box(lining,side*1.322,3.112,z,.375,.148,1.715,'glow')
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
      const screen=z+side*.785
      box(charcoal,side*1.254,2.676,screen,.414,.601,.062,'glow')
      for(const dir of sides){
        const line=(y:number):Point[]=>sides.map(a=>[side*1.254+dir*a*.177,y,screen+dir*.034])
        strip(0xffffff,line(2.786),line(2.932),'print',[0,312/512,1,1])
        strip(0xffffff,line(2.422),line(2.786),'print',[0,0,1,.25])
      }
    }
    for(const [j,{z,dir}] of classicRows(stock).entries()){
      const x=side*.959,w=modern?.921:.952
      box(0x838182,x,1.303,z,.764,.397,.38,'glow')
      box(0x554e49,x,1.389,z,w-.027,.108,.445,'glow')
      const contour=[
        [-.245,.84],[-.273,1.00],[-.267,1.04],[-.228,1.055],[-.193,1.02],
        [-.176,.701],[-.144,.564],[-.078,.511],[.17,.515],[.224,.545],
        [.26,.518],[.258,.454],[.226,.415],[-.17,.415],[-.24,.47],[-.245,.84],
      ]
      const row=(r:number):Point[]=>contour.map(([a,b])=>[x+side*w*r,1.10+b,z+dir*a])
      for(const k of (modern?[-.25,.25]:[0])){
        const h=modern?.244:.5
        const l=row(k-h),r=row(k+h)
        strip(shell,l,r,'glow')
        for(const edge of [l,r]){
          const ix=[0,1,2,3,4,5,6,7,8,9,10]
          strip(0xe83e13,ix.map(i=>edge[i]),[15,0,0,0,0,0,14,13,12,11,11].map(i=>edge[i]),'glow')
        }
      }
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

export function cab({box,rod,strip}:Batch,stock:ClassicStock,front:number){
  const modern=stock==='M200'
  const {cab:l}=stockGeometry(stock),x=l.cabX,z=l.cabZ
  const light=modern?0xc7cccb:0x817c71
  box(0x343238,0,1.064,(front+l.partitionZ)/2,3.025,.072,l.partitionZ-front,'glow')
  box(charcoal,x,l.seatTop-.075,(l.seatZ0+l.seatZ1)/2,.541,.15,.55,'glow')
  box(0x29343b,x,1.91,(l.backZ0+l.backZ1)/2,.538,.88,.16,'glow')
  rod(charcoal,[x,1.1,z],[x,1.5,z],.145,'glow')
  const deskZ=z-.744
  box(light,0,1.633,deskZ-.082,2.932,.967,.314,'glow')
  box(0x1e2224,x,2.113,deskZ+.013,1.429,.278,.125,'glow',-.32)
  if(modern){
    const arc=(r:number,y:number):Point[]=>Array.from({length:29},(_,i)=>{
      const a=(i-14)*.085
      return [r*Math.sin(a),y,z-r*.75*Math.cos(a)-.084]
    })
    strip(0xb9c0c3,arc(.52,2.01),arc(1.53,2.01),'glow')
    strip(light,arc(.52,2.01),arc(.52,1.89),'glow')
    strip(0x2d3946,arc(.56,2.022),arc(1.261,2.022),'glow')
  }else{
    box(light,x,1.926,deskZ+.142,1.772,.169,.536,'glow')
    box(0x23282d,x,2.011,deskZ+.132,1.693,.028,.478,'glow')
    box(light,.904,1.672,deskZ+.053,1.168,.8,.483,'glow')
    for(const u of [.514,.748]){
      rod(rubber,[u,2.17,deskZ],[u,2.17,deskZ+.079],.108,'glow',20)
      rod(0xd5d4ce,[u,2.17,deskZ+.079],[u,2.17,deskZ+.085],.084,'glow',20)
      rod(charcoal,[u,2.17,deskZ+.091],[u-.041,2.213,deskZ+.091],.006,'glow')
    }
  }
  for(const side of sides){
    box(light,side*1.32,2.549,front+.349,.146,1.316,.165,'glow')
    for(let i=0;i<5;i++){
      const u=x+side*(.095+i*.057)
      for(let j=0;j<2;j++){
        const p=deskZ+.217-j*.074
        rod(rubber,[u,2.023,p],[u,2.036,p],.024,'glow',12)
        rod([0xdcdada,0x2a8bdf,0xe5a724,0xdb4436,0x31a163][(j+i)%5],[u,2.036,p],[u,2.046,p],.017,'glow',12)
      }
    }
  }
  rod(0xedd12a,[x+.375,2.02,deskZ+.167],[x+.375,2.045,deskZ+.167],.046,'glow',16)
  rod(0xea2c25,[x+.375,2.045,deskZ+.167],[x+.375,2.109,deskZ+.167],.033,'glow',16)
  box(rubber,x+.516,2.035,deskZ+.169,.078,.022,.236,'glow')
}
