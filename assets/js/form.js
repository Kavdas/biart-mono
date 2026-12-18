/* Форма заявки («Возникли вопросы?», «Оставить заявку», аренда).
   После проверки полей: заявки на аренду зала — в Google Таблицу менеджера по аренде (data-crm), остальные —
   лидом в Битрикс24 через сайт (data-lead, если на хостинге задан вебхук). И открывается WhatsApp менеджера
   с уже написанным сообщением. */
(function () {
  // Откуда пришёл посетитель: UTM-метки рекламы и внешний сайт, с которого перешли. Запоминаем первый
  // заход на 30 дней (только в браузере посетителя), чтобы заявка, оставленная позже, сохранила источник.
  var UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  var origin = {};
  try {
    var saved = JSON.parse(localStorage.getItem('biart_origin') || 'null');
    if (saved && saved.t > Date.now() - 30 * 864e5) origin = saved;
    var qs = new URLSearchParams(location.search), fresh = {};
    UTM.forEach(function (k) { var v = qs.get(k); if (v) fresh[k] = v.slice(0, 100); });
    var ref = document.referrer && !/^https?:\/\/([^/]*\.)?biart\.kz/i.test(document.referrer) ? document.referrer.split('?')[0].slice(0, 120) : '';
    if (Object.keys(fresh).length || (ref && !origin.ref)) {
      origin = Object.keys(fresh).length ? fresh : origin;
      if (ref) origin.ref = ref;
      origin.t = Date.now();
      localStorage.setItem('biart_origin', JSON.stringify(origin));
    }
  } catch (e) { /* хранилище недоступно — источник возьмём только из текущего адреса */ }

  var forms = document.querySelectorAll('.biart-form');
  if (!forms.length) return;

  var MSG = {
    ru: {
      name: 'Введите имя (от 2 букв)', phone: 'Введите номер телефона полностью', consent: 'Нужно согласие на обработку данных',
      ok: 'Готово! Откроется WhatsApp — отправьте сообщение, и менеджер перезвонит.', link: 'Открыть WhatsApp',
      cm: 'Комментарий: ', src: 'Заявка с сайта BIART', kind: { ask: 'вопрос', lead: 'запись', rent: 'аренда' }, ev: 'Событие: ', date: 'Дата: ', guests: 'Гостей: ',
      hi: 'Здравствуйте! Меня зовут ', tel: 'Телефон: ', age: 'Возраст: ', dir: 'Направление: ', q: 'Вопрос: ', end: 'Прошу перезвонить.'
    },
    kk: {
      name: 'Атыңызды енгізіңіз (кемінде 2 әріп)', phone: 'Телефон нөмірін толық енгізіңіз', consent: 'Деректерді өңдеуге келісім қажет',
      ok: 'Дайын! WhatsApp ашылады — хабарламаны жіберіңіз, менеджер қоңырау шалады.', link: 'WhatsApp ашу',
      cm: 'Түсініктеме: ', src: 'BIART сайтынан өтінім', kind: { ask: 'сұрақ', lead: 'жазылу', rent: 'жалға алу' }, ev: 'Іс-шара: ', date: 'Күні: ', guests: 'Қонақ: ',
      hi: 'Сәлеметсіз бе! Менің атым ', tel: 'Телефон: ', age: 'Жасы: ', dir: 'Бағыт: ', q: 'Сұрақ: ', end: 'Қоңырау шалуыңызды сұраймын.'
    }
  };

  // служебные символы и лишние пробелы вычищаем: текст уходит в ссылку
  var clean = function (v, max) { return String(v || '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max); };

  var digitsOf = function (v) { return String(v || '').replace(/\D/g, ''); };
  var fmtPhone = function (v) {
    var d = digitsOf(v);
    if (!d) return '';
    if (d.charAt(0) === '8') d = '7' + d.slice(1);
    if (d.charAt(0) !== '7') return '+' + d.slice(0, 15);        // иностранный номер — без маски
    d = d.slice(0, 11);
    var out = '+7';
    if (d.length > 1) out += ' (' + d.slice(1, 4);
    if (d.length >= 4) out += ')';
    if (d.length > 4) out += ' ' + d.slice(4, 7);
    if (d.length > 7) out += '-' + d.slice(7, 9);
    if (d.length > 9) out += '-' + d.slice(9, 11);
    return out;
  };

  forms.forEach(function (form) {
    var lang = form.getAttribute('data-lang') === 'kk' ? 'kk' : 'ru';
    var m = MSG[lang];
    var wa = String(form.getAttribute('data-wa') || '').replace(/\D/g, '');
    var f = form.elements;
    var status = form.querySelector('.bf-status');
    var btn = form.querySelector('.bf-submit');

    var setErr = function (el, text) {
      var box = el.closest('.bf-field, .bf-consent-wrap');
      var out = box && box.querySelector('.bf-error');
      if (out) out.textContent = text || '';
      el.setAttribute('aria-invalid', text ? 'true' : 'false');
      if (box) box.classList.toggle('has-error', !!text);
    };
    var validate = function () {
      var ok = true, first = null;
      var check = function (el, bad, text) {
        setErr(el, bad ? text : '');
        if (bad) { ok = false; if (!first) first = el; }
      };
      var name = clean(f.name.value, 60);
      check(f.name, name.length < 2 || /^[\d\s+()-]+$/.test(name), m.name);
      var d = digitsOf(f.phone.value);
      check(f.phone, d.length < 10 || d.length > 15 || (d.charAt(0) === '7' && d.length !== 11), m.phone);
      check(f.consent, !f.consent.checked, m.consent);
      if (first) first.focus();
      return ok;
    };

    // дата события — не раньше сегодняшнего дня
    if (f.date && f.date.type === 'date') f.date.min = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

    f.phone.addEventListener('input', function () {
      var pos = f.phone.selectionStart, atEnd = pos === f.phone.value.length;
      f.phone.value = fmtPhone(f.phone.value);
      if (atEnd) f.phone.setSelectionRange(f.phone.value.length, f.phone.value.length);
    });
    ['name', 'phone', 'consent'].forEach(function (k) {
      f[k].addEventListener('input', function () { setErr(f[k], ''); });
      f[k].addEventListener('change', function () { setErr(f[k], ''); });
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      status.textContent = '';
      if (!validate()) return;

      // honeypot: бот заполнил скрытое поле — молча выходим
      if (f.website && f.website.value) return;
      var variant = form.getAttribute('data-variant') || 'ask';
      var page = (document.title || '').split('—')[0].trim() || location.pathname;
      var parts = [m.src + ' · ' + (m.kind[variant] || '') + ' (' + page + ').', m.hi + clean(f.name.value, 60) + '.', m.tel + fmtPhone(f.phone.value) + '.'];
      if (f.event && f.event.value) parts.push(m.ev + clean(f.event.value, 60) + '.');
      if (f.date && f.date.value) parts.push(m.date + clean(f.date.value, 12) + '.');
      if (f.guests && f.guests.value) parts.push(m.guests + clean(f.guests.value, 6) + '.');
      if (f.age && f.age.value) parts.push(m.age + clean(f.age.value, 40) + '.');
      if (f.direction && f.direction.value) parts.push(m.dir + clean(f.direction.value, 60) + '.');
      var q = clean(f.message.value, 500);
      if (q) parts.push((variant === 'ask' ? m.q : m.cm) + q);
      parts.push(m.end);
      // Аренда зала → Google Таблица менеджера по аренде (Apps Script, адрес задаётся в wp-config).
      // Остальные заявки идут в Битрикс24 (ниже). Ошибка таблицы не мешает WhatsApp.
      var crm = form.getAttribute('data-crm');
      if (variant === 'rent' && crm && /^https:\/\/script\.google\.com\//.test(crm) && window.fetch) {
        var body = new URLSearchParams({
          source: variant, page: location.pathname, name: clean(f.name.value, 60), phone: fmtPhone(f.phone.value),
          event: f.event ? clean(f.event.value, 60) : '', date: f.date ? clean(f.date.value, 12) : '', guests: f.guests ? clean(f.guests.value, 6) : '',
          age: f.age ? clean(f.age.value, 40) : '', direction: f.direction ? clean(f.direction.value, 60) : '', message: q, lang: lang,
          token: form.getAttribute('data-crm-token') || ''
        });
        try { fetch(crm, { method: 'POST', mode: 'no-cors', body: body, keepalive: true }).catch(function () {}); } catch (e) { /* таблица недоступна — заявка всё равно уйдёт в WhatsApp */ }
      }
      // Битрикс24: лид с источником «Веб-сайт». Ключ вебхука живёт только на сервере, сюда приходит адрес сайта.
      var lead = form.getAttribute('data-lead');
      if (variant !== 'rent' && lead && window.fetch) {
        var lb = new URLSearchParams({
          source: variant, page: location.pathname, name: clean(f.name.value, 60), phone: fmtPhone(f.phone.value),
          event: f.event ? clean(f.event.value, 60) : '', date: f.date ? clean(f.date.value, 12) : '',
          age: f.age ? clean(f.age.value, 40) : '', direction: f.direction ? clean(f.direction.value, 60) : '', message: q, lang: lang,
          ref: origin.ref || '', website: f.website ? f.website.value : ''
        });
        UTM.forEach(function (k) { if (origin[k]) lb.set(k, origin[k]); });
        try { fetch(lead, { method: 'POST', body: lb, keepalive: true, credentials: 'same-origin' }).catch(function () {}); } catch (e) { /* Битрикс недоступен — заявка всё равно уйдёт в WhatsApp */ }
      }
      var url = 'https://wa.me/' + wa + '?text=' + encodeURIComponent(parts.join(' '));

      // ссылка-кнопка надёжнее window.open: с 'noopener' он всегда возвращает null и блокировку не определить
      var a = document.createElement('a');
      a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = m.link;
      a.style.display = 'none';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      status.textContent = m.ok + ' ';
      var again = document.createElement('a');          // если браузер не открыл вкладку сам
      again.href = url; again.target = '_blank'; again.rel = 'noopener noreferrer'; again.textContent = m.link;
      status.appendChild(again);
      btn.disabled = true;
      setTimeout(function () { btn.disabled = false; }, 4000);
      form.reset();
    });
  });
})();
