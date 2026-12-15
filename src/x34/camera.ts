import { Quaternion, Vector3, type Camera, type Group } from 'three';
import type { Rider } from '../interior/index.js';
import { centres, interiorPose, lengths, jointHalf } from './interior.js';

type Car = { sections: { group: Group }[] };
const other = new Vector3(),
  rotation = new Quaternion(),
  next = new Quaternion();
export function interiorCamera(
  eye: Camera,
  tram: Car,
  p: Rider | null,
  index = -1,
  look: { yaw?: number; pitch?: number } = {},
) {
  const pose = interiorPose(p, index);
  if (!pose) return false;
  const { i, f, x, y, z, yaw, pitch } = pose;
  const a = tram.sections[i].group;
  // Match the exact end planes interpolated by tram/joint.js joint().
  a.localToWorld(eye.position.set(x, y, f ? lengths[i] / 2 - jointHalf : z - centres[i]));
  a.getWorldQuaternion(rotation);
  if (f) {
    const b = tram.sections[i + 1].group;
    b.localToWorld(other.set(x, y, -lengths[i + 1] / 2 + jointHalf));
    eye.position.lerp(other, f);
    rotation.slerp(b.getWorldQuaternion(next), f);
  }
  eye.rotation.set(pitch + (look.pitch ?? 0), yaw + (look.yaw ?? 0), 0, 'YXZ');
  eye.quaternion.premultiply(rotation);
  return true;
}
export const aisleCamera = (eye: Camera, tram: Car, p: Rider) => interiorCamera(eye, tram, p);
