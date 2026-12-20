import {Group} from 'three'
import type {MetroData,MetroDirection} from './data.js'
import {createMellunmakiStations,createMellunmakiStructures} from './mellunmaki/index.js'
import {vuosaariWalks} from './vuosaari/game.js'
import {groundMesh,type Surroundings} from './vuosaari/ground.js'
import {room} from './vuosaari/room.js'
import {branchTracks} from './vuosaari/scene.js'

export function easternScenery(name:NonNullable<MetroData['easternBranch']>,branch:MetroData&{surroundings?:Surroundings},
                              joined:MetroDirection[],base:MetroDirection[]){
  const group=new Group()
  const directions=joined.map(d=>{
    const count=base[d.id].corridorSections!.length
    return {...d,corridorSections:d.id?d.corridorSections!.slice(0,-count):d.corridorSections!.slice(count)}
  })
  branchTracks(directions,group,name==='vuosaari')
  if(name==='mellunmaki'){
    const stations=createMellunmakiStations(branch.stations,'15-0',directions)
    group.add(createMellunmakiStructures(directions).group)
    return {group,doors:stations.doors,walks:stations.walks,obstacles:stations.obstacles,update:stations.update}
  }
  const {layouts,mapped,obstacles}=vuosaariWalks(branch.stations.slice(1))
  const rooms=layouts.map(room)
  for(const r of rooms)group.add(r.group)
  if(branch.surroundings)group.add(groundMesh(branch.surroundings))
  return {group,doors:[],walks:mapped,obstacles,update(){for(const r of rooms)r.update()}}
}
