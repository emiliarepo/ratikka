import {assembleNativeStreetRelease,type NativeStreetFactoryGroup} from './native-release-factory.js'
import type {NativeStreetContract} from './native-activation.js'
import {releasedEast} from '../east-access/release.js'
import {createCentralStreetPortals} from '../central/street-portals.js'
import {createKalasatamaStreetA,kalaStreetStation} from '../kalasatama/street-a.js'

// Source-owned, immutable physical invitation. Real V2 city/app approval is
// still required; neither a local nor an archived companion can activate it.
export const remediationNativeStreetContract:NativeStreetContract={
  schema:'ratikka:native-street-contract:v1',
  world:{manifest:releasedEast.manifest,inventory:releasedEast.world,metro:releasedEast.metro,fit:releasedEast.branchFit},
  doors:[
  {
    "entrance": "n189437356",
    "station": "1000103",
    "label": "A",
    "surfaceKey": "12-0",
    "threshold": {
      "point": [
        -317,
        4.14,
        -93
      ],
      "outward": -0.064,
      "halfWidth": 1.6
    },
    "replaces": [
      "b774580"
    ],
    "owner": {
      "kind": "packed",
      "packedId": "n189437356"
    },
    "renderer": "central-west-depth"
  },
  {
    "entrance": "n2261292458",
    "station": "1000103",
    "label": "B",
    "surfaceKey": "12-0",
    "threshold": {
      "point": [
        -308.509098,
        4.2,
        -26.133196
      ],
      "outward": 3.098234698271626,
      "halfWidth": 1.28
    },
    "owner": {
      "kind": "world"
    },
    "renderer": "central-west-depth",
    "entry": "exit-only"
  },
  {
    "entrance": "n1003278927",
    "station": "1000103",
    "label": "O",
    "surfaceKey": "12-0",
    "threshold": {
      "point": [
        -321.604,
        4.45,
        -51.704
      ],
      "outward": 1.5318244430952666,
      "halfWidth": 1
    },
    "owner": {
      "kind": "world"
    },
    "entry": "geometry-only"
  },
  {
    "entrance": "n315285956",
    "station": "1000103",
    "label": "K",
    "surfaceKey": "12-0",
    "threshold": {
      "point": [
        -281.65,
        4.255,
        -94.73
      ],
      "outward": -1.6245173550501364,
      "halfWidth": 1.46
    },
    "owner": {
      "kind": "world"
    },
    "renderer": "central-west-depth"
  },
  {
    "entrance": "n189440704",
    "station": "1000103",
    "label": "L",
    "surfaceKey": "12-0",
    "threshold": {
      "point": [
        -212.51,
        4.216,
        -98.32
      ],
      "outward": 1.5109664793764832,
      "halfWidth": 1.13
    },
    "owner": {
      "kind": "world"
    },
    "renderer": "central-west-depth"
  },
  {
    "entrance": "n1110673069",
    "station": "1000107",
    "label": "A",
    "surfaceKey": "13-0",
    "threshold": {
      "point": [
        1724.8245845008153,
        3.701,
        -1963.2206915634333
      ],
      "outward": 1.794671864084579,
      "halfWidth": 1.34
    },
    "owner": {
      "kind": "packed",
      "packedId": "n1110673069"
    },
    "renderer": "kalasatama-a-dual-lift-depth"
  },
  {
    "entrance": "n1721173720",
    "station": "1000107",
    "label": "A",
    "surfaceKey": "13-0",
    "threshold": {
      "point": [
        1723.5070715526124,
        3.742,
        -1957.0604602665323
      ],
      "outward": 1.794671864084579,
      "halfWidth": 1.34
    },
    "owner": {
      "kind": "packed",
      "packedId": "n1721173720"
    },
    "renderer": "kalasatama-a-dual-lift-depth"
  }
],
}
export const remediationNativeStreetGroups:readonly NativeStreetFactoryGroup[]=[
  {name:'central-compass-and-k1',entrances:['n189437356','n2261292458','n1003278927','n315285956','n189440704'],
    build:quality=>createCentralStreetPortals(quality,true,true,false,false,false,true,false,true)},
  {name:'kalasatama-original-dual-lift',entrances:['n1110673069','n1721173720'],build(quality,stations){
    const station=stations.find(s=>s.id===kalaStreetStation)
    if(!station)throw Error('Kalasatama public lifts require the exact retained station')
    return createKalasatamaStreetA(quality,station,true,true).doors
  }},
]
export const selectedNativeStreetRelease=assembleNativeStreetRelease(remediationNativeStreetContract,remediationNativeStreetGroups)
