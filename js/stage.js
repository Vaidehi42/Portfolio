/* The fixed WebGL layer: one point cloud that morphs between forms. */
(() => {
  const canvas = document.getElementById('stage');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const noop = { show() {}, theme() {} };
  window.Stage = noop;
  let gl;
  try { gl = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true }); }
  catch (e) { canvas.style.display = 'none'; return; }

  const N = Forms.N, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, .1, 60), g = new THREE.Group();
  cam.position.z = 10; scene.add(g);
  const geo = new THREE.BufferGeometry();
  const attr = (n, s) => { const a = new THREE.BufferAttribute(new Float32Array(N * s), s); geo.setAttribute(n, a); return a; };
  attr('position', 3);
  const aA = attr('aA', 4), aB = attr('aB', 4), cA = attr('cA', 2), cB = attr('cB', 2), aR = attr('aR', 1);
  for (let i = 0; i < N; i++) aR.array[i] = (i * .61803398875) % 1;

  const themes = {
    light: ['#701A3D', '#C77B9B', '#DE8F1C', '#F3EEF0'],
    dark: ['#F0C6D6', '#BF668D', '#F3B441', '#35091D']
  };
  const col = themes.light.map(c => new THREE.Color(c)), colT = themes.light.map(c => new THREE.Color(c));
  const U = {
    uP: { value: 1 }, uT: { value: 0 }, uPx: { value: 26 }, uAsp: { value: 1 }, uO: { value: 0 },
    uM: { value: new THREE.Vector2(9, 9) },
    c0: { value: col[0] }, c1: { value: col[1] }, c2: { value: col[2] }, cBg: { value: col[3] }
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, depthTest: false,
    vertexShader: `
      attribute vec4 aA,aB; attribute vec2 cA,cB; attribute float aR;
      uniform float uP,uT,uPx,uAsp; uniform vec2 uM;
      varying float vC,vF,vB;
      void main(){
        float k=clamp(uP*1.6-aR*.6,0.,1.); k=k*k*(3.-2.*k);
        vec4 s=mix(aA,aB,k);
        vec3 p=s.xyz+sin(k*3.14159)*.55*vec3(sin(aR*91.),cos(aR*57.),sin(aR*33.));
        p+=.012*vec3(sin(uT+aR*40.),cos(uT*.8+aR*70.),sin(uT*.6+aR*20.));
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        vec2 d=(gl_Position.xy/gl_Position.w-uM)*vec2(uAsp,1.);
        float l=length(d)+.0001, f=smoothstep(.26,0.,l)*.075;
        gl_Position.xy+=d/l*f/vec2(uAsp,1.)*gl_Position.w;
        float ph=cB.y; 
        vB=ph<0.?0.:smoothstep(.07,0.,abs(fract(uT*.22)-ph))*k;
        gl_PointSize=s.w*uPx/-mv.z*(1.+vB*.9);
        vC=mix(cA.x,cB.x,k);
        vF=clamp((-mv.z-8.6)/6.,0.,.62);
      }`,
    fragmentShader: `
      precision mediump float;
      uniform vec3 c0,c1,c2,cBg; uniform float uO; varying float vC,vF,vB;
      void main(){
        float d=length(gl_PointCoord-.5); if(d>.5) discard;
        vec3 c=vC<1.?mix(c0,c1,vC):mix(c1,c2,vC-1.);
        c=mix(c,c2,vB*.85);
        gl_FragColor=vec4(mix(c,cBg,vF),smoothstep(.5,.36,d)*uO);
      }`
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; g.add(pts);

  let halfW = 1, halfH = Math.tan(17.5 * Math.PI / 180) * 10, narrow = false;
  const now = { x: 0, y: 0, s: 1, rx: 0, ry: 0, amp: .3, o: 0 }, to = { ...now };
  let cfg = {}, key = '', fresh = true, start = -1;
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 }, drag = { on: false, x: 0, y: 0, rx: 0, ry: 0 };

  function place() {
    const c = cfg;
    if (narrow) {
      to.x = 0; to.y = c.top ? halfH * .47 : 0;
      to.s = halfW * .8 / 2.35 * (c.top ? 1 : 1.25);
      to.o = c.top ? 1 : Math.min(c.o ?? 1, .16);
    } else {
      to.x = (c.x || 0) * halfW; to.y = (c.y || 0) * halfH;
      to.s = Math.min(1.12, halfW * .44 / 2.35) * (c.s || 1);
      to.o = c.o ?? 1;
    }
    to.rx = c.rx || 0; to.ry = c.ry || 0; to.amp = c.amp ?? .35;
  }
  function size() {
    const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2);
    gl.setPixelRatio(dpr); gl.setSize(w, h, false);
    cam.aspect = w / h; cam.updateProjectionMatrix();
    halfW = halfH * w / h; narrow = w < 860;
    U.uAsp.value = w / h; U.uPx.value = (narrow ? 19 : 27) * dpr * Math.max(.8, Math.min(1.25, h / 900));
    place(); if (still) { Object.assign(now, to); draw(0); }
  }

  // Freeze the current in-between state so an interrupted morph continues smoothly
  function freeze() {
    const u = U.uP.value, A = aA.array, B = aB.array, a = cA.array, b = cB.array;
    for (let i = 0; i < N; i++) {
      const r = aR.array[i]; let k = Math.min(1, Math.max(0, u * 1.6 - r * .6)); k = k * k * (3 - 2 * k);
      const w = Math.sin(k * Math.PI) * .55, o = [Math.sin(r * 91) * w, Math.cos(r * 57) * w, Math.sin(r * 33) * w, 0];
      for (let j = 0; j < 4; j++) { const q = i * 4 + j; A[q] += (B[q] - A[q]) * k; A[q] += o[j]; }
      a[i * 2] += (b[i * 2] - a[i * 2]) * k;
    }
  }
  function show(name, c, args) {
    cfg = c; place();
    const k = name + (args ? args.join() : '');
    if (k !== key) {
      key = k;
      if (fresh) { const d = Forms.get('dust'); aA.array.set(d.p); cA.array.set(d.c); fresh = false; }
      else freeze();
      const f = Forms.get(name, args);
      aB.array.set(f.p); cB.array.set(f.c);
      [aA, aB, cA, cB].forEach(x => x.needsUpdate = true);
      U.uP.value = still ? 1 : 0; start = -1; drag.rx = drag.ry = 0;
    }
    if (still) { Object.assign(now, to); draw(0); }
  }
  function theme(t) {
    themes[t].forEach((c, i) => colT[i].set(c));
    if (still) { col.forEach((c, i) => c.copy(colT[i])); draw(0); }
  }
  function draw(t) {
    g.position.set(now.x, now.y, 0); g.scale.setScalar(now.s);
    g.rotation.set(now.rx + mouse.y * .1 + drag.rx, now.ry + Math.sin(t * .35) * now.amp + mouse.x * .16 + drag.ry, 0);
    U.uO.value = now.o; gl.render(scene, cam);
  }
  let last = 0, raf = 0;
  function loop(ms) {
    const t = ms / 1000, dt = Math.min(.05, t - last); last = t;
    const e = 1 - Math.exp(-dt * 3.6);
    for (const k in now) now[k] += (to[k] - now[k]) * e;
    col.forEach((c, i) => c.lerp(colT[i], 1 - Math.exp(-dt * 6)));
    mouse.x += (mouse.tx - mouse.x) * e; mouse.y += (mouse.ty - mouse.y) * e;
    if (start < 0) start = t;
    if (U.uP.value < 1) U.uP.value = Math.min(1, (t - start) / 1.5);
    U.uT.value = t; draw(t);
    raf = requestAnimationFrame(loop);
  }
  addEventListener('resize', size);
  size();
  if (!still) {
    raf = requestAnimationFrame(loop);
    document.addEventListener('visibilitychange', () => { cancelAnimationFrame(raf); if (!document.hidden) raf = requestAnimationFrame(loop); });
    if (fine) {
      addEventListener('pointermove', e => {
        mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = e.clientY / innerHeight * 2 - 1;
        U.uM.value.set(mouse.tx, -mouse.ty);
        if (drag.on) { drag.ry += (e.clientX - drag.x) * .007; drag.rx += (e.clientY - drag.y) * .004; drag.x = e.clientX; drag.y = e.clientY; }
      }, { passive: true });
      addEventListener('pointerdown', e => {
        if (e.button || e.target.closest('a,button,input,label,p,h1,h2,h3,li,dl,.board-scene,.certs,header')) return;
        drag.on = true; drag.x = e.clientX; drag.y = e.clientY; e.preventDefault(); document.body.classList.add('dragging');
      });
      addEventListener('pointerup', () => { drag.on = false; document.body.classList.remove('dragging'); });
      document.addEventListener('mouseleave', () => U.uM.value.set(9, 9));
    }
  }
  window.Stage = { show, theme };
})();
