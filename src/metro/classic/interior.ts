import type {Vector3Tuple as Point} from 'three'
import type {Batch} from '../../tram/geometry.js'
import {stockGeometry,type ClassicStock} from '../stock.js'
import {classicRows} from './geometry.js'
import {sides,chrome,rubber,charcoal} from './body.js'

const shell=0xff4b19, lining=0xefe9e1, trim=0x99928a

export function saloon({box,rod,strip}:Batch,stock:ClassicStock,doors:number[],end:number){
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
      const screen=z+side*.785
      box(charcoal,side*1.254,2.676,screen,.414,.601,.062,'glow')
      for(const dir of sides){
        const line=(y:number):Point[]=>sides.map(a=>[side*1.254+dir*a*.177,y,screen+dir*.034])
        strip(0xffffff,line(2.422),line(2.932),'print',[0,0,95/768,.25])
      }
    }
    for(const [j,{z,dir}] of rows.entries()){
      const x=side*.959,w=modern?.921:.952
      box(modern?0x737776:0x716e67,x,1.303,z,.764,.397,.38,'glow')
      if(!modern)for(let i=-3;i<=3;i++)box(0x393834,side*.575,1.267,z+i*.034,.012,.203,.012,'glow')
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
  const brass=modern?0xc2cbcf:0xbdb6a4
  const shoulders=modern?[-.62,-.182,.135,.502]:[-.656,-.215,.103,.434]
  for(const s of sides){
    box(light,s*1.32,2.549,front+.349,.146,1.316,.165,'glow')
    box(0x44484a,s*1.307,2.472,front+.446,.085,.276,.021,'glow')
  }
  for(const dx of shoulders){
    box(0x41484c,x+dx,2.133,deskZ+.088,.012,.232,.014,'glow',-.32)
    for(const y of [2.043,2.227]){
      const zz=deskZ+.095-(y-2.133)*.332
      rod(brass,[x+dx,y,zz],[x+dx,y,zz+.006],.006,'glow')
    }
  }
  box(modern?0x9ca6a8:0x57534d,x,2.276,deskZ+.018,1.467,.026,.13,'glow')
  if(!modern){
    box(charcoal,x-.493,2.027,deskZ+.24,.315,.015,.286,'glow')
    for(let i=0;i<4;i++){
      const u=x-.606+i*.075
      rod(brass,[u,2.035,deskZ+.306],[u,2.043,deskZ+.306],.026,'glow')
      rod(rubber,[u,2.043,deskZ+.306],[u,2.073,deskZ+.276],.011,'glow')
      box(rubber,u,2.073,deskZ+.276,.037,.025,.02,'glow')
    }
  }
  const colors=modern?[0xf5c62a,0xe8c843,0x346ab6,0x42484e,0xd6442d]:[0xd3cda9,0x28251f,0x5e9d55,0xd89329,0xbc3826]
  for(const side of sides)for(let i=0;i<5;i++){
    const u=x+side*(.064+i*.061)
    for(let j=0;j<2;j++){
      const p=deskZ+.296-j*.074+(modern?i*i*.0035:0)
      rod(rubber,[u,2.022,p],[u,2.035,p],.026,'glow',14)
      rod(brass,[u,2.035,p],[u,2.04,p],.022,'glow',14)
      const tint=colors[(j*2+i)%5]
      if(modern)rod(tint,[u,2.04,p],[u,2.049,p],.018,'glow',14)
      else box(tint,u,2.044,p,.032,.017,.032,'glow')
    }
  }
  const bank=modern?[-.662,.551,.643]:[.459,.555,.651]
  for(const [j,dx] of bank.entries()){
    const u=x+dx
    for(let n=0;n<3;n++){
      const y=2.178-.053*n,p=deskZ+.092-(y-2.135)*.331
      rod(brass,[u,y,p],[u,y,p+.01],.021,'glow',14)
      rod(colors[(n+j)%5],[u,y,p+.01],[u,y,p+.017],.016,'glow',14)
    }
  }
  rod(0xedd12a,[x+.375,2.02,deskZ+.25],[x+.375,2.045,deskZ+.25],.046,'glow',16)
  rod(0xea2c25,[x+.375,2.045,deskZ+.25],[x+.375,2.109,deskZ+.25],.033,'glow',16)
  box(rubber,x+.516,2.035,deskZ+.169,.078,.022,.236,'glow')
}
