// Тест V-57 приём данных (сервер Job, 17.12): orderPush — «Направления» (dirs, warn) и «Фасад» в «Детали»; cncLog t:'plan' → колонки «Модули», bump; run без operator/kind/side — предупреждение; boot — dirs, modPlan. node test/tv57_intake.js server/Code.gs
const { ctx, BOOK, props } = require('./mock.js'); const res = [];
const ck = (n, c, d) => { res.push(!!c); console.log((c ? 'OK   ' : 'FAIL ') + n, c ? '' : JSON.stringify(d)); };
const st = BOOK.insertSheet('Сотрудники'); st.appendRow(['id', 'имя', 'tg', 'tgid', 'роль', '', 'доступ']); st.appendRow(['s1', 'Дмитрий', '', '', 'руководитель', '', 'да']); st.appendRow(['s2', 'Гия', '', '', 'сборщик', '', 'да']);
const KB = 'a'.repeat(48), KS = 'b'.repeat(48); props['AK_' + KB] = 's1'; props['AK_' + KS] = 's2';
{ const S0 = BOOK.insertSheet('_'); const P = Object.getPrototypeOf(S0), g1 = P.getRange; P.getRange = function(...a){ const R = g1.apply(this, a); R.getValue = () => R.getValues()[0][0]; R.clearContent = () => { for (let i = 0; i < (a[2] || 1); i++) for (let j = 0; j < (a[3] || 1); j++) if (this.d[a[0] - 1 + i]) this.d[a[0] - 1 + i][a[1] - 1 + j] = ''; return R; }; return R; }; delete BOOK.s['_']; }
const Z = BOOK.insertSheet('Заказы'); const h = new Array(27).fill(''); h[0] = '№'; h[12] = 'Готовые плиты · korpus'; Z.appendRow(h);
const o = new Array(27).fill(''); o[0] = "'К 3001"; o[1] = 'Костя'; o[2] = 'Кухня'; o[3] = '%'; o[4] = 'Кухни, комоды'; o[5] = 10000; o[11] = 'в работе'; o[12] = 10000; Z.appendRow(o);
const M = BOOK.insertSheet('Модули'); M.appendRow(['Заказ', 'Группа', 'Модуль', 'Площадь', 'Источник']);
['Параметры', 'Операции', 'Отметки', 'Смены', 'Планы', 'Взятые задачи', 'Комплект', 'Заметки монтажа', 'Закупка', 'Доп. обработки', 'Задачи', 'Библиотека монтажа'].forEach(n => { const s = BOOK.insertSheet(n); s.appendRow(['h']); });
const call = b => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(b) }, parameter: {} }).t);
const push = (dirs, warn) => call({ action: 'orderPush', key: KB, mode: 'link', project: { id: 'P1' }, orders: [{ id: 'К 3001', dirs, warn, modules: [{ id: 'm1', code: 'М1', name: 'М1', group: 'korpus', area: 2, parts: [{ key: 'm1:L#0', group: 'korpus', area: 1 }, { key: 'm1:F#0', group: 'korpus', area: 1, front: true }] }] }] });
let r = push([{ dir: 'plity', cost: 3000.4, price: 8000.25, man: [] }, { dir: 'light', cost: 300, price: 1200, man: ['p7'] }, { dir: 'top', cost: 200, price: 800 }, { dir: 'stone', cost: 1, price: 1 }]);
ck('orderPush с dirs принят', r.ok, r);
const D = BOOK.s['Направления']; ck('лист «Направления»: 3 направления (stone отброшен), без округления', D && D.d.length === 4 && D.d[1][3] === 'plity' && D.d[1][5] === 8000.25 && D.d[2][6] === 'p7', D && D.d);
const PT = BOOK.s['Детали']; ck('«Детали»: колонка «Фасад», фасад помечен', PT.d[0][9] === 'Фасад' && PT.d.some(x => x[3] === 'm1:F#0' && x[9] === 'да') && PT.d.some(x => x[3] === 'm1:L#0' && x[9] === ''), PT.d);
{ const t=Date.now(); while(Date.now()-t<5); }
r = push([{ dir: 'plity', cost: 3000, price: 7000 }], 'Σ цен 7000 ≠ 10000');
ck('warn пишется строкой «warn»', D.d.some(x => x[3] === 'warn' && /7000/.test(x[7])), D.d.slice(-2));
const v0 = +props.VER || 0;
r = call({ action: 'cncLog', key: KS, events: [{ eid: 'pl-1', t: 'plan', order: 'К 3001', module: { id: 'm1', code: 'М1' }, ftSec: 120.5, millSec: 30, ftSecFront: 10, millSecFront: 5, edgeParts: 3, ts0: '2026-12-17 10:00:00', ver: 'v2' },
  { eid: 'pl-2', t: 'plan', order: 'К 3001', module: { id: 'mX' }, ftSec: 1 },
  { eid: 'run-1', t: 'run', op: 's2', ts0: '2026-12-17 10:05:00' }, { eid: 'run-2', t: 'run', op: 's2', kind: 'edge', part: 'm1:L', ts0: '2026-12-17 10:06:00', x: { src: 'mark' } }] });
ck('cncLog plan принят, план записан в «Модули»', r.ok && r.data.accepted === 4 && M.d[0][7] === 'План: сверление, с' && M.d.some(x => x[6] === 'm1' && x[7] === 120.5 && x[11] === 3), [r, M.d]);
ck('plan для неизвестного модуля — предупреждение', r.data.warnings.some(w => /pl-2.*нет модуля mX/.test(w)), r.data.warnings);
ck('run без kind и side — предупреждение; edge с side — без', r.data.warnings.some(w => /run-1.*kind/.test(w)) && r.data.warnings.some(w => /run-1.*side/.test(w)) && !r.data.warnings.some(w => /run-2/.test(w)), r.data.warnings);
ck('план поднимает счётчик изменений', (+props.VER || 0) > v0, [v0, props.VER]);
ck('в журнале plan: модуль строкой, данные в JSON', BOOK.s['Журнал станка'].d.some(x => x[1] === "'pl-1" && x[11] === "'m1" && /120.5/.test(x[32])), BOOK.s['Журнал станка'].d.find(x => x[1] === "'pl-1"));
call({ action: 'cncLog', key: KS, events: [{ eid: 'pl-3', t: 'plan', order: 'К 3001', module: { id: 'm1' }, ftSec: 99, ts0: '2026-12-17 11:00:00' }] });
ck('повтор plan заменяет', M.d.find(x => x[6] === 'm1')[7] === 99, M.d.find(x => x[6] === 'm1'));
r = call({ action: 'boot', key: KB });
ck('boot: dirs — последняя партия заказа', r.ok && r.data.dirs.length === 2 && r.data.dirs.some(x => x[1] === 'plity' && x[3] === 7000) && r.data.dirs.some(x => x[1] === 'warn'), r.ok ? r.data.dirs : r);
ck('boot: modPlan', r.ok && r.data.modPlan.length === 1 && r.data.modPlan[0][1] === 'm1' && r.data.modPlan[0][2] === 99, r.ok ? r.data.modPlan : r);
console.log('ИТОГ', res.filter(Boolean).length, '/', res.length); process.exit(res.every(Boolean) ? 0 : 1);
