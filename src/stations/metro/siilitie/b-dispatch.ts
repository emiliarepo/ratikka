import {type StreetThreshold} from '../../parts/access/street-portal.js'
import {siiliBearing,siiliWorld,siiliThresholds,siiliStudyLevels as levels} from './survey.js'

/** The public threshold is the signed, framed lower recess before the
 * actual car doors. The car can be called from the lower waiting floor
 * when it is parked above; an open recess does not unseal its shaft. */
export function siiliBThreshold():StreetThreshold{
  const b=siiliThresholds.b
  return {point:siiliWorld([b.walkFrom,levels.b,b.z]),outward:siiliBearing,halfWidth:.86}
}
