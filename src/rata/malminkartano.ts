import {CanvasTexture,Mesh,MeshBasicMaterial,PlaneGeometry,SRGBColorSpace,type Group} from 'three'
import {group,xyz,type Batch,type Point} from '../view/mesh.js'

// Traficom station survey, appendix 17, pp. 5–7. The rock lining is
// independent of the two protective canopies over the walking decks.
export function malminkartano([a,b]:[Point,Point],m:Batch,root:Group){
  const [x,y,z]=a,dx=b[0]-x,dz=b[2]-z,len=Math.hypot(dx,dz)
  const p={x,y,z,tx:dx/len,tz:dz/len}
  const wall=10.4,red=0x792e34,metal=0x858790
  const at=(r:number,h:number,s:number)=>xyz(p,r,h+(b[1]-y)*s/len,s)
  const bays=Math.round(len/6),spacing=len/bays
  const signs=group('Malminkartano · Malmgård')
  root.add(signs)
  const panel=new PlaneGeometry(3.2,.72)
  const labels=[1,2].map(track=>{
    const canvas=document.createElement('canvas')
    canvas.width=1024
    canvas.height=230
    const c=canvas.getContext('2d')!
    c.fillStyle='#122963'
    c.fillRect(0,0,1024,230)
    c.fillStyle='white'
    c.font='bold 158px Arial'
    c.fillText(String(track),54,174)
    c.fillRect(194,24,4,182)
    c.font='bold 87px Arial'
    c.fillText('Malminkartano',238,103)
    c.font='72px Arial'
    c.fillText('Malmgård',238,190)
    const map=new CanvasTexture(canvas)
    map.colorSpace=SRGBColorSpace
    return new MeshBasicMaterial({map})
  })
  signs.userData.dispose=()=>{
    for(const label of labels){label.map?.dispose();label.dispose()}
    panel.dispose()
    signs.clear()
  }
  const arch=(j:number,s:number)=>{
    const angle=Math.PI*j/20
    const irregular=.074*Math.sin(s*3.1+j*11.83)
    return at(wall*Math.cos(angle),3.12+5.33*Math.sin(angle)+irregular,s)
  }
  for(let i=0;i<bays;i++){
    const s=i*spacing,t=s+spacing
    for(let j=0;j<20;j++){
      const shade=[0x4d4946,0x514f4d,0x53504d,0x585350][(i*7+j*j)%4]
      m.quad(arch(j,s),arch(j+1,s),arch(j+1,t),arch(j,t),shade)
    }
    for(const side of [-1,1]){
      const r=side*wall
      m.quad(at(r,-.6,s),at(r,3.2,s),at(r,3.2,t),at(r,-.6,t),i%2?0xb7b5af:0xc2bfb7)
      for(const h of [.72,2.88])m.beam(at(r-side*.04,h,s),at(r-side*.04,h,t),.11,.12,metal)
      if(i%4===1){
        const face=new Mesh(panel,labels[side<0?0:1])
        face.rotation.y=Math.atan2(side*p.tz,-side*p.tx)
        face.position.set(...at(side*(wall-.08),2.2,s+spacing/2))
        signs.add(face)
      }
      const col=side*9.15
      m.beam(at(col,.42,s),at(col,3.38,s),.16,.19,red)
      for(let j=0;j<4;j++){
        const point=(k:number,d:number)=>at(side*(9.15-1.03*k),3.38+.77*Math.sin(k*Math.PI/8),d)
        m.quad(point(j,s),point(j+1,s),point(j+1,t),point(j,t),0x97979c)
        m.beam(point(j,s),point(j+1,s),.093,.13,red)
        m.beam(point(j,s),point(j,t),.042,.042,metal)
      }
      m.beam(at(5.03*side,4.11,s),at(5.03*side,4.11,t),.14,.16,0x343338)
      m.beam(at(5.03*side,4.01,s+.44),at(5.03*side,4.01,t-.44),.13,.052,0xfff6d5)
      m.beam(at(6.76*side,.551,s),at(6.76*side,.551,t),.56,.022,0xded7c6)
    }
  }
  m.quad(at(-wall,-.45,0),at(wall,-.45,0),at(wall,-.45,len),at(-wall,-.45,len),0x494544)
  const n=(v:number)=>v.toFixed(6)
  function blocked(east:number,south:number){
    const r=Math.abs((south-z)*p.tx-(east-x)*p.tz)
    if(Math.abs(r-9.15)>.32)return false
    const s=(east-x)*p.tx+(south-z)*p.tz
    return s>-.32&&s<len-.32&&Math.abs(s-Math.round(s/spacing)*spacing)<.32
  }
  function cut(east?:number,south?:number,size=0){
    if(east!==undefined&&south!==undefined&&
      (east>Math.max(x,b[0])+20||east+size<Math.min(x,b[0])-20||
        south>Math.max(z,b[2])+20||south+size<Math.min(z,b[2])-20))return ''
    return `{vec2 rel=worldPos.xz-vec2(${n(x)},${n(z)}),axis=vec2(${n(p.tx)},${n(p.tz)});
      float s=dot(rel,axis),r=abs(dot(rel,vec2(-axis.y,axis.x)));
      if(s> -3.0 && s<${n(len+3)} && r<${n(wall)} && worldPos.y<${n(y+8.45)})discard;}`
  }
  return {cut,blocked}
}
