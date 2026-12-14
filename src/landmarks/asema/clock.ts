import * as T from 'three'
import {PI,cos,sin,stone,shade,brass,plinth,ink,copper,seam,edge,bronze,cream,type atelier} from './atelier.js'

// One moving mesh for all ten hands, including the smaller hall clock.
export function clocks(g: ReturnType<typeof atelier>,group: T.Group){
  const {wall,face,point,ring,panel,block,loft,bar}=g
  type Position = ReturnType<typeof g.point>
  const dials: {origin: Position; right: Position; r: number}[]=[]
  function dial(x: number,y: number,z: number,r: number){
    ring(x,y,r,r*1.14,z,z-.09,seam,48)
    ring(x,y,r*1.08,r*1.12,z+.015,z+.015,edge,48)
    ring(x,y,0,r,z,z,0xfff6df,48,0,PI*2,'opal')
    for(let i=0;i<60;i++){
      const a=i*PI/30,u=sin(a)*r,v=cos(a)*r,t=i%5?.91:.73
      bar(x+u*t,y+v*t,x+u*.98,y+v*.98,r*(i%5?.015:.066),z+.025,ink)
    }
    ring(x,y,0,.087*r,z+.096,z+.096,bronze,12)
    dials.push({origin:point(x,y,z+.055),right:point(x+1,y,z+.055),r})
  }

  const x=4.49,z=-32.02
  // Each square course shares one cap and one wall per elevation.
  function course(r:number,bottom:number,top:number,colour:number){
    for(let i=0;i<4;i++){
      wall(x,z,i*PI/2)
      panel(0,2*r,bottom,top,r,colour)
    }
    face(colour,[-r,top,r],[r,top,r],[r,top,-r],[-r,top,-r])
    face(colour,[-r,bottom,-r],[r,bottom,-r],[r,bottom,r],[-r,bottom,r])
  }
  course(3.94,1.4,34.45,stone)
  course(2.65,34.4,45.75,copper)
  course(2.46,44,47.86,copper)
  for(let i=0;i<4;i++){
    wall(x,z,i*PI/2)
    for(const s of [-1,1]){
      const a=2.61*s
      block(a,2.88,2,40.55,4.22,2.75,stone,true)
      block(a,3.02,2,5.06,4.3,3.73,plinth)
      // Mortar on these piers is filtered into the stone shader. Separate
      // 19 mm strips on top of it fight the wall from across the square.
      block(a,2.9,40.38,40.55,4.31,4.19,seam)
      block(a,2.87,40.55,42.89,4.27,1.22,copper,true)
      block(a,2.96,42.85,43.06,4.33,1.1,edge,true)
      block(a,2.62,43.06,43.32,4.12,1.19,copper,true)
      panel(a,1.58,40.73,42.71,4.29,seam)
      for(let j=-2;j<=2;j++)block(a+j*.31,.19,40.73,42.71,4.4,4.28,copper)
      block(a,.32,43.3,43.74,3.05,2.5,edge,true)
      block(s*.93,.53,5,34.84,4.34,3.9,stone)
      block(s*1.18,.16,34.76,43.38,2.84,2.6,edge)
      block(s*1.99,.16,45.8,47.89,2.62,2.4,edge)
    }
    block(0,2.35,31.7,34.87,4.27,3.91,stone)
    for(let j=-2;j<=2;j++)panel(j*.415,.19,32.36,34.61,4.29,bronze)
    panel(0,1.27,5,31.7,3.966,shade)
    panel(0,.82,7,30.28,3.99,ink)
    for(let j=0;j<25;j++)panel(0,.8,7.27+j*.92,7.33+j*.92,4.01,plinth)
    block(0,2.35,2.4,7.1,4.54,3.9,plinth)
    panel(0,1.72,2.77,6.52,4.56,bronze)
    for(const s of [-1,1]){
      const x=.4*s
      panel(x,.72,2.82,5.98,4.581,0x825239)
      panel(x,.52,3.11,4.1,4.59,bronze)
      panel(x,.53,4.24,5.84,4.599,0x43616b,'warm',.35,1.1)
      for(let j=0;j<4;j++)panel(x,.53,4.58+j*.32,4.63+j*.32,4.61,brass)
      block(.14*s,.053,3.64,4.5,4.71,4.59,brass)
      block(s*.97,.16,2.9,6.67,4.79,4.43,stone)
      block(s*1.14,.36,2.53,3.33,5.39,4.27,plinth)
    }
    block(0,2.26,6.45,6.61,4.94,4.51,seam)
    block(0,.15,6.59,7.63,4.78,4.47,bronze)
    ring(0,7.06,0,.63,4.83,4.83,bronze,16)
    ring(0,7.06,0,.48,4.85,4.85,cream,16,0,2*PI,'opal')
    for(let j=-2;j<=2;j++)panel(j*.435,.07,35,42.66,2.69,seam)
    block(0,5.62,42.5,42.77,2.81,2.55,edge)
    block(0,5.47,47.54,47.78,2.74,2.41,edge)
    block(0,5.12,47.78,48.09,2.56,2.4,seam)
    dial(0,45.16,2.87,1.5)
  }
  wall(x,z)
  loft([[0,48,0,2.8],[0,48.34,0,2.62],[0,50.31,0,2.16],[0,51.25,0,1.55],[0,51.75,0,.93],[0,52,0,0]],copper,12)
  loft([[0,48.23,0,2.79],[0,48.44,0,2.75],[0,48.49,0,2.51]],edge)
  loft([[0,50.19,0,2.26],[0,50.4,0,2.22],[0,50.43,0,2.04]],seam)
  for(let i=0;i<12;i++){
    wall(x,z,PI*i/6)
    face(edge,[-.65,48.36,2.58],[-.59,48.36,2.58],[-.47,50.19,2.19],[-.53,50.19,2.19])
    face(seam,[-.34,48.65,2.52],[.34,48.65,2.52],[.31,49.93,2.22],[-.31,49.93,2.22])
  }

  function hands(){
    const geo=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array(dials.length*36),3)
    pos.setUsage(T.DynamicDrawUsage)
    geo.setAttribute('position',pos)
    const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({color:0x161b22,side:T.DoubleSide}))
    mesh.name='Asema · viisarit'
    group.add(mesh)
    const centre=new T.Vector3(-20,28,-16)
    geo.boundingSphere=new T.Sphere(centre,44)
    const hands=[[PI/6,.066,1.19/1.5],[2*PI,.039,1]].map(([speed,w,h])=>({
      speed,outline:[[-w,-.15],[w,-.15],[w*.54,h],[w*.54,h],[-w*.54,h],[-w,-.15]]
    }))
    let last: number | undefined
    return (hour: number)=>{
      if(hour===last)return
      last=hour
      let i=0
      for(const {speed,outline} of hands){
        const c=cos(hour*speed),s=sin(hour*speed)
        for(const {origin:[x,y,z],right:[X,,Z],r} of dials){
          for(const [b,t] of outline){
            const u=r*(c*b+s*t)
            pos.setXYZ(i++,x+u*(X-x),y+r*(c*t-s*b),z+u*(Z-z))
          }
        }
      }
      pos.needsUpdate=true
    }
  }
  return {dial,hands}
}
