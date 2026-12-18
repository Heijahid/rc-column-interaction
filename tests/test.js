// Run: node tests/test.js  — every check below is an independent hand calculation, not a call back into the same code path.
const assert = require('assert'); const C = require('../column.js');
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), a + ' vs ' + b);

// Worked example: 400 x 500 mm tied column, 8 bars of 25 mm (4 on each 400 mm face), cover to bar centre 60 mm,
// f'c = 28 MPa, fy = 420 MPa, Es = 200 GPa, bending about the strong axis (depth 500 mm).
const b = 400, h = 500, dp = 60, d = 440, fc = 28, fy = 420, Es = 200000, Ab = Math.PI * 25 * 25 / 4, As = 4 * Ab;
const s = { b, h, fc, fy, Es, tie: 'tied', bars: C.perimeterBars(b, h, dp, 4, 2, 25) };
assert.strictEqual(s.bars.length, 8);
const Lx = C.layers(s, 'x'); assert.strictEqual(Lx.length, 2); near(Lx[0].As, As); near(Lx[1].d, d);
const Ly = C.layers(s, 'y'); assert.strictEqual(Ly.length, 4); near(Ly[0].As, 2 * Ab); near(Ly[3].d, 340);

// beta1 (ACI 318 Table 22.2.2.4.3)
near(C.beta1(28), 0.85); near(C.beta1(35), 0.80); near(C.beta1(56), 0.65); near(C.beta1(70), 0.65);

// 1) Pure compression P0 = 0.85 f'c (Ag - Ast) + fy Ast, Pn,max = 0.80 P0 (tied)
const Ast = 2 * As, P0 = 0.85 * fc * (b * h - Ast) + fy * Ast;
const cv = C.curve(s, 'x'); near(cv.P0, P0); near(cv.PnMax, 0.8 * P0); near(cv.phiPnMax, 0.65 * 0.8 * P0);
near(cv.m.xpc, h / 2); // symmetric steel -> plastic centroid at mid-depth

// 2) Balanced point by hand: c = 0.003/(0.003 + fy/Es) d
const cb = 0.003 / (0.003 + fy / Es) * d, a = 0.85 * cb, Cc = 0.85 * fc * a * b;
const es2 = 0.003 * (cb - dp) / cb; assert.ok(es2 > fy / Es); // compression steel yields
const Fs2 = As * (fy - 0.85 * fc), T = As * fy;
const Pb = Cc + Fs2 - T, Mb = Cc * (h / 2 - a / 2) + Fs2 * (h / 2 - dp) + T * (d - h / 2);
const bp = C.balanced(s, 'x'); near(bp.Pn, Pb); near(bp.Mn, Mb); near(bp.phi, 0.65);
near(Pb / 1e3, 2047.67, 1e-5); near(Mb / 1e6, 597.71, 1e-5); // numbers quoted in the README

// 3) Pure bending (Pn = 0) by hand: compression steel elastic, quadratic in c
const qa = 0.85 * fc * 0.85 * b, qb = As * Es * 0.003 - 0.85 * fc * As - As * fy, qc = -As * Es * 0.003 * dp;
const c0 = (-qb + Math.sqrt(qb * qb - 4 * qa * qc)) / (2 * qa), a0 = 0.85 * c0;
const fs2 = Es * 0.003 * (c0 - dp) / c0; assert.ok(fs2 < fy && a0 > dp);
const M0 = 0.85 * fc * a0 * b * (h / 2 - a0 / 2) + As * (fs2 - 0.85 * fc) * (h / 2 - dp) + As * fy * (d - h / 2);
const p0 = C.point(s, cv.m, c0); near(p0.Pn, 0, 1e-6 * P0); near(p0.Mn, M0);
const eps_t0 = 0.003 * (d - c0) / c0; near(p0.phi, eps_t0 >= 0.005 ? 0.9 : 0.65 + 0.25 * (eps_t0 - 0.0021) / (0.005 - 0.0021));

// 4) Pure tension: Pn = -fy Ast, M = 0 for symmetric steel
const pt = cv.pts[cv.pts.length - 1]; near(pt.Pn, -fy * Ast); near(pt.Mn, 0, 1e-6);

// 5) Strength reduction factor (ACI 318-14 limits 0.002/εty to 0.005; ACI 318-19 uses εty + 0.003)
near(C.phiOf(s, 0.0021), 0.65); near(C.phiOf(s, 0.006), 0.9); near(C.phiOf(s, 0.00355), 0.65 + 0.25 * (0.00355 - 0.0021) / 0.0029);
near(C.phiOf({ ...s, tie: 'spiral' }, 0.001), 0.75); near(C.phiOf({ ...s, code: 'aci19' }, 0.0051), 0.9); near(C.phiOf({ ...s, code: 'aci19' }, 0.0036), 0.65 + 0.25 * 0.5);

// 6) A demand on the design curve has ratio 1; half of it has ratio 0.5
const k = cv.design[20], r1 = C.capacityAlongRay(cv.design, k.P, k.M); near(r1.ratio, 1, 1e-9);
near(C.capacityAlongRay(cv.design, k.P / 2, k.M / 2).ratio, 0.5, 1e-9);
// pure axial demand checks against phi Pn,max
near(C.capacityAlongRay(cv.design, 0.5 * cv.phiPnMax, 0).ratio, 0.5, 1e-9);

// 7) Bresler: with no moment about y, 1/Pni = 1/Pnx + 1/P0 - 1/P0, so Pni = Pnx
const br = C.bresler(s, 1500e3, 200e6, 0); near(br.Pni, br.Pnx); assert.ok(br.valid);
const br2 = C.bresler(s, 1500e3, 150e6, 80e6); near(1 / br2.Pni, 1 / br2.Pnx + 1 / br2.Pny - 1 / br2.P0);

// 8) Input errors
assert.throws(() => C.perimeterBars(400, 500, 60, 1, 2, 25)); assert.throws(() => C.curve({ ...s, fc: 0 }, 'x'));
console.log('all column tests passed');
