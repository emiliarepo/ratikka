import type {StreetPerson} from '../../web/life/people/index.js'

/** Where each person of a scene is and how they stand, as sixteen numbers with the place at 12 to 14 like a matrix. */
export function castPose(cast:readonly StreetPerson[]):number[]{
  return cast.flatMap(({x,y,z,yaw,bow=0,lean=0,rise=0,reach=1,look,hands,footing})=>[
    yaw,bow+lean,rise+10*reach,...hands?.left??[0,0,0],...hands?.right??[0,0,0],...look??[0,0],
    (footing?.phase??0)+10*(footing?.effort??0),x,y,z,1])
}
