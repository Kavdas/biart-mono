/* Таймер акции в полосе над шапкой: дни, часы, минуты, секунды до data-end (его ставит inc/promo.php).
   Когда срок вышел — полоса прячется, а «30 000 ₸» в тексте страницы становится «40 000 ₸», «90 000 ₸» — «120 000 ₸» (это же делает
   сайт при выводе; здесь — для страниц из кэша и статичного демо). Без JS остаётся текст акции без таймера. */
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
    var hide = function () { (bar.closest('.promo-wrap') || bar).style.display = 'none'; reprice(); };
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
  });
})();
