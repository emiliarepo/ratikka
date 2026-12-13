import {Batch,porcelain,xyz} from '../view/mesh.js'

const finish=porcelain()

// The first three fields are also sufficient to read an older city.
function frame(points,i,side){
  const [x,y,z,tx,tz,minus,plus,blade=1,left=0,right=0]=points[i]
  const p={x,y: (side<0?minus:plus)??y,z,tx,tz,blade,
    wing:side<0?left:right,check:side<0?right:left}
  if(tx==null){
    const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)]
    const d=Math.hypot(b[0]-a[0],b[2]-a[2])||1
    p.tx=(b[0]-a[0])/d
    p.tz=(b[2]-a[2])/d
  }
  return p
}

function head(m,a,b,side,near){
  // Keep the 1000 mm inside faces and the crown identical at both LODs.
  const strip=(l,r,h,c,k=h)=>m.stripe(a,b,side*l,side*r,h,c,k)
  const band=(l,r,h,c,k=h)=>{
    const at=(p,fn,y)=>xyz(p,side*fn(p),y)
    m.quad(at(a,l,h),at(a,r,k),at(b,r,k),at(b,l,h),c)
  }
  strip(.413,.612,-.012,0x473e38)
  if(near){
    strip(.413,.468,-.011,0x64564c)
    strip(.468,.5,-.009,0x211d1e)
    strip(.413,.413,-.012,0x5e4d44,-.072)
    strip(.612,.612,-.072,0x5b4b42,-.012)
  }
  strip(.5,.51,-.008,0x7e736d,.001)
  if(a.blade<1||b.blade<1){
    band(p=>.51,p=>.51+.049*p.blade,.0015,0xc0c6c6)
    band(p=>.51+.049*p.blade,p=>.51+.057*p.blade,.001,0x8c9393,-.008)
  }else{
    strip(.51,.559,.001,0xb7bdbe)
    if(near)strip(.559,.567,.001,0x8c9393,-.008)
  }
  if(a.wing||b.wing){
    band(p=>.612,p=>.612+.078*p.wing,-.011,0x403936)
    band(p=>.612+.008*p.wing,p=>.612+.048*p.wing,-.002,0x807d76)
  }
  if(a.check||b.check){
    band(p=>.413-.095*p.check,p=>.413,-.011,0x393434)
    band(p=>.413-.086*p.check,p=>.413-.046*p.check,-.002,0x95948d)
  }
}

export function sideRails(tile,level){
  if(level>1||!tile.rails.length)return null
  const mesh=new Batch()
  for(const [,points] of tile.rails){
    for(const side of [-1,1]){
      let a=frame(points,0,side)
      for(let i=1;i<points.length;i++){
        const b=frame(points,i,side)
        head(mesh,a,b,side,level===0)
        a=b
      }
    }
  }
  return mesh.mesh(finish,'junctions')
}
