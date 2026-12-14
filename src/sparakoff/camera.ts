import { Quaternion, type Camera } from "three";
import type { Rider } from "../interior/index.js";
import type { Vehicle } from "../tram/index.js";
import { interiorPose } from "./interior.js";

const rotation = new Quaternion();
export function interiorCamera(
  eye: Camera,
  tram: Pick<Vehicle, "sections">,
  p: Rider | null,
  index = -1,
  look: { yaw?: number; pitch?: number } = {},
) {
  const pose = interiorPose(p, index);
  if (!pose) return false;
  const body = tram.sections[pose.i].group;
  body.localToWorld(eye.position.set(pose.x, pose.y, pose.z));
  eye.rotation.set(pose.pitch + (look.pitch ?? 0), pose.yaw + (look.yaw ?? 0), 0, "YXZ");
  eye.quaternion.premultiply(body.getWorldQuaternion(rotation));
  return true;
}
export const aisleCamera = (eye: Camera, tram: Pick<Vehicle, "sections">, p: Rider) =>
  interiorCamera(eye, tram, p);
