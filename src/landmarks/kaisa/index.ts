import * as T from 'three'

export type KaisaPart = readonly [
  left: number, right: number, startZ: number, endZ: number,
  startY: number, endY: number, height: number, color: number,
]

// One static draw call for the compiler's sloped retaining walls and stair cover.
export function kaisaMesh(parts: readonly KaisaPart[]){
  const pos: number[]=[],rgb: number[]=[],tint=new T.Color()
  for(const [x,r,a,b,ya,yb,h,colour] of parts){
    const base=[[x,ya,a],[r,ya,a],[r,yb,b],[x,yb,b]]
    const points=[...base,...base.map(([u,y,v])=>[u,y+h,v])]
    tint.setHex(colour)
    function quad(i: number,j: number,k: number,l: number){
      for(const n of [i,j,k,i,k,l]){
        pos.push(...points[n])
        rgb.push(tint.r,tint.g,tint.b)
      }
    }
    quad(0,1,2,3)
    quad(7,6,5,4)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      quad(i,i+4,j+4,j)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.72}))
  mesh.castShadow=mesh.receiveShadow=true
  mesh.name='Kluuvitunneli · Vuorikatu'
  return mesh
}
