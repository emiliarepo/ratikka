// Sets that change on the beat: a city that rises out of the sea and street
// lamps that come on one after another. Both only move or dim what the game
// already draws, and leave everything as it was when the shot ends.
type EffectUniform={value:number|number[]}
type EffectShader={uniforms:Record<string,EffectUniform>;vertexShader:string;fragmentShader:string}
type EffectMaterial={
  onBeforeCompile(shader:EffectShader,renderer:unknown):void
  customProgramCacheKey():string
  needsUpdate:boolean
}
type EffectNode={
  name:string; visible:boolean; castShadow:boolean; material?:EffectMaterial|EffectMaterial[]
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

() => {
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
  const patched=new Map<EffectMaterial,{compile:EffectMaterial['onBeforeCompile'];key:EffectMaterial['customProgramCacheKey']}>()
  const layers=new Map<string,{front:EffectUniform;fall:EffectUniform;centre:EffectUniform;wide:EffectUniform}>()
  function rise(name:string,root:EffectNode){
    let u=layers.get(name)
    if(!u)layers.set(name,u={front:{value:0},fall:{value:0},centre:{value:[0,0]},wide:{value:100}})
    const uniforms=u
    root.traverse(node=>{
      for(const material of Array.isArray(node.material)?node.material:node.material?[node.material]:[]){
        if(patched.has(material))continue
        const {onBeforeCompile,customProgramCacheKey}=material
        patched.set(material,{compile:onBeforeCompile,key:customProgramCacheKey})
        const key=customProgramCacheKey.call(material)
        material.onBeforeCompile=(shader,renderer)=>{
          onBeforeCompile.call(material,shader,renderer)
          if(!shader.vertexShader.includes('#include <project_vertex>'))return
          Object.assign(shader.uniforms,{riseFront:uniforms.front,riseFall:uniforms.fall,riseCentre:uniforms.centre,riseWide:uniforms.wide})
          shader.vertexShader='uniform float riseFront,riseFall,riseWide; uniform vec2 riseCentre;\n'+
            shader.vertexShader.replace('#include <project_vertex>',`{
              vec4 riseAt=vec4(transformed,1.);
              #ifdef USE_INSTANCING
                riseAt=instanceMatrix*vec4(0.,0.,0.,1.);
              #endif
              riseAt=modelMatrix*riseAt;
              float r=clamp((riseFront-distance(riseAt.xz,riseCentre))/riseWide,0.,1.)-1.;
              float grown=1.+2.2*r*r*r+1.2*r*r;
              #ifdef USE_INSTANCING
                transformed*=max(grown,0.);
              #else
                transformed.y+=(grown-1.)*riseFall;
              #endif
            }
            #include <project_vertex>`)
        }
        material.customProgramCacheKey=()=>key+'|rise'
        material.needsUpdate=true
      }
    })
    return uniforms
  }
  function restore(){
    for(const [material,{compile,key}] of patched){
      material.onBeforeCompile=compile
      material.customProgramCacheKey=key
      material.needsUpdate=true
    }
    patched.clear();layers.clear()
    for(const root of Object.values(stage.layers))root.visible=true
    settings.shadows=true
    stage.display.shadowMap.enabled=true
  }

  // Lamp rows are read afresh every frame, so a dimmed copy is enough.
  const full=new Map<EffectLamp,number>()
  const front:Record<string,EffectUniform>={lampFrom:{value:[0,0]},lampWay:{value:[1,0]},lampFront:{value:-1e6}}
  const heads=new Map<EffectMaterial,{compile:EffectMaterial['onBeforeCompile'];key:EffectMaterial['customProgramCacheKey']}>()
  function wire(material:EffectMaterial){
    if(heads.has(material))return
    const {onBeforeCompile,customProgramCacheKey}=material,key=customProgramCacheKey.call(material)
    heads.set(material,{compile:onBeforeCompile,key:customProgramCacheKey})
    material.onBeforeCompile=(shader,renderer)=>{
      onBeforeCompile.call(material,shader,renderer)
      Object.assign(shader.uniforms,front)
      shader.vertexShader='varying vec2 lampSpot;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nlampSpot=(modelMatrix*vec4(position,1.)).xz;')
      shader.fragmentShader='varying vec2 lampSpot; uniform vec2 lampFrom,lampWay; uniform float lampFront;\n'+
        shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
          totalEmissiveRadiance*=smoothstep(0.,2.,lampFront-dot(lampSpot-lampFrom,lampWay));`)
    }
    material.customProgramCacheKey=()=>key+'|lamps'
    material.needsUpdate=true
  }

  // Without power nothing may be brighter than moonlight, whatever made it glow.
  const supply:Record<string,EffectUniform>={gridFront:{value:0},gridFrom:{value:[0,0]},gridDark:{value:.05}}
  function cut(material:EffectMaterial){
    if(heads.has(material))return
    const {onBeforeCompile,customProgramCacheKey}=material,key=customProgramCacheKey.call(material)
    heads.set(material,{compile:onBeforeCompile,key:customProgramCacheKey})
    material.onBeforeCompile=(shader,renderer)=>{
      onBeforeCompile.call(material,shader,renderer)
      if(!shader.vertexShader.includes('#include <project_vertex>')||!shader.fragmentShader.includes('#include <opaque_fragment>'))return
      Object.assign(shader.uniforms,supply)
      shader.vertexShader='varying vec2 gridSpot;\n'+shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
        #ifdef USE_INSTANCING
          gridSpot=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xz;
        #else
          gridSpot=(modelMatrix*vec4(transformed,1.)).xz;
        #endif`)
      shader.fragmentShader='varying vec2 gridSpot; uniform vec2 gridFrom; uniform float gridFront,gridDark;\n'+
        shader.fragmentShader.replace('#include <opaque_fragment>',`{
          float on=smoothstep(0.,30.,gridFront-distance(gridSpot,gridFrom)),peak=max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);
          outgoingLight*=mix(min(1.,gridDark/max(peak,1e-4)),1.,on);
        }
        #include <opaque_fragment>`)
    }
    material.customProgramCacheKey=()=>key+'|grid'
    material.needsUpdate=true
  }
  function unlight(){
    for(const [row,power] of full)row[4]=power
    full.clear()
    for(const [material,{compile,key}] of heads){
      material.onBeforeCompile=compile
      material.customProgramCacheKey=key
      material.needsUpdate=true
    }
    heads.clear()
  }

  Object.assign(window,{effects:{
    /** `layer`: [front m at each beat pair ...], as flat [beat, metres, beat, metres]. */
    build(beat:number,args:EffectArgs){
      const centre=list(args,'centre',[0,0])
      for(const [name,root] of Object.entries(stage.layers)){
        if(name==='water')continue
        const keys=list(args,name,[-1,1e5]),u=rise(name,root)
        let reach=keys[1]
        for(let i=0;i+3<keys.length;i+=2)if(beat>=keys[i]){
          const q=clamp((beat-keys[i])/(keys[i+2]-keys[i]))
          reach=keys[i+1]+(keys[i+3]-keys[i+1])*q
        }
        u.front.value=reach;u.centre.value=centre
        // How far below its place an unbuilt thing waits. Tall landmarks need more than houses.
        u.fall.value=one(args,name+'Fall',90)
        u.wide.value=one(args,'wide',120)
        // Nothing of an unbuilt layer may peep through the sea bed.
        root.visible=reach>0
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
      front.lampFrom.value=[x,z];front.lampWay.value=[dx,dz]
      front.lampFront.value=lit<0?-1e6:(spots[Math.min(spots.length-1,Math.floor(lit))]??-1e6)+3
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
      supply.gridFront.value=reach;supply.gridFrom.value=list(args,'centre',[0,0]);supply.gridDark.value=one(args,'dark',.05)
      for(const root of Object.values(stage.layers))root.traverse(node=>{
        for(const material of Array.isArray(node.material)?node.material:node.material?[node.material]:[])cut(material)
      })
      const [x,z]=supply.gridFrom.value as number[]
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
