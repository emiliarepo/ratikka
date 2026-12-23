// Sets that change on the beat: a city that rises out of the sea and street
// lamps that come on one after another. Both only move or dim what the game
// already draws, and leave everything as it was when the shot ends.
type EffectShade=import('three/webgpu').Node
type EffectVec=import('three/webgpu').Node<'vec4'>
type EffectBuilder=import('three/webgpu').NodeBuilder
type EffectMaterial=import('three').Material&{
  emissiveNode?:EffectShade|null; emissive?:unknown
  setupPosition?(builder:EffectBuilder):EffectShade
  setupOutput?(builder:EffectBuilder,output:EffectVec):EffectVec
}
/** What a hook replaces for the length of a shot. */
type EffectHook=Partial<Pick<EffectMaterial,'setupPosition'|'setupOutput'|'emissiveNode'>>
type EffectNode={
  name:string; type:string; visible:boolean; castShadow:boolean; material?:EffectMaterial|EffectMaterial[]
  userData:Record<string,unknown>; children:EffectNode[]
  traverse(visit:(node:EffectNode)=>void):void
}
type EffectArgs=Record<string,number|number[]>
type EffectLamp=[x:number,y:number,z:number,reach:number,power:number,...colour:number[]]
type EffectApp={
  settings:Record<string,unknown>
  stage:{
    scene:EffectNode
    layers:Record<string,EffectNode>
    city:{active:Map<string,{props?:EffectNode|null}>;changed:number;layers:Record<string,EffectNode>}
    display:{shadowMap:{enabled:boolean}}
  }
}

async () => {
  // The page's own import map finds the copy of Three that the game draws with.
  const {float,clamp:within,max,min,mix,distance,dot,smoothstep,positionLocal,positionWorld,modelWorldMatrix,materialEmissive,uniform,renderGroup,vec4}=await import('three/tsl')
  const {Vector2}=await import('three')
  const number=(value:number)=>uniform(value,'float').setGroup(renderGroup),pair=(x=0,y=0)=>uniform(new Vector2(x,y),'vec2').setGroup(renderGroup)
  const {stage,settings}=(window as unknown as {ratikka:EffectApp}).ratikka
  const clamp=(x:number)=>Math.min(1,Math.max(0,x)),smooth=(x:number)=>x*x*(3-2*x)
  const list=(args:EffectArgs,name:string,rest:number[]):number[]=>{
    const v=args[name]
    return Array.isArray(v)?v:rest
  }
  const one=(args:EffectArgs,name:string,rest:number)=>{
    const v=args[name]
    return typeof v==='number'?v:rest
  }

  // Each layer has a front that spreads from the centre. Behind it things stand
  // up with a little too much enthusiasm, then settle.
  type Kept={hook:EffectHook;key:EffectMaterial['customProgramCacheKey']}
  /** Hang a hook on a material. Three copies it to the node material that it draws with.
      `mark` keeps shaders with other numbers apart. */
  function hang(kept:Map<EffectMaterial,Kept>,material:EffectMaterial,mark:string,hook:EffectHook){
    const before:EffectHook={},{customProgramCacheKey}=material
    for(const name of Object.keys(hook) as (keyof EffectHook)[])if(Object.hasOwn(material,name))Object.assign(before,{[name]:material[name]})
    kept.set(material,{hook:before,key:customProgramCacheKey})
    Object.assign(material,hook)
    material.customProgramCacheKey=()=>customProgramCacheKey.call(material)+mark
    material.needsUpdate=true
  }
  function unhang(kept:Map<EffectMaterial,Kept>){
    for(const [material,{hook,key}] of kept){
      for(const name of ['setupPosition','setupOutput','emissiveNode'] as const)if(name in hook)Object.assign(material,{[name]:hook[name]})
        else delete material[name]
      material.customProgramCacheKey=key
      material.needsUpdate=true
    }
    kept.clear()
  }
  /** The method that a hook stands in front of. */
  const behind=<K extends 'setupPosition'|'setupOutput'>(material:object,name:K)=>(Object.getPrototypeOf(material) as Required<EffectMaterial>)[name]
  const patched=new Map<EffectMaterial,Kept>()
  const layers=new Map<string,{front:ReturnType<typeof number>;fall:ReturnType<typeof number>;low:ReturnType<typeof number>;centre:ReturnType<typeof pair>;wide:ReturnType<typeof number>}>()
  function rise(name:string,root:EffectNode){
    let u=layers.get(name)
    if(!u)layers.set(name,u={front:number(0),fall:number(0),low:number(30),centre:pair(),wide:number(100)})
    const {front,fall,low,centre,wide}=u
    root.traverse(node=>{
      for(const material of Array.isArray(node.material)?node.material:node.material?[node.material]:[]){
        if(patched.has(material))continue
        hang(patched,material,'|rise '+name,{setupPosition(this:EffectMaterial,builder){
          behind(this,'setupPosition').call(this,builder)
          const spot=modelWorldMatrix.mul(vec4(positionLocal,1)).xz
          const r=within(front.sub(distance(spot,centre)).div(wide),0,1).sub(1).toVar()
          const grown=r.mul(r).mul(r).mul(2.2).add(r.mul(r).mul(1.2))
          // Trees and other copies wait just under the street.
          positionLocal.y.addAssign(grown.mul('isInstancedMesh' in builder.object!?min(low,fall):fall))
          return positionLocal
        }})
      }
    })
    return u
  }
  function restore(){
    unhang(patched);layers.clear()
    for(const root of Object.values(stage.layers))root.visible=true
    settings.shadows=true
    stage.display.shadowMap.enabled=true
  }

  // Lamp rows are read afresh every frame, so a dimmed copy is enough.
  const full=new Map<EffectLamp,number>()
  const front={from:pair(),way:pair(1,0),reach:number(-1e6)}
  const heads=new Map<EffectMaterial,Kept>()
  function wire(material:EffectMaterial){
    if(heads.has(material))return
    const glow=(material.emissiveNode??materialEmissive) as typeof materialEmissive
    hang(heads,material,'|lamps',{emissiveNode:glow.mul(smoothstep(0,2,front.reach.sub(dot(positionWorld.xz.sub(front.from),front.way)))) as unknown as EffectShade})
  }

  // Without power nothing may be brighter than moonlight, whatever made it glow.
  const supply={reach:number(0),from:pair(),dark:number(.05)}
  function cut(material:EffectMaterial){
    if(heads.has(material))return
    hang(heads,material,'|grid',{setupOutput(this:EffectMaterial,builder,output){
      const {rgb}=output,on=smoothstep(0,30,supply.reach.sub(distance(positionWorld.xz,supply.from))),peak=max(rgb.r,max(rgb.g,rgb.b))
      const dim=mix(min(float(1),supply.dark.div(max(peak,1e-4))),float(1),on)
      return behind(this,'setupOutput').call(this,builder,vec4(rgb.mul(dim),output.a))
    }})
  }
  function unlight(){
    for(const [row,power] of full)row[4]=power
    full.clear()
    unhang(heads)
  }

  Object.assign(window,{effects:{
    /** `layer`: [front m at each beat pair ...], as flat [beat, metres, beat, metres]. */
    build(beat:number,args:EffectArgs){
      const centre=list(args,'centre',[0,0]),known=new Set(Object.values(stage.layers))
      // Metro halls and their entrances hang straight on the scene. They come with the street furniture.
      const loose=stage.scene.children.filter(root=>root.type==='Group'&&!known.has(root))
      for(const [name,root] of [...Object.entries(stage.layers),...loose.map(root=>['loose',root] as const)]){
        if(name==='water')continue
        const keys=list(args,name==='loose'?'objects':name,[-1,1e5]),u=rise(name,root)
        let reach=keys[1]
        for(let i=0;i+3<keys.length;i+=2)if(beat>=keys[i]){
          const q=clamp((beat-keys[i])/(keys[i+2]-keys[i]))
          reach=keys[i+1]+(keys[i+3]-keys[i+1])*q
        }
        u.front.value=reach;u.centre.value.set(centre[0],centre[1])
        // How far below its place an unbuilt thing waits. Tall landmarks need more than houses.
        u.fall.value=one(args,name+'Fall',90)
        u.wide.value=one(args,'wide',120)
        // Nothing of an unbuilt layer may peep through the sea bed.
        if(name!=='loose')root.visible=reach>0
      }
      const lit=beat>=one(args,'shade',1e3)
      settings.shadows=lit
      stage.display.shadowMap.enabled=lit
    },
    buildEnd:restore,
    /** One hanging lamp on each beat, in the order they come along the street `from` to `to`. */
    lamps(beat:number,args:EffectArgs){
      const [x,z]=list(args,'from',[0,0]),[u,v]=list(args,'to',[1,0]),d=Math.hypot(u-x,v-z),dx=(u-x)/d,dz=(v-z)/d
      const along=(row:EffectLamp)=>(row[0]-x)*dx+(row[2]-z)*dz
      const rows=[...stage.city.active.values()].flatMap(({props})=>{
        props?.traverse(node=>{
          if(node.name==='lamp heads'&&node.material&&!Array.isArray(node.material))wire(node.material)
        })
        return props?.userData.lamps as EffectLamp[]|undefined??[]
      })
      // Lamps on the same span share a switch.
      const spots:number[]=[]
      for(const s of rows.filter(row=>Math.abs((row[0]-x)*dz-(row[2]-z)*dx)<one(args,'width',12)).map(along).sort((a,b)=>a-b))
        if(s>0&&(!spots.length||s-spots[spots.length-1]>one(args,'gap',8)))spots.push(s)
      const lit=(beat-one(args,'first',0))*one(args,'rate',1)
      front.from.value.set(x,z);front.way.value.set(dx,dz)
      front.reach.value=lit<0?-1e6:(spots[Math.min(spots.length-1,Math.floor(lit))]??-1e6)+3
      for(const row of rows){
        const power=full.get(row)??row[4],s=along(row)
        full.set(row,power)
        const n=spots.findIndex(q=>q>=s-one(args,'gap',8)/2),since=lit-(n<0?spots.length:n)
        // Over, under, on.
        row[4]=power*(since<0?0:1+1.6*Math.exp(-since*5)*Math.cos(since*16))
      }
    },
    /** A power cut that ends one ring of the city at a time. */
    power(beat:number,args:EffectArgs){
      const keys=list(args,'rings',[0,0,1,1e5])
      let reach=keys[1]
      for(let i=0;i+3<keys.length;i+=2)if(beat>=keys[i])
        reach=keys[i+1]+(keys[i+3]-keys[i+1])*smooth(clamp((beat-keys[i])/(keys[i+2]-keys[i])))
      const [x,z]=list(args,'centre',[0,0])
      supply.reach.value=reach;supply.from.value.set(x,z);supply.dark.value=one(args,'dark',.05)
      // The sea only mirrors, and its surface is drawn by rules of its own.
      for(const [name,root] of Object.entries(stage.layers))if(name!=='water')root.traverse(node=>{
        for(const material of Array.isArray(node.material)?node.material:node.material?[node.material]:[])cut(material)
      })
      for(const {props} of stage.city.active.values())for(const row of props?.userData.lamps as EffectLamp[]|undefined??[]){
        const power=full.get(row)??row[4]
        full.set(row,power)
        row[4]=power*clamp((reach-Math.hypot(row[0]-x,row[2]-z))/20)
      }
    },
    powerEnd(){unlight()},
    lampsEnd(){unlight()},
  }})
}
