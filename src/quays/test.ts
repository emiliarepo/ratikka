import {createQuays} from './index.js'
import {BufferAttribute,BufferGeometry,Mesh} from 'three'

// Run in the QA page with its Three.js import map. Supply decoded RC rows
// to check the current city in addition to the single-segment fixture.
export function checkQuays(tiles:readonly unknown[]=[]){
  const q=createQuays()
  if(q.makeTile({},0)!==null||q.makeTile({quays:[]},2)!==null)throw Error('Empty quay allocated')
  const sample=[['example',1,[0,2,0,0,1,0],[2,2,0,0,1,2],null,
    [['ladder','rescue_ladder',.2],['ring','life_ring',.6],['post','bollard',.9]]]]
  const counts=[0,0,0]
  for(const quays of [sample,...tiles]){
    for(let level=0;level<3;level++){
      const group=q.makeTile({quays},level)
      if(!group?.isGroup||group.children.length>(level===2?1:2))throw Error('Batch count')
      let outstanding=group.children.length
      for(const mesh of group.children){
        if(!(mesh instanceof Mesh))throw Error('Expected quay mesh')
        const g:unknown=mesh.geometry
        if(!(g instanceof BufferGeometry))throw Error('Expected quay geometry')
        g.addEventListener('dispose',()=>outstanding--)
        const position:unknown=g.attributes.position
        if(!(position instanceof BufferAttribute))throw Error('Expected quay positions')
        for(const attribute of Object.values(g.attributes)){
          if(!(attribute instanceof BufferAttribute)||attribute.count!==position.count||!attribute.array.every(Number.isFinite))
            throw Error('Invalid quay buffer')
        }
        const index=g.index
        if(!index||!index.array.every(i=>i<position.count))throw Error('Bad index')
        if(quays!==sample)counts[level]+=index.count/3
      }
      group.userData.dispose()
      if(outstanding||group.children.length)throw Error('Leaked quay mesh')
    }
  }
  q.dispose()
  return counts
}
