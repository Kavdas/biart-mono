/* Преподаватели: лента карточек сама листается по одной, фильтр показывает одно направление, стрелки — вручную.
   Автопрокрутка стоит, пока на ленту навели курсор, трогают её или в ней фокус, когда блок вне экрана или вкладка
   скрыта; при «уменьшении движения» не включается. Без JS — обычная лента с горизонтальной прокруткой. */
(function () {
  var box = document.querySelector('.t-carousel');
  var track = box && box.querySelector('.t-track');
  if (!track) return;
  var cards = Array.prototype.slice.call(track.querySelectorAll('.t-card'));
  var section = box.closest('.teachers') || document.body;
  section.classList.add('has-t-carousel');

  var holdUntil = 0;
  var kick = function () { holdUntil = Date.now() + 7000; };
  var visible = function () { return cards.filter(function (c) { return !c.classList.contains('is-hidden'); }); };
  var step = function () {
    var v = visible();
    if (v.length < 2) return track.clientWidth;
    return v[1].offsetLeft - v[0].offsetLeft;
  };
  var atEnd = function () { return track.scrollLeft + track.clientWidth >= track.scrollWidth - 4; };
  var go = function (dir) {
    if (dir > 0 && atEnd()) { track.scrollTo({ left: 0, behavior: 'smooth' }); return; }
    if (dir < 0 && track.scrollLeft <= 4) { track.scrollTo({ left: track.scrollWidth, behavior: 'smooth' }); return; }
    track.scrollBy({ left: dir * step(), behavior: 'smooth' });
  };

  // Фильтр по направлению: ссылки #t-all / #t-music / #t-dance / #t-acting.
  var filterLinks = Array.prototype.slice.call(box.querySelectorAll('.t-filter a[href^="#t-"]'));
  var setFilter = function (key) {
    cards.forEach(function (c) { c.classList.toggle('is-hidden', key !== 'all' && !c.classList.contains('is-' + key)); });
    filterLinks.forEach(function (a) {
      var on = a.getAttribute('href') === '#t-' + key;
      a.parentNode.classList.toggle('is-on', on);
      a.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    track.scrollTo({ left: 0 });
  };
  filterLinks.forEach(function (a) {
    a.setAttribute('role', 'button');
    a.addEventListener('click', function (e) { e.preventDefault(); setFilter(a.getAttribute('href').slice(3)); kick(); });
  });
  setFilter('all');

  // Стрелки.
  var prev = box.querySelector('.t-prev a'), next = box.querySelector('.t-next a');
  [[prev, -1], [next, 1]].forEach(function (p) {
    if (!p[0]) return;
    p[0].setAttribute('role', 'button');
    p[0].setAttribute('aria-label', p[0].textContent.trim());
    p[0].addEventListener('click', function (e) { e.preventDefault(); go(p[1]); kick(); });
  });

  // Автопрокрутка.
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var hover = false, onScreen = false, shown = !document.hidden;
  track.addEventListener('pointerenter', function () { hover = true; });
  track.addEventListener('pointerleave', function () { hover = false; });
  ['pointerdown', 'wheel', 'touchstart', 'focusin', 'keydown'].forEach(function (ev) {
    track.addEventListener(ev, kick, { passive: true });
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (e) { onScreen = e[0].isIntersecting; }, { threshold: .3 }).observe(track);
  } else { onScreen = true; }
  document.addEventListener('visibilitychange', function () { shown = !document.hidden; });
  setInterval(function () {
    if (hover || !onScreen || !shown || Date.now() < holdUntil) return;
    if (track.scrollWidth <= track.clientWidth + 4) return;
    go(1);
  }, 3200);
})();
