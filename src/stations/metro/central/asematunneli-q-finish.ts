import {CanvasTexture,DoubleSide,Group,Mesh,MeshBasicMaterial,PlaneGeometry,SRGBColorSpace} from 'three'
import {Batch,type Point} from '../../parts/platforms/frame.js'

type QFinishFrame=(u:number,y:number,d?:number)=>Point
type QFinishOptions={label:string;frame:QFinishFrame;outward:readonly [number,number]}

// City field report p.27 depicts Q's lower dark glazed gate, slender
// bronze frame, sunken ribbed soffit, terrazzo and local exit sign.
// This extraction is lower-gate dressing only; the exterior coping and
// rail remain the unchanged prior placeholder pending an exterior art pass.
export function createCentralQFinish({frame,outward,label}:QFinishOptions){
  const group=new Group(),base=new Batch(([u,y,v])=>frame(u,y,v))
  group.name='Rautatientori '+label+' · reference-matched gate, exit blade and soffit'
  const iron=0x3c3934,bronze=0x686357
  const strip=0xc2b7a2
  for(const side of [-1,1]){
    const wall=1.08*side,rail=(1.08-.018)*side
    base.box(0,-.69,wall,.103,2.17,.119,iron)
    base.box(-.39,.364,rail,.80,.101,.063,bronze)
    base.box(-.39,.732,rail,.80,.035,.053,iron)
    base.box(-.39,1.346,rail,.80,.062,.065,iron)
    base.box(-.77,-.69,rail,.065,2.17,.064,iron)
    // Thin fixed panes entirely within the original recessed side gate.
    // Opaque surroundings retain a quiet depth in the bright K1 lobby.
    for(const y of [-.62,.51,1.32])base.box(-.782,y,rail,.055,.043,.13,bronze)
  }
  base.box(-.06,1.438,0,.11,.09,2.26,iron)
  base.box(-.17,1.611,0,.17,.36,2.38,iron)
  // Stay immediately at the lower transition. The older whole K1
  // concourse and every neighboring portal intentionally remain intact.
  for(let v=-1.10;v<=1.10;v+=.067)base.box(-.94,1.93,v,1.81,.068,.034,iron)
  base.box(-1.29,1.889,-.687,1.03,.053,.072,strip)
  base.box(-1.29,1.889,.687,1.03,.053,.072,strip)
  const trim=base.finish(group)
  const tint=new MeshBasicMaterial({color:0x687374,side:DoubleSide,transparent:true,opacity:.43,depthWrite:false})
  const matFrame=new MeshBasicMaterial({color:0xd4d1bd,side:DoubleSide})
  const panesGeom=new PlaneGeometry(.71,1.90)
  const angle=Math.atan2(-outward[0],-outward[1])
  for(const side of [-1,1]){
    const mesh=new Mesh(panesGeom,tint)
    mesh.position.set(...frame(-.43,.325,1.083*side))
    mesh.rotation.y=angle+Math.PI*.5
    group.add(mesh)
  }
  const signShape=new PlaneGeometry(2.19,.299)
  const sign=new Mesh(signShape,matFrame)
  sign.name=label+' exit blade · Kaivokatu / Brunnsgatan'
  sign.position.set(...frame(-.266,1.642,0))
  sign.rotation.y=angle
  group.add(sign)
  let tex:CanvasTexture|undefined
  if(typeof document!=='undefined'){
    const c=document.createElement('canvas')
    c.width=768;c.height=105
    const ctx=c.getContext('2d')
    if(ctx){
      ctx.fillStyle='#ebe7d5';ctx.fillRect(0,0,c.width,c.height)
      ctx.fillStyle='#1b5d42';ctx.fillRect(0,0,116,c.height)
      ctx.fillStyle='#eee9da';ctx.font='600 52px system-ui';ctx.fillText('↑',31,69)
      ctx.fillStyle='#26322d';ctx.font='600 34px system-ui';ctx.fillText('Ulos '+label,135,43);ctx.fillText('Kaivokatu',372,43)
      ctx.fillStyle='#4e5651';ctx.font='500 28px system-ui';ctx.fillText('Ut · Exit',135,82);ctx.fillText('Brunnsgatan',372,82)
      tex=new CanvasTexture(c);tex.colorSpace=SRGBColorSpace;tex.anisotropy=4
      matFrame.color.set(0xffffff);matFrame.map=tex;matFrame.needsUpdate=true
    }
  }
  return {group,dispose(){
    trim();tex?.dispose();signShape.dispose();panesGeom.dispose();tint.dispose();matFrame.dispose()
    group.removeFromParent();group.clear()
  }}
}
