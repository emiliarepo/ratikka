import type * as THREE from 'three'
import {birds} from './birds.js'
import {mammals} from './mammals.js'

export const wildlife = {...birds, ...mammals}
export type Species = keyof typeof wildlife
export const ALL_SPECIES: readonly Species[] = Object.keys(wildlife) as Species[]
export const isBird = (species: Species): species is keyof typeof birds => Object.hasOwn(birds, species)

export type AnimClip = 'idle' | 'move' | 'flee' | 'fly' | 'swim' | 'alert'

export interface PartDef {
  name: string
  parent?: string
  pivot: readonly [number, number, number]
  geometry: THREE.BufferGeometry
}

export interface AnimalRigDef {
  species: Species
  name: string
  habitat: string
  category: 'bird' | 'mammal'
  height: number
  parts: PartDef[]
}

export function createWildlifeRigs(): Record<Species, AnimalRigDef> {
  const rigs = {} as Record<Species, AnimalRigDef>
  for (const id of ALL_SPECIES) rigs[id] = wildlife[id].rig()
  return rigs
}
