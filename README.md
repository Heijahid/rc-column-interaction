# RC Column Interaction Diagram / কলামের P-M ডায়াগ্রাম

Browser tool that draws the **axial load–moment (P-M) interaction diagram** of a rectangular reinforced concrete column by **strain compatibility**, then checks a factored load point. It also checks **biaxial bending** with Bresler's reciprocal load method. No install, SI units.

**Live:** https://heijahid.github.io/rc-column-interaction/

## What it computes
- Nominal curve (Pn, Mn) and design curve (φPn, φMn) for any neutral axis depth, from pure compression to pure tension.
- P0, the capped design axial strength φPn,max, and the balanced point.
- Demand/capacity ratio of a load (Pu, Mu), measured along the line from the origin through the load point.
- Biaxial check with Bresler: 1/Pni = 1/Pnx + 1/Pny − 1/P0.

## Theory and formulas
Assumptions (ACI 318 strength design; BNBC 2020 Part 6 uses the same approach):
1. Plane sections remain plane, so strain varies linearly with depth.
2. Maximum concrete strain εcu = 0.003.
3. Steel is elastic–perfectly plastic: fs = Es·εs, limited to ±fy.
4. Concrete stress is the Whitney block: 0.85f'c over depth a = β1·c. Concrete tension is ignored.

For a neutral axis depth c, each steel layer at depth di has strain εsi = 0.003(c − di)/c. Then

- Pn = 0.85f'c·a·b + Σ Asi(fsi − 0.85f'c·[di < a])
- Mn = 0.85f'c·a·b(x̄ − a/2) + Σ Asi(fsi − 0.85f'c·[di < a])(x̄ − di)

where x̄ is the plastic centroid (h/2 for symmetric steel). The term 0.85f'c inside the bracket removes the concrete that the bars displace.

- β1 = 0.85 for f'c ≤ 28 MPa, minus 0.05 per 7 MPa above that, not less than 0.65.
- P0 = 0.85f'c(Ag − Ast) + fy·Ast. Pn,max = 0.80·P0 (tied) or 0.85·P0 (spiral).
- φ = 0.65 (tied) or 0.75 (spiral) when the extreme tension steel strain εt ≤ εty, 0.90 when εt reaches the tension-controlled limit, linear in between. The tension-controlled limit is 0.005 in ACI 318-14 and εty + 0.003 in ACI 318-19; you can choose either in the tool.

## Worked example (checked in `tests/test.js`)
400 × 500 mm tied column, 8 bars of 25 mm (4 along each 400 mm face), cover to bar centre 60 mm, f'c = 28 MPa, fy = 420 MPa, Es = 200 GPa, bending about the strong axis (d = 440 mm).

As per face = 4 × 490.9 = 1963.5 mm². Ag = 200,000 mm².

**Pure compression:** P0 = 0.85 × 28 × (200,000 − 3,927) + 420 × 3,927 = **6,315.9 kN**, so φPn,max = 0.65 × 0.80 × 6,315.9 = **3,284.3 kN**.

**Balanced point:** εty = 420/200,000 = 0.0021.
- c = 0.003/(0.003 + 0.0021) × 440 = 258.8 mm, a = 0.85 × 258.8 = 220.0 mm
- Cc = 0.85 × 28 × 220.0 × 400 = 2,094.4 kN
- Compression steel: εs = 0.003(258.8 − 60)/258.8 = 0.00230 > εty, so it yields. Fs = 1963.5 × (420 − 23.8) = 777.9 kN
- Tension steel: T = 1963.5 × 420 = 824.7 kN
- Pb = 2,094.4 + 777.9 − 824.7 = **2,047.7 kN**
- Mb = 2,094.4 × (250 − 110) + 777.9 × 190 + 824.7 × 190 = **597.7 kN·m**, φ = 0.65

**Pure bending (Pn = 0):** the compression steel stays elastic, so equilibrium gives a quadratic in c: c = 76.4 mm, a = 64.95 mm, f's = 128.9 MPa, Mn = **330.4 kN·m**. εt = 0.0143 > 0.005, so φ = 0.90.

**Load check:** Pu = 1,500 kN with Mu = 200 kN·m gives a demand/capacity ratio of 0.65.

## Use
Open the live page, or open `index.html` in a browser. Enter the section, bars and materials, then the factored load.

Run the tests (Node.js, no packages needed):
```
node tests/test.js
```
The tests compare the tool with independent hand calculations: P0, the balanced point, pure bending from the quadratic, pure tension, φ in all three zones, β1, the load-ratio geometry and the Bresler formula.

## Limits
- Short columns only. No slenderness (moment magnification) check.
- Rectangular sections with bars on the perimeter, all bars the same size.
- No check of tie spacing, minimum bar count or cover.
- Bresler's method is reliable only when Pu ≥ 0.1f'c·Ag; the tool warns below that.
- The clause numbers of BNBC 2020 Part 6 have not been checked against this tool. The equations follow ACI 318, which BNBC's concrete chapter is based on. Check your design against the code text and your course notes.

## How this was made
I am a civil engineering student, not a programmer. This tool was built with the help of Claude, an AI assistant: the topic comes from my Level 3 structural design coursework, and the code and tests were written with Claude. The worked example above is checked against independent hand calculations in the tests.

## License
MIT
