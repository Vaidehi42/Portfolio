/* Every shape on the page is the same 6,000 points in a different arrangement.
   Each form returns { p: [x,y,z,size]*N, c: [colour 0..2, pulse 0..1 or -1]*N } */
(() => {
  const N = 6000;
  let seed = 7;
  const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const rr = (a, b) => a + (b - a) * R();
  const pick = a => a[Math.floor(R() * a.length)];

  function build(fn) {
    seed = 7;
    const p = new Float32Array(N * 4), c = new Float32Array(N * 2);
    const at = fn();
    for (let i = 0; i < N; i++) {
      const v = at(i);
      p[i * 4] = v[0]; p[i * 4 + 1] = v[1]; p[i * 4 + 2] = v[2]; p[i * 4 + 3] = v[3];
      c[i * 2] = v[4]; c[i * 2 + 1] = v[5] === undefined ? -1 : v[5];
    }
    return { p, c };
  }
  const ball = (o, r) => {
    const u = rr(-1, 1), a = rr(0, 6.283), s = Math.sqrt(1 - u * u);
    return [o[0] + s * Math.cos(a) * r, o[1] + u * r, o[2] + s * Math.sin(a) * r];
  };
  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  // Point on a box: a third on the edges so the volume reads crisply
  const box = (x0, x1, y0, y1, z0, z1) => {
    const X = [x0, x1], Y = [y0, y1], Z = [z0, z1];
    let x = rr(x0, x1), y = rr(y0, y1), z = rr(z0, z1);
    const axis = Math.floor(R() * 3);
    if (R() < .38) {
      if (axis !== 0) x = pick(X);
      if (axis !== 1) y = pick(Y);
      if (axis !== 2) z = pick(Z);
    } else if (axis === 0) x = pick(X); else if (axis === 1) y = pick(Y); else z = pick(Z);
    return [x, y, z];
  };

  // Pixels covered by a piece of text, normalised to a height of 1
  function glyph(txt) {
    const w = 420, h = 240, cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.font = '800 210px "Mona Sans", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(txt, w / 2, h / 2 + 10, w - 10);
    const d = g.getImageData(0, 0, w, h).data, out = [];
    const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 128;
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (on(x, y))
      out.push([(x - w / 2) / h, -(y - h / 2) / h, !(on(x - 4, y) && on(x + 4, y) && on(x, y - 4) && on(x, y + 4))]);
    return { out, has: (u, v) => on(Math.round(u * h + w / 2), Math.round(-v * h + h / 2)) };
  }

  const lineLen = [1.1, 1.5, 1.35, 1.5, .9, 1.45, 1.5, 1.2, 1.5, 1.4, .7];
  function sheet(hl) {
    if (R() < .34) {
      const s = R() < .43;
      return s ? [rr(-1, 1), pick([-1.32, 1.32]), 0, .9, 0] : [pick([-1, 1]), rr(-1.32, 1.32), 0, .9, 0];
    }
    const k = Math.floor(R() * lineLen.length), mark = hl && (k === 2 || k === 5 || k === 8);
    return [-.76 + R() * lineLen[k], 1.02 - k * .2 + rr(-1, 1) * (mark ? .05 : .014), 0, mark ? 1.15 : .85, mark ? 2 : 1];
  }
  function sheets(list, front) {
    const ms = list.map(l => new THREE.Matrix4().compose(
      new THREE.Vector3(l[0], l[1], l[2]),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(l[3], l[4], l[5])),
      new THREE.Vector3(l[6] || 1, l[6] || 1, 1)));
    const v = new THREE.Vector3();
    return () => {
      const f = R() < front, i = f ? 0 : Math.floor(R() * list.length), q = sheet(i === 0 && front > 0);
      v.set(q[0], q[1], q[2]).applyMatrix4(ms[i]);
      return [v.x, v.y, v.z, q[3], q[4]];
    };
  }

  const F = {
    // AI / ML: a layered network with activations travelling left to right
    net() {
      const L = [4, 7, 9, 7, 3], nodes = L.map((n, l) => Array.from({ length: n }, (_, i) => {
        const a = i / n * 6.283 + l * .5, r = [.8, 1.3, 1.65, 1.3, .6][l];
        return [-2.3 + l * 1.15, Math.cos(a) * r, Math.sin(a) * r];
      }));
      const edges = [];
      for (let l = 0; l < 4; l++) nodes[l].forEach((a, i) => {
        for (let k = 0; k < 3; k++) {
          const m = nodes[l + 1].length, j = (Math.round(i / nodes[l].length * m) + k - 1 + m) % m;
          edges.push([a, nodes[l + 1][j], l]);
        }
      });
      return i => {
        if (i < 2300) {
          const l = Math.floor(R() * 5), n = pick(nodes[l]), b = ball(n, l === 4 ? .19 : .13);
          return [...b, 1.05, l === 4 ? 2 : 0, l / 4 * .92];
        }
        const e = edges[i % edges.length], t = R(), q = lerp3(e[0], e[1], t);
        return [...q, .8, 1, (e[2] + t) / 4 * .92];
      };
    },
    // Data analytics: a density surface
    surface() {
      const G = [[-.9, -.5, 1.7, .55], [.9, .5, 1.2, .7], [.5, -1.2, .75, .4], [-1.1, 1.2, .6, .5]];
      return i => {
        const c = 80, x = (i % c) / (c - 1) * 4.6 - 2.3, z = Math.floor(i / c) / 74 * 4.6 - 2.3;
        const h = G.reduce((s, g) => s + g[2] * Math.exp(-((x - g[0]) ** 2 + (z - g[1]) ** 2) / (2 * g[3] * g[3])), 0);
        return [x, h - .7, z, .85 + h * .3, h > 1.05 ? 2 : h > .3 ? 0 : 1];
      };
    },
    // Development: a structural lattice
    lattice() {
      const g = [-1.45, 0, 1.45];
      return i => {
        if (i < 1500) { const b = ball([pick(g), pick(g), pick(g)], .12); return [...b, 1.05, i % 9 === 0 ? 2 : 0]; }
        const a = i % 3, t = R(), v = [pick(g), pick(g), pick(g)];
        v[a] = -1.45 + t * 2.9;
        return [...v, .85, a === 1 ? 0 : 1, t * .92];
      };
    },
    mono() {
      const px = glyph('VN').out, edge = px.filter(q => q[2]);
      return () => {
        const e = R() < .5, q = e ? pick(edge) : pick(px);
        const z = e ? rr(-.42, .42) : pick([-.42, .42]);
        return [q[0] * 3.1 + rr(-.01, .01), q[1] * 3.1 + rr(-.01, .01), z, .95, e ? 0 : z > 0 ? 1 : .6];
      };
    },
    briefBefore() {
      const l = [[0, .1, .4, .3, -.5, .5]];
      for (let i = 0; i < 9; i++) l.push([rr(-2, 2), rr(-1.7, 1.7), rr(-1.6, 1.2), rr(-.9, .9), rr(-1, 1), rr(-1.5, 1.5), .72]);
      l[0][6] = .72;
      return sheets(l, 0);
    },
    briefAfter() {
      return sheets([0, 1, 2, 3, 4].map(i => [i * .2 - .3, i * .13 - .2, .8 - i * .42, 0, 0, 0, 1.22]), .42);
    },
    // India: DataMeet boundary grid with columns on cities (heights are illustrative)
    india() {
      const I = window.INDIA, m = (o, a) => [(o - 82.6) * .93 / 7.1, (a - 22) / 7.1];
      const C = [[77.2, 28.6, 1.7], [72.9, 19.1, .9], [88.4, 22.6, 1.15], [80.3, 13.1, .6], [77.6, 13, .5],
        [78.5, 17.4, .75], [72.6, 23, .95], [80.9, 26.8, 1.35], [85.1, 25.6, 1.2], [75.8, 26.9, .8]];
      return i => {
        if (i < I.length * 4) {
          const q = m(...I[i % I.length]), a = i < I.length;
          return [q[0] + (a ? 0 : rr(-.022, .022)), q[1] + (a ? 0 : rr(-.022, .022)), 0, a ? 1.5 : .8, a ? 1 : .6];
        }
        const k = i % C.length, q = m(C[k][0], C[k][1]), a = rr(0, 6.283);
        if (R() < .24) { const r = pick([.13, .2]); return [q[0] + Math.cos(a) * r, q[1] + Math.sin(a) * r, .02, .9, 2]; }
        const t = R();
        return [q[0] + Math.cos(a) * .045, q[1] + Math.sin(a) * .045, t * C[k][2], 1, 2, t * .9];
      };
    },
    // AdaptiveVision: a colour-vision plate behind stacked filter layers
    plate() {
      const g = glyph('A'), n = 1500;
      return i => {
        const k = Math.floor(i / n), j = i % n, r = Math.sqrt((j + .5) / n) * 1.9, a = j * 2.39996;
        const x = Math.cos(a) * r, y = Math.sin(a) * r, hit = g.has(x / 2.7, y / 2.7);
        return k === 0 ? [x, y, .8, rr(1.6, 3.1), hit ? 2 : pick([0, 0, 1])]
          : [x, y, .8 - k * .6, .7, hit ? 0 : 1];
      };
    },
    // SERACI: stacked speech waveforms
    voice() {
      return i => {
        const row = i % 40, t = Math.floor(i / 40) / 149, x = t * 4.6 - 2.3, z = (row - 20) * .085;
        const e = Math.exp(-((t - .34) ** 2) * 60) * .7 + Math.exp(-((t - .68) ** 2) * 45) * 1.15;
        const y = e * Math.abs(Math.sin(t * 46 + row * .55) * Math.cos(t * 17 - row * .31)) * (1 - Math.abs(row - 20) / 34);
        return [x, y * 1.5 - .5, z, .9 + y * .5, y > .55 ? 2 : y > .12 ? 0 : 1, t * .92];
      };
    },
    // Layoff risk: a small forest of decision trees
    forest() {
      const E = [], leaves = [];
      [[-1.6, -.5], [0, .5], [1.6, -.4]].forEach(([x, z]) => {
        const go = (a, d, w, dir) => {
          if (d === 5) { leaves.push([a, R() < .45 ? 2 : 0]); return; }
          for (const s of [-1, 1]) {
            const b = [a[0] + (dir ? 0 : s * w), a[1] - .62, a[2] + (dir ? s * w : 0)];
            E.push([a, b, d]); go(b, d + 1, w * .72, !dir);
          }
        };
        go([x, 1.6, z], 0, .42, false);
      });
      const W = E.map(e => e);
      E.forEach(e => { for (let k = 0; k < 4 - e[2]; k++) W.push(e); });
      return i => {
        if (i < 1900) { const l = pick(leaves); return [...ball(l[0], .06), 1, l[1], .92]; }
        const e = pick(W), t = R();
        return [...lerp3(e[0], e[1], t), .85, e[2] < 2 ? 0 : 1, (e[2] + t) / 5 * .92];
      };
    },
    // TikTok EDA: a scatter in labelled space
    scatter() {
      const n = () => (R() + R() + R() + R() - 2) * 1.1;
      return i => {
        if (i < 1500) {
          const a = i % 3, t = R() * 3.8, v = [-1.9, -1.7, -1.9]; v[a] += t; return [...v, .85, 0];
        }
        const v = n(), y = v * .8 + n() * .45, z = n() * .9, hot = y - v * .8 > .42;
        return [v * 1.25, y * 1.1, z, hot ? 1.5 : 1, hot ? 2 : R() < .4 ? 0 : 1];
      };
    },
    // Landing page: a layout pulled apart into layers
    page() {
      const B = [[-2, 2, -1.6, 1.6, 0, 0], [-1.8, 1.8, 1.25, 1.45, .35, 0], [-1.1, 1.1, .25, 1.05, .8, 1],
        [-.4, .4, -.08, .1, 1.15, 2], [-1.8, -.1, -.85, -.25, .55, 1], [.1, 1.8, -.85, -.25, .55, 1], [-1.8, 1.8, -1.45, -1.05, .35, 0]];
      return i => {
        const b = B[i % B.length], edge = R() < .5 || i % 7 === 0;
        let x = rr(b[0], b[1]), y = rr(b[2], b[3]);
        if (edge) { if (R() < (b[1] - b[0]) / (b[1] - b[0] + b[3] - b[2])) y = pick([b[2], b[3]]); else x = pick([b[0], b[1]]); }
        return [x, y, b[4] - .4, .9, b[5]];
      };
    },
    // Event registration: one entrance, guests guided to the right desk
    flow() {
      const D = [[2, 1.35, -.5], [2.1, .45, .5], [2.1, -.45, -.5], [2, -1.35, .5]];
      return i => {
        const k = i % 4, d = D[k];
        if (i < 1500) { const b = box(d[0], d[0] + .42, d[1] - .22, d[1] + .22, d[2] - .22, d[2] + .22); return [...b, .95, i % 4 === 1 ? 2 : 0]; }
        const t = R(), s = t * t * (3 - 2 * t), sp = .32 * (1 - s) + .05, u = rr(0, 6.283), q = Math.sqrt(R()) * sp;
        return [-2.4 + t * 4.4, d[1] * s + Math.cos(u) * q, d[2] * s + Math.sin(u) * q, .9, k === 1 ? .4 : 1, t * .92];
      };
    },
    // CodeSlayer: 6,000 points, exactly 40 lit
    field() {
      const lit = new Set(); while (lit.size < 40) lit.add(Math.floor(R() * N));
      return i => {
        const x = (i % 80) / 79 * 4.8 - 2.4, z = Math.floor(i / 80) / 74 * 4.8 - 2.4, on = lit.has(i);
        return [x, on ? .42 : 0, z, on ? 4.2 : .85, on ? 2 : 1];
      };
    },
    ripple() {
      return i => {
        const r = Math.sqrt((i + 1) / N) * 3.4, a = i * 2.39996;
        return [Math.cos(a) * r, Math.cos(r * 5) * .34 / (r * .7 + .6), Math.sin(a) * r, 1, r < .5 ? 2 : r < 1.8 ? 0 : 1, r / 3.4 * .92];
      };
    },
    dust() { return () => [rr(-6, 6), rr(-4, 4), rr(-3, 2), rr(.6, 1.3), pick([0, 1, 1])]; }
  };

  // Vridhi AI: contributions stepping from a base score to a final one
  const credit = v => () => {
    const H = [], step = v.map(x => (x - .5) * 1.7);
    let y = 1.15; H.push([0, y, 1]);
    step.forEach(s => { const e = Math.max(.12, y + s); H.push([Math.min(y, e), Math.max(y, e) + .05, s >= 0 ? 2 : 0]); y = e; });
    H.push([0, y, 1]);
    return i => {
      if (i < 700) return [rr(-2.45, 2.45), -1.5, Math.round(rr(-5, 5)) * .14, .7, 1];
      const k = i % 5, h = H[k], x = (k - 2) * .98;
      return [...box(x - .34, x + .34, h[0] - 1.5, h[1] - 1.5, -.34, .34), .95, h[2]];
    };
  };

  const cache = {};
  window.Forms = {
    N,
    get: (name, args) => name === 'credit' ? build(credit(args || [.85, .7, .3])) : (cache[name] ||= build(F[name]))
  };
})();
