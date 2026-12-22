import type {AccessRoute} from '../east-access/geometry.js'
import {doors,ITAKESKUS} from './layout.js'

export const isItisARoute=(route:AccessRoute|undefined):route is AccessRoute=>
  !!route&&route.station===ITAKESKUS&&route.id===doors.A.id&&route.door==='A'
export const isItisBRoute=(route:AccessRoute|undefined):route is AccessRoute=>
  !!route&&route.station===ITAKESKUS&&route.id===doors.B.id&&route.door==='B'
