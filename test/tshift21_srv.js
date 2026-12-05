// tshift21_srv: Akrix Job — SHIFT21 (05.12.2026), сервер в node-моке с подменой часов.
//  Смена без ввода времени; 20:00 вопрос «закрыть / +1…+6 ч» без звука, после ответа удаляется; робот: продлено до … / 21:00 / начата после 20:00 — 02:00; старые незакрытые — сразу.
//  node test/tshift21_srv.js [server/Code.gs]
const fs = require('fs'), path = require('path');
const GS = fs.readFileSync(process.argv[2] || path.join(__dirname, '../server/Code.gs'), 'utf8');
let res = []; const ck = (n, c, d) => { res.push(!!c); console.log((c ? 'OK   ' : 'FAIL ') + n, c ? '' : JSON.stringify(d === undefined ? '' : d)); };
let NOW = new Date(2026, 11, 5, 19, 0);
class FD extends Date { constructor(...a){ if (a.length) super(...a); else super(NOW.getTime()); } static now(){ return NOW.getTime(); } }
function Sheet(name){ this.name = name; this.d = []; }
Sheet.prototype = { appendRow(r){ this.d.push(r.slice()); }, deleteRow(i){ this.d.splice(i - 1, 1); }, setFrozenRows(){}, getLastRow(){ return this.d.length; }, getLastColumn(){ return Math.max(0, ...this.d.map(r => r.length)); },
  getRange(r, c, nr = 1, nc = 1){ const s = this; return {
    getValues(){ const o = []; for (let i = 0; i < nr; i++){ const row = []; for (let j = 0; j < nc; j++){ const v = (s.d[r - 1 + i] || [])[c - 1 + j] ?? ''; row.push(typeof v === 'string' ? v.replace(/^'/, '') : v); } o.push(row); } return o; },
    getDisplayValues(){ return this.getValues().map(x => x.map(v => String(v).replace(/^'/, ''))); },
    setValue(v){ (s.d[r - 1] = s.d[r - 1] || [])[c - 1] = v; }, setValues(V){ V.forEach((row, i) => row.forEach((v, j) => { (s.d[r - 1 + i] = s.d[r - 1 + i] || [])[c - 1 + j] = v; })); },
    setNumberFormat(){ return this; }, setFontWeight(){ return this; }, setBackground(){ return this; } }; } };
const BOOK = { s: {}, getSheetByName(n){ return this.s[n] || null; }, insertSheet(n){ return this.s[n] = new Sheet(n); } }, props = {}, TG = [];
const env = { Date: FD, SpreadsheetApp: { getActiveSpreadsheet: () => BOOK }, PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: k => { delete props[k]; } }) },
  LockService: { getScriptLock: () => ({ waitLock(){}, releaseLock(){}, tryLock(){ return true; } }) }, ContentService: { createTextOutput: t => ({ t, setMimeType(){ return this; } }), MimeType: { JSON: 1 } }, HtmlService: { createHtmlOutput: t => t },
  CacheService: { getScriptCache: () => ({ get: () => null, put(){}, remove(){} }) },
  Utilities: { formatDate: (d, tz, f) => { const z = n => String(n).padStart(2, '0'); return f.replace('yyyy', d.getFullYear()).replace('yy', String(d.getFullYear()).slice(2)).replace('MM', z(d.getMonth() + 1)).replace('dd', z(d.getDate())).replace('HH', z(d.getHours())).replace('mm', z(d.getMinutes())).replace('ss', z(d.getSeconds())); },
    getUuid: () => 'x', computeHmacSha256Signature: () => [], newBlob: () => ({ getBytes: () => [] }), sleep(){} },
  ScriptApp: { getProjectTriggers: () => [] }, Logger: { log(){} },
  UrlFetchApp: { fetch: (u, o) => { const m = u.split('/').pop(), p = JSON.parse(o.payload); TG.push({ m, p }); return { getContentText: () => JSON.stringify({ ok: true, result: { message_id: 100 + TG.length } }) }; } } };
const BOSSMSG = () => TG.filter(x => x.m === 'sendMessage' && x.p.chat_id === '901' && /робот/.test(x.p.text)).length;
const S = new Function(...Object.keys(env), GS + '\n;return { doPost, SH, remindClose, checkTimers, handleTg_ };')(...Object.values(env));
Object.values(S.SH).forEach(n => { if (!BOOK.s[n]) BOOK.insertSheet(n).appendRow(['h']); });
BOOK.s['Сотрудники'].d = [['id', 'имя', 'tg', 'tgid', 'роль', '', 'доступ', 'увед'], ['s1', 'Дмитрий', '', '901', 'руководитель', '', 'да', ''], ['s2', 'Гия', '', '902', 'сборщик', '', 'да', ''], ['s3', 'Ника', '', '903', 'сборщик', '', 'да', '']];
props['BOT_TOKEN'] = 'x'; props['WEBAPP_URL'] = 'https://x/exec'; [1, 2, 3].forEach(n => props['AK_' + String(n).repeat(48)] = 's' + n);
const api = (who, b) => JSON.parse(S.doPost({ postData: { contents: JSON.stringify(Object.assign({ key: String(who).repeat(48) }, b)) }, parameter: {} }).t);
const SH = () => BOOK.s['Смены'].d.slice(1).map(r => ({ d: String(r[0]).slice(0, 10), who: r[1], s: String(r[2]).replace(/^'/, ''), e: String(r[3] || '').replace(/^'/, ''), k: String(r[10] || '').replace(/^'/, ''), note: String(r[12] || '') }));
const row = (d, who, s) => BOOK.s['Смены'].d.push([d, who, "'" + s, '', '', 'не указан', '', '', '', '', '', "'" + s + '–']);
const at = (d, h, m) => { NOW = new Date(2026, 11, d, h, m); };
// старая незакрытая смена Чт 3 дек с 22:32 (Ника) и Гия на смене с 09:00 сегодня
row('2026-12-03', 's3', '22:32'); at(5, 9, 0); let r = api(2, { action: 'shiftStart', geo: '' }); ck('Гия: начал смену', r.ok, r);
at(5, 9, 5); S.checkTimers();
let n = SH().find(x => x.who === 's3');
ck('робот сразу закрыл старую смену Чт 3 дек (начата после 20:00 → 02:00), пометка «закрыл робот»', n.e === '02:00' && /робот/.test(n.note), n);
// закрыть сегодня без времени — «сейчас»
at(5, 12, 0); r = api(1, { action: 'shiftStart', geo: '' }); at(5, 15, 47); r = api(1, { action: 'shiftEnd' });
ck('закрытие без ввода времени — текущим временем 15:47', r.ok && r.data.at === '15:47', r);
// 20:00 — вопрос Гие без звука, кнопки
at(5, 20, 0); TG.length = 0; S.remindClose(); const q = TG.find(x => x.m === 'sendMessage' && x.p.chat_id === '902');
ck('20:00: вопрос «Закрыть сейчас / +1…+6 ч», без звука', q && q.p.disable_notification === true && JSON.stringify(q.p.reply_markup).includes('"sc"') && JSON.stringify(q.p.reply_markup).includes('sx:6'), q);
ck('кнопки «Работаю дальше» нет', q && !JSON.stringify(q.p).includes('Работаю дальше'));
// +2 ч из бота
TG.length = 0; S.handleTg_({ callback_query: { id: 'c1', from: { id: 902 }, data: 'sx:2', message: { chat: { id: 902 }, message_id: 101 } } });
n = SH().find(x => x.who === 's2');
ck('+2 ч → смена до 22:00 (колонка K)', n.k === '22:00', n);
ck('вопрос в боте удалён после ответа (не висит непрочитанным)', TG.some(x => x.m === 'deleteMessage' && x.p.chat_id === '902'), TG.map(x => x.m));
at(5, 21, 10); S.checkTimers(); ck('21:10 — продлённую до 22:00 не трогаем', !SH().find(x => x.who === 's2').e);
at(5, 22, 5); S.checkTimers(); n = SH().find(x => x.who === 's2'); ck('22:05 — робот закрыл в 22:00', n.e === '22:00' && /робот/.test(n.note), n);
// без ответа — 21:00
at(6, 9, 0); api(3, { action: 'shiftStart', geo: '' }); at(6, 20, 0); TG.length = 0; S.remindClose();
at(6, 21, 0); S.checkTimers(); n = SH().filter(x => x.who === 's3').pop(); ck('без ответа — робот закрыл в 21:00', n.e === '21:00', n);
ck('и удалил вопрос в боте', TG.some(x => x.m === 'deleteMessage' && x.p.chat_id === '903'));
// «Закрыть сейчас» из бота
at(7, 9, 0); api(2, { action: 'shiftStart', geo: '' }); at(7, 20, 0); S.remindClose(); at(7, 20, 12);
TG.length = 0; S.handleTg_({ callback_query: { id: 'c2', from: { id: 902 }, data: 'sc', message: { chat: { id: 902 }, message_id: 1 } } });
n = SH().filter(x => x.who === 's2').pop(); ck('«⏹ Закрыть сейчас» в боте → 20:12', n.e === '20:12', n);
ck('ответ в боте «✅ Смена закрыта в 20:12»', TG.some(x => x.m === 'answerCallbackQuery' && /20:12/.test(x.p.text)));
// начата после 20:00 — вопроса нет, закрытие в 02:00 следующего дня
at(8, 22, 32); api(3, { action: 'shiftStart', geo: '' }); at(8, 20 + 3, 0); TG.length = 0; S.remindClose();
ck('смена с 22:32 — вопрос в 20:00 не задаётся', !TG.some(x => x.p.chat_id === '903'));
at(9, 1, 50); S.checkTimers(); ck('01:50 — ещё открыта', !SH().filter(x => x.who === 's3').pop().e);
at(9, 2, 5); S.checkTimers(); n = SH().filter(x => x.who === 's3').pop(); ck('02:05 — закрыта в 02:00 (через полночь)', n.d === '2026-12-08' && n.e === '02:00', n);
// вчерашняя закрыта человеком после полуночи — «сейчас»
at(10, 21, 30); api(2, { action: 'shiftStart', geo: '' }); api(2, { action: 'shiftExt', h: 4 }); at(11, 0, 40);
r = api(2, { action: 'shiftEnd', date: '2026-12-10' }); ck('вчерашняя (продлена) закрыта в 00:40 — текущим временем, через полночь', r.ok && r.data.at === '00:40', r);
r = api(2, { action: 'shiftExt', h: 9 }); ck('продление >6 ч — отказ', !r.ok);
ck('руководителю сообщений о роботе нет', BOSSMSG() === 0);
ck('столбец M «Кто закрыл»: заголовок и «сам» у закрытых человеком', BOOK.s['Смены'].d[0][12] === 'Кто закрыл' && SH().some(x => x.note === 'сам'), BOOK.s['Смены'].d[0]);
console.log('ИТОГ', res.filter(Boolean).length, '/', res.length); process.exit(res.every(Boolean) ? 0 : 1);
