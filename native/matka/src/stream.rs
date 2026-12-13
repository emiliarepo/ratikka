use super::*;
use fixture::Scene;
use std::collections::{BTreeMap, BTreeSet};
use std::sync::mpsc::{self, Receiver, SyncSender};
pub type Cell = (i32, i32);
pub fn cell(s: &str) -> Cell {
    let (a, b) = s.split_once('_').unwrap();
    (a.parse().unwrap(), b.parse().unwrap())
}
pub fn metadata(folder: &Path) -> Value {
    serde_json::from_slice(
        &fs::read(folder.join("scene.json"))
            .unwrap_or_else(|e| panic!("{}: {e}", folder.display())),
    )
    .unwrap()
}
fn distance((x, z): Cell, p: V) -> f32 {
    let axis = |v: f32, i: i32| ((v - (i as f32 + 0.5) * 192.).abs() - 96.).max(0.);
    axis(p.x, x).hypot(axis(p.z, z))
}
const RADIUS: f32 = 215.;
const RETAIN: f32 = 315.;
type ResultTile = (Cell, Scene, f64);
pub struct Stream {
    pub visible: BTreeSet<Cell>,
    pub active: BTreeMap<Cell, Scene>,
    cells: Vec<Cell>,
    pending: BTreeSet<Cell>,
    jobs: SyncSender<Cell>,
    results: Receiver<ResultTile>,
    mask: Texture,
    offset: Cell,
    pub events: Vec<Value>,
    pub unique: BTreeSet<Cell>,
    pub peak: u64,
    pub evictions: usize,
    pub max_cells: usize,
    pub loads: Vec<f64>,
}
impl Stream {
    pub fn new(
        root: &Path,
        info: &Value,
        d: &Device,
        q: &Queue,
        l: &BindGroupLayout,
        base: &Scene,
        horizon: &Scene,
    ) -> Self {
        let cells = info["cells"]
            .as_array()
            .unwrap()
            .iter()
            .map(|k| cell(k.as_str().unwrap()))
            .collect();
        let bounds = &info["bounds"];
        let origin = |i: usize| bounds[i].as_i64().unwrap() as i32 / 192;
        let offset = (origin(0), origin(1));
        let mask = base.mask.clone().unwrap();
        let (jobs, rx) = mpsc::sync_channel::<Cell>(64);
        let (tx, results) = mpsc::sync_channel(2);
        let (root, d, q, l, atlas) = (
            root.to_owned(),
            d.clone(),
            q.clone(),
            l.clone(),
            horizon.atlas.clone().unwrap(),
        );
        std::thread::spawn(move || {
            for key in rx {
                let start = Instant::now();
                let path = root.join(format!("{}_{}", key.0, key.1));
                let scene = fixture::load(&path, &metadata(&path), &d, &q, &l, Some(&atlas));
                if tx.send((key, scene, ms(start))).is_err() {
                    break;
                }
            }
        });
        Self {
            visible: BTreeSet::new(),
            active: BTreeMap::new(),
            cells,
            pending: BTreeSet::new(),
            jobs,
            results,
            mask,
            offset,
            events: vec![],
            unique: BTreeSet::new(),
            peak: 0,
            evictions: 0,
            max_cells: 0,
            loads: vec![],
        }
    }
    pub fn wanted(&self, p: V) -> BTreeSet<Cell> {
        self.cells
            .iter()
            .copied()
            .filter(|&k| distance(k, p) <= RADIUS)
            .collect()
    }
    pub fn update(
        &mut self,
        q: &Queue,
        p: V,
        frame: i64,
        block: bool,
        pinned: &BTreeSet<Cell>,
    ) -> (usize, usize, f64) {
        let mut wanted = self.wanted(p);
        let ready = wanted.clone();
        wanted.extend(pinned);
        let old = self.active.len();
        self.active
            .retain(|&k, _| distance(k, p) < RETAIN || pinned.contains(&k));
        let evicted = old - self.active.len();
        self.evictions += evicted;
        let mut todo: Vec<_> = wanted
            .iter()
            .copied()
            .filter(|k| !self.active.contains_key(k) && !self.pending.contains(k))
            .collect();
        todo.sort_by_key(|&k| distance(k, p).to_bits());
        for key in todo {
            self.jobs.send(key).unwrap();
            self.pending.insert(key);
        }
        let start = Instant::now();
        let mut count = 0;
        let mut waited = 0.;
        while !self.pending.is_empty() {
            let need = block || self.pending.iter().any(|&k| distance(k, p) < 95.);
            let (key, tile, elapsed) = if need {
                let result = self.results.recv().expect("tile worker stopped");
                waited = ms(start);
                result
            } else {
                match self.results.try_recv() {
                    Ok(v) => v,
                    Err(mpsc::TryRecvError::Empty) => break,
                    Err(_) => panic!("tile worker stopped"),
                }
            };
            self.pending.remove(&key);
            self.unique.insert(key);
            self.loads.push(elapsed);
            self.events
                .push(json!({"frame":frame,"cell":key,"load_ms":elapsed,"bytes":tile.bytes}));
            self.active.insert(key, tile);
            count += 1;
        }
        let before = self.visible.clone();
        self.visible.retain(|&key| distance(key, p) < RETAIN);
        self.visible
            .extend(ready.into_iter().filter(|k| self.active.contains_key(k)));
        if self.visible != before || evicted + count > 0 {
            let w = self.mask.width();
            let mut mask = vec![0u8; (w * self.mask.height()) as usize];
            for &(i, k) in &self.visible {
                mask[(i - self.offset.0 + (k - self.offset.1) * w as i32) as usize] = 255;
            }
            q.write_texture(
                self.mask.as_image_copy(),
                &mask,
                TexelCopyBufferLayout {
                    bytes_per_row: Some(w),
                    ..Default::default()
                },
                self.mask.size(),
            );
            self.max_cells = self.max_cells.max(self.active.len());
            self.peak = self.peak.max(self.active.values().map(|s| s.bytes).sum());
        }
        (count, self.pending.len(), waited)
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn negative_cells() {
        assert_eq!(distance(cell("-2_-1"), V::new(-200., 3., -10.)), 0.);
        assert_eq!(distance((-1, -1), V::new(3., 0., 4.)), 5.);
    }
}
