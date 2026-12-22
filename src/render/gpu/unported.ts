import {Mesh,Line,Points,Sprite,type Material,type Object3D} from 'three'
import {holdsGLSL} from './display.js'

/** The materials in the scene that still wait for their port, most used first.
 * Print it with `console.table(ratikka.stage.unported())`. */
export function unported(scene:Object3D){
  const rows=new Map<string,{material:string;hook:string;objects:number;materials:Set<Material>;on:Set<string>}>()
  scene.traverse(o=>{
    if(!(o instanceof Mesh||o instanceof Line||o instanceof Points||o instanceof Sprite))return
    for(const material of [o.material as Material|Material[]].flat())if(holdsGLSL(material)||material.userData.unported){
      const hook=String(material.userData.unported??material.onBeforeCompile).replace(/\s+/g,' ').slice(0,90)
      const key=material.type+material.name+hook
      let row=rows.get(key)
      if(!row)rows.set(key,row={material:material.name||material.type,hook,objects:0,materials:new Set(),on:new Set()})
      row.objects++
      row.materials.add(material)
      let owner:Object3D|null=o
      while(owner&&!owner.name)owner=owner.parent
      if(owner&&row.on.size<4)row.on.add(owner.name)
    }
  })
  return [...rows.values()].sort((a,b)=>b.objects-a.objects)
    .map(row=>({...row,materials:row.materials.size,on:[...row.on].join(', ')}))
}
