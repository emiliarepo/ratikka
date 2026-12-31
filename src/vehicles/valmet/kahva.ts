import * as T from 'three';
import { BEYOND, type Cab, type Part } from '../desk/parts.js';
import type { Train } from '../../travel/session.js';
import { needsWipers } from '../../core/rounds.js';

type State = Partial<Train> & {time?:number,weather?:string,wipers?:boolean,reverse?:boolean};
const keys = ['OVET', 'KELLO', 'SUUNTA', 'PYYHIN', 'HÄTÄ'];
const unit = (value?:number) => typeof value==='number' && Number.isFinite(value) ? T.MathUtils.clamp(value,0,1) : 0;

/** What the lever, the selectors and the keys of the old desk do. */
export function controller(cab:Cab, group:T.Object3D) {
  const caster = new T.Raycaster();
  function pick(ray:T.Ray) {
    const part = cab.pick(ray);
    if (!part) return null;
    // The rails of the front platform stand before the desk when the eye leaves the seat.
    const shell = group.children.find((child) => child.name === 'paint' && !child.userData.door);
    if (shell) {
      caster.ray.copy(ray);
      caster.far = cab.localToWorld(part.bounds.getCenter(new T.Vector3())).distanceTo(ray.origin) - .03;
      if (caster.intersectObject(shell, false).length) return null;
    }
    return part;
  }
  function read(state:State) {
    const reverse = state.reverse;
    const locked = !!state.open || (state.doors??0) > 0 || (state.interlock??0) > 0;
    const brake = state.emergency ? 1 : unit(state.brake);
    const effort = brake ? -brake : locked ? 0 : unit(state.traction);
    // Past the detent at the end of the brake lies the quick brake.
    cab.reach(state.emergency ? -BEYOND : effort, state.time);
    cab.turn('reverse', reverse ? -0.58 : 0.58);
    cab.wipe(state.wipers);
    return { reverse, locked, effort, wiping: state.wipers ?? needsWipers(state.weather) };
  }
  return { seat:cab.seat, parts:cab.parts, pick, update:(part:Part, level:number, value:number) => cab.touch(part, level, value), read };
}
export function legends(c:CanvasRenderingContext2D, label:(name:string,x:number,y:number,px:number,color:string,max:number)=>void) {
  c.fillStyle = '#19241f';
  c.fillRect(0, 320, 1024, 80);
  keys.forEach((name, i) => label(name, (i + 0.5) * 204.8, 360, 40, '#eee4c6', 186));
}
