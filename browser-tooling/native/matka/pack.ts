async (roots: (ExportNode|null|undefined)[],cell=false) => {
  const {T} = r
  const meshes: ExportEntry[] = [], images = new Map<ExportTexture, number>()
  // Keep the stream order and winding of native/metal/freeze.js.
  // The horizon supplies the one shared tree atlas for all streamed cells.
  let parts: BlobPart[] = [], size = 0
  function put(a: ExportBuffer) {
    parts.push(a)
    size += a.byteLength
    return a.byteLength
  }
  async function flush() {
    if (!size) return
    const response = await fetch('/chunk', {method:'POST', body:new Blob(parts)})
    if (!response.ok) throw Error(String(response.status))
    parts = []
    size = 0
  }
  async function image(t?: ExportTexture | null): Promise<ExportImageRecord|null> {
    if (!t) return null
    if (images.has(t)) return {id:images.get(t)!}
    const id = images.size
    images.set(t,id)
    const {width,height,data} = t.image
    if (data) return {id,width,height,size:put(data)}
    const canvas = document.createElement('canvas')
    const scale=Math.min(1,1024/Math.max(width,height))
    canvas.width = width*scale
    canvas.height = height*scale
    canvas.getContext('2d')!.drawImage(t.image,0,0,canvas.width,canvas.height)
    const png = await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve))
    return {id,png:put(await png!.arrayBuffer())}
  }
  const visible: ExportMesh[] = []
  for(const scene of roots.filter(Boolean) as ExportNode[]){
    scene.updateWorldMatrix(true,true)
    scene.traverseVisible(o=>{
      if (o.isMesh && o.count !== 0) visible.push(o as ExportMesh)
    })
  }
  for (const o of visible) {
    const m = o.material, g = o.geometry
    if (!m.visible || m.opacity <= 0) continue
    const a = g.attributes, n = a.position.count
    if (!n) continue
    let parent: ExportNode|null = o
    let key, part, door
    for(;parent;parent=parent.parent){
      key ??= parent.userData.cell
      part ??= parent.userData.part
      door ??= parent.userData.door
    }
    const entry: ExportEntry = {
      key,part,door,bellows:o.name==="Bellows",
      name:o.parent.name+'/'+o.name, color:m.color?.toArray() || [1,1,1],
      alpha:m.opacity, cut:m.alphaTest, light:!!m.isMeshBasicMaterial,
      gloss:!!m.isMeshPhongMaterial, shadow:o.castShadow, matrix:o.matrixWorld.toArray(),
      texture:cell && m.customProgramCacheKey().startsWith("flora-") ? null : await image(m.map), flip:m.map?.flipY, repeat:m.map?.repeat.toArray()
    }
    if (o.name.startsWith('maa ') || o.parent.name === 'Maa • far') {
      const stub = {uniforms:{} as ExportUniforms,vertexShader:'',fragmentShader:''}
      m.onBeforeCompile(stub)
      const u = stub.uniforms
      entry.land = await image(u.rcLand!.value)
      entry.origin = u.rcOrigin!.value.toArray()
      entry.palette = await image(u.rcTint!.value)
      if (u.rcEdges) entry.edges = await image(u.rcEdges.value)
      if (u.excluded) entry.mask = await image(u.excluded.value)
    }
    if (o.name==='paint' && a.surfaceId) {
      const stub = {uniforms:{} as ExportUniforms,vertexShader:'',fragmentShader:''}
      m.onBeforeCompile(stub)
      if (stub.uniforms.vehicleAtlas) {
        entry.badge = await image(stub.uniforms.vehicleAtlas.value)
        entry.ink = stub.uniforms.badgeInk!.value.toArray()
      }
    }
    if (!a.normal) g.computeVertexNormals()
    entry.pos = put(a.position.array)
    entry.normal = put(a.normal!.array)
    if (a.color && m.vertexColors) {
      const colors = new Float32Array(n*4)
      for(let i=0;i<n;i++) {
        colors[4*i] = a.color.getX(i)
        colors[4*i+1] = a.color.getY(i)
        colors[4*i+2] = a.color.getZ(i)
        colors[4*i+3] = entry.badge ? Number(a.surfaceId!.getX(i)===1) : 1
      }
      entry.colors = put(colors)
    }
    if (a.uv && m.map) entry.uv = put(a.uv.array)
    if (a.fieldInfo) entry.field = put(a.fieldInfo.array)
    const idx = g.index ? new Int32Array(g.index.array) : Int32Array.from({length:n},(_,i)=>i)
    for (let i=0;i<idx.length;i+=3) {
      const swap=idx[i+1]
      idx[i+1]=idx[i+2]
      idx[i+2]=swap
    }
    entry.index = put(idx)
    if (o.isInstancedMesh) {
      const instances = new Float32Array(o.count!*16)
      const matrix = new T.Matrix4(), tint = new T.Color()
      for (let i=0;i<o.count!;i++) {
        o.getMatrixAt(i,matrix)
        if (o.instanceColor) o.getColorAt(i,tint)
        matrix.transpose()
        instances.set(matrix.elements.slice(0,12),i*16)
        instances.set([tint.r,tint.g,tint.b,1],i*16+12)
      }
      entry.instances = put(instances)
      const key = m.customProgramCacheKey()
      if (key.startsWith('flora-')) entry.flora = Number(key.slice(6))
    }
    meshes.push(entry)
    if (size>1800000) await flush()
  }
  await flush()
  return {meshes}
}
