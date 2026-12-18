/* RC column P-M interaction by strain compatibility (ACI 318-style strength design, which BNBC 2020 follows).
   Units: N, mm, MPa. Compression positive. Moments about the plastic centroid. */
(function (root) {
  const EPS_CU = 0.003;
  function beta1(fc) { return fc <= 28 ? 0.85 : Math.max(0.65, 0.85 - 0.05 * (fc - 28) / 7); }
  // Bars on the perimeter of a b x h rectangle: nB bars on each b-face (top/bottom, corners included),
  // nH bars on each h-face (sides, corners included). cover = distance from face to bar centre.
  function perimeterBars(b, h, cover, nB, nH, dia) {
    if (!(nB >= 2 && nH >= 2)) throw new Error('Need at least 2 bars on each face (the corners)');
    if (!(cover > 0 && 2 * cover < Math.min(b, h))) throw new Error('Cover to bar centre is not possible for this section');
    const A = Math.PI * dia * dia / 4, bars = [], key = new Set();
    const add = (x, y) => { const k = x.toFixed(6) + ',' + y.toFixed(6); if (!key.has(k)) { key.add(k); bars.push({ x, y, A }); } };
    for (let i = 0; i < nB; i++) { const x = cover + i * (b - 2 * cover) / (nB - 1); add(x, cover); add(x, h - cover); }
    for (let j = 0; j < nH; j++) { const y = cover + j * (h - 2 * cover) / (nH - 1); add(cover, y); add(b - cover, y); }
    return bars;
  }
  // Group bars into layers by depth from the compression face for bending about one axis.
  // axis 'x': depth measured along h (y coordinate), width b. axis 'y': depth along b, width h.
  function layers(sec, axis) {
    const depth = axis === 'y' ? (bar => bar.x) : (bar => bar.y), m = new Map();
    for (const bar of sec.bars) { const d = +depth(bar).toFixed(6); m.set(d, (m.get(d) || 0) + bar.A); }
    return [...m.entries()].map(([d, As]) => ({ d, As })).sort((p, q) => p.d - q.d);
  }
  function check(s) {
    for (const k of ['b', 'h', 'fc', 'fy', 'Es']) if (!(s[k] > 0)) throw new Error(k + ' must be positive');
    if (!s.bars || !s.bars.length) throw new Error('No reinforcement');
  }
  // Uniaxial model for one axis: width w, depth D, layers.
  function model(s, axis) {
    check(s);
    const w = axis === 'y' ? s.h : s.b, D = axis === 'y' ? s.b : s.h, L = layers(s, axis);
    const Ast = L.reduce((t, l) => t + l.As, 0), Ag = w * D;
    if (Ast >= Ag) throw new Error('Steel area exceeds the gross area');
    const P0 = 0.85 * s.fc * (Ag - Ast) + s.fy * Ast;
    const xpc = (0.85 * s.fc * (Ag - Ast) * D / 2 + L.reduce((t, l) => t + s.fy * l.As * l.d, 0)) / P0;
    return { w, D, L, Ast, Ag, P0, xpc, dt: L[L.length - 1].d };
  }
  function phiOf(s, epsT) {
    const phiC = s.tie === 'spiral' ? 0.75 : 0.65, ety = s.fy / s.Es;
    const lim = s.code === 'aci19' ? ety + 0.003 : 0.005;
    if (epsT <= ety) return phiC; if (epsT >= lim) return 0.90;
    return phiC + (0.90 - phiC) * (epsT - ety) / (lim - ety);
  }
  // Nominal point for neutral axis depth c (measured from the compression face).
  function point(s, m, c) {
    const b1 = beta1(s.fc), a = Math.min(b1 * c, m.D), Cc = 0.85 * s.fc * a * m.w;
    let P = Cc, M = Cc * (m.xpc - a / 2); const steel = [];
    for (const l of m.L) {
      const eps = EPS_CU * (c - l.d) / c, fs = Math.max(-s.fy, Math.min(s.fy, s.Es * eps));
      const F = l.As * (fs - (l.d < a ? 0.85 * s.fc : 0)); // remove concrete displaced by bars inside the block
      P += F; M += F * (m.xpc - l.d); steel.push({ d: l.d, As: l.As, eps, fs, F });
    }
    const epsT = EPS_CU * (m.dt - c) / c, phi = phiOf(s, epsT);
    return { c, a, Cc, Pn: P, Mn: M, epsT, phi, steel };
  }
  function pureTension(s, m) {
    const Pn = -s.fy * m.Ast, Mn = m.L.reduce((t, l) => t - s.fy * l.As * (m.xpc - l.d), 0);
    return { c: 0, Pn, Mn, epsT: Infinity, phi: 0.9 };
  }
  // Interaction curve for bending that compresses the face at depth 0 (positive) and, mirrored, the opposite face.
  function curve(s, axis, n) {
    const m = model(s, axis), N = n || 160, pts = [];
    const cMax = 20 * m.D, cMin = 1e-3 * m.D;
    for (let i = 0; i <= N; i++) { const t = i / N, c = cMax * Math.pow(cMin / cMax, t); pts.push(point(s, m, c)); }
    pts.push(pureTension(s, m));
    const kmax = s.tie === 'spiral' ? 0.85 : 0.80, PnMax = kmax * m.P0, phiPnMax = (s.tie === 'spiral' ? 0.75 : 0.65) * PnMax;
    const nominal = [{ Pn: m.P0, Mn: 0 }].concat(pts.map(p => ({ Pn: p.Pn, Mn: p.Mn })));
    // Design curve: phi*Pn capped at phi*Pn,max (flat top), found by interpolating where the curve crosses the cap.
    const design = [{ P: phiPnMax, M: 0 }]; let prev = null;
    for (const p of pts) {
      const P = p.phi * p.Pn, M = p.phi * p.Mn;
      if (P <= phiPnMax) {
        if (prev && prev.P > phiPnMax) { const u = (prev.P - phiPnMax) / (prev.P - P); design.push({ P: phiPnMax, M: prev.M + u * (M - prev.M) }); }
        design.push({ P, M, c: p.c, phi: p.phi });
      }
      prev = { P, M };
    }
    return { m, pts, nominal, design, P0: m.P0, PnMax, phiPnMax };
  }
  // Balanced point: steel at the extreme tension layer just yields.
  function balanced(s, axis) { const m = model(s, axis), ety = s.fy / s.Es; return point(s, m, EPS_CU / (EPS_CU + ety) * m.dt); }
  // Point on the design curve along the ray through (M, P) from the origin; returns capacity and demand/capacity ratio.
  function capacityAlongRay(design, Pu, Mu) {
    const ang = Math.atan2(Pu, Math.abs(Mu)), R = Math.hypot(Pu, Mu);
    const poly = design.map(p => ({ M: p.M, P: p.P }));
    for (let i = 0; i < poly.length - 1; i++) {
      const p = poly[i], q = poly[i + 1];
      // intersect ray (t cos, t sin) with segment p + u (q - p)
      const dx = Math.cos(ang), dy = Math.sin(ang), ex = q.M - p.M, ey = q.P - p.P, den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-18) continue;
      const t = (p.M * ey - p.P * ex) / den, u = (p.M * dy - p.P * dx) / den;
      if (t > 0 && u >= -1e-12 && u <= 1 + 1e-12) return { M: t * dx, P: t * dy, ratio: R / t };
    }
    throw new Error('Demand point is outside the range of the diagram');
  }
  function checkDemand(s, axis, Pu, Mu) { const cv = curve(s, axis, 400); return capacityAlongRay(cv.design, Pu, Mu); }
  // Bresler reciprocal load method for biaxial bending: 1/Pni = 1/Pnx + 1/Pny - 1/P0 (use when Pu >= 0.1 fc Ag).
  function bresler(s, Pu, Mux, Muy) {
    if (!(Pu > 0)) throw new Error('Bresler method needs an axial compression load');
    const nomAt = (axis, Mu) => { if (Mu === 0) return null; const cv = curve(s, axis, 400), nom = cv.pts.map(p => ({ M: p.Mn, P: p.Pn })); nom.unshift({ M: 0, P: cv.P0 }); return capacityAlongRay(nom, Pu, Mu).P; };
    const P0 = model(s, 'x').P0, Pnx = nomAt('x', Math.abs(Mux)) ?? P0, Pny = nomAt('y', Math.abs(Muy)) ?? P0;
    const Pni = 1 / (1 / Pnx + 1 / Pny - 1 / P0), phi = s.tie === 'spiral' ? 0.75 : 0.65;
    return { Pnx, Pny, P0, Pni, phiPni: phi * Pni, ratio: Pu / (phi * Pni), valid: Pu >= 0.1 * s.fc * s.b * s.h };
  }
  const api = { EPS_CU, beta1, perimeterBars, layers, model, phiOf, point, curve, balanced, capacityAlongRay, checkDemand, bresler };
  if (typeof module !== 'undefined') module.exports = api; else root.COL = api;
})(typeof window !== 'undefined' ? window : globalThis);
