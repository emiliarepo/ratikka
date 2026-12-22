// The vehicle step of src/life/traffic/flow/kernel.ts, for comparison only. The game
// does not use it and no build needs it. See qa/flow-bench.mjs.
#![no_std]
use core::slice::{from_raw_parts as view, from_raw_parts_mut as edit};

#[panic_handler]
fn stop(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}

const REACTION: f64 = 1.25;
const STANDING: f64 = 2.0;
const HARDEST: f64 = 6.0;
const SOFTNESS: f64 = 3.5777087639996634;

#[cfg(not(target_feature = "simd128"))]
#[inline(always)]
fn term(v: f64, gap: f64, lead: f64) -> f64 {
    let more = v * REACTION + v * (v - lead) / SOFTNESS;
    let want = STANDING + if more > 0.0 { more } else { 0.0 };
    let room = if gap > 0.1 { gap } else { 0.1 };
    want * want / (room * room)
}

/// Pointers in the order of the two interfaces in kernel.ts.
#[repr(C)]
pub struct Input {
    link: *const i32, s: *mut f64, v: *mut f64, next: *mut f64, half: *const f32, top: *const f32,
    pull: *const f32, ahead: *const i32, cap: *const f32, brake: *const f32,
    first: *const i32, count: *const i32, length: *const f32, limit: *const f32,
}

#[inline(always)]
unsafe fn allowed(p: &Input, i: usize, k: usize) -> f64 {
    let count = *p.count.add(k);
    let f = *p.s.add(i) * count as f64 / *p.length.add(k) as f64;
    let j = (f as i32).max(0).min(count - 1);
    let at = (*p.first.add(k) + j) as usize;
    let (a, b) = (*p.limit.add(at) as f64, *p.limit.add(at + 1) as f64);
    let goal = (a + (b - a) * (f - j as f64)) * *p.top.add(i) as f64;
    let cap = *p.cap.add(i) as f64;
    let goal = if cap < goal { cap } else { goal };
    if goal < 0.3 { 0.3 } else { goal }
}

#[cfg(not(target_feature = "simd128"))]
#[no_mangle]
pub unsafe extern "C" fn drive(p: &Input, n: usize, dt: f64) {
    for i in 0..n {
        let k = *p.link.add(i);
        if k < 0 { continue }
        let v = *p.v.add(i);
        let q = v / allowed(p, i, k as usize);
        let mut press = *p.brake.add(i) as f64;
        let a = *p.ahead.add(i);
        if a >= 0 {
            let a = a as usize;
            let gap = *p.s.add(a) - *p.s.add(i) - *p.half.add(a) as f64 - *p.half.add(i) as f64;
            let own = term(v, gap, *p.v.add(a));
            if own > press { press = own }
        }
        let mut gain = *p.pull.add(i) as f64 * (1.0 - q * q * q * q - press);
        if gain < -HARDEST { gain = -HARDEST }
        if q > 1.0 && press < 1.0 && gain < -2.4 { gain = -2.4 }
        let speed = v + gain * dt;
        *p.next.add(i) = if speed > 0.0 { speed } else { 0.0 };
    }
    travel(p, n, dt);
}

#[cfg(not(target_feature = "simd128"))]
unsafe fn travel(p: &Input, n: usize, dt: f64) {
    let (link, next) = (view(p.link, n), view(p.next, n));
    let (s, v) = (edit(p.s, n), edit(p.v, n));
    for i in 0..n {
        if link[i] < 0 { continue }
        v[i] = next[i];
        s[i] += next[i] * dt;
    }
}

// Two vehicles at a time. Wasm has no gather, so the table lookups stay scalar.
#[cfg(target_feature = "simd128")]
#[no_mangle]
pub unsafe extern "C" fn drive(p: &Input, n: usize, dt: f64) {
    use core::arch::wasm32::*;
    let (zero, one, step) = (f64x2_splat(0.0), f64x2_splat(1.0), f64x2_splat(dt));
    let mut i = 0;
    while i < n {
        let (mut goal, mut gap, mut lead) = ([1.0f64; 2], [1e9f64; 2], [0.0f64; 2]);
        let mut live = [0i64; 2];
        let mut wide = [[0.0f64; 2]; 3]; // speed, acceleration, interaction
        for t in 0..2 {
            let j = i + t;
            if j >= n { break }
            let k = *p.link.add(j);
            if k < 0 { continue }
            live[t] = -1;
            goal[t] = allowed(p, j, k as usize);
            wide[0][t] = *p.v.add(j);
            wide[1][t] = *p.pull.add(j) as f64;
            wide[2][t] = *p.brake.add(j) as f64;
            let a = *p.ahead.add(j);
            if a >= 0 {
                let a = a as usize;
                gap[t] = *p.s.add(a) - *p.s.add(j) - *p.half.add(a) as f64 - *p.half.add(j) as f64;
                lead[t] = *p.v.add(a);
            }
        }
        let load = |a: &[f64; 2]| f64x2(a[0], a[1]);
        let (v, pull, brake) = (load(&wide[0]), load(&wide[1]), load(&wide[2]));
        let q = f64x2_div(v, load(&goal));
        let more = f64x2_add(f64x2_mul(v, f64x2_splat(REACTION)),
            f64x2_div(f64x2_mul(v, f64x2_sub(v, load(&lead))), f64x2_splat(SOFTNESS)));
        let want = f64x2_add(f64x2_splat(STANDING), f64x2_pmax(more, zero));
        let ratio = f64x2_div(want, f64x2_pmax(load(&gap), f64x2_splat(0.1)));
        let press = f64x2_pmax(brake, f64x2_mul(ratio, ratio));
        let q2 = f64x2_mul(q, q);
        let gain = f64x2_mul(pull, f64x2_sub(f64x2_sub(one, f64x2_mul(q2, q2)), press));
        let gain = f64x2_pmax(gain, f64x2_splat(-HARDEST));
        let easy = v128_and(f64x2_gt(q, one), f64x2_lt(press, one));
        let gain = v128_bitselect(f64x2_pmax(gain, f64x2_splat(-2.4)), gain, easy);
        let speed = f64x2_pmax(f64x2_add(v, f64x2_mul(gain, step)), zero);
        if live[0] != 0 { *p.next.add(i) = f64x2_extract_lane::<0>(speed) }
        if live[1] != 0 { *p.next.add(i + 1) = f64x2_extract_lane::<1>(speed) }
        i += 2;
    }
    let (link, next) = (view(p.link, n), view(p.next, n));
    let (s, v) = (edit(p.s, n), edit(p.v, n));
    for i in 0..n {
        if link[i] < 0 { continue }
        v[i] = next[i];
        s[i] += next[i] * dt;
    }
}
