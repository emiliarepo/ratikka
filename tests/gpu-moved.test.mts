import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {ClippingGroup,IndirectStorageBufferAttribute,MeshBasicNodeMaterial,MeshPhongNodeMaterial,type Node} from 'three/webgpu'
import {bufferAttribute,color,referenceAttribute,texture,uniform,uniformGroup,vec2} from 'three/tsl'
import {GONE,bePage,createCard} from './fixtures/gpu-card.mjs'

bePage()
const {createDisplay}=await import('../web/render/gpu/display.js'),{KNOWN}=await import('../web/render/gpu/moved.js')
const {createTram}=await import('../web/vehicles/artic/index.js'),{ownNumber,steady}=await import('../web/render/gpu/nodes.js')
type Shape=T.Mesh<T.BufferGeometry,T.Material|T.Material[]>

/** A small street with one of everything that can be drawn. */
async function world(short:boolean,record:boolean){
  const card=createCard()
  card.plug()
  const display=await createDisplay(card.canvas),{moved,recorder}=display
  assert.equal(display.api,'WebGPU')
  assert.ok(moved&&recorder)
  moved.on&&=short
  recorder.on=record
  display.setSize(320,180,false)
  const scene=new T.Scene(),eye=new T.PerspectiveCamera(60,16/9,.1,900),mirror=new T.PerspectiveCamera(80,1,.1,900)
  eye.position.set(0,12,40);eye.lookAt(0,0,0)
  mirror.position.set(30,9,0);mirror.lookAt(0,0,0)
  const sun=new T.DirectionalLight(0xffffff,2),fill=new T.HemisphereLight(0xffffff,0x334455,1)
  sun.position.set(20,50,10);sun.castShadow=true;sun.shadow.mapSize.set(256,256)
  scene.add(sun,fill)
  let painted=0
  const map=()=>{
    const picture=new T.DataTexture(new Uint8Array(16).fill(++painted),2,2)
    picture.needsUpdate=true
    return picture
  }
  const own={level:{value:.5}},level=ownNumber<T.Material&{own:typeof own}>(m=>m.own.level.value)
  const lit=Object.assign(new MeshPhongNodeMaterial(),{own}),spun=new MeshPhongNodeMaterial()
  lit.colorNode=color(0x88aa44).mul(level)
  spun.colorNode=color(0xffffff).mul(uniform(0,'float').onObjectUpdate(({object})=>object?.position.x??0))
  // Depends on the eye, shape by shape.
  const eyed=new MeshBasicNodeMaterial(),screen=new MeshBasicNodeMaterial(),listed=new MeshBasicNodeMaterial(),tints=new T.BufferAttribute(new Float32Array(72).fill(.5),3)
  eyed.colorNode=color(0xffffff).mul(uniform(0,'float').onObjectUpdate(({camera,object})=>(camera?.position.x??0)+(object?.position.z??0)))
  const shown=new T.RenderTarget(32,32),screens=texture(shown.texture)
  screen.colorNode=screens
  listed.colorNode=bufferAttribute<'vec3'>(tints,'vec3')
  const thin=new T.MeshBasicMaterial({transparent:true,side:T.DoubleSide,color:0x99ccff})
  thin.forceSinglePass=false
  // Nodes that want a turn before and after each draw, as a reflection does.
  const ahead=uniform(0,'float'),behind=uniform(0,'float'),peek=uniform(0,'float'),between=uniform(0,'float').setGroup(uniformGroup('between'))
  Object.assign(ahead,{updateBeforeType:'object',updateBefore({object}:{object:T.Object3D}){ahead.value=object.position.y}})
  Object.assign(behind,{updateAfterType:'object',updateAfter(){behind.value++}})
  Object.assign(peek,{updateBeforeType:'render',updateBefore(){reflect.now()}})
  const reflect={now(){}},[early,late,glimpse,apart]=[ahead,behind,peek,between].map(node=>{
    const m=new MeshBasicNodeMaterial()
    m.colorNode=color(0xffffff).mul(node)
    return m
  })
  // Painted anew in every picture, as the lamps of a street are.
  const lamps=map(),lamplit=new MeshBasicNodeMaterial()
  lamplit.colorNode=texture(lamps,vec2(0,0)).rgb
  // One that has not arrived yet, for which Three shows a stand-in.
  const coming=new T.DataTexture(new Uint8Array(16).fill(77),2,2),awaited=new MeshBasicNodeMaterial()
  awaited.colorNode=texture(coming,vec2(0,0)).rgb
  const byMark=new MeshBasicNodeMaterial()
  byMark.colorNode=referenceAttribute('mark','vec3') as unknown as Node<'vec3'>
  const paints={marked:byMark,walkers:steady(new T.MeshLambertMaterial({color:0xffeedd})),leaves:steady(new T.MeshLambertMaterial({color:0x44aa33})),awaited,lamplit,eyed,screen:steady(screen),listed,thin,early,late,glimpse,apart,twin:new T.MeshLambertMaterial({color:0x336699}),vivid:new T.MeshLambertMaterial({vertexColors:true}),poster:new T.MeshBasicMaterial({map:map()}),plain:new T.MeshLambertMaterial({color:0x336699}),shiny:new T.MeshPhongMaterial({map:map()}),sign:new T.MeshBasicMaterial({map:map()}),
    glass:new T.MeshPhongMaterial({transparent:true,opacity:.5}),both:new T.MeshBasicMaterial({transparent:true,side:T.DoubleSide}),lit:steady(lit,own.level),spun}
  const box=new T.BoxGeometry(2,2,2),shapes:Shape[]=[]
  // The first shapes are those the changes below name.
  const {marked:_m,walkers:_o,leaves:_i,awaited:_q,lamplit:_p2,eyed:_e,screen:_s,listed:_l,thin:_t,early:_a,late:_z,glimpse:_g,apart:_r,twin:_w,vivid:_v,poster:_p,...first}=paints
  for(const [i,m] of [...Object.values(first),paints.eyed,paints.screen,paints.listed,paints.thin,paints.early,paints.late,paints.glimpse,paints.apart,paints.awaited,paints.lamplit,paints.twin,paints.poster].entries())for(const j of [0,1,2]){
    const mesh:Shape=new T.Mesh<T.BufferGeometry,T.Material|T.Material[]>(box,m)
    // Those that are not named first stand behind the others, so that they are drawn later.
    if(i<7)mesh.position.set(i*3-9,1,j*4-6)
    else mesh.position.set(i*3-30,7,-12-j*2)
    mesh.castShadow=mesh.receiveShadow=j>0&&i<7
    shapes.push(mesh)
  }
  const striped:Shape=new T.Mesh<T.BufferGeometry,T.Material|T.Material[]>(box.clone(),box.groups.map((_,i)=>i%2?paints.plain:paints.shiny))
  const crowd=new T.InstancedMesh(new T.BoxGeometry(),paints.plain,5),tram=createTram(),passingTram=createTram({detail:'low'})
  for(let i=0;i<10;i++){
    const m=new T.Mesh<T.BufferGeometry,T.Material|T.Material[]>(box,paints.lit)
    m.position.set((i-5)*1.5,2,-4)
    shapes.push(m)
  }
  // Pairs of each kind that keeps more of its own than a place and some numbers. The
  // first of a pair always goes the long way, because no other shape has its shader.
  const {position,normal,uv}=box.attributes,lists=(more={})=>{
    const g=new T.BufferGeometry()
    for(const [name,list] of Object.entries({position:position.clone(),normal,uv,...more}))g.setAttribute(name,list as T.BufferAttribute)
    return g.setIndex(box.index)
  }
  const pair=<V,>(make:(i:number)=>V)=>[make(0),make(1)] as const
  const soft={skinIndex:new T.Uint16BufferAttribute(new Uint16Array(96),4),skinWeight:new T.Float32BufferAttribute(Float32Array.from({length:96},(_,i)=>+(i%4===0)),4)}
  const skinned=pair(()=>{
    const mesh=new T.SkinnedMesh(lists(soft),paints.shiny),bones=[new T.Bone(),new T.Bone()]
    mesh.add(...bones)
    mesh.bind(new T.Skeleton(bones))
    return mesh
  })
  const bent=new T.BoxGeometry()
  bent.morphAttributes.position=[bent.attributes.position.clone()]
  const morphed=pair(()=>new T.Mesh(bent,paints.shiny)),batches=pair(()=>{
    const batch=new T.BatchedMesh(4,200,300,paints.shiny),at=batch.addGeometry(box)
    for(let i=0;i<3;i++)batch.addInstance(at)
    return batch
  })
  const drop=new T.SpriteMaterial({color:0xff00ff}),sprites=pair(()=>new T.Sprite(drop))
  const knits=pair(()=>new T.Mesh(lists({position:new T.InterleavedBufferAttribute(new T.InterleavedBuffer(new Float32Array(position.array),3),3,0)}),paints.shiny))
  const counted=pair(()=>new T.Mesh(lists(),paints.shiny)),few=pair(()=>new T.InstancedMesh(new T.BoxGeometry(),paints.shiny,2)),many=pair(()=>new T.InstancedMesh(new T.BoxGeometry(),paints.shiny,1100))
  const orders=pair(()=>{
    const geometry=lists()
    geometry.setIndirect(new IndirectStorageBufferAttribute(new Uint32Array([36,1,0,0,0]),5))
    return new T.Mesh(geometry,paints.shiny)
  })
  // Their geometries have the same lists. The second pair could take colours from them.
  const share=lists(),other=new T.BufferGeometry()
  for(const [name,list] of Object.entries(share.attributes))other.setAttribute(name,list)
  other.setIndex(share.index)
  const sharers=[new T.Mesh(share,paints.shiny),new T.Mesh(other,paints.shiny)] as const,vivid=[0,1,2].map(()=>new T.Mesh(lists(),paints.vivid))
  // The numbers of these are theirs alone.
  const lone=pair(()=>new T.Mesh(new T.BoxGeometry(),paints.shiny))
  // The people and cars of a street, whose places change in every picture, and trees, whose places do not.
  const group=(material:T.Material,usage:T.Usage)=>(_:unknown,i:number)=>{
    const mesh=new T.InstancedMesh(box,material,6)
    for(let j=0;j<6;j++){
      mesh.setMatrixAt(j,new T.Matrix4().setPosition(j*2-6,9+i,usage===T.DynamicDrawUsage?2:4))
      mesh.setColorAt(j,new T.Color(j/6,i/3,.5))
    }
    for(const list of [mesh.instanceMatrix,mesh.instanceColor!])list.setUsage(usage)
    mesh.frustumCulled=false
    return mesh
  }
  const three=[0,1,2],people=three.map(group(paints.walkers,T.DynamicDrawUsage)),trees=three.map(group(paints.leaves,T.StaticDrawUsage))
  scene.add(...people,...trees)
  // Each has one more list of its own, which its material looks up on it.
  const marked=three.map(i=>Object.assign(new T.Mesh(box,paints.marked),{mark:new T.Float32BufferAttribute(new Float32Array(72).fill(i/3),3)}))
  const cut=new ClippingGroup(),halves=pair(()=>new T.Mesh(box,paints.shiny))
  cut.clippingPlanes=[new T.Plane(new T.Vector3(0,1,0),-1)]
  cut.enabled=false
  cut.add(...halves)
  const kinds=[...skinned,...morphed,...batches,...sprites,...knits,...counted,...few,...many,...orders,...sharers,...vivid,...lone,...marked]
  const odd=[...kinds,...halves]
  for(const [i,o] of odd.entries()){
    o.position.set(i-12,3,-3)
    o.frustumCulled=false
    if(o instanceof T.Mesh)o.receiveShadow=true
  }
  scene.add(...kinds,cut)
  striped.position.set(0,5,0)
  for(let i=0;i<5;i++)crowd.setMatrixAt(i,new T.Matrix4().setPosition(i*2,8,0))
  // Its shut doors join the body after a second, as parts that have not been drawn before.
  for(let i=0;i<60;i++){tram.update();passingTram.update()}
  passingTram.group.position.x=4
  scene.add(...shapes,striped,crowd,tram.group,passingTram.group)
  const inner=new T.RenderTarget(64,64)
  return {card,display,moved,scene,eye,mirror,sun,paints,own,shapes,striped,crowd,tram,passingTram,map,odd,skinned,morphed,batches,sprites,drop,knits,counted,few,many,orders,sharers,vivid,lone,people,trees,marked,cut,shown,tints,between,second:undefined as T.Camera|undefined,lamps,coming,inside:false,ready:false,repeated:0,target:new T.RenderTarget(64,64),time:0,
    /** Hear of each time that Three looks up its record of a draw with this material. */
    watch(material:T.Material,heard:()=>void){
      const {_objects}=display as unknown as {_objects:{get(...all:unknown[]):unknown}},{get}=_objects
      _objects.get=(...all)=>{
        if(all[1]===material)heard()
        return get.apply(_objects,all)
      }
    },
    draw(){
      scene.updateMatrixWorld()
      for(const camera of [eye,mirror])camera.updateMatrixWorld()
      display.beginFrame()
      // As a reflection does, in the middle of the picture that needs it.
      let busy=!this.inside
      reflect.now=()=>{
        if(busy)return
        busy=true
        const was=display.getRenderTarget()
        display.setRenderTarget(inner)
        display.render(scene,mirror)
        display.setRenderTarget(was)
      }
      display.setRenderTarget(this.target)
      display.render(scene,mirror)
      display.setRenderTarget(null)
      display.render(scene,eye)
      if(this.second)display.render(scene,this.second)
      this.repeated+=recorder.repeated
      return card.take()
    }}
}
type World=Awaited<ReturnType<typeof world>>
/** All that moves, a little further. */
function step(w:World){
  w.time+=.05
  w.lamps.image.data!.fill(Math.round(w.time*20)%256)
  w.lamps.needsUpdate=true
  for(const [i,o] of w.shapes.entries())if(i%4){
    o.position.y=1+Math.sin(w.time+i)*.4
    o.rotation.y=w.time*i*.1
  }
  for(const [i,o] of w.odd.entries())o.position.y=3+Math.sin(w.time+i)*.4
  for(const [i,{instanceMatrix:m,instanceColor:c}] of w.people.entries()){
    for(let j=0;j<6;j++)m.array[j*16+12]=j*2-6+Math.sin(w.time+i+j)
    c!.array[0]=Math.abs(Math.sin(w.time))
    // Only those in use are sent, as for the people in a street.
    for(const list of [m,c!]){
      list.clearUpdateRanges()
      list.addUpdateRange(0,5*list.itemSize)
      list.needsUpdate=true
    }
  }
  w.tram.group.position.z=Math.sin(w.time)*8
  w.tram.update({speed:4,time:w.time})
  w.passingTram.group.position.z=-Math.sin(w.time)*8
  w.passingTram.update({speed:4,time:w.time})
  w.eye.position.x=Math.sin(w.time)
}
const copy=({array,itemSize,usage}:T.InstancedBufferAttribute)=>new T.InstancedBufferAttribute(array.slice(),itemSize).setUsage(usage)
/** What must reach the graphics card in the very next picture. The fourth shape casts
 * no shadow, whose picture would bring its geometry up to date in passing. */
const changes:Record<string,(w:World)=>void>={
  'nothing else':()=>{},
  'a shape of many out of the shadow, the nearest':w=>{w.shapes[2].receiveShadow=false},
  'and back in it':w=>{w.shapes[2].receiveShadow=true},
  'a shape of many out of the shadow, the next':w=>{w.shapes[1].receiveShadow=false},
  'and that one back':w=>{w.shapes[1].receiveShadow=true},
  'a new material with the same shader':w=>{w.shapes[1].material=new T.MeshLambertMaterial({color:0xaa0000})},
  'a material that leaves a shared shader':w=>{w.paints.twin.flatShading=true;w.paints.twin.needsUpdate=true},
  'and comes back to it':w=>{w.paints.twin.flatShading=false;w.paints.twin.needsUpdate=true},
  'a material thrown away that shares its shader':w=>{w.paints.twin.dispose()},
  'posters go behind signs with the same shader':w=>{for(const o of w.shapes)if(o.material===w.paints.poster)o.position.x=-20},
  'and are painted again':w=>{
    for(const {map} of [w.paints.poster,w.paints.sign]){(map as T.DataTexture).image.data!.fill(99);map!.needsUpdate=true}
  },
  'another picture, that shares its shader':w=>{w.paints.poster.map=w.map();w.paints.sign.map=w.map()},
  'a steady shape that was away for the evening only':w=>{
    w.shapes[16].position.y=2
    w.own.level.value=.7
    w.draw()
    w.shapes[16].position.y=1
    w.draw()
    w.own.level.value=.5
  },
  'the colour of a material':w=>{w.paints.plain.color.setHex(0xff8800)},
  'the shine and opacity of materials':w=>{w.paints.shiny.shininess=90;w.paints.glass.opacity=.8},
  'a number of a steady material':w=>{w.own.level.value=.9},
  'another picture on a material':w=>{w.paints.sign.map=w.map()},
  'a picture that arrives':w=>{w.coming.needsUpdate=true},
  'a picture that always changes, made anew':w=>{w.lamps.dispose()},
  'a picture painted again':w=>{w.paints.shiny.map!.needsUpdate=true},
  'a picture shifted on its shape':w=>{w.paints.sign.map!.offset.set(.25,.5)},
  'a material without its picture':w=>{w.paints.shiny.map=null;w.paints.shiny.needsUpdate=true},
  'what a pipeline is made for':w=>{w.paints.plain.depthWrite=false;w.paints.lit.side=T.BackSide},
  'glass that turns solid':w=>{w.paints.glass.transparent=false;w.paints.glass.needsUpdate=true},
  'another material on a shape':w=>{w.shapes[1].material=w.paints.sign},
  'another geometry on a shape':w=>{w.shapes[3].geometry=new T.SphereGeometry(1,8,6)},
  'a list replaced in a geometry':w=>{
    const {geometry}=w.shapes[3],place=geometry.attributes.position.clone()
    place.setY(1,2)
    geometry.setAttribute('position',place)
  },
  'a list changed in place':w=>{
    const place=w.shapes[3].geometry.attributes.position
    place.setY(0,3)
    place.needsUpdate=true
  },
  'other triangles in a geometry':w=>{
    const {geometry}=w.shapes[3]
    geometry.setIndex(geometry.index!.clone())
    geometry.index!.setX(0,7)
  },
  'triangles changed in place':w=>{
    const {index}=w.shapes[3].geometry
    index!.setX(1,5)
    index!.needsUpdate=true
  },
  'a part of a geometry':w=>{w.shapes[3].geometry.setDrawRange(6,12)},
  'a shape turned inside out':w=>{w.shapes[5].scale.x=-1},
  'a hidden shape':w=>{w.shapes[6].visible=false},
  'a shape that is back':w=>{w.shapes[6].visible=true},
  'a shape out of the shadows':w=>{w.shapes[9].receiveShadow=!w.shapes[9].receiveShadow},
  'fewer in a crowd':w=>{w.crowd.count=3},
  'a crowd that moved':w=>{w.crowd.setMatrixAt(1,new T.Matrix4().setPosition(1,2,3));w.crowd.instanceMatrix.needsUpdate=true},
  'a part of a striped shape':w=>{w.striped.geometry.groups[0].count=3;w.striped.position.x=2},
  'the light':w=>{w.sun.intensity=.7;w.sun.color.setHex(0xffaa66)},
  'one more light':w=>{const lamp=new T.PointLight(0xff0000,30);lamp.position.set(0,6,3);w.scene.add(lamp)},
  'no shadows':w=>{w.sun.castShadow=false},
  'fog':w=>{w.scene.fog=new T.Fog(0x99aabb,10,200)},
  'thicker fog':w=>{(w.scene.fog as T.Fog).far=90},
  'a larger picture':w=>{w.display.setSize(480,270,false)},
  'a larger mirror':w=>{w.target.setSize(128,96)},
  'another mirror':w=>{w.target=new T.RenderTarget(64,64)},
  'another eye':w=>{w.eye.fov=30;w.eye.updateProjectionMatrix()},
  'textures made anew':w=>{w.display.rebind()},
  'a geometry thrown away':w=>{w.shapes[3].geometry.dispose()},
  'a material thrown away':w=>{w.paints.lit.dispose()},
  'yet another picture on a material':w=>{w.paints.sign.map=w.map()},
  'a target shown on shapes made anew':w=>{w.shown.setSize(48,48);w.display.rebind()},
  'a target shown on shapes made anew, unannounced':w=>{w.shown.setSize(64,64)},
  'all taken off the card, as for a new trip':w=>{w.display.idle!.release()},
  'a shape taken off the card, as it was not seen for a while':w=>{
    const [stays,gone]=w.lone,{idle}=w.display,{_geometries}=w.display as unknown as {_geometries:{has(of:object):boolean}}
    gone.visible=false
    for(let i=0;i<40;i++){
      for(let j=0;j<10;j++)idle!.step(performance.now()+j*100)
      w.draw()
    }
    assert.deepEqual([gone,stays].map(o=>_geometries.has(o.geometry)),[false,true])
  },
  'and seen again':w=>{w.lone[1].visible=true},
  'a list thrown away with another geometry':w=>{w.sharers[0].visible=false;w.sharers[0].geometry.dispose()},
  'a geometry that adds a list':w=>{
    for(const mesh of [w.vivid[1]]){
      const {geometry}=mesh,more=new T.BufferGeometry()
      for(const [name,list] of Object.entries(geometry.attributes))more.setAttribute(name,list)
      more.setAttribute('color',new T.BufferAttribute(new Float32Array(72).fill(.3),3))
      mesh.geometry=more.setIndex(geometry.index)
    }
  },
  'a list taken out of a geometry':w=>{for(const {geometry} of w.vivid)geometry.deleteAttribute('uv')},
  'a part of a geometry, given anew':w=>{for(const {geometry} of w.vivid)geometry.drawRange={start:3,count:9}},
  'several of a shape':w=>{for(const mesh of w.counted)(mesh as {count?:number}).count=3},
  'a small crowd that moved':w=>{for(const [i,m] of w.few.entries()){m.setMatrixAt(1,new T.Matrix4().setPosition(i+3,3,3));m.instanceMatrix.needsUpdate=true}},
  'a crowd of one':w=>{for(const m of w.few)m.count=1},
  'a crowd of one that moved':w=>{for(const [i,m] of w.few.entries()){m.setMatrixAt(0,new T.Matrix4().setPosition(i+4,3,3));m.instanceMatrix.needsUpdate=true}},
  'a large crowd that moved':w=>{for(const [i,m] of w.many.entries()){m.setMatrixAt(1,new T.Matrix4().setPosition(i+3,3,3));m.instanceMatrix.needsUpdate=true}},
  'trees that moved':w=>{for(const [i,m] of w.trees.entries()){m.setMatrixAt(1,new T.Matrix4().setPosition(i,7,3));m.instanceMatrix.needsUpdate=true}},
  'trees in another colour':w=>{for(const [i,m] of w.trees.entries()){m.setColorAt(2,new T.Color(1,i/3,0));m.instanceColor!.needsUpdate=true}},
  'trees given other places':w=>{for(const m of w.trees){m.instanceMatrix=copy(m.instanceMatrix);m.instanceMatrix.array[13]=6}},
  'trees given other colours':w=>{for(const m of w.trees){m.instanceColor=copy(m.instanceColor!);m.instanceColor.array[1]=.9}},
  'trees that all moved':w=>{for(const [i,m] of w.trees.entries())m.position.x=i+1},
  'fewer people':w=>{for(const [i,m] of w.people.entries())m.count=4-i},
  'nobody':w=>{for(const m of w.people)m.count=0},
  'people again':w=>{for(const m of w.people)m.count=5},
  'people given other places':w=>{for(const m of w.people)m.instanceMatrix=copy(m.instanceMatrix)},
  'people given other colours':w=>{for(const m of w.people){m.instanceColor=copy(m.instanceColor!);m.instanceColor.array[4]=.9}},
  'people all in white':w=>{for(const m of w.people)m.instanceColor=new T.InstancedBufferAttribute(new Float32Array(18).fill(1),3)},
  'people whose lists are thrown away':w=>{w.people[1].dispose();w.trees[1].dispose()},
  'a list that a material looks up on each shape':w=>{for(const [i,{mark}] of w.marked.entries()){mark.array[0]=.5+i;mark.needsUpdate=true}},
  'bones that turned':w=>{for(const [i,{skeleton}] of w.skinned.entries())skeleton.bones[0].rotation.x=1+i},
  'faces that changed':w=>{for(const [i,{morphTargetInfluences}] of w.morphed.entries())morphTargetInfluences![0]=.7+i},
  'pieces of a batch':w=>{for(const [i,b] of w.batches.entries()){b.setMatrixAt(1,new T.Matrix4().setPosition(1+i,2,3));b.setVisibleAt(0,false)}},
  'sprites that turned':w=>{w.drop.rotation=1;for(const [i,o] of w.sprites.entries())o.center.set(i,1)},
  'an interleaved list':w=>{for(const [i,{geometry}] of w.knits.entries()){const {data}=geometry.attributes.position as T.InterleavedBufferAttribute;data.array[0]=5+i;data.needsUpdate=true}},
  'a list that belongs to a material':w=>{w.tints.setX(0,.9);w.tints.needsUpdate=true},
  'what the graphics card is told to draw':w=>{for(const [i,{geometry}] of w.orders.entries()){const {indirect}=geometry;indirect!.array[0]=12+i*3;indirect!.needsUpdate=true}},
  'a number in a group of its own':w=>{w.between.value=.4},
  'a smaller shadow map':w=>{
    w.sun.shadow.mapSize.set(128,128)
    w.sun.shadow.map?.dispose()
    w.sun.shadow.map=null
  },
  'a shader that is not ready':w=>{
    const {_pipelines}=w.display as unknown as {_pipelines:{get(of:{object?:unknown}):object;getForRender(...all:unknown[]):unknown}},{get,getForRender}=_pipelines
    // The one in front has the same shader and is ready. Who builds the shader sees the truth.
    for(const i of [13,14])w.shapes[i].material=new T.MeshLambertMaterial({color:0x224466})
    let building=false
    _pipelines.getForRender=(...all)=>{
      building=true
      try{return getForRender.apply(_pipelines,all)}
      finally{building=false}
    }
    _pipelines.get=of=>!building&&!w.ready&&of.object===w.shapes[13]?{}:get.call(_pipelines,of)
  },
  'a shader that is ready at last':w=>{w.ready=true},
  'a mirror drawn inside a picture':w=>{w.inside=true},
  'no mirror inside a picture':w=>{w.inside=false},
  'a group cut by a plane':w=>{w.cut.enabled=true},
  'a plane that moved':w=>{w.cut.clippingPlanes[0].constant=-2},
  'a group no longer cut':w=>{w.cut.enabled=false},
  'a mirror in another colour space':w=>{
    w.target=new T.RenderTarget(64,64)
    w.target.texture.colorSpace=T.SRGBColorSpace
  },
  'a picture inside it':w=>{w.inside=true},
  'the old colour space without it, and another shape in front':w=>{
    w.inside=false
    w.target=new T.RenderTarget(64,64)
    w.shapes.find(o=>o.material===w.paints.glimpse)!.position.x+=3
  },
  'another mirror in the old one':w=>{w.target=new T.RenderTarget(64,64)},
  'a second eye on the same target':w=>{
    const second=new T.PerspectiveCamera(50,16/9,.1,900)
    second.position.set(-20,15,20)
    second.lookAt(0,0,0)
    second.updateMatrixWorld()
    w.second=second
  },
  'an eye put in place of another':w=>{w.second=(w.second as T.PerspectiveCamera).clone();w.second.position.x=-9;w.second.updateMatrixWorld()},
  'two eyes in one':w=>{w.second=new T.ArrayCamera([-9,9].map((x,i)=>{
    const eye=(w.eye.clone())
    eye.position.x=x
    eye.updateMatrixWorld()
    return Object.assign(eye,{viewport:new T.Vector4(i*160,0,160,180)})
  }))},
  'one eye again':w=>{w.second=undefined},
  'open doors at night, on the way back':w=>{w.tram.update({doors:.6,doorSide:1,night:1,reverse:true,weather:'rain',time:w.time})},
  'another line on the sign':w=>{w.tram.update({line:'13',destination:'Nihti',time:w.time})},
}

// Shaders that a vehicle shares with the next one are built from the first one's pictures.
{
  const first=await world(false,false)
  step(first)
  first.draw()
}

for(const record of [false,true])
  test('a shape that only moved is drawn as with all of Three'+(record?', also beside recorded draws':''),async t=>{
    const full=await world(false,record),short=await world(true,record),both=[full,short]
    const compare=(what:string)=>{
      const [a,b]=both.map(w=>w.draw())
      // The recorder may take in what came to rest a picture later, and draws it after what still moves.
      if(record)for(const all of [a,b])all.sort()
      assert.ok(a.length>100,what+': only '+a.length)
      assert.equal(b.length,a.length,what)
      for(let i=0;i<a.length;i++)assert.equal(b[i],a[i],what+', draw '+i)
      // With all of Three too, nobody has painted the new target of the first case, and recorded
      // draws of two eyes in one can read what one eye has thrown away. The game has no such camera.
      if(!what.endsWith('unannounced')&&!what.endsWith('two eyes in one'))assert.deepEqual(b.filter(note=>note.includes(GONE)),[],what)
    }
    for(let i=0;i<14;i++){
      for(const w of both)step(w)
      compare('warming up')
    }
    for(const [what,change] of Object.entries(changes))await t.test(what,()=>{
      const before=short.moved.shortened
      for(const w of both){step(w);change(w)}
      compare(what)
      // And after it, while things move and while they stand.
      const taken=[]
      for(const moves of [true,true,false,false,true]){
        const {shortened}=short.moved
        if(moves)for(const w of both)step(w)
        compare('after '+what)
        taken.push(short.moved.shortened-shortened)
      }
      if(!record)assert.ok(taken[3]<taken[1]*.7,'Three passes over what is steady and stands still: '+taken.join())
      assert.ok(short.moved.shortened-before>200,'too few took the short way')
      const {kept}=short.moved
      for(const w of both){step(w);w.draw()}
      // A shape may come into view for the first time.
      // Three itself starts anew each time it goes from one eye to two.
      assert.ok(what==='two eyes in one'||short.moved.kept-kept<5,'what stays the same is looked up once, not '+(short.moved.kept-kept)+' times more')
    })
    assert.equal(full.moved.shortened,0)
    assert.ok(short.card.sent()<=full.card.sent(),'the short way sends no more')
    const [a,b]=both.map(w=>w.repeated)
    if(record)assert.ok(a>2000&&b>a*.9,b+' recorded draws, not '+a)
    const [c,d]=both.map(w=>w.card.recordings())
    if(record)assert.ok(d<=c*1.5,'what moves is not recorded: '+d+' recordings, not '+c)
    assert.deepEqual(both.map(w=>w.display.faults),[[],[]])
  })

test('people whose places change in every picture go the short way',async()=>{
  const w=await world(true,false),{_attributes}=w.display as unknown as {_attributes:{update(list:unknown,kind:number):void}},{update}=_attributes
  const sent=new Map<unknown,number>()
  let looked=0
  w.watch(w.paints.walkers,()=>looked++)
  for(let i=0;i<9;i++){step(w);w.draw()}
  looked=0
  _attributes.update=(list,kind)=>{
    sent.set(list,(sent.get(list)??0)+1)
    update.call(_attributes,list,kind)
  }
  step(w)
  w.draw()
  assert.equal(looked,4,'only the first draw in each view goes the long way')
  for(const {instanceMatrix} of w.people)assert.ok(sent.get(instanceMatrix))
  // While they stand, they need no upload, but still go the short way.
  sent.clear()
  looked=0
  w.draw()
  assert.equal(looked,4)
  assert.ok(!sent.has(w.people[2].instanceMatrix))
})

test('people who stand do not have the street around them recorded again and again',async()=>{
  const w=await world(true,true)
  for(let i=0;i<60;i++)w.draw()
  const {repeated}=w,made=w.card.recordings()
  for(let i=0;i<60;i++)w.draw()
  assert.ok(w.repeated-repeated>60*20,'the street is repeated: '+(w.repeated-repeated))
  assert.equal(w.card.recordings()-made,0)
})

test('a still plain mesh that wrote nothing does not poison drawn.ahead or block bundling, and later material edits still reach GPU',async()=>{
  const make=async(short:boolean)=>{
    const card=createCard()
    card.plug()
    const display=await createDisplay(card.canvas),{moved,recorder}=display
    assert.ok(moved&&recorder)
    moved.on&&=short
    recorder.on=true
    display.setSize(320,180,false)
    const scene=new T.Scene(),cam=new T.PerspectiveCamera(60,16/9,.1,200)
    cam.position.set(5,4,25);cam.lookAt(5,0,0)
    scene.add(new T.AmbientLight(0xffffff,1))
    const mat=new T.MeshLambertMaterial({color:0x446688})
    const texA=new T.DataTexture(new Uint8Array(16).fill(80),2,2);texA.needsUpdate=true
    const texB=new T.DataTexture(new Uint8Array(16).fill(180),2,2);texB.needsUpdate=true
    const mapped=new T.MeshLambertMaterial({map:texA})
    const box=new T.BoxGeometry(1,1,1)
    const meshes:T.Mesh[]=[]
    for(let i=0;i<4;i++){
      const m=new T.Mesh(box,i<2?mat:mapped)
      m.position.set(2+i*2,0,2)
      meshes.push(m)
      scene.add(m)
    }
    const draw=()=>{
      scene.updateMatrixWorld();cam.updateMatrixWorld()
      display.beginFrame();display.render(scene,cam)
      return card.take().sort()
    }
    return {card,display,moved,recorder,mat,mapped,texB,meshes,draw}
  }
  const full=await make(false),short=await make(true)
  // All 4 plain meshes (including mapped DataTexture) must settle into a bundle without drawn.ahead eviction.
  for(let f=0;f<40;f++){
    assert.deepEqual(short.draw(),full.draw(),'frame '+f)
  }
  assert.equal(full.recorder.repeated,4)
  assert.equal(short.recorder.repeated,4,'plain static meshes settle into bundle without drawn.ahead eviction')
  // Now mutate colour, opacity, map and visibility on plain materials and verify bit-identical output.
  for(const [label,edit] of [
    ['colour',(w:typeof full)=>{w.mat.color.setHex(0xcc5522)}],
    ['opacity',(w:typeof full)=>{w.mat.opacity=.6;w.mat.transparent=true;w.mat.needsUpdate=true}],
    ['back opaque',(w:typeof full)=>{w.mat.opacity=1;w.mat.transparent=false;w.mat.needsUpdate=true}],
    ['map',(w:typeof full)=>{w.mapped.map=w.texB;w.mapped.needsUpdate=true}],
    ['visibility',(w:typeof full)=>{w.meshes[0].visible=false}],
  ] as const){
    edit(full);edit(short)
    assert.deepEqual(short.draw(),full.draw(),label)
    assert.deepEqual(short.draw(),full.draw(),'after '+label)
  }
  full.display.dispose()
  short.display.dispose()
})

test('a texture that changes in every picture leaves the short way open',async()=>{
  const w=await world(true,false)
  let looked=0
  w.watch(w.paints.lamplit,()=>looked++)
  // Three shapes in two views. A draw that goes the long way looks its record up twice.
  const picture=()=>{
    step(w)
    looked=0
    w.draw()
    return looked
  }
  for(let i=0;i<9;i++)picture()
  assert.equal(picture(),4,'only the first draw in each view goes the long way')
  w.lamps.dispose()
  assert.ok(picture()>=8,'every shape gets the new texture')
  picture()
  assert.equal(picture(),4)
})

test('the short way is only taken with the version of Three it was written for',()=>{
  assert.equal(T.REVISION,KNOWN,'Read RenderObjects.get, NodeMaterialObserver.needsRefresh, Bindings._update and WebGPUBackend.needsRenderUpdate again, and compare them with src/render/gpu/moved.ts')
})

// A change can come and go again while the shader for it is still being built. Three then has
// neither the new one nor the old one, although the shape looks as it did when it was last drawn.
const passing:Record<string,[(w:World)=>void,(w:World)=>void]>={
  'a shape turned inside out':[w=>{for(const i of [1,2])w.shapes[i].scale.x=-1},w=>{for(const i of [1,2])w.shapes[i].scale.x=1}],
  'a shape out of the shadow':[w=>{for(const i of [1,2])w.shapes[i].receiveShadow=false},w=>{for(const i of [1,2])w.shapes[i].receiveShadow=true}],
  'the settings of a material':[w=>{w.paints.plain.depthWrite=false},w=>{w.paints.plain.depthWrite=true}],
  'a target in other colours':[w=>{w.target.texture.colorSpace=T.SRGBColorSpace},w=>{w.target.texture.colorSpace=T.NoColorSpace}],
  'fog':[w=>{w.scene.fog=new T.Fog(0x99aabb,10,200)},w=>{w.scene.fog=null}],
  'a light':[w=>{w.sun.castShadow=false},w=>{w.sun.castShadow=true}],
  'a geometry':[w=>{for(const i of [1,2])w.shapes[i].geometry=new T.SphereGeometry(1,8,6)},w=>{for(const i of [1,2])w.shapes[i].geometry=w.shapes[0].geometry}],
}
for(const record of [false,true])for(const early of [false,true])for(const [what,[come,go]] of Object.entries(passing))
  test(what+(early?', gone just after its shader was built':', gone before its shader was built')+(record?', beside recorded draws':''),async()=>{
    const both=[await world(false,record),await world(true,record)]
    for(let i=0;i<14;i++)for(const w of both){step(w);w.draw()}
    let done=()=>{}
    const until=new Promise<void>(resolve=>{done=resolve})
    for(const w of both){
      w.display.patient=true
      w.card.slow(until)
      come(w)
      step(w)
      w.draw()
    }
    if(early){
      done()
      await new Promise(resolve=>setTimeout(resolve,5))
    }
    for(const w of both){
      go(w)
      for(let i=0;i<3;i++){step(w);w.draw()}
    }
    done()
    // The shader of the change is ready now too, and must not be drawn with.
    let all:string[][]=[]
    for(let i=0;i<12;i++){
      await new Promise(resolve=>setTimeout(resolve,2))
      all=both.map(w=>{step(w);return w.draw().sort()})
    }
    assert.ok(all[0].length>100)
    assert.deepEqual(all[1],all[0])
    assert.deepEqual(both.map(w=>w.display.faults),[[],[]])
  })
