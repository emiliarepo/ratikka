use super::*;
use glam::{EulerRot, Quat};
pub struct Journey {
    samples: Vec<[f32; 29]>,
    hz: f64,
}
pub struct Pose {
    pub parts: [Mat4; 5],
    pub doors: [f32; 4],
    pub s: f32,
    pub speed: f32,
}
impl Journey {
    pub fn new(scene: &mut Value) -> Self {
        assert_eq!(scene["lengths"], json!([8.8, 5.15, 6.1, 5.15, 8.8]));
        let samples: Vec<[f32; 29]> = serde_json::from_value(scene["samples"].take()).unwrap();
        assert!(samples.windows(2).all(|p| p[1][0] >= p[0][0] - 0.001));
        Self {
            samples,
            hz: scene["hz"].as_f64().unwrap(),
        }
    }
    pub fn start(&self, s: f32) -> f64 {
        self.samples.partition_point(|a| a[0] < s) as f64 / self.hz
    }
    pub fn end(&self) -> f64 {
        (self.samples.len() - 1) as f64 / self.hz
    }
    pub fn pose(&self, time: f64) -> Pose {
        let t = time.clamp(0., self.end()) * self.hz;
        let i = (t as usize).min(self.samples.len() - 2);
        let u = (t - i as f64) as f32;
        let a = &self.samples[i];
        let b = &self.samples[i + 1];
        let mix = |j: usize| a[j] + u * (b[j] - a[j]);
        let parts = std::array::from_fn(|part| {
            let j = 4 + part * 5;
            let turn = |r: &[f32; 29]| Quat::from_euler(EulerRot::YXZ, r[j + 3], r[j + 4], 0.);
            Mat4::from_rotation_translation(
                turn(a).slerp(turn(b), u),
                V::new(mix(j), mix(j + 1), mix(j + 2)),
            )
        });
        Pose {
            parts,
            doors: [mix(2), a[3], 0., 0.],
            s: mix(0),
            speed: mix(1),
        }
    }
}
impl Pose {
    pub fn camera(&self, view: &str) -> (V, V, f32) {
        let (part, origin, aim, fov) = match view {
            "cab" => (0, [0., 1.816, -2.962], [0., 0.946, -12.962], 66.),
            "saloon" => (1, [0., 1.94, -0.15], [0., 1.4, 8.], 68.),
            "follow" => (4, [3.2, 5.8, 13.], [0., 1.6, -11.], 50.),
            "wide" => (2, [37., 10., -19.], [0., 2.2, 0.], 40.),
            "front" => (0, [5., 2.2, -14.], [-0.7, 1.64, 3.], 48.),
            _ => panic!("Use front, wide, follow, cab or saloon"),
        };
        let m = self.parts[part];
        (
            m.transform_point3(origin.into()),
            m.transform_vector3(V::from(aim) - V::from(origin))
                .normalize(),
            f32::to_radians(fov),
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn short_rotation_through_south() {
        let mut a = [0.; 29];
        let mut b = [0.; 29];
        a[7] = 3.13;
        b[7] = -3.13;
        b[0] = 1.;
        b[4] = 2.;
        let journey = Journey {
            samples: vec![a, b],
            hz: 20.,
        };
        let m = journey.pose(0.025).parts[0];
        assert!(m.transform_vector3(V::NEG_Z).distance(V::Z) < 1e-5);
        assert_eq!(m.w_axis.x, 1.);
        assert_eq!(journey.pose(journey.end()).s, 1.);
    }

    #[test]
    #[ignore = "requires local export"]
    fn check_interpolated_couplers() {
        for route in ["12-0", "12-1"] {
            let mut scene = metadata(&Path::new("../../.local/matka/data").join(route));
            let lengths: [f32; 5] = serde_json::from_value(scene["lengths"].clone()).unwrap();
            let journey = Journey::new(&mut scene);
            let mut worst = 0f32;
            for step in 0..=(journey.end() * 60.).ceil() as usize {
                let pose = journey.pose(step as f64 / 60.);
                for (i, pair) in pose.parts.windows(2).enumerate() {
                    let a = pair[0].transform_point3(V::Z * lengths[i] * 0.5);
                    let b = pair[1].transform_point3(V::NEG_Z * lengths[i + 1] * 0.5);
                    worst = worst.max(a.distance(b));
                }
            }
            println!("{route} maximum joint separation {worst:.6} m");
            assert!(worst < 0.003);
        }
    }
}
