/* Таймер акции в полосе над шапкой: дни, часы, минуты, секунды до data-end (его ставит inc/promo.php).
   Когда срок вышел — полоса прячется, а «30 000 ₸» в тексте страницы становится «40 000 ₸», «90 000 ₸» — «120 000 ₸» (это же делает
   сайт при выводе; здесь — для страниц из кэша и статичного демо). Без JS остаётся текст акции без таймера.
   Когда полосу прокрутили за верх экрана, она выезжает и держится внизу экрана (.is-docked); на её прежнем
   месте остаётся пустое место той же высоты, чтобы страница не прыгала. Вернулись наверх — полоса снова над шапкой. */
(function () {
  var bars = document.querySelectorAll('.promo-bar');
  if (!bars.length) return;
  var kk = /^kk/i.test(document.documentElement.lang);
  var L = kk ? ['күн', 'сағ', 'мин', 'сек'] : ['дн', 'ч', 'мин', 'сек'];
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var NEW = { '30': '40', '90': '120' };                 // те же цены, что в inc/promo.php
  var RE = /(^|[^\d.,])(30|90)([\s\u00a0]000[\s\u00a0]*₸)/g;
  var reprice = function () {
    var w = document.createTreeWalker(document.querySelector('main') || document.body, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) if (RE.test(n.nodeValue)) { RE.lastIndex = 0; n.nodeValue = n.nodeValue.replace(RE, function (m, a, p, b) { return a + NEW[p] + b; }); }
  };

  Array.prototype.forEach.call(bars, function (bar) {
    var end = Date.parse(bar.getAttribute('data-end') || '2027-01-01T00:00:00+05:00');
    var out = bar.querySelector('.promo-timer');
    var wrap = bar.closest('.promo-wrap');
    var docked = false;
    var dock = function (on) {
      if (on === docked) return;
      docked = on;
      if (wrap) wrap.style.height = on ? wrap.offsetHeight + 'px' : '';   // держим место полосы наверху
      bar.classList.toggle('is-docked', on);
      document.body.classList.toggle('promo-docked', on);
      document.documentElement.style.setProperty('--promo-h', on ? bar.offsetHeight + 'px' : '0px');
    };
    var hide = function () { dock(false); (wrap || bar).style.display = 'none'; reprice(); };
    if (!end || !out) return;
    if (Date.now() >= end) { hide(); return; }

    var label = document.createElement('span');
    label.className = 'promo-label';
    label.textContent = out.textContent.trim().replace(/:$/, '') + ':';
    out.textContent = '';
    out.setAttribute('role', 'timer');
    out.appendChild(label);
    var cells = L.map(function (u) {
      var c = document.createElement('span'), n = document.createElement('b'), s = document.createElement('small');
      c.className = 'promo-n'; s.textContent = u;
      c.appendChild(n); c.appendChild(s); out.appendChild(c);
      return n;
    });

    var tick = function () {
      var left = Math.max(0, Math.floor((end - Date.now()) / 1000));
      if (!left) { hide(); return; }
      var v = [Math.floor(left / 86400), Math.floor(left / 3600) % 24, Math.floor(left / 60) % 60, left % 60];
      cells[0].textContent = v[0];
      for (var i = 1; i < 4; i++) cells[i].textContent = pad(v[i]);
      setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
    };
    tick();

    if (wrap && 'IntersectionObserver' in window) {
      new IntersectionObserver(function (e) {
        dock(!e[0].isIntersecting && e[0].boundingClientRect.top < 0);
      }).observe(wrap);
      var rt;
      window.addEventListener('resize', function () {   // другая ширина — другая высота полосы
        clearTimeout(rt);
        rt = setTimeout(function () { if (docked) { dock(false); dock(true); } }, 150);
      });
    }
  });
})();
