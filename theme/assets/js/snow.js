/* Новогодний снег и класс .is-ny для праздничного оформления (ёлка на первом экране — в style.css).
   Сам включается с 15 декабря по 15 января (по часам посетителя) — убирать после праздников не нужно.
   Не мешает: холст не ловит нажатия, при «уменьшении движения» снега нет, во скрытой вкладке и когда
   страница не в фокусе анимация стоит. На телефоне снежинок меньше. Белые снежинки с лёгкой голубой
   тенью видны и на белом фоне, и на чёрных блоках. */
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

  var W, H, dpr, flakes = [];
  var make = function (top) {
    var r = 1.5 + Math.random() * 2.8;                 // радиус 1,5–4,3 px
    return {
      x: Math.random() * W, y: top ? -10 : Math.random() * H,
      r: r, vy: 0.35 + r * 0.22 + Math.random() * 0.3,  // крупные падают чуть быстрее
      sway: Math.random() * Math.PI * 2, swaySpeed: 0.004 + Math.random() * 0.01, swayAmp: 0.3 + Math.random() * 0.6,
      a: 0.7 + Math.random() * 0.3
    };
  };
  var resize = function () {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var want = Math.round(Math.min(110, Math.max(35, W * H / 14000)));   // телефон ≈ 35–45, ноутбук ≈ 90–110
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
    ctx.clearRect(0, 0, W, H);
    ctx.shadowColor = 'rgba(70, 115, 175, .75)';
    ctx.shadowBlur = 5;
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      f.sway += f.swaySpeed * k;
      f.y += f.vy * k;
      f.x += Math.sin(f.sway) * f.swayAmp * k;
      if (f.y > H + 8) { flakes[i] = make(true); continue; }
      if (f.x < -8) f.x = W + 8; else if (f.x > W + 8) f.x = -8;
      ctx.globalAlpha = f.a;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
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
