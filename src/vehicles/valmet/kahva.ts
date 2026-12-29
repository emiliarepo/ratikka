import * as T from 'three';
import type { Cab, Part } from '../desk/parts.js';
import type { DeskAction } from '../desk/parts.js';
import type { Train } from '../../travel/session.js';

type Sound = (...event:['press',DeskAction]|['detent',number])=>void;
type State = Partial<Train> & {weather?:string,wipers?:boolean,reverse?:boolean};
const keys = ['OVET', 'KELLO', 'SUUNTA', 'PYYHIN', 'HÄTÄ'];
const unit = (value?:number) => typeof value==='number' && Number.isFinite(value) ? T.MathUtils.clamp(value,0,1) : 0;

/** What the lever, the selectors and the keys of the old desk do. */
export function controller(cab:Cab, group:T.Object3D, sound?:Sound) {
  const caster = new T.Raycaster();
  let mode:'auto'|'off'|'on' = 'auto',
    notch = 0;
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
  function press(part:Part) {
    if (part.action === 'wiper') mode = mode === 'auto' ? 'off' : mode === 'off' ? 'on' : 'auto';
    sound?.('press', part.action);
  }
  function read(state:State) {
    const reverse = state.reverse;
    const locked = !!state.open || (state.doors??0) > 0 || (state.interlock??0) > 0;
    const brake = state.emergency ? 1 : unit(state.brake);
    const effort = brake ? -brake : locked ? 0 : unit(state.traction);
    cab.turn('lever', effort);
    const next = Math.round(effort * 6);
    if (next !== notch) sound?.('detent', next);
    notch = next;
    cab.turn('reverse', reverse ? -0.58 : 0.58);
    cab.turn('wiper', { auto: 0, off: 0.7, on: -0.7 }[mode]);
    const wiping =
      state.wipers ?? (mode === 'auto' ? ['rain', 'snow'].includes(state.weather??'') : mode === 'on');
    return { reverse, locked, effort, wiping, mode };
  }
  return { parts:cab.parts, pick, press, update:(part:Part, level:number, value:number) => cab.touch(part, level, value), read };
}
export function legends(c:CanvasRenderingContext2D, label:(name:string,x:number,y:number,px:number,color:string,max:number)=>void) {
  c.fillStyle = '#19241f';
  c.fillRect(0, 320, 1024, 80);
  keys.forEach((name, i) => label(name, (i + 0.5) * 204.8, 360, 40, '#eee4c6', 186));
}
