const palette=['','#926634','#205da2','#b83865','#603fa6','#007794','#c04f27','#407039','#a02d8a','#a67006','#425686','#a23f32','#007055','#007d87','','#5c4086']
export const colour=line=>palette[parseInt(line)]||'#586982'
export const clean=name=>name.replace(/ \(M\)$/,'').replace('Katajanokan term.','Katajanokan terminaali')

export function linePath(c,points){
  c.beginPath()
  for(const [x,y] of points)c.lineTo(x,y)
}

export function stroke(c,ink,width){
  c.strokeStyle=ink;c.lineWidth=width;c.stroke()
}

// Resample the display lines on a common metre grid. A second pass matches
// parallel neighbours, even if the HSL paths have opposite travel directions.
function bundle(main,active){
  const grid=new Map(),cell=(x,z)=>Math.floor(x/24)*10000+Math.floor(z/24)
  const paths=main.map(({line,shape})=>{
    const nodes=[]
    for(let i=1;i<shape.length;i++){
      const [x,z]=shape[i-1],[u,v]=shape[i],len=Math.hypot(u-x,v-z)
      if(!len)continue
      const n=Math.ceil(len/10)
      for(let j=0;j<n;j++){
        const a=x+(u-x)*j/n,b=z+(v-z)*j/n,id=cell(a,b)
        const node={x:a,z:b,line,tx:(u-x)/len,tz:(v-z)/len}
        if(!grid.has(id))grid.set(id,[])
        grid.get(id).push(node);nodes.push(node)
      }
    }
    const [x,z]=shape.at(-1),{tx,tz}=nodes.at(-1)
    nodes.push({x,z,line,tx,tz})
    return {nodes,line}
  })
  for(const {nodes,line} of paths){
    for(const n of nodes){
      const id=cell(n.x,n.z),near=new Map([[line,{n,d:0}]])
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
        for(const m of grid.get(id+i*10000+j)||[]){
          if(m.line===line||Math.abs(n.tx*m.tx+n.tz*m.tz)<.93)continue
          const d=(n.x-m.x)**2+(n.z-m.z)**2
          if(d<120&&d<(near.get(m.line)?.d??Infinity))near.set(m.line,{n:m,d})
        }
      }
      const lines=[...near.keys()].sort((a,b)=>a-b)
      const master=near.get(active)?.n||near.get(lines[0]).n
      const dx=-master.tz,dz=master.tx
      const delta=(master.x-n.x)*dx+(master.z-n.z)*dz
      const rank=lines.indexOf(line)-(near.has(active)?lines.indexOf(active):(lines.length-1)/2)
      n.a=n.x+dx*delta;n.b=n.z+dz*delta;n.dx=dx*rank;n.dz=dz*rank;n.shared=near.has(active)
    }
  }
  // Blend lane offsets over a short approach to each split. The unshifted
  // service geometry remains the source of every playable position.
  for(const {nodes} of paths){
    const average=nodes.map((n,i)=>{
      let a=0,b=0,x=0,z=0,total=0
      for(let j=Math.max(i-3,0);j<=Math.min(i+3,nodes.length-1);j++){
        const m=nodes[j],weight=4-Math.abs(i-j)
        a+=(m.a-m.x)*weight;b+=(m.b-m.z)*weight
        x+=m.dx*weight;z+=m.dz*weight;total+=weight
      }
      return {a:n.x+a/total,b:n.z+b/total,dx:x/total,dz:z/total}
    })
    nodes.forEach((n,i)=>Object.assign(n,average[i]))
  }
  return paths.filter(p=>p.line!==active)
}

export function networkLayer(network){
  const routes=Object.values(network?.routes||{})
  const lines=[...new Set(routes.map(r=>r.line))].sort((a,b)=>a.localeCompare(b,'fi',{numeric:true}))
  const get=line=>routes.filter(r=>r.line===line)
  let bundles,anchor
  function overview(c,{k,screen,w},active){
    if(anchor!==active){
      anchor=active
      bundles=bundle(lines.filter(s=>s===active||/^\d+$/.test(s)).map(line=>get(line)[0]),active)
    }
    const width=Math.min(4.5,Math.max(2.15,k*9)),hero=Math.min(7,Math.max(4,w*.005))
    const projected=bundles.map(({line,nodes})=>{
      const points=nodes.map(n=>{
        const [u,v]=screen(n.a,n.b)
        const gap=width+1.2+(n.shared?(hero-width)/2+1:0)
        return [u+n.dx*gap,v+n.dz*gap]
      })
      return {line,points}
    })
    for(const {points} of projected){linePath(c,points);stroke(c,'#fffdf5',width+2.2)}
    for(const {line,points} of projected){linePath(c,points);stroke(c,colour(line),width)}
    return projected
  }
  return {lines,get,overview}
}
