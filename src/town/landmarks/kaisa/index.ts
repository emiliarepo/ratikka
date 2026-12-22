import * as T from 'three'
import type {StationParts} from '../station-parts.js'

export type KaisaPart = readonly [
  left: number, right: number, startZ: number, endZ: number,
  startY: number, endY: number, height: number, color: number,
]

// The exact archive also bakes a flat, opaque F stair cover into the
// Kluuvitunneli decorations. Replace only those measured 17 fragments;
// never filter the separate retaining walls farther down Kaisaniemenkatu.
export function vuorikatuLegacyCover(parts:readonly KaisaPart[]|undefined){
  const rows=parts?.filter(([x,r,a,b,ya,yb,h,colour])=>x>=86.5&&r<=89.5&&a>=-145.5&&b<=-130.4&&
    ya===yb&&h<1.9&&[10191478,3427414,6911096,6845305].includes(colour))
  return rows?.length===17?new Set(rows):undefined
}

/** What the street doors must know of the mapped walls before they are built. */
export const streetArtwork=(paths:{kaisa?:readonly KaisaPart[]})=>({vuorikatuCover:!!vuorikatuLegacyCover(paths.kaisa)})

// One static draw call for the compiler's sloped retaining walls and stair cover.
export function kaisaMesh(rows:readonly KaisaPart[],parts:StationParts=new Set()){
  const cover=parts.has('university-f')?vuorikatuLegacyCover(rows):undefined
  const pos: number[]=[],rgb: number[]=[],tint=new T.Color()
  for(const row of rows){
    if(cover?.has(row))continue
    const [x,r,a,b,ya,yb,h,colour]=row
    const base=[[x,ya,a],[r,ya,a],[r,yb,b],[x,yb,b]]
    const points=[...base,...base.map(([u,y,v])=>[u,y+h,v])]
    tint.setHex(colour)
    function quad(i: number,j: number,k: number,l: number){
      for(const n of [i,j,k,i,k,l]){
        pos.push(...points[n])
        rgb.push(tint.r,tint.g,tint.b)
      }
    }
    quad(0,1,2,3)
    quad(7,6,5,4)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      quad(i,i+4,j+4,j)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.72}))
  mesh.castShadow=mesh.receiveShadow=true
  mesh.name='Kluuvitunneli · Vuorikatu'
  return mesh
}
