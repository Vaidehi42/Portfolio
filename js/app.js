(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ---------- where each form sits, per block ---------- */
  const VIEW = {
    net: { x: .43, y: .2, rx: .12, ry: -.35, amp: .45, top: 1 },
    surface: { x: .43, y: .16, rx: .5, ry: .5, amp: .4, top: 1 },
    lattice: { x: .43, y: .16, rx: .4, ry: .6, amp: .5, s: .95, top: 1 },
    mono: { x: -.5, ry: .3, amp: .4, s: 1.05 },
    briefBefore: { x: .48, ry: -.2, amp: .25, top: 1 },
    briefAfter: { x: .48, rx: .12, ry: -.5, amp: .2, s: 1.05, top: 1 },
    credit: { x: -.47, y: .02, rx: .24, ry: .42, amp: .25, s: 1.08, top: 1 },
    india: { x: .47, y: -.04, rx: -.75, ry: 0, amp: .2, s: 1.2, top: 1 },
    plate: { x: .5, ry: -.55, amp: .3 }, voice: { x: .5, rx: .4, ry: -.35, amp: .25 },
    forest: { x: .5, rx: .12, ry: .25, amp: .5 }, scatter: { x: .5, rx: .25, ry: .5, amp: .45 },
    page: { x: .5, rx: .1, ry: -.6, amp: .3 },
    dust: { o: .3, amp: .1 },
    flow: { x: -.5, rx: .2, ry: .3, amp: .22 },
    field: { x: .52, y: -.02, rx: .72, ry: .55, amp: .12, s: 1.1 },
    ripple: { x: .4, y: .05, rx: .55, amp: .2, s: 1.35 }
  };

  /* ---------- scroll: which block is in view drives form, theme, nav ---------- */
  const blocks = $$('[data-form]'), links = $$('.nav-links a');
  let active = null, credit = [.85, .7, .3];
  function apply() {
    const f = active.dataset.form;
    Stage.show(f, VIEW[f], f === 'credit' ? credit : undefined);
  }
  function onScroll() {
    const mid = innerHeight * .55;
    const b = blocks.find(b => { const r = b.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; }) || active || blocks[0];
    if (b === active) return;
    active = b;
    const dark = b.dataset.theme === 'dark';
    document.body.classList.toggle('dark', dark);
    Stage.theme(dark ? 'dark' : 'light');
    const id = b.closest('section').id;
    links.forEach(a => a.hash === '#' + id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
    apply();
  }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  const boot = () => { onScroll(); document.body.classList.add('ready'); };
  Promise.race([document.fonts.load('800 40px "Mona Sans"'), new Promise(r => setTimeout(r, 1500))]).then(boot, boot);

  /* ---------- menu ---------- */
  const menu = $('.menu');
  const setMenu = o => { document.body.classList.toggle('menu-open', o); menu.setAttribute('aria-expanded', o); menu.textContent = o ? 'Close' : 'Menu'; };
  menu.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
  links.forEach(a => a.addEventListener('click', () => setMenu(false)));
  addEventListener('keydown', e => e.key === 'Escape' && setMenu(false));

  /* ---------- hero: name letters widen near the cursor ---------- */
  const letters = [];
  $$('.name span').forEach(line => {
    const t = line.textContent; line.textContent = '';
    [...t].forEach(ch => { const i = document.createElement('i'); i.textContent = ch; line.append(i); letters.push({ el: i, v: 0, t: 0 }); });
  });
  if (fine && !still) {
    let raf = 0;
    const step = () => {
      let moving = false;
      letters.forEach(l => {
        l.v += (l.t - l.v) * .14;
        if (Math.abs(l.t - l.v) > .004) moving = true;
        l.el.style.fontVariationSettings = `"wdth" ${(100 + l.v * 25).toFixed(1)}, "wght" ${(560 + l.v * 240).toFixed(0)}`;
      });
      raf = moving ? requestAnimationFrame(step) : 0;
    };
    $('#home').addEventListener('pointermove', e => {
      const rs = letters.map(l => l.el.getBoundingClientRect());
      letters.forEach((l, i) => {
        const r = rs[i], d = Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
        l.t = Math.max(0, 1 - d / (innerWidth * .17));
      });
      raf ||= requestAnimationFrame(step);
    }, { passive: true });
    $('#home').addEventListener('pointerleave', () => { letters.forEach(l => l.t = 0); raf ||= requestAnimationFrame(step); });
  }

  /* ---------- buttons that swap the form of their own block ---------- */
  function swapGroup(root) {
    const btns = $$('button', root), host = root.closest('[data-form]');
    const set = b => {
      btns.forEach(x => x.setAttribute('aria-pressed', x === b));
      host.dataset.form = b.dataset.to;
      if (active === host) apply();
    };
    btns.forEach(b => b.addEventListener('click', () => { root.dataset.touched = 1; set(b); }));
    return { btns, set };
  }
  $$('.swap').forEach(r => {
    const s = swapGroup(r);
    if (r.dataset.auto === undefined || still) return;
    let i = 0;
    const id = setInterval(() => {
      if (r.dataset.touched) return clearInterval(id);
      if (document.hidden || active !== r.closest('[data-form]')) return;
      s.set(s.btns[i = (i + 1) % s.btns.length]);
    }, 6500);
  });

  /* ---------- Vridhi: move a signal, its contribution changes ---------- */
  const sliders = $$('#signals input');
  sliders.forEach((s, i) => {
    const out = $('output', s.parentElement);
    const paint = () => {
      const v = s.value / 100; credit = credit.map((c, j) => j === i ? v : c);
      out.textContent = Math.abs(v - .5) < .04 ? 'Neutral' : v > .5 ? 'Raises the score' : 'Lowers the score';
      s.style.setProperty('--v', s.value + '%');
    };
    s.addEventListener('input', () => { paint(); if (active?.dataset.form === 'credit') apply(); });
    paint();
  });

  /* ---------- technical projects ---------- */
  const tech = $('#technical'), items = $$('.t-item');
  items.forEach(it => $('button', it).addEventListener('click', () => {
    const open = !it.classList.contains('open');
    items.forEach(x => { const o = x === it && open; x.classList.toggle('open', o); $('button', x).setAttribute('aria-expanded', o); });
    if (open) { tech.dataset.form = it.dataset.shape; if (active === tech) apply(); }
  }));

  /* ---------- skills keyboard ---------- */
  const G = {
    lang: 'Languages', data: 'Data / ML', web: 'Web', tool: 'Tools'
  };
  const USED = {
    Python: 'SERACI, Job Layoff Risk Prediction and the TikTok EDA',
    Pandas: 'Job Layoff Risk Prediction and the TikTok EDA', NumPy: 'Job Layoff Risk Prediction',
    LightGBM: 'the Kaggle bank churn ensemble', XGBoost: 'the Kaggle bank churn ensemble', CatBoost: 'the Kaggle bank churn ensemble',
    SHAP: 'Vridhi AI, to explain each credit score', React: 'BriefReady',
    HTML: 'the Zerodha landing page rebuild', CSS: 'the Zerodha landing page rebuild'
  };
  const ROWS = [
    [['lang', 'Python'], ['lang', 'Java'], ['lang', 'C'], ['lang', 'JavaScript'], ['lang', 'HTML'], ['lang', 'CSS']],
    [['data', 'Pandas'], ['data', 'NumPy'], ['data', 'Scikit-learn'], ['data', 'LightGBM'], ['data', 'XGBoost']],
    [['data', 'CatBoost'], ['data', 'Matplotlib'], ['data', 'Seaborn'], ['data', 'SHAP']],
    [['web', 'React'], ['web', 'HTML'], ['web', 'CSS'], ['web', 'JavaScript'], ['tool', 'Git/GitHub'], ['tool', 'Excel']]
  ];
  const board = $('.board'), read = $('#readout');
  ROWS.forEach(r => {
    const row = document.createElement('div'); row.className = 'row';
    r.forEach(([g, n]) => {
      const k = document.createElement('div'); k.className = 'key ' + g; k.dataset.g = g;
      k.innerHTML = `<b></b><u></u><button type="button">${n}</button>`;
      const tell = () => {
        $$('.key.on').forEach(x => x.classList.remove('on')); k.classList.add('on');
        read.innerHTML = `<strong>${n}</strong><span>${G[g]}${USED[n] ? `. Used in ${USED[n]}.` : '.'}</span>`;
      };
      const b = $('button', k);
      b.addEventListener('click', tell); b.addEventListener('focus', tell);
      if (fine) k.addEventListener('pointerenter', tell);
      row.append(k);
    });
    board.append(row);
  });
  $$('.legend button').forEach(b => b.addEventListener('click', () => {
    const on = b.getAttribute('aria-pressed') !== 'true';
    $$('.legend button').forEach(x => x.setAttribute('aria-pressed', x === b && on));
    $$('.key').forEach(k => k.classList.toggle('up', on && k.dataset.g === b.dataset.g));
  }));
  if (fine && !still) $('.board-scene').addEventListener('pointermove', e => {
    board.style.setProperty('--mx', (e.clientX / innerWidth - .5).toFixed(3));
    board.style.setProperty('--my', (e.clientY / innerHeight - .5).toFixed(3));
  }, { passive: true });

  /* ---------- copy email ---------- */
  const copy = $('#copy');
  const copyLabel = copy.querySelector('.label') || copy;
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(copy.dataset.email); copyLabel.textContent = 'Copied'; }
    catch (e) {
      const r = document.createRange(); r.selectNodeContents($('.email')); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      copyLabel.textContent = 'Selected, press Ctrl/Cmd + C';
    }
    setTimeout(() => copyLabel.textContent = 'Copy email', 2400);
  });
})();
