import * as T from 'three'
import {Priority,validData,type Aspect} from '../../../travel/signals.js'

// Single opaque batch for the cast shells, cuffs, rolled hoods and recessed lenses.
function housing(){
  const p:number[]=[],colors:number[]=[]
  function part(g:T.BufferGeometry,color:number,x:number,y:number,z:number,rx=0){
    g.rotateX(rx).translate(x,y,z)
    const v=g.attributes.position,c=new T.Color(color)
    for(let i=0;i<(g.index?.count??v.count);i++){
      const j=g.index?g.index.getX(i):i
      p.push(v.getX(j),v.getY(j),v.getZ(j))
      colors.push(c.r,c.g,c.b)
    }
    g.dispose()
  }
  const cylinder=(r:number,h:number)=>new T.CylinderGeometry(r,r,h,16)
  const box=(x:number,y:number,z:number)=>new T.BoxGeometry(x,y,z)
  part(cylinder(.045,3.38),0x829192,0,1.67,0)
  part(cylinder(.082,.25),0x384548,0,.115,0)
  part(cylinder(.055,.058),0x425357,0,3.36,0)
  // Access hatch, retaining bands and a narrow contrast rim at the lens stack.
  part(box(.063,.31,.024),0x526266,0,.56,.035)
  for(const y of [.39,.73,1.12,1.29])part(cylinder(.048,.038),0xbfc6bf,0,y,0)
  for(const y of [2.41,3.22]){
    part(cylinder(.055,.054),0x394244,0,y,0)
    part(box(.06,.046,.2),0x394244,0,y,.10)
  }
  part(box(.268,.805,.172),0x20272a,0,2.815,.158)
  part(box(.314,.846,.022),0xbec5bd,0,2.815,.228)
  part(box(.288,.82,.014),0x161b1f,0,2.815,.242)
  for(const y of [2.55,2.815,3.08]){
    part(box(.259,.256,.028),0x343d3e,0,y,.251)
    part(cylinder(.116,.018),0x12191b,0,y,.272,Math.PI/2)
    part(cylinder(.105,.008),0x20292d,0,y,.283,Math.PI/2)
    // Cylinder axis rotates to +Z. Cover the upper half only.
    part(new T.CylinderGeometry(.118,.118,.123,20,1,true,Math.PI/2,Math.PI),
      0x182122,0,y,.33,Math.PI/2)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.computeVertexNormals()
  return g
}

// Traficom 12-5, coordinates in mm. Mipmaps preserve subpixel strokes.
function mask(name:Aspect){
  const n=128,pixels=new Uint8Array(n*n*4)
  for(let i=0;i<n*n;i++){
    const u=((i%n+.5)/n-.5)*210,v=((Math.floor(i/n)+.5)/n-.5)*210
    const x=name==='turn'?-v:u,y=name==='turn'?u:v
    const a=Math.abs(x)
    let lit
    if(name==='stop'){
      const d=Math.hypot(x,Math.abs(y)-36)
      lit=d>=23.5&&d<=48.5&&(Math.abs(y)>=36||x*y<=0)
    }else if(name==='caution')lit=a<=75&&Math.abs(y)<=12.5
    else lit=(a<=12.5&&y>=-90&&y<=15)||
      (a+y<=91&&a+y>=56&&a-y<=79)
    const value=lit?255:2
    pixels[4*i]=pixels[4*i+1]=pixels[4*i+2]=value
    pixels[4*i+3]=255
  }
  const map=new T.DataTexture(pixels,n,n)
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

/** Where a temporary signal stands, always at stop, and the way the trams go there. */
export interface TemporarySignal {readonly x:number;readonly y:number;readonly z:number;readonly tx:number;readonly tz:number}

export function createSignals(data:unknown){
  const group=new T.Group()
  group.name='Opastimet'
  if(data==null)return {group,priority:undefined,heads:[],temporary:undefined as TemporarySignal|undefined,update(){},dispose(){}}
  if(!validData(data))throw Error('Invalid Hopealaakso signals')
  const priority=new Priority(data.movements)
  const shell=housing(),metal=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide})
  const disc=new T.CircleGeometry(.105,32)
  function lamp(name:Aspect,y:number){
    const map=mask(name)
    return {map,material:new T.MeshBasicMaterial({map,toneMapped:false}),y}
  }
  const lamps={stop:lamp('stop',3.08),caution:lamp('caution',2.815),
    go:lamp('go',2.55),turn:lamp('turn',2.55)}
  const units=data.heads.map(head=>{
    const body=new T.Mesh(shell,metal),light=new T.Mesh(disc,lamps.stop.material)
    body.name=head.id
    body.position.set(head.x,head.y,head.z)
    body.rotation.y=head.yaw
    body.visible=false
    body.add(light)
    group.add(body)
    return {head,body,light}
  })
  const spare={body:new T.Mesh(shell,metal),light:new T.Mesh(disc,lamps.stop.material)}
  spare.body.visible=false
  spare.body.add(spare.light)
  spare.light.position.set(0,lamps.stop.y,.289)
  group.add(spare.body)
  function update({night}:{night:number},eye:T.Vector3){
    const {temporary:at}=signals
    spare.body.visible=!!at&&Math.hypot(at.x-eye.x,at.z-eye.z)<260
    if(at){
      spare.body.position.set(at.x,at.y,at.z)
      spare.body.rotation.y=Math.atan2(-at.tx,-at.tz)
      spare.light.material.color.setScalar(2.8-1.6*night)
    }
    for(const {head,body,light} of units){
      body.visible=eye.distanceToSquared(body.position)<260*260
      if(!body.visible)continue
      const state=priority.aspect(head.id),lamp=lamps[state]
      light.name=state
      light.material=lamp.material
      light.material.color.setScalar(2.8-1.6*night)
      light.position.set(0,lamp.y,.289)
    }
  }
  function dispose(){
    group.clear()
    shell.dispose()
    metal.dispose()
    disc.dispose()
    for(const {material,map} of Object.values(lamps)){
      map.dispose()
      material.dispose()
    }
  }
  const signals={group,priority,heads:data.heads,temporary:undefined as TemporarySignal|undefined,update,dispose}
  return signals
}
