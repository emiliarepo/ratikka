import * as T from 'three'

// Flat faces keep the narrow arrises of the painted steel visible in raking light.
// Tubes share their end rings with the next section in a run.
export function batch(group, material) {
  const pos = [], colors = [], uv = [], indices = []
  const tint = new T.Color()
  function quad(a,b,c,d,ink,coords) {
    const n = pos.length / 3
    pos.push(...a,...b,...c,...d)
    indices.push(n,n+1,n+2,n,n+2,n+3)
    if (coords) uv.push(...coords)
    if (material.vertexColors) {
      tint.setHex(ink)
      for (let i=0;i<4;i++) colors.push(tint.r,tint.g,tint.b)
    }
  }

  function box(x,y,z,w,h,l,ink) {
    const a=x-w/2,b=x+w/2,u=y-h/2,v=y+h/2,m=z-l/2,n=z+l/2
    const base=[[a,u,m],[a,u,n],[b,u,n],[b,u,m]]
    const top=base.map(([x,,z])=>[x,v,z])
    quad(...top,ink)
    quad(...[...base].reverse(),ink)
    for (let i=0;i<4;i++) {
      const j=(i+1)%4
      quad(base[i],base[j],top[j],top[i],ink)
    }
  }

  function tube(a,b,width,ink,count=4,endWidth=width) {
    const axis=new T.Vector3().subVectors(new T.Vector3(...b),new T.Vector3(...a)).normalize()
    const u=new T.Vector3(0,0,1)
    if (Math.abs(axis.z)>.95) u.set(1,0,0)
    const v=new T.Vector3().crossVectors(axis,u).normalize()
    u.crossVectors(v,axis)
    const ring=[]
    for (let i=0;i<count;i++) {
      const t=(i+.5)*2*Math.PI/count
      const d=u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v,Math.sin(t))
      d.multiplyScalar(.5/Math.cos(Math.PI/count))
      ring.push([new T.Vector3(...a).addScaledVector(d,width).toArray(),
        new T.Vector3(...b).addScaledVector(d,endWidth).toArray()])
    }
    for (let i=0;i<count;i++) {
      const [p,q]=ring[i], [r,s]=ring[(i+1)%count]
      quad(p,r,s,q,ink)
    }
  }

  function finish() {
    const geo=new T.BufferGeometry()
    geo.setIndex(indices)
    for (const [name,data,size] of [['position',pos,3],['color',colors,3],['uv',uv,2]]) {
      if (data.length) geo.setAttribute(name,new T.Float32BufferAttribute(data,size))
    }
    geo.computeVertexNormals()
    const mesh=new T.Mesh(geo,material)
    mesh.receiveShadow=true
    group.add(mesh)
    return mesh
  }
  return {quad,box,tube,finish}
}
