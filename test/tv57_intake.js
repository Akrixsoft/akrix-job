// Тест V-57 приём данных (сервер Job, 17.12): orderPush — «Направления» (dirs, warn) и «Фасад» в «Детали»; cncLog t:'mst' → лист «Присадка модулей», bump; run без operator/kind/side — предупреждение; boot — dirs, mst. node test/tv57_intake.js server/Code.gs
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
let r = push([{ dir: 'plity', cost: 3000.4, price: 8000.25, man: [] }, { dir: 'light', cost: 300, price: 1200, man: ['p7'] }, { dir: 'top', cost: 200, price: 800 }, { dir: 'alu', cost: 100, price: 300, n: 4 }, { dir: 'stone', cost: 1, price: 1 }]);
ck('orderPush с dirs принят', r.ok, r);
const D = BOOK.s['Направления']; ck('лист «Направления»: 4 направления (алюминий с шт) (stone отброшен), без округления', D && D.d.length === 5 && D.d[4][8] === 4 && D.d[1][3] === 'plity' && D.d[1][5] === 8000.25 && D.d[2][6] === 'p7', D && D.d);
const PT = BOOK.s['Детали']; ck('«Детали»: колонка «Фасад», фасад помечен', PT.d[0][9] === 'Фасад' && PT.d.some(x => x[3] === 'm1:F#0' && x[9] === 'да') && PT.d.some(x => x[3] === 'm1:L#0' && x[9] === ''), PT.d);
{ const t=Date.now(); while(Date.now()-t<5); }
r = push([{ dir: 'plity', cost: 3000, price: 7000 }], 'Σ цен 7000 ≠ 10000');
ck('warn пишется строкой «warn»', D.d.some(x => x[3] === 'warn' && /7000/.test(x[7])), D.d.slice(-2));
const v0 = +props.VER || 0;
r = call({ action: 'cncLog', key: KS, events: [{ eid: 'ms-1', t: 'mst', order: 'К 3001', project: 'P1', module: { id: 'sp~m1' }, drill: { n: 4, done: 4, by: { s2: 4 } }, mill: { n: 2, done: 1, by: { s2: 1 } }, edge: { n: 0, done: 0 }, ts0: '2026-12-18 10:00:00' },
  { eid: 'ms-2', t: 'mst', module: { id: 'm1' } },
  { eid: 'run-1', t: 'run', op: 's2', ts0: '2026-12-17 10:05:00' }, { eid: 'run-2', t: 'run', op: 's2', kind: 'edge', part: 'm1:L', ts0: '2026-12-17 10:06:00', x: { src: 'mark' } }] });
const MS = BOOK.s['Присадка модулей'];
ck('cncLog mst принят, лист «Присадка модулей»: sp~ снят, статусы читаемые', r.ok && r.data.accepted === 4 && MS && MS.d.length === 2 && MS.d[1][2] === "'m1" && MS.d[1][4] === 'full 4' && MS.d[1][5] === 'part 1/2' && MS.d[1][6] === '—' && MS.d[1][7] === 7 && JSON.parse(MS.d[1][8]).w.mill === 0.429 && JSON.parse(MS.d[1][8]).mill.pct === 50, [r, MS && MS.d]);
ck('mst без заказа — предупреждение', r.data.warnings.some(w => /ms-2.*без заказа/.test(w)), r.data.warnings);
ck('run без kind и side — предупреждение; edge без side — без', r.data.warnings.some(w => /run-1.*kind/.test(w)) && r.data.warnings.some(w => /run-1.*side/.test(w)) && !r.data.warnings.some(w => /run-2/.test(w)), r.data.warnings);
ck('mst поднимает счётчик изменений', (+props.VER || 0) > v0, [v0, props.VER]);
ck('в журнале mst: модуль строкой, данные в JSON', BOOK.s['Журнал станка'].d.some(x => x[1] === "'ms-1" && /"n":4/.test(x[32])), BOOK.s['Журнал станка'].d.find(x => x[1] === "'ms-1"));
call({ action: 'cncLog', key: KS, events: [{ eid: 'ms-3', t: 'mst', order: 'К 3001', module: { id: 'm1' }, drill: { n: 4, done: 4, by: { s2: 4 } }, mill: { n: 2, done: 2, by: { s2: 1, s1: 1 } }, ts0: '2026-12-18 11:00:00' },
  { eid: 'ms-5', t: 'mst', order: 'К 3001', module: { id: 'm2' }, drill: { n: 4, done: 0 }, mill: { n: 2, done: 0 }, w: { drill: .4, mill: .6, edge: 0 }, wSum: 12.5, normH: 1.2, ts0: '2026-12-18 11:00:00' },
  { eid: 'ms-4', t: 'mst', order: 'К 3001', module: { id: 'pl7' }, free: true, drill: { n: 2, done: 0 }, ts0: '2026-12-18 11:00:00' }] });
r = call({ action: 'orderPush', key: KB, mode: 'link', project: { id: 'P1' }, orders: [{ id: 'К 3001', proc: [{ op: 'Паз LED', dir: 'light', sec: 120, price: 30, pay: { pris: 1 } }, { op: 'Вырез мойки', dir: 'plity', sec: 300, min: 5, price: 80 }, { op: 'Кривой', dir: 'plity', sec: 10, price: 5, pay: { pris: .5 } }, { op: 'Ноль', price: 0 }], modules: [{ id: 'm1', code: 'М1', name: 'М1', group: 'korpus', area: 2, parts: [{ key: 'm1:L#0', group: 'korpus', area: 1 }] }] }] });
const PR = BOOK.s['Доплаты'];
ck('V-58: proc → «Доплаты»: 3 строки (нулевая отброшена), без pay — без предупреждения, Σ долей ≠ 1 — предупреждение, минуты станка', r.ok && PR && PR.d.length === 4 && PR.d[2][5] === 80 && PR.d[2][6] === '{}' && PR.d[2][7] === '' && PR.d[2][8] === 5 && PR.d[1][8] === 2 && PR.d[3][7] === 'Σ долей 0.5 ≠ 1' && PR.d[1][7] === '', PR && PR.d);
r = call({ action: 'orderPush', key: KB, mode: 'link', project: { id: 'P1' }, orders: [{ id: 'К 3001', modules: [{ id: 'm1', code: 'М1', name: 'М1', group: 'korpus', area: 2, minDrill: 12.5, minMill: 3, nEdge: 4, parts: [{ key: 'm1:L#0', group: 'korpus', area: 1 }] }] }] });
r = call({ action: 'orderPush', key: KB, mode: 'link', project: { id: 'P1' }, orders: [{ id: 'К 3001', dirs: [{ dir: 'plity', cost: 1, price: 8000 }], free: { minDrill: 10.56, minMill: 0, nEdge: 12 }, modules: [{ id: 'm1', code: 'М1', name: 'М1', group: 'korpus', area: 2, minDrill: 12.5, minMill: 3, nEdge: 4, parts: [{ key: 'm1:L#0', group: 'korpus', area: 1 }] }] }] });
ck('v1593: free → «Направления» строка free (сверление, фрезеровка, торцевая)', D.d.some(x => x[3] === 'free' && x[4] === 10.56 && x[8] === 12), D.d.slice(-2));
ck('v1593: минуты станка модуля → «Модули» H:J', r.ok && M.d[0][7] === 'Сверление, мин' && M.d.some(x => x[6] === 'm1' && x[7] === 12.5 && x[8] === 3 && x[9] === 4), M.d);
r = call({ action: 'boot', key: KB });
ck('boot: proc — доплаты заказа', r.ok && r.data.proc.length === 3 && r.data.proc.some(x => x[1] === 'Вырез мойки' && x[7] === 5), r.ok ? r.data.proc : r);
ck('boot: modTime', r.ok && r.data.modTime.some(x => x[1] === 'm1' && x[2] === 12.5 && x[4] === 4), r.ok ? r.data.modTime : r);
ck('boot: dirs — последняя партия заказа', r.ok && r.data.dirs.some(x => x[1] === 'plity' && x[3] === 8000) && r.data.dirs.some(x => x[1] === 'free' && x[6] === 12), r.ok ? r.data.dirs : r);
ck('boot: mst — готовые w / wSum / normH от Drilling берутся как есть', r.ok && r.data.mst.some(x => x[1] === 'm2' && x[3].w.mill === .6 && x[3].wSum === 12.5 && x[3].normH === 1.2 && x[3].wSrc === 'drilling') && r.data.mst.some(x => x[1] === 'm1' && x[3].wSrc === 'job'), r.ok ? r.data.mst : r);
ck('boot: mst — последнее по модулю, free отдельно', r.ok && r.data.mst.length === 3 && r.data.mst.some(x => x[1] === 'm1' && x[3].mill.st === 'full' && x[3].mill.by.s1 === 1) && r.data.mst.some(x => x[1] === 'pl7' && x[3].free && x[3].drill.st === 'none' && x[3].wSum === 2), r.ok ? r.data.mst : r);
console.log('ИТОГ', res.filter(Boolean).length, '/', res.length); process.exit(res.every(Boolean) ? 0 : 1);
