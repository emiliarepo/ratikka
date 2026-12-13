import {createQuays} from './index.js'

// Run in the QA page with its Three.js import map. Supply decoded RC rows
// to check the current city in addition to the single-segment fixture.
export function checkQuays(tiles=[]){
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
        const g=mesh.geometry
        g.addEventListener('dispose',()=>outstanding--)
        for(const attribute of Object.values(g.attributes)){
          if(attribute.count!==g.attributes.position.count||!attribute.array.every(Number.isFinite))
            throw Error('Invalid quay buffer')
        }
        if(!g.index.array.every(i=>i<g.attributes.position.count))throw Error('Bad index')
        if(quays!==sample)counts[level]+=g.index.count/3
      }
      group.userData.dispose()
      if(outstanding||group.children.length)throw Error('Leaked quay mesh')
    }
  }
  q.dispose()
  return counts
}
