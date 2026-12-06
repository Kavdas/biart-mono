/* Преподаватели: бегущая лента. Копия карточек в конце дорожки даёт бесшовный круг (сдвиг на −50 %),
   длительность — по числу видимых карточек, чтобы скорость не зависела от фильтра. Лента стоит, пока на неё
   навели курсор или держат палец, когда блок вне экрана или вкладка скрыта. Если карточек меньше, чем ширина
   экрана, или включено «уменьшение движения» — лента не едет, её можно листать. Без JS — обычная прокрутка. */
(function () {
  var box = document.querySelector('.t-carousel');
  var track = box && box.querySelector('.t-track');
  if (!track) return;
  var cards = Array.prototype.slice.call(track.querySelectorAll('.t-card'));
  if (!cards.length) return;
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Фото ленты грузим заранее, когда блок ещё на ~1,5 экрана ниже: при бегущей ленте «ленивая» загрузка
  // не успевает, и карточки въезжают пустыми.
  var warm = function () {
    Array.prototype.forEach.call(track.querySelectorAll('img[loading="lazy"]'), function (im) { im.loading = 'eager'; });
  };
  if ('IntersectionObserver' in window) {
    var wo = new IntersectionObserver(function (e) {
      if (e[0].isIntersecting) { warm(); wo.disconnect(); }
    }, { rootMargin: '150% 0px' });
    wo.observe(box);
  } else { warm(); }

  // Копии карточек для бесшовного круга: скрыты от читалок, без alt и без ленивой загрузки в фоне.
  var clones = cards.map(function (c) {
    var k = c.cloneNode(true);
    k.setAttribute('aria-hidden', 'true');
    k.classList.add('is-clone');
    Array.prototype.forEach.call(k.querySelectorAll('img'), function (im) { im.alt = ''; });
    return k;
  });

  var key = 'all';
  var layout = function () {
    var match = function (c) { return key === 'all' || c.classList.contains('is-' + key); };
    cards.forEach(function (c) { c.classList.toggle('is-hidden', !match(c)); });
    var n = cards.filter(match).length;
    var cardW = cards.filter(match)[0];
    var wide = cardW ? n * (cardW.getBoundingClientRect().width + 20) : 0;
    var run = !still && n > 1 && wide > box.clientWidth;
    clones.forEach(function (k) {
      k.classList.toggle('is-hidden', !match(k));
      if (run && !k.parentNode) track.appendChild(k);
      if (!run && k.parentNode) k.parentNode.removeChild(k);
    });
    box.style.setProperty('--t-dur', n * 5 + 's');
    box.classList.toggle('is-running', run);
    // перезапуск анимации с начала после смены фильтра
    track.style.animation = 'none';
    void track.offsetWidth;
    track.style.animation = '';
    track.scrollLeft = 0;
  };

  // Фильтр по направлению: ссылки #t-all / #t-music / #t-dance / #t-acting.
  var scope = box.closest('section') || document;
  var links = Array.prototype.slice.call(scope.querySelectorAll('.t-filter a[href^="#t-"]'));
  var mark = function () {
    links.forEach(function (a) {
      var on = a.getAttribute('href') === '#t-' + key;
      a.parentNode.classList.toggle('is-on', on);
      a.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  };
  links.forEach(function (a) {
    a.setAttribute('role', 'button');
    a.addEventListener('click', function (e) { e.preventDefault(); key = a.getAttribute('href').slice(3); mark(); layout(); });
  });
  mark();
  layout();
  var t;
  window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(layout, 200); });

  // Пауза: палец на ленте, блок вне экрана, вкладка скрыта.
  var onScreen = true, shown = !document.hidden, touching = false, hold;
  var sync = function () { box.classList.toggle('is-paused', touching || !onScreen || !shown); };
  box.addEventListener('pointerdown', function () { touching = true; clearTimeout(hold); sync(); });
  ['pointerup', 'pointercancel'].forEach(function (ev) {
    box.addEventListener(ev, function () { clearTimeout(hold); hold = setTimeout(function () { touching = false; sync(); }, 1500); });
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (e) { onScreen = e[0].isIntersecting; sync(); }).observe(box);
  }
  document.addEventListener('visibilitychange', function () { shown = !document.hidden; sync(); });
})();
