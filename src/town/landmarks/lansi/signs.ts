import * as T from 'three'
import {onMains} from '../../../render/dress.js'

// One local atlas for small type and the large, subdued film bonded to the
// angled glass. Positive u is screen left when approaching from the tram.
export function signs(root:T.Group){
  if(typeof document==='undefined')return
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=512
  const pen=canvas.getContext('2d')
  if(!pen)return
  const p:number[]=[],uv:number[]=[],idx:number[]=[]
  function label(text:string,x:number,y:number,w:number,h:number,z:number,tilt:number,
                 l:number,t:number,width:number,height:number,color:string,weight:number){
    if(!pen)return
    pen.font=weight+' 100px Arial, sans-serif'
    const metrics=pen.measureText(text)
    pen.save()
    pen.fillStyle=color
    pen.translate(l+4,t+height-5)
    pen.scale((width-8)/metrics.width,(height-11)/metrics.actualBoundingBoxAscent)
    pen.fillText(text,0,0)
    pen.restore()
    if(w<0){
      // Seaward letters face the opposite way and follow the concave glass.
      for(let i=0;i<=16;i++){
        const u=(.5-i/16)*w,v=z+2.6*(u/13.7)**2,n=p.length/3
        p.push(u,y,v,u,y+h,v)
        uv.push(i/16,0,i/16,height/512)
        if(i>0)idx.push(n-2,n,n+1,n-2,n+1,n-1)
      }
      return
    }
    const n=p.length/3
    p.push(x+w/2,y,z,x-w/2,y,z,x-w/2,y+h,z-tilt*h,x+w/2,y+h,z-tilt*h)
    const a=l/1024,b=(l+width)/1024,c=1-(t+height)/512,d=1-t/512
    uv.push(a,c,b,c,b,d,a,d)
    idx.push(n,n+1,n+2,n,n+2,n+3)
  }
  label('T2',-9.1,10.8,5.1,3.8,-(10.8-7.5)/3-.086,1/3,0,0,384,294,'#e3ece5a6',500)
  label('LÄNSITERMINAALI 2',3.1,5.86,6.73,.54,-.174,0,0,304,1024,94,'#ffe8c8',600)
  const words=['LÄHTEVÄT','AVGÅNGAR','DEPARTURES','SAAPUVAT','ANKOMMANDE','ARRIVALS']
  words.forEach((text,i)=>{
    const x=i<3?-1-(i+.5)*14/3:15-(i-2.5)*7.8/3
    label(text,x,6.88,Math.min(text.length*.187,i<3?2.45:2.05),.245,-.178,0,
      394,Math.floor(i/2)*94+(i%2)*47,620,47,'#fffada',700)
  })
  label('H E L S I N K I',0,19.1,-20.4,2.1,115.54,0,0,402,1024,110,'#eef5f2',600)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const mat=onMains(new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:T.DoubleSide}))
  mat.forceSinglePass=true
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(idx)
  const mesh=new T.Mesh(geo,mat)
  mesh.name='Lähtö ja saapuminen · T2'
  mesh.userData.dispose=()=>{geo.dispose();map.dispose();mat.dispose()}
  root.add(mesh)
}
