export type YardPoint = readonly [x: number,z: number]
type YardPath = readonly [YardPoint,...YardPoint[]]

export interface YardTrack {
  points: YardPath
  track: number
  side: number
  stop: YardPoint
  end: number
}

interface YardBranch {
  points: YardPath
  track?: undefined
}

type YardSpan = readonly [kind: 'deck'|'bed',track: number,start: number,end: number,
  startLeft: number,endLeft: number,startRight: number,endRight: number]

export interface YardData {
  spans: readonly YardSpan[]
  tracks: readonly YardTrack[]
  branches: readonly YardBranch[]
  supports: readonly (readonly [x: number,z: number,radius: number])[]
}

export interface OverheadData {
  tracks: readonly Pick<YardTrack,'track'|'points'>[]
  pads: readonly {bufferZ: number}[]
}
