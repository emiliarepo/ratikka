import {type StreetThreshold} from '../../parts/access/street-portal.js'
import {siiliBearing,siiliWorld,siiliMainBank,siiliThresholds,siiliStudyLevels} from './survey.js'

export function siiliAThreshold():StreetThreshold{
  return {point:siiliWorld([siiliThresholds.a.glazedPlane,siiliStudyLevels.a,siiliMainBank.centre]),
    outward:siiliBearing,halfWidth:.96}
}
