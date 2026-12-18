/* Новогодний снег и класс .is-ny для праздничного оформления (ёлка на первом экране — в style.css).
   Сам включается с 15 декабря по 15 января (по часам посетителя) — убирать после праздников не нужно.
   Снежинки — шестилучевые кристаллы с веточками (как под микроскопом): несколько узоров рисуются один раз
   в маленькие картинки, потом только поворачиваются и падают — это дёшево даже на телефоне.
   Белый узор с тонкой голубой обводкой виден и на белом фоне, и на чёрных блоках.
   Не мешает: холст не ловит нажатия, при «уменьшении движения» снега нет, во скрытой вкладке анимация стоит. */
(function () {
  var d = new Date(), m = d.getMonth() + 1, day = d.getDate();
  var season = (m === 12 && day >= 15) || (m === 1 && day <= 15) || /[?&]snow=1/.test(location.search);
  if (!season || /[?&]snow=0/.test(location.search)) return;
  document.documentElement.classList.add('is-ny');  // праздничное оформление в CSS (ёлка на первом экране)
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var cv = document.createElement('canvas');
  cv.className = 'snow';
  cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:90';
  document.body.appendChild(cv);
  var ctx = cv.getContext('2d');
  if (!ctx) return;

  // ---- узоры снежинок -------------------------------------------------------------------------------
  // Один луч рисуется вдоль оси X, потом повторяется 6 раз через 60°. Веточки отходят под 60°, как у
  // настоящих кристаллов; на каждой веточке — свои мелкие «пёрышки», ближе к концу луча всё короче.
  var S = 160, R = S / 2 - 8, A = Math.PI / 3;
  var rnd = function (a, b) { return a + Math.random() * (b - a); };
  var twig = function (g, x, y, ang, len, depth) {          // веточка с пёрышками по обе стороны
    var ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len;
    g.moveTo(x, y); g.lineTo(ex, ey);
    if (depth > 0) {
      var k = Math.max(2, Math.round(len / 10));
      for (var i = 1; i <= k; i++) {
        var t = i / (k + 1), px = x + (ex - x) * t, py = y + (ey - y) * t, l = len * 0.36 * (1 - t * 0.7);
        twig(g, px, py, ang + A, l, depth - 1);
        twig(g, px, py, ang - A, l, depth - 1);
      }
    }
  };
  var pattern = function () {
    var p = { plate: Math.random() < 0.5 ? rnd(0.07, 0.12) : 0, branches: [], fern: rnd(5, 7) };
    var n = Math.round(rnd(2, 3));                           // 2–3 крупные ветви-«папоротника» на луче
    for (var i = 0; i < n; i++) {
      var t = 0.3 + (i + rnd(0.2, 0.8)) / n * 0.5;
      p.branches.push({ t: t, len: (1.08 - t) * rnd(0.45, 0.6) });
    }
    return p;
  };
  var drawArm = function (g, p) {
    g.moveTo(0, 0); g.lineTo(R, 0);
    // мелкие «пёрышки» вдоль всего луча, к концу короче
    var step = R / p.fern;
    for (var x = R * 0.14; x < R * 0.96; x += step) {
      var near = false;
      for (var j = 0; j < p.branches.length; j++) if (Math.abs(x - p.branches[j].t * R) < step * 0.6) near = true;
      if (near) continue;
      var l = R * (0.04 + 0.12 * (1 - x / R));
      twig(g, x, 0, A, l, 0); twig(g, x, 0, -A, l, 0);
    }
    for (var i = 0; i < p.branches.length; i++) {
      var b = p.branches[i];
      twig(g, b.t * R, 0, A, b.len * R, 1);
      twig(g, b.t * R, 0, -A, b.len * R, 1);
    }
  };
  var sprite = function () {
    var c = document.createElement('canvas');
    c.width = c.height = S;
    var g = c.getContext('2d');
    g.translate(S / 2, S / 2);
    g.lineCap = 'round'; g.lineJoin = 'round';
    var p = pattern();
    var path = function () {
      g.beginPath();
      for (var k = 0; k < 6; k++) { g.save(); g.rotate(k * A); drawArm(g, p); g.restore(); }
      if (p.plate) {                                         // шестиугольная пластинка в центре
        for (var j = 0; j <= 6; j++) {
          var a = j * A + A / 2, rr = p.plate * R / Math.cos(A / 2);
          if (j) g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
      }
    };
    path();
    g.strokeStyle = 'rgba(60, 100, 160, .5)'; g.lineWidth = 6; g.stroke();   // голубая обводка — видно на белом
    g.strokeStyle = '#ffffff'; g.lineWidth = 2.6; g.stroke();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(0, 0, 4, 0, Math.PI * 2); g.fill();
    return c;
  };
  var sprites = [];
  for (var s = 0; s < 8; s++) sprites.push(sprite());

  // ---- падение --------------------------------------------------------------------------------------
  var W, H, dpr, flakes = [];
  var make = function (top) {
    var r = rnd(7, 16);                                     // радиус 7–16 px: узор видно
    return {
      x: Math.random() * W, y: top ? -r * 2 : Math.random() * H,
      r: r, vy: 0.3 + r * 0.05 + Math.random() * 0.3,       // крупные падают чуть быстрее
      sway: Math.random() * Math.PI * 2, swaySpeed: 0.004 + Math.random() * 0.01, swayAmp: 0.3 + Math.random() * 0.6,
      rot: Math.random() * A, spin: (Math.random() - 0.5) * 0.012,
      img: sprites[(Math.random() * sprites.length) | 0],
      a: 0.75 + Math.random() * 0.25
    };
  };
  var resize = function () {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    var want = Math.round(Math.min(70, Math.max(22, W * H / 20000)));   // телефон ≈ 22, ноутбук ≈ 60–70
    while (flakes.length < want) flakes.push(make(false));
    flakes.length = want;
  };
  resize();
  var rt;
  window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(resize, 150); });

  var running = true, last = 0, raf = 0;
  var frame = function (t) {
    raf = 0;
    if (!running) return;
    var k = last ? Math.min((t - last) / 16.7, 3) : 1;  // одна скорость на 60 и 120 Гц
    last = t;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      f.sway += f.swaySpeed * k;
      f.y += f.vy * k;
      f.x += Math.sin(f.sway) * f.swayAmp * k;
      f.rot += f.spin * k;
      if (f.y > H + f.r * 2) { flakes[i] = make(true); continue; }
      if (f.x < -f.r * 2) f.x = W + f.r * 2; else if (f.x > W + f.r * 2) f.x = -f.r * 2;
      var c = Math.cos(f.rot) * dpr, sn = Math.sin(f.rot) * dpr;
      ctx.setTransform(c, sn, -sn, c, f.x * dpr, f.y * dpr);
      ctx.globalAlpha = f.a;
      ctx.drawImage(f.img, -f.r, -f.r, f.r * 2, f.r * 2);
    }
    raf = requestAnimationFrame(frame);
  };
  var start = function () { if (!raf && running) { last = 0; raf = requestAnimationFrame(frame); } };
  document.addEventListener('visibilitychange', function () {
    running = !document.hidden;
    if (running) start(); else { cancelAnimationFrame(raf); raf = 0; }
  });
  window.addEventListener('beforeprint', function () { cv.style.display = 'none'; });
  window.addEventListener('afterprint', function () { cv.style.display = ''; });
  start();
})();
