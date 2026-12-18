(function () {
  const $ = id => document.getElementById(id), v = id => parseFloat($(id).value), f = (x, d = 1) => x.toFixed(d);
  function svgPlot(series, pts) {
    const W = 640, H = 420, m = { l: 62, r: 16, t: 12, b: 40 }; let xs = [], ys = [];
    series.forEach(s => s.data.forEach(p => { xs.push(p[0]); ys.push(p[1]); })); pts.forEach(p => { xs.push(p[0]); ys.push(p[1]); });
    const x0 = Math.min(0, ...xs), x1 = Math.max(...xs) * 1.08, y0 = Math.min(...ys) * 1.08, y1 = Math.max(...ys) * 1.08;
    const X = x => m.l + (x - x0) / (x1 - x0) * (W - m.l - m.r), Y = y => H - m.b - (y - y0) / (y1 - y0) * (H - m.t - m.b);
    const tick = (a, b) => { const r = (b - a) / 6, p = Math.pow(10, Math.floor(Math.log10(r))), s = [1, 2, 5, 10].map(k => k * p).find(k => k >= r); const o = []; for (let t = Math.ceil(a / s) * s; t <= b; t += s) o.push(t); return o; };
    let g = '';
    tick(x0, x1).forEach(t => { g += `<line x1="${X(t)}" x2="${X(t)}" y1="${m.t}" y2="${H - m.b}" stroke="#eef"/><text x="${X(t)}" y="${H - m.b + 14}" text-anchor="middle">${+t.toFixed(6)}</text>`; });
    tick(y0, y1).forEach(t => { g += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(t)}" y2="${Y(t)}" stroke="#eef"/><text x="${m.l - 6}" y="${Y(t) + 4}" text-anchor="end">${+t.toFixed(6)}</text>`; });
    g += `<line x1="${X(0)}" x2="${X(0)}" y1="${m.t}" y2="${H - m.b}" stroke="#889"/><line x1="${m.l}" x2="${W - m.r}" y1="${Y(0)}" y2="${Y(0)}" stroke="#889"/>`;
    series.forEach(s => { g += `<polyline fill="none" stroke="${s.color}" stroke-width="${s.w || 2}" ${s.dash ? 'stroke-dasharray="5 4"' : ''} points="${s.data.map(p => X(p[0]) + ',' + Y(p[1])).join(' ')}"/>`; });
    pts.forEach(p => { g += `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="5" fill="#c0392b"/>`; });
    g += `<text x="${(W + m.l) / 2}" y="${H - 6}" text-anchor="middle">Moment (kN·m)</text><text transform="translate(14 ${H / 2}) rotate(-90)" text-anchor="middle">Axial load (kN)</text>`;
    return `<svg class="plot" viewBox="0 0 ${W} ${H}" role="img" aria-label="Interaction diagram">${g}</svg>`;
  }
  function run() {
    $('err').textContent = '';
    try {
      const s = { b: v('b'), h: v('h'), fc: v('fc'), fy: v('fy'), Es: v('Es'), tie: $('tie').value, code: $('code').value };
      s.bars = COL.perimeterBars(s.b, s.h, v('cv'), Math.round(v('nB')), Math.round(v('nH')), v('dia'));
      const cv = COL.curve(s, 'x'), bp = COL.balanced(s, 'x'), Ast = s.bars.reduce((t, x) => t + x.A, 0), rho = Ast / (s.b * s.h);
      const nom = cv.nominal.map(p => [p.Mn / 1e6, p.Pn / 1e3]), des = cv.design.map(p => [p.M / 1e6, p.P / 1e3]);
      const Pu = v('Pu') || 0, Mux = v('Mux') || 0, Muy = v('Muy') || 0, has = Pu || Mux || Muy;
      $('plot').innerHTML = svgPlot([{ data: nom, color: '#9aa', dash: true }, { data: des, color: '#1d4e89', w: 2.5 }], has ? [[Math.abs(Mux), Pu]] : []);
      let html = `<table><tbody>
<tr><td>Bars</td><td>${s.bars.length} bars, Ast = ${f(Ast, 0)} mm², ρ = ${f(rho * 100, 2)} %</td></tr>
<tr><td>P0 = 0.85f'c(Ag − Ast) + fy·Ast</td><td>${f(cv.P0 / 1e3)} kN</td></tr>
<tr><td>φPn,max (${s.tie === 'spiral' ? '0.85' : '0.80'}·φ·P0)</td><td><b>${f(cv.phiPnMax / 1e3)} kN</b></td></tr>
<tr><td>Balanced point (c = ${f(bp.c)} mm)</td><td>Pb = ${f(bp.Pn / 1e3)} kN, Mb = ${f(bp.Mn / 1e6)} kN·m, φ = ${f(bp.phi, 3)}</td></tr></tbody></table>`;
      if (rho < 0.01 || rho > 0.08) html += `<p class="bad">ρ = ${f(rho * 100, 2)} % is outside the usual 1 % to 8 % range for columns.</p>`;
      if (has) {
        if (Mux) { const r = COL.checkDemand(s, 'x', Pu * 1e3, Mux * 1e6); html += `<h3>Uniaxial check about x</h3><p>Capacity along the load line: φPn = ${f(r.P / 1e3)} kN, φMn = ${f(r.M / 1e6)} kN·m. Demand/capacity = <span class="${r.ratio <= 1 ? 'ok' : 'bad'}">${f(r.ratio, 3)}</span></p>`; }
        else if (!Muy) { html += `<h3>Axial check</h3><p>Pu / φPn,max = <span class="${Pu * 1e3 <= cv.phiPnMax ? 'ok' : 'bad'}">${f(Pu * 1e3 / cv.phiPnMax, 3)}</span></p>`; }
        if (Muy) { const br = COL.bresler(s, Pu * 1e3, Mux * 1e6, Muy * 1e6); html += `<h3>Biaxial check (Bresler reciprocal load)</h3><p>Pnx = ${f(br.Pnx / 1e3)} kN, Pny = ${f(br.Pny / 1e3)} kN, P0 = ${f(br.P0 / 1e3)} kN → Pni = ${f(br.Pni / 1e3)} kN, φPni = ${f(br.phiPni / 1e3)} kN. Pu/φPni = <span class="${br.ratio <= 1 ? 'ok' : 'bad'}">${f(br.ratio, 3)}</span></p>` + (br.valid ? '' : '<p class="bad">Pu &lt; 0.1 f\'c Ag: Bresler\'s method is not reliable here; use a load contour method.</p>'); }
      }
      $('res').innerHTML = html;
    } catch (e) { $('err').textContent = e.message; }
  }
  $('go').onclick = run; run();
})();
