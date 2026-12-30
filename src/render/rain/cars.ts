/** What rain, puddles and slush need to know of a car, a bus or a tram near the eye. */
export interface RoadCar {id:number;x:number;y:number;z:number;yaw:number;speed:number;type?:string}

/** Half the length and half the track of the vehicles on a street. */
export const BODY:Readonly<Record<string,readonly [number,number]>>={car:[2.2,.76],van:[2.6,.84],lorry:[4.6,1.02],bus:[5.9,1.05],artic:[8.6,1.05]}
