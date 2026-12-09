/**
 * BIART — заявки на аренду Music Hall с сайта biart.kz → Google Таблица менеджера по аренде.
 *
 * Веб-приложение Apps Script: сайт отправляет POST (только формы аренды /arenda/ и /arenda-kz/), скрипт
 * дописывает строку в лист SHEET и, если задан NOTIFY_EMAIL, пишет письмо менеджеру.
 * Оформление листа и другие листы таблицы не трогает. Если листа нет — создаёт его с такой же шапкой.
 *
 * Колонки листа (как в таблице менеджера):
 *   A дата создания лида · B имя · C номер_телефона · D тип события · E желаемая дата для проведения события ·
 *   F комментарий · G стадия лида · H бронь и предпродажа
 * G и H заполняет менеджер; скрипт пишет туда только стадию по умолчанию (STAGE, можно оставить пустой).
 *
 * Развёртывание — см. crm/README.md.
 */
var SHEET = 'Arenda-Music-hall-ЛИДЫ ИЗ САЙТА';
var HEADERS = ['дата создания лида', 'имя', 'номер_телефона', 'тип события', 'желаемая дата для проведения события',
               'комментарий', 'стадия лида', 'бронь и предпродажа'];
var STAGE = '';  // например 'Новый' — тогда у каждой новой заявки сразу будет стадия
var MAX = {name: 60, phone: 22, event: 60, date: 12, message: 500};

function clean_(v, n) {
  // символы = + @ в начале ячейки Таблица приняла бы за формулу — убираем
  return String(v || '').replace(/[\u0000-\u001f\u007f<>=+@]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
}

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET);
  if (!sh) {
    sh = ss.insertSheet(SHEET);
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold').setBackground('#ffff00');
  }
  return sh;
}

/**
 * Лимиты: адрес веб-приложения публичный, поэтому заявки ограничены — не больше 40 за 10 минут со всех
 * посетителей и не больше одной с одного телефона за 10 минут. Токен (свойство скрипта TOKEN, тот же
 * в BIART_CRM_TOKEN сайта) отсекает ботов; при пустом TOKEN не проверяется.
 */
function allowed_(p) {
  var token = PropertiesService.getScriptProperties().getProperty('TOKEN') || '';
  if (token && String(p.token || '') !== token) return false;
  var cache = CacheService.getScriptCache();
  var total = Number(cache.get('rl:total') || 0);
  if (total >= 40) return false;
  var phoneKey = 'rl:' + String(p.phone || '').replace(/\D/g, '');
  if (cache.get(phoneKey)) return false;
  cache.put('rl:total', String(total + 1), 600);
  cache.put(phoneKey, '1', 600);
  return true;
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var p = (e && e.parameter) || {};
    if (p.website) return ContentService.createTextOutput('ok');          // ловушка для ботов
    if (p.source && p.source !== 'rent') return ContentService.createTextOutput('skip'); // сюда — только аренда
    if (!allowed_(p)) return ContentService.createTextOutput('limit');
    var name = clean_(p.name, MAX.name), phone = String(p.phone || '').replace(/[^\d+() -]/g, '').trim().slice(0, MAX.phone); // ячейка пишется с ' — формулой не станет
    if (name.length < 2 || phone.replace(/\D/g, '').length < 10) return ContentService.createTextOutput('bad');
    var comment = clean_(p.message, MAX.message);
    if (p.lang === 'kk') comment = (comment ? comment + ' ' : '') + '(казахская версия сайта)';
    var sh = sheet_();
    var d = clean_(p.date, MAX.date), m = d.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) d = m[3] + '.' + m[2] + '.' + m[1];                           // 2026-12-30 → 30.12.2026
    sh.appendRow([new Date(), name, "'" + phone, clean_(p.event, MAX.event), d ? "'" + d : '', comment, STAGE, '']);
    sh.getRange(sh.getLastRow(), 1).setNumberFormat('dd.mm.yyyy hh:mm');
    notify_(name, phone, clean_(p.event, MAX.event), d, comment);
    return ContentService.createTextOutput('ok');
  } finally {
    lock.releaseLock();
  }
}

/**
 * Письмо менеджеру о новой заявке. Адрес — свойство скрипта NOTIFY_EMAIL (можно несколько через запятую);
 * пусто — писем нет. Ошибка почты не мешает записи в таблицу.
 */
function notify_(name, phone, event, date, comment) {
  var to = PropertiesService.getScriptProperties().getProperty('NOTIFY_EMAIL') || '';
  if (!to) return;
  try {
    var body = ['Новая заявка на аренду Music Hall с сайта biart.kz', '', 'Имя: ' + name, 'Телефон: ' + phone,
      'Тип события: ' + (event || '—'), 'Желаемая дата: ' + (date || '—'), 'Комментарий: ' + (comment || '—'), '',
      'Таблица: ' + SpreadsheetApp.getActiveSpreadsheet().getUrl()].join('\n');
    MailApp.sendEmail(to, 'BIART аренда: заявка — ' + name, body);
  } catch (err) { /* письмо не ушло — строка в таблице уже есть */ }
}

/**
 * Проверка из редактора: выберите test и нажмите «Выполнить» — в лист добавится строка «ТЕСТ — удалить».
 * Заодно Google один раз спросит разрешения на таблицу и почту.
 */
function test() {
  doPost({parameter: {source: 'rent', name: 'ТЕСТ — удалить', phone: '+7 (700) 000-00-00', event: 'Концерт',
                      date: '2026-12-31', message: 'Проверка скрипта', lang: 'ru'}});
}
