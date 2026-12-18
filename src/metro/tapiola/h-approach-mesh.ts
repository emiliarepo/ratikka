import {BoxGeometry,BufferGeometry,DoubleSide,Float32BufferAttribute,Group,InstancedMesh,Mesh,MeshStandardMaterial,Object3D,Vector3} from 'three'
import {hApproachDetails,hApproachGeometry,hApproachSurface} from './h-approach.js'
import type {Face} from './helma-surface.js'

export function createHelmaApproach(){
  const geometry=hApproachGeometry(),rails=hApproachDetails(geometry.sections),provider=hApproachSurface(geometry.contact)
  const group=new Group()
  group.name='Helmakuja H · Rossinmäenpolku pedestrian bridge'
  const release:(()=>void)[]=[]
  function batch(label:string,faces:Face[],palette:readonly number[]){
    const geo=new BufferGeometry(),colors:number[]=[]
    const material=new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:.88})
    const color=material.color.clone()
    for(let i=0;i<faces.length;i++){
      color.setHex(palette[(((i>>2)*17+13)%palette.length)])
      for(let j=0;j<3;j++)colors.push(...color)
    }
    geo.setAttribute('position',new Float32BufferAttribute(faces.flat(2),3))
    geo.setAttribute('color',new Float32BufferAttribute(colors,3))
    geo.computeVertexNormals()
    const mesh=new Mesh(geo,material)
    mesh.name=label;mesh.receiveShadow=true;group.add(mesh)
    release.push(()=>{geo.dispose();material.dispose()})
  }
  batch('Helmakuja light granite tread',geometry.visible,[0xa7a89d,0xa9aa9f,0xacada3,0xa8a9a0,0xa4a69d])
  batch('Precast fascia and deck ribs',[...rails.side,...rails.underside],[0x92998d,0x8d9288])
  const posts=new BoxGeometry(1,1,1),railMaterial=new MeshStandardMaterial({color:0x505b59,roughness:.51,metalness:.48})
  const bars=new InstancedMesh(posts,railMaterial,rails.rails.length)
  bars.name='Brushed rails and kerb'
  const f=new Object3D(),up=new Vector3(0,1,0),dir=new Vector3()
  rails.rails.forEach(([a,b],i)=>{
    dir.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);const l=dir.length()
    f.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2)
    f.quaternion.setFromUnitVectors(up,dir.normalize());f.scale.set(.044,l+.035,.044)
    f.updateMatrix();bars.setMatrixAt(i,f.matrix)
  })
  bars.computeBoundingSphere();group.add(bars)
  release.push(()=>{bars.dispose();posts.dispose();railMaterial.dispose()})
  return {...provider,group,dispose(){group.removeFromParent();group.clear();release.forEach(f=>f())}}
}
