/* =====================================================================
   Akrix Job — серверная часть (Google Apps Script, привязан к таблице «Akrix Job — база»)
   Вставить целиком в Расширения → Apps Script → Code.gs
   Токен бота: Настройки проекта → Свойства скрипта → BOT_TOKEN
   ===================================================================== */

/* ============ BLOCK: CONFIG ============ */
const APP_URL = 'https://akrixsoft.github.io/akrix-job/';   // адрес мини-приложения (GitHub Pages)
const TZ = 'Asia/Tbilisi';
const SH = { params:'Параметры', staff:'Сотрудники', orders:'Заказы', extras:'Доп. обработки', modules:'Модули', tasks:'Задачи',
  ops:'Операции', lib:'Библиотека монтажа', shifts:'Смены', marks:'Отметки', plans:'Планы', takes:'Взятые задачи', kit:'Комплект', notes:'Заметки монтажа', buy:'Закупка', buyCat:'Справочник закупки', time:'Время', skills:'Навыки', pays:'Выплаты', skillLog:'Навыки — история', fix:'Доделки', drill:'Станок — журнал', parts:'Детали' , opgrp:'Группы операций' };
const ORD = { id:0, client:1, product:2, sys:3, kind:4, cost:5, term:6, ship:7, ceh:8, done:9, team:10, status:11, mat0:12, matN:21, off:21, mountAt:22, prisManual:23, master:24, shopPct:25 };
const BOSS_ROLES = ['руководитель', 'администратор'];   // полный доступ: заказы, фонд, люди, закупка

function book_(){ return SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET_ID')); }
function sh_(name){ return book_().getSheetByName(name); }
function appUrl_(){ const u = PropertiesService.getScriptProperties().getProperty('WEBAPP_URL'); if (!u) throw new Error('Добавьте свойство скрипта WEBAPP_URL — адрес веб-приложения (…/exec)'); return APP_URL + '?api=' + encodeURIComponent(u.trim()); }
function token_(){ return PropertiesService.getScriptProperties().getProperty('BOT_TOKEN') || ''; }

/* ============ BLOCK: SHEET HELPERS ============ */
function cell_(v){ // Date → строка; время (1899) → ЧЧ:ММ
  if (Object.prototype.toString.call(v) === '[object Date]'){ if (v.getFullYear() < 1901) return Utilities.formatDate(v, TZ, 'HH:mm'); return Utilities.formatDate(v, TZ, 'yyyy-MM-dd HH:mm'); }
  return v;
}
/* ===== BLOCK: RD-CACHE (29.11) — чтение листов в запросах только для чтения (boot, projGet …) — из кэша скрипта, пока никто ничего не записал:
   ключ — счётчик изменений VER (любая запись +1; правка таблицы руками — onEdit +1), срок 10 мин; значение > 100 КБ — частями. В записях кэш не используется. ===== */
let RD_ON = false, RD_VER = 0, RD_ST = { h: 0, m: 0 };
function rdGet_(k){ try { const ca = CacheService.getScriptCache(); if (typeof ca.getAll !== 'function') return null; const h = ca.get(k); if (h == null) return null;
    const ks = []; for (let i = 0; i < +h; i++) ks.push(k + '#' + i); const m = ca.getAll(ks); let t = ''; for (const x of ks){ if (m[x] == null) return null; t += m[x]; } return JSON.parse(t); } catch (e) { return null; } }
function rdPut_(k, v){ try { const ca = CacheService.getScriptCache(); if (typeof ca.putAll !== 'function') return; const t = JSON.stringify(v), N = 40000, o = {}; let n = 0;
    for (let i = 0; i < t.length; i += N) o[k + '#' + (n++)] = t.slice(i, i + N); if (n > 200) return; o[k] = String(n); ca.putAll(o, 600); } catch (e) {} }
function onEdit(e){ try { bump_(); } catch (x) {} }   /* правка таблицы руками — данные у всех перечитаются, кэш чтения устарел */
/* ===== END BLOCK: RD-CACHE ===== */
function read_(name, firstRow, cols){ // строки с номером строки в конце
  if (RD_ON){ const k = 'rd|' + RD_VER + '|' + name + '|' + firstRow + '|' + (cols || ''), c = rdGet_(k); if (c){ RD_ST.h++; return c; } RD_ST.m++; RD_ON = false; let r; try { r = read_(name, firstRow, cols); } finally { RD_ON = true; } rdPut_(k, r); return r; }
  const s = sh_(name), last = s.getLastRow(); if (last < firstRow) return [];
  const w = cols || s.getLastColumn();
  return s.getRange(firstRow, 1, last - firstRow + 1, w).getValues()
    .map((r, i) => r.map(cell_).concat([firstRow + i]))
    .filter(r => r.slice(0, -1).some(x => x !== '' && x !== null) && !String(r[0]).startsWith('пример'));
}
function append_(name, row){ const s = sh_(name); s.appendRow(row); return s.getLastRow(); }
function now_(){ return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'); }
function today_(){ return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function hm_(){ return Utilities.formatDate(new Date(), TZ, 'HH:mm'); }
function utc_(iso){ const p = String(iso).slice(0, 10).split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2])); }
function addDays_(iso, n){ const d = utc_(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function dayDiff_(a, b){ return Math.round((utc_(a) - utc_(b)) / 864e5); }
function findOrderRow_(id){ const s = sh_(SH.orders), v = s.getRange(1, 1, s.getLastRow(), 1).getDisplayValues();
  for (let i = 1; i < v.length; i++) if (String(v[i][0]).trim() === String(id).trim()) return i + 1; throw new Error('Заказ не найден: ' + id); }   // AUD 30.11: с 2-й строки (id уникальны, образец не совпадёт)

/* ============ BLOCK: PARAMS ============ */
function params_(){
  const v = sh_(SH.params).getRange('A2:B40').getValues(), m = {};
  v.forEach(r => { if (r[0]) m[String(r[0]).trim()] = cell_(r[1]); });
  const g = (label, def) => { const k = Object.keys(m).find(x => x.indexOf(label) === 0); return k !== undefined && m[k] !== '' ? m[k] : def; };
  return { rateH: +g('Ставка нормо-часа', 15), prisAuto: +g('Присадка по выгрузке', 70), prisManualAdd: 100 - +g('Присадка по выгрузке', 70),   // ручная = 100% пула
    planTo: String(g('Крайний срок плана', '18:00')), remindPlan: String(g('Напоминания бота о плане', '16:00, 17:30')),
    remindClose: String(g('Напоминание закрыть', '20:00')), remindMorning: String(g('Напоминание о незакрытой', '08:00')), remindBuy: String(g('Напоминание о закупке', '09:30')), lagMaster: String(g('Отставание заказа — писать мастеру', 'нет')), hoursDay: +g('Часов в рабочем дне', 8), dayOff: String(g('Выходной день', 'воскресенье')),
    helperRate: +g('Ставка помощника', 9), korpusOther: +g('Ставка корпуса «Прочее»', 25), shopDefault: +g('Сборка в цеху по умолчанию', 50), botName: String(g('Имя бота', '')),
    modPayFrom: String(g('Оплата по модулям с', '')).slice(0, 10), loadFrom: String(g('Погрузка и доставка с', '')).slice(0, 10),   // T-68: с этой даты — операция «Погрузка и доставка» (пусто — 10.12.2026)
    rulesNew: String(g('Новые правила оплаты', '')).trim(), rulesOld: String(g('Старые правила: заказы', '')),   /* V-57/V-58 переключатель (R&D 19.12): «новые заказы» | «все»; список заказов на старых правилах */
    rateCnc: { drill: +g('Ставка присадки', 20) || 20, mill: +g('Ставка ЧПУ: фрезеровка', 30) || 30, edge: +g('Ставка ЧПУ: торцевая', 20) || 20 },   /* V-57: ставки часа станка */
    rateOp: { pris: +g('Ставка присадки', 0) || 0, sborka: +g('Ставка сборки', 0) || 0, mont: +g('Ставка монтажа', 0) || 0, pogr: +g('Ставка погрузки и доставки', 0) || 0 } };   // норма ₾/ч по операциям (11.12), пусто — «Ставка нормо-часа»
}

/* ============ BLOCK: AUTH (подпись Telegram initData) ============ */
function hex_(bytes){ return bytes.map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join(''); }
function verify_(init){
  if (!init) throw new Error('Откройте приложение из Telegram');
  const p = {}; String(init).split('&').forEach(kv => { const i = kv.indexOf('='); p[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1)); });
  const hash = p.hash; delete p.hash;
  const dcs = Object.keys(p).sort().map(k => k + '=' + p[k]).join('\n');
  const secret = Utilities.computeHmacSha256Signature(token_(), 'WebAppData');
  const sig = hex_(Utilities.computeHmacSha256Signature(Utilities.newBlob(dcs).getBytes(), secret));
  if (sig !== hash) throw new Error('Подпись Telegram не сошлась');
  if (Date.now() / 1000 - Number(p.auth_date) > 7 * 86400) throw new Error('Сессия устарела — переоткройте приложение');
  return JSON.parse(p.user);
}
function whoAmI_(tgUser){
  const s = sh_(SH.staff), rows = read_(SH.staff, 2, 7);
  const un = String(tgUser.username || '').toLowerCase();
  const r = rows.find(x => String(x[3]) === String(tgUser.id)) || rows.find(x => un && String(x[2]).replace('@', '').trim().toLowerCase() === un);
  if (!r || String(r[6]).trim() === 'нет') throw new Error('Нет доступа. Попросите руководителя добавить @' + (tgUser.username || tgUser.id) + ' в лист «Сотрудники»');
  if (String(r[3]) !== String(tgUser.id)) s.getRange(r[7], 4).setValue(String(tgUser.id));
  return { id: String(r[0]), name: String(r[1]), boss: BOSS_ROLES.indexOf(String(r[4]).trim()) >= 0, role: String(r[4]).trim() };
}

/* ============ BLOCK: ANDROID KEY — вход из Android-приложения: код из Telegram (10 мин) → постоянный ключ (свойство AK_<ключ> = id) ============ */
function whoByKey_(key){ const pr = PropertiesService.getScriptProperties(), id = /^[a-f0-9]{48}$/.test(String(key)) ? pr.getProperty('AK_' + key) : null;
  const r = id && read_(SH.staff, 2, 7).find(x => String(x[0]) === id);
  if (!r || String(r[6]).trim() === 'нет') throw new Error('Телефон не подключён — получи новый код в Akrix Job');
  return { id: String(r[0]), name: String(r[1]), boss: BOSS_ROLES.indexOf(String(r[4]).trim()) >= 0, role: String(r[4]).trim(), viaKey: true }; }
function pair_(code){ const pr = PropertiesService.getScriptProperties(), lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { const f = JSON.parse(pr.getProperty('PAIRFAIL') || '{"n":0,"t":0}'); if (Date.now() - f.t > 6e5){ f.n = 0; f.t = Date.now(); }
    if (f.n >= 20) throw new Error('Слишком много попыток — подожди 10 минут');
    const c = String(code || '').replace(/\D/g, ''), v = c.length === 6 ? JSON.parse(pr.getProperty('PC_' + c) || 'null') : null;
    if (!v || v.exp < Date.now()){ f.n++; pr.setProperty('PAIRFAIL', JSON.stringify(f)); throw new Error('Код не подошёл или истёк'); }
    pr.deleteProperty('PC_' + c); const key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 48);
    pr.setProperty('AK_' + key, v.id); const st = staffById_(v.id); return { key, name: st ? String(st[1]) : '' }; }
  catch (e){ return { error: String(e.message || e) }; } finally { lock.releaseLock(); } }
/* ===== END BLOCK: ANDROID KEY ===== */

/* ============ BLOCK: API ============ */
function doGet(){ return ContentService.createTextOutput('Akrix Job API работает'); }
function doPost(e){   /* LOG (29.11): каждое обращение — одна строка в журнале выполнений: действие, время, кэш листов (попал / прочитал) */
  const t0 = Date.now(); let a = '?'; try { a = e && e.parameter && e.parameter.tg ? 'tg' : (JSON.parse(e.postData.contents).action || '?'); } catch (x) {}
  RD_ST = { h: 0, m: 0 }; let ok = true; try { return doPost0_(e); } catch (x) { ok = false; throw x; }
  finally { try { const s = 'API ' + a + ' ' + (Date.now() - t0) + ' мс' + (RD_ST.h + RD_ST.m ? ' · листы: кэш ' + RD_ST.h + ', чтение ' + RD_ST.m : '') + (ok ? '' : ' · ошибка'); console.log(s); logPut_(s); } catch (x) {} } }
/* LOG2 (29.11): строки журнала веб-приложения в журнале выполнений не видны — копия в кэше скрипта (последние 300, 6 ч); посмотреть — запустить logShow() в редакторе */
function logPut_(s){ try { const c = CacheService.getScriptCache(), a = JSON.parse(c.get('apilog') || '[]'); a.push(Utilities.formatDate(new Date(), TZ, 'dd.MM HH:mm:ss') + ' ' + s); while (a.length > 300) a.shift(); c.put('apilog', JSON.stringify(a), 21600); } catch (x) {} }
function logShow(){ const a = JSON.parse(CacheService.getScriptCache().get('apilog') || '[]'); console.log(a.join('\n') || 'пусто'); return a.length; }
function doPost0_(e){
  let out;
  if (e && e.parameter && e.parameter.tg){   // вебхук Telegram: кнопки и команды в чате бота
    if (e.parameter.tg === tgSecret_()){ const lock = LockService.getScriptLock(); lock.waitLock(20000);
      try { handleTg_(JSON.parse(e.postData.contents)); bump_(); } catch (err) {} finally { lock.releaseLock(); } }
    return HtmlService.createHtmlOutput('ok'); }   // HtmlService: без редиректа 302, иначе Telegram повторяет обновления
  try {
    const b = JSON.parse(e.postData.contents);
    if (b.action === 'ver') return ContentService.createTextOutput(JSON.stringify({ ok: true, ver: ver_() })).setMimeType(ContentService.MimeType.JSON);   // быстрый опрос: менялось ли что-нибудь
    if (b.action === 'pair') return ContentService.createTextOutput(JSON.stringify({ ok: true, data: pair_(b.code) })).setMimeType(ContentService.MimeType.JSON);
    if (b.action === 'pultMachine' || b.action === 'pultPhone'){ try { return pultJson_({ ok: true, data: pult_(b) }); } catch (err) { return pultJson_({ ok: false, error: String(err && err.message || err) }); } }   /* PULT 23.11: без общей блокировки и bump_ */
    const me = b.key && !b.init ? whoByKey_(b.key) : whoAmI_(verify_(b.init));
    const fn = API[b.action]; if (!fn) throw new Error('Нет действия ' + b.action);
    if (fn.boss && !me.boss) throw new Error('Только для руководителя');
    if (RO_[b.action] && b.action !== 'pairCode'){ RD_VER = ver_(); RD_ON = true; try { out = { ok: true, data: fn(me, b), ver: RD_VER }; } finally { RD_ON = false; } }   /* RD-CACHE: листы — из кэша, пока VER тот же */   /* 29.11: чтение (boot, projGet …) — без общей блокировки: одновременные открытия не стоят в очереди друг за другом (были 5–15 с при входе) */
    else { const lock = LockService.getScriptLock(); lock.waitLock(20000);
      try { out = { ok: true, data: fn(me, b) }; out.ver = bump_(); } finally { lock.releaseLock(); } }
  } catch (err) { out = { ok: false, error: String(err && err.message || err) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
const opAl_ = c => c === 'kromki' ? 'clean' : c;   /* 17.12: код операции kromki → clean, старый — синоним */
function bossOnly_(f){ f.boss = true; return f; }
/* ===== BLOCK: SYNC — счётчик изменений: любая запись +1; клиенты опрашивают его и перечитывают таблицу только при изменении ===== */
const RO_ = { boot: 1, mini: 1, pairCode: 1, staffList: 1, orderList: 1, jobRefs: 1 };
function ver_(){ return +(PropertiesService.getScriptProperties().getProperty('VER') || 0); }
function bump_(){ const pr = PropertiesService.getScriptProperties(), v = (+(pr.getProperty('VER') || 0)) + 1; pr.setProperty('VER', String(v)); return v; }
/* ===== END BLOCK: SYNC ===== */

const API = {
  /* ---- загрузка всего для приложения ---- */
  boot(me){ ensureTriggers_(); ensureWebhook_();
    const o = sh_(SH.orders);
    return { me, caps: ['closeFor', 'payVoid'], params: params_(), today: today_(), now: hm_(),
      staff: read_(SH.staff, 2, 10).map(r => ({ id: String(r[0]), name: String(r[1]), role: String(r[4]).trim(), helperRate: r[5], active: String(r[6]).trim() !== 'нет', tg: !!r[3], payMode: String(r[8] || '').trim() === 'без лимита' ? 'free' : 'earned', subs: subsOf_(r[9]), subsRaw: String(r[9] || '') })),
      pays: sh_(SH.pays) ? read_(SH.pays, 2, 9) : [],
      ops: read_(SH.ops, 2, 11),
      orderHead: o.getRange(1, 1, 1, 26).getValues()[0],
      orders: read_(SH.orders, 2, 26),
      extras: read_(SH.extras, 2, 5), modules: read_(SH.modules, 2, 5), tasks: read_(SH.tasks, 2, 5), lib: read_(SH.lib, 2, 2),
      shifts: read_(SH.shifts, 2, 12), marks: read_(SH.marks, 2, 12).filter(r => r[11] !== 'да'), mgrp: (function(){ const g = {}; try { read_(SH.marks, 2, 13).forEach(r => { if (String(r[12] || '').trim() && r[11] !== 'да') g[r[13]] = String(r[12]); }); } catch (e) {} return g; })(),   /* T-124: строка отметки → группа */
      plans: read_(SH.plans, 2, 6), takes: read_(SH.takes, 2, 5), kit: read_(SH.kit, 2, 7).filter(r => r[6] !== 'да'), notes: read_(SH.notes, 2, 5), buy: read_(SH.buy, 2, 8), buyOrd: read_(SH.buy, 2, 10).map(r => [r[10], r[8], r[9]]).filter(r => r[1] !== '' || r[2] !== ''), buyCat: sh_(SH.buyCat) ? read_(SH.buyCat, 2, 2) : [], time: sh_(SH.time) ? read_(SH.time, 2, 11) : [], skills: skills_(), skillLog: sh_(SH.skillLog) ? read_(SH.skillLog, 2, 6) : [], fixes: sh_(SH.fix) ? read_(SH.fix, 2, 11).filter(r => r[5] !== 'удалена') : [],
      parts: sh_(SH.parts) ? read_(SH.parts, 2, 8).map(r => [String(r[0]).trim(), String(r[2]), String(r[3]), String(r[6]), +String(r[7]).replace(',', '.') || 0]) : [],
      opgrp: (function(){ const m = {}; if (sh_(SH.opgrp)) read_(SH.opgrp, 2, 4).forEach(r => { m[String(r[2])] = String(r[3] || '').split(' ; ').filter(String); }); return Object.keys(m).filter(k => m[k].length > 1).map(k => [k, m[k]]); })(),   /* T-124: группы операций */
      dirs: dirsBoot_(), mst: mstBoot_(), proc: procBoot_(),   /* V-57, V-58 */
      modTime: (function(){ const sm = sh_(SH.modules); if (!sm || sm.getLastColumn() < 10) return []; return read_(SH.modules, 2, 10).filter(r => r[7] !== '' || r[8] !== '' || r[9] !== '').map(r => [String(r[0]).replace(/^'/, '').trim(), String(r[6]), +r[7] || 0, +r[8] || 0, +r[9] || 0]); })(),   /* V-57 v1593: минуты станка модулей */
      drilled: sh_(SH.drill) ? read_(SH.drill, 2, 16).map(r => [String(r[2]).trim(), String(r[6]), String(r[12]), String(r[9]), String(r[15])]) : [] };
  },
  /* ---- смена ---- */
  shiftStart(me, b){   // смена = одна строка в день; ушёл и вернулся — новый отрезок в колонке L «Отрезки»
    const t = today_(), rows = read_(SH.shifts, 2, 12), at = hm_();
    const day = rows.filter(r => String(r[0]).slice(0, 10) === t && String(r[1]) === me.id).pop();
    if (day && !day[3]) throw new Error('Смена уже начата');
    if (day){ const g = segs_(day).concat([{ s: at, e: '' }]); const s = sh_(SH.shifts);
      s.getRange(day[12], 4).setValue(''); s.getRange(day[12], 12).setValue("'" + segStr_(g));
      if (!me.boss) notifyBosses_('arrive', '↩️ ' + me.name + ' вернулся в ' + at + '.'); taskMsg_(me.id, true); return { at, late: '', again: true }; }
    const plan = latestPlan_(me.id, t);
    let late = ''; if (plan && plan.at && !plan.off){ const d = toMin_(at) - toMin_(plan.at); late = d > 0 ? d : 0; }
    append_(SH.shifts, [t, me.id, "'" + at, '', '', plan ? (plan.off ? 'не выходил' : "'" + plan.at) : 'не указан', late, b.geo || '', '', '', '', "'" + at + '–']);
    if (!me.boss) notifyBosses_('arrive', subs => subs.indexOf('arrive_plan') >= 0   // подробности (план и опоздание) — отдельной галкой
      ? (late > 5 ? '⏰ ' : '✅ ') + me.name + ' пришёл в ' + at + (plan && plan.at && !plan.off ? ' · план ' + plan.at + (late > 5 ? ' · опоздание ' + late + ' мин' : '') : ' · план не указан') + '.'
      : '✅ ' + me.name + ' пришёл в ' + at + '.');
    taskMsg_(me.id, true); return { at, late, plan };
  },
  shiftEnd(me, b){ // b.date — закрыть смену прошлого дня с указанным временем ухода b.at; b.who — руководитель закрывает смену сотрудника
    const by = me; if (b.who && String(b.who) !== me.id){ if (!me.boss) throw new Error('Закрыть чужую смену может только руководитель');
      const st = staffById_(b.who); if (!st) throw new Error('Нет сотрудника'); me = { id: String(st[0]), name: String(st[1]), boss: false }; }
    const other = by !== me;
    const t = b.date || today_(), rows = read_(SH.shifts, 2, 12), r = rows.reverse().find(x => String(x[0]).slice(0, 10) === t && String(x[1]) === me.id && !x[3]);
    if (!r) throw new Error('Открытой смены нет');
    /* SHIFT21 05.12: время не вводится — сегодня «сейчас»; прошлый день: вчерашняя до 02:00 — «сейчас» (через полночь), иначе по правилу робота (продлено до … / 21:00 / 02:00) */
    let at = hm_();
    if (t !== today_()) at = /^\d\d:\d\d$/.test(String(b.at || '')) ? b.at : (t === addDays_(today_(), -1) && at <= '02:00') ? at : autoEnd_(r);
    if (b.robot && t === today_()) at = b.at;
    if (other && t === today_() && /^\d\d:\d\d$/.test(String(b.at || '')) && b.at < at) at = b.at;   // руководитель указал время ухода раньше «сейчас»
    const g = segs_(r); if (t === today_() && at < g[g.length - 1].s) throw new Error('Время ухода раньше начала отрезка ' + g[g.length - 1].s); g[g.length - 1].e = at;
    const h = Math.round(segMin_(g) / 60 * 100) / 100;   // сумма отрезков, перерывы не считаются
    stopWork_(me.id, t === today_() ? at : null); const s = sh_(SH.shifts); s.getRange(r[12], 4, 1, 2).setValues([["'" + at, h]]); s.getRange(r[12], 9, 1, 2).setValues([[b.geo || '', (b.misc || '') + (other && !b.robot ? (b.misc ? ' · ' : '') + 'закрыл ' + by.name : '')]]);
    if (!s.getRange(1, 13).getValues()[0][0]) s.getRange(1, 13).setValue('Кто закрыл'); s.getRange(r[12], 13).setValue(b.robot ? 'робот' : other ? by.name : 'сам');   // SHIFT21: статистика — столбец M, без сообщений руководителю
    s.getRange(r[12], 12).setValue("'" + segStr_(g));
    shiftQDrop_(me.id);   // SHIFT21: вопрос «закрыть / продлить» в боте убрать — не висит непрочитанным
    if (b.robot){}
    else if (other) notifyOne_(me.id, '🏁 ' + by.name + ' закрыл твою смену: уход ' + at + ' · на смене ' + String(h).replace('.', ',') + ' ч.');
    else if (!me.boss) notifyBosses_('leave', '🏁 ' + me.name + ' ушёл в ' + at + (t !== today_() ? ' (смена ' + t.slice(8, 10) + '.' + t.slice(5, 7) + ', закрыта задним числом)' : '') + ' · на смене ' + String(h).replace('.', ',') + ' ч.');
    if (t === today_() || !onShift_(me.id)) taskMsgClose_(me.id);
    return { at, hours: h };
  },
  /* ---- счётчик времени: одна активная операция на человека ---- */
  workStart(me, b){ stopWork_(me.id); const pl = Math.round(+b.plan || 0);   // pl — свой таймер, мин (0 — без вопроса)
    const dl = Math.max(0, Math.min(240, Math.round(+b.delay || 0))), at = new Date(Date.now() + dl * 6e4);   // отложенный старт: строка с будущим началом
    append_(SH.time, [Utilities.formatDate(at, TZ, 'yyyy-MM-dd HH:mm'), me.id, b.order, b.op, '', '', '', pl > 0 ? pl : '', '', dl && b.ping ? 'ждёт' : '']);
    if (dl && b.ping) pingAt_(at); taskMsg_(me.id); return {}; },
  workStop(me){ stopWork_(me.id); taskMsg_(me.id); return {}; },
  /* ---- Drilling: журнал присадки по деталям (пока копится; автоотметки по модулям — после передачи модулей из конструктора) ---- */
  drillEvents(me, b){ const ev = (b.events || []).slice(0, 200); if (!ev.length) return { accepted: 0, mismatches: [] };
    if (!sh_(SH.drill)){ const s0 = book_().insertSheet(SH.drill); s0.appendRow(['Получено', 'eid', 'Заказ', 'Проект', 'Версия проекта', 'Модуль', 'Деталь', 'Название', 'Начало', 'Конец', 'Станок, с', 'Источник', 'Оператор', 'Компьютер', 'Переделка', 'Отметка', 'Отправил']); }
    const s = sh_(SH.drill), seen = {}; if (s.getLastRow() > 1) s.getRange(2, 2, s.getLastRow() - 1, 1).getValues().forEach(r => seen[String(r[0])] = 1);
    const orders = {}; read_(SH.orders, 2, 1).forEach(r => orders[String(r[0]).trim()] = 1);
    const rows = [], mism = [], at = now_();
    ev.forEach(e => { const id = String(e.eid || ''); if (!id || seen[id]) return; seen[id] = 1;
      const o = String(e.order || '').trim(); if (o && !orders[o]) mism.push({ module: e.module || '', part: e.part || '', reason: 'заказа ' + o + ' нет в Job' });
      rows.push([at, id, "'" + o, String(e.project || ''), e.projectVer == null ? '' : String(e.projectVer), String(e.module || ''), String(e.part || ''), String(e.partName || ''),
        "'" + String(e.start || ''), "'" + String(e.end || ''), +e.machineSec || 0, String(e.source || ''), String(e.operator || ''), String(e.pc || ''), e.redo ? 'да' : '', String(e.mark || ''), me.id]); });
    if (rows.length) s.getRange(s.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
    return { accepted: rows.length, duplicates: ev.length - rows.length, mismatches: mism }; },
  /* ---- конструктор: список заказов с модулями и привязка проекта (mode 'link') ---- */
  orderList(me){ const mods = sh_(SH.modules), mr = read_(SH.modules, 2, 7), marks = read_(SH.marks, 2, 12).filter(r => r[11] !== 'да');
    const opsN = {}; read_(SH.ops, 2, 5).forEach(r => { const g = String(r[1]).trim(); if (g && r[4]) (opsN[g] = opsN[g] || {})[opAl_(String(r[4]).trim())] = 1; });
    const done = {}; marks.forEach(r => { const k = String(r[2]).trim() + '|' + String(r[3]).trim() + '|' + String(r[5]).trim(); (done[k] = done[k] || {})[opAl_(String(r[4]).trim())] = 1; });
    const code = n => { const m = String(n).match(/[СC]\d+\s*·\s*[МM]\d+|[МM]\d+/); return m ? m[0].replace(/\s/g, '') : ''; };
    const orders = read_(SH.orders, 2, 27).filter(r => String(r[0]).trim() && String(r[11]).trim() !== 'сдан' && !/^пример/.test(String(r[0])));
    return { orders: orders.map(r => { const id = String(r[0]).trim();
      return { id, client: String(r[1]), product: String(r[2]), project: String(r[26] || ''), state: String(r[11] || ''),
        modules: mr.filter(m => String(m[0]).trim() === id).map(m => { const g = String(m[1]).trim(), d = done[id + '|' + g + '|' + String(m[2]).trim()] || {}, n = Object.keys(opsN[g] || {}).length;
          return { name: String(m[2]), code: String(m[5] || '') || code(m[2]), id: String(m[6] || ''), group: g, area: +String(m[3]).replace(',', '.') || 0, done: n ? Math.round(Object.keys(d).length / n * 100) / 100 : 0, pris: !!d.pris, note: String(m[4] || '') }; }) }; }) }; },
  /* ---- T-107 (Дмитрий 10.12): руководитель меняет систему расчёта заказа — D (м² / %), E (ставка корпуса), F (стоимость, если дана), M–U (площади / стоимость корпуса, посчитаны в приложении и показаны «было / станет») ---- */
  orderSys: bossOnly_(function(me, b){ const row = findOrderRow_(b.order), s = sh_(SH.orders), sys = b.sys === 'pct' ? 'pct' : b.sys === 'm2' ? 'm2' : '';
    if (!sys) throw new Error('Система: м² или %'); const kind = String(b.kind || 'Кухни, комоды'); if (['Кухни, комоды', 'Прочее'].indexOf(kind) < 0) throw new Error('Ставка корпуса: ' + kind);
    const cost = b.cost === '' || b.cost == null ? null : +b.cost; if (cost !== null && !(cost > 0)) throw new Error('Стоимость — больше 0');
    if (sys === 'pct' && !(cost > 0) && !(+String(s.getRange(row, ORD.cost + 1).getValues()[0][0]).replace(',', '.') > 0)) throw new Error('Нужна стоимость заказа');
    const vals = b.vals || {}; Object.keys(vals).forEach(k => { const c = +k, v = vals[k]; if (!(c >= ORD.mat0 + 1 && c <= ORD.mat0 + 9)) throw new Error('Колонка ' + k); if (v !== '' && !(+v >= 0)) throw new Error('Значение ' + v); });
    s.getRange(row, ORD.sys + 1, 1, 2).setValues([[sys === 'm2' ? 'м²' : '%', kind]]); if (cost > 0) s.getRange(row, ORD.cost + 1).setValue(Math.round(cost));
    Object.keys(vals).forEach(k => s.getRange(row, +k).setValue(vals[k] === '' ? '' : +vals[k])); return {}; }),
  orderPush: bossOnly_(function(me, b){ const created = orderNew_(b); if (b.mode !== 'link') throw new Error('mode: link или new');
    const pid = String((b.project || {}).id || ''); if (!pid) throw new Error('Нет id проекта');
    const so = sh_(SH.orders), sm = sh_(SH.modules); if (!String(so.getRange(1, 27).getValue())) so.getRange(1, 27).setValue('Проект');
    if (!String(sm.getRange(1, 6).getValue())) sm.getRange(1, 6, 1, 2).setValues([['Код', 'id конструктора']]);
    let sp = sh_(SH.parts); if (!sp){ sp = book_().insertSheet(SH.parts); sp.appendRow(['Заказ', 'id модуля', 'Модуль', 'Деталь (key)', 'Код', 'Материал', 'Группа', 'Площадь', 'Проект']); }
    let linked = 0, added = 0; const unmatched = [];
    const byOrder = {}; (b.orders || []).forEach(o => { const oid = String(o.id || '').trim(), row = findOrderRow_(oid), l0 = linked, a0 = added, u0 = unmatched.length; const cur = String(so.getRange(row, 27).getValue() || '');
      if (cur && cur !== pid) throw new Error('Заказ ' + oid + ' уже связан с другим проектом');
      so.getRange(row, 27).setValue(pid);
      const mr = read_(SH.modules, 2, 7).filter(m => String(m[0]).trim() === oid), byName = {}; mr.forEach(m => byName[String(m[2]).trim().toLowerCase()] = m);
      const byId = {}; mr.forEach(m => { if (m[6]) byId[String(m[6])] = m; });
      const fromPrj = ex => /^(из проекта|нет в проекте)/.test(String(ex[4] || '').trim());   // строки, созданные проектом: площадь ведёт конструктор
      const areaG = (m, g) => { const ps = (m.parts || []).filter(p => String(p.group || m.group || 'korpus') === g); return ps.length ? Math.round(ps.reduce((s, p) => s + (+p.area || 0), 0) * 1000) / 1000 : +m.area || 0; };
      (o.modules || []).forEach(m => { const ex = (m.jobName && byName[String(m.jobName).trim().toLowerCase()]) || byId[String(m.id)];
        if (ex){ sm.getRange(ex[7], 6, 1, 2).setValues([[String(m.code || ''), String(m.id || '')]]); linked++;
          if (fromPrj(ex)){ const g0 = String(m.group || 'korpus'), a = areaG(m, g0) || 1; sm.getRange(ex[7], 4).setValue(a);   // v1496: отдельные детали (планки, цоколь) вошли в модуль — площадь обновляется
            if (String(ex[4]).trim() === 'нет в проекте') sm.getRange(ex[7], 5).setValue('из проекта'); } }
        else if (m.jobName){ unmatched.push({ name: String(m.jobName), side: 'job', reason: 'нет такого модуля в Job' }); }
        else { sm.appendRow(["'" + oid, String(m.group || 'korpus'), String(m.name || m.code || 'модуль'), areaG(m, String(m.group || 'korpus')) || 1, 'из проекта', String(m.code || ''), String(m.id || '')]); added++; } });
      // группы, которых нет в составе заказа: детали не учитываются, пока группу не добавят в «Составе заказа»
      const hdr = so.getRange(1, ORD.mat0 + 1, 1, 9).getDisplayValues()[0], vals = so.getRange(row, ORD.mat0 + 1, 1, 9).getValues()[0], has = {};
      hdr.forEach((h, i) => { const c = String(h).split('·').pop().trim(); if (c && +String(vals[i]).replace(',', '.') > 0) has[c] = 1; });
      const miss = {}; (o.modules || []).forEach(m => (m.parts || []).forEach(p => { const g = String(p.group || m.group || 'korpus'); if (!has[g]) miss[g] = (miss[g] || 0) + 1; }));
      Object.keys(miss).forEach(g => unmatched.push({ name: oid + ': группа ' + g + ' (' + miss[g] + ' дет.)', side: 'project', reason: 'группы нет в составе заказа — добавь её в карточке заказа, иначе детали не учитываются' }));
      // детали модуля из других групп (другой материал) — свой модуль в той группе: то же имя, площадь = сумма деталей
      const nowM = read_(SH.modules, 2, 7).filter(x => String(x[0]).trim() === oid);
      (o.modules || []).forEach(m => { const g0 = String(m.group || 'korpus'), nm = String(m.jobName || m.name || m.code || 'модуль'), byG = {};
        (m.parts || []).forEach(p => { const g = String(p.group || g0); if (g !== g0) byG[g] = (byG[g] || 0) + (+p.area || 0); });
        Object.keys(byG).forEach(g => { const was = nowM.find(x => String(x[1]).trim() === g && (String(x[6]) === String(m.id) || String(x[2]).trim() === nm));
          if (was){ if (fromPrj(was)) sm.getRange(was[7], 4, 1, 2).setValues([[Math.round(byG[g] * 1000) / 1000 || 1, 'из проекта · детали ' + g]]); return; }
          sm.appendRow(["'" + oid, g, nm, Math.round(byG[g] * 1000) / 1000 || 1, 'из проекта · детали ' + g, String(m.code || ''), String(m.id || '')]); added++; }); });
      (o.unmatchedJob || []).forEach(n => { const ex = byName[String(n).trim().toLowerCase()]; if (ex){ sm.getRange(ex[7], 5).setValue('нет в проекте'); unmatched.push({ name: String(n), side: 'job' }); } });
      // детали заказа — перезаписываются целиком
      if (!String(sp.getRange(1, 10).getValues()[0][0])) sp.getRange(1, 10).setValue('Фасад');   /* V-57: фасад остаётся в своём модуле, но помечен */
      const all = sp.getLastRow() > 1 ? sp.getRange(2, 1, sp.getLastRow() - 1, 10).getValues() : [], keep = all.filter(r => String(r[0]).trim() !== oid);
      (o.modules || []).forEach(m => (m.parts || []).forEach(p => keep.push(["'" + oid, String(m.id || ''), String(m.jobName || m.name || ''), String(p.key || ''), String(p.code || ''), String(p.mat || ''), String(p.group || m.group || ''), +p.area || 0, pid, p.front ? 'да' : ''])));
      if (all.length) sp.getRange(2, 1, all.length, 10).clearContent();
      if (keep.length) sp.getRange(2, 1, keep.length, 10).setValues(keep);
      if (o.free && typeof o.free === 'object' && (Array.isArray(o.dirs) || o.warn)) (o.dirs = (o.dirs || []).concat([{ dir: 'free', cost: +o.free.minDrill || 0, price: +o.free.minMill || 0, n: +o.free.nEdge || 0 }]));   /* FDC v1593: время свободных деталей — строка «free» (cost = сверление, мин; price = фрезеровка, мин; n = торцевая, дет.) */
      if (Array.isArray(o.dirs) || o.warn) dirsPut_(oid, o.dirs || [], String(o.warn || ''));   /* V-57: цена по направлениям */
      { const ms = (o.modules || []).filter(m => m && m.id && (m.minDrill != null || m.minMill != null || m.nEdge != null));   /* V-57 (FDC v1593): время станка модуля — для веса присадки модуля */
        if (ms.length){ if (!String(sm.getRange(1, 8).getValues()[0][0])) sm.getRange(1, 8, 1, 3).setValues([['Сверление, мин', 'Фрезеровка, мин (вкл. подсветку)', 'Торцевая, дет.']]);
          const rows = read_(SH.modules, 2, 7).filter(x => String(x[0]).replace(/^'/, '').trim() === oid);
          ms.forEach(m => rows.filter(x => String(x[6]) === String(m.id)).forEach(x => sm.getRange(x[7], 8, 1, 3).setValues([[+m.minDrill || 0, +m.minMill || 0, +m.nEdge || 0]]))); } }
      if (Array.isArray(o.proc)) procPut_(oid, o.proc);   /* V-58: доплаты за обработку */
      byOrder[oid] = { linked: linked - l0, added: added - a0 }; unmatched.slice(u0).forEach(u => { u.order = oid; }); });
    return { linked, added, unmatched, created, byOrder }; }),
  /* ---- конструктор: справочники для окна «Экспорт в Job» — группы материалов со ставками, типы ставки, сотрудники ---- */
  jobRefs(me){ const g = {}; read_(SH.ops, 2, 7).forEach(r => { const sys = String(r[0]).trim(), code = String(r[1]).trim(); if (!code) return;
      const x = g[code] || (g[code] = { code, name: String(r[2] || code).trim(), sys: [], rate: '', pctSum: 0 }); const sy = /%/.test(sys) ? 'pct' : 'm2';
      if (x.sys.indexOf(sy) < 0) x.sys.push(sy); if (sy === 'm2' && String(r[3]).trim() && !x.rate) x.rate = String(r[3]).trim(); x.pctSum += +String(r[6] || 0).replace(',', '.') || 0; });
    return { groups: Object.values(g).map(x => ({ code: x.code, name: x.name, sys: x.sys, rate: x.rate })), kinds: ['Кухни, комоды', 'Прочее'], terms: ['мягкий', 'жёсткий'],
      staff: read_(SH.staff, 2, 7).filter(r => String(r[0]).trim() && String(r[6]).trim() !== 'нет').map(r => ({ id: String(r[0]).trim(), name: String(r[1]), role: String(r[4]).trim() })) }; },
  /* ---- внешние программы (Drilling, конструктор): список сотрудников для выбора оператора ---- */
  staffList(me){ return { staff: read_(SH.staff, 2, 7).filter(r => String(r[0]).trim() && String(r[6]).trim() !== 'нет').map(r => ({ id: String(r[0]).trim(), name: String(r[1]), role: String(r[4]).trim() })) }; },
  /* ---- Android: код подключения и компактное состояние для шторки ---- */
  pairCode(me){ if (me.viaKey) throw new Error('Код выдаётся в Telegram'); const pr = PropertiesService.getScriptProperties();
    let c; do { c = String(100000 + Math.floor(Math.random() * 900000)); } while (pr.getProperty('PC_' + c));
    pr.setProperty('PC_' + c, JSON.stringify({ id: me.id, exp: Date.now() + 6e5 })); return { code: c }; },
  mini(me){ const run = read_(SH.time, 2, 6).filter(x => String(x[1]) === me.id && !x[4]).pop(), list = myTasks_(me.id);
    const lbl = (o, op) => { const t = list.find(x => x.order === o && x.op === op); if (t) return t.label; const r = read_(SH.orders, 2, 3).find(x => String(x[0]).trim() === o); return (r ? r[1] + ' · ' + r[2] + ' · ' : '') + opName_(o, op); };
    const active = run ? { order: String(run[2]).trim(), op: String(run[3]).trim(), label: lbl(String(run[2]).trim(), String(run[3]).trim()), startMs: utcMs_(cell_(run[0])) } : null;
    const po = read_(SH.shifts, 2, 10).filter(r => String(r[0]).slice(0, 10) < today_() && String(r[1]) === me.id && !r[3]).pop();   // SYNC1 05.12: незакрытая прошлая смена — в шторке так же, как в приложении
    const tr = read_(SH.shifts, 2, 12).filter(r => String(r[0]).slice(0, 10) === today_() && String(r[1]) === me.id && !r[3]).pop();   // SHIFT21: когда закроет робот
    return { name: me.name, onShift: onShift_(me.id), until: tr ? autoEnd_(tr) : '', pastOpen: po ? { date: String(po[0]).slice(0, 10), start: String(po[2]).replace(/^'/, '') } : null, active, tasks: list.slice(0, 8), day: today_() }; },
  /* время вручную: любой день (тестовый режим — без ограничений, с пометкой); за себя — каждый, за других — взявший задачу или руководитель; минус — поправка */
  timeAdd(me, b){ const m = Math.round(+b.minutes || 0); if (!m) throw new Error('Впиши время');
    const who = String(b.who || me.id), day = /^\d{4}-\d\d-\d\d$/.test(String(b.date || '')) ? b.date : today_();
    if (who !== me.id && !me.boss && !tookTask_(me.id, b.order, b.op)) throw new Error('Время за другого вписывает тот, кто взял задачу, или руководитель');
    if (m < 0){ const have = read_(SH.time, 2, 6).filter(r => String(r[1]) === who && String(r[2]).trim() === String(b.order).trim() && String(r[3]) === b.op).reduce((a, r) => a + (+r[5] || 0), 0);
      if (have + m < 0) throw new Error('Нельзя убрать больше, чем есть: ' + Math.round(have) + ' мин'); }
    const at = day + ' 12:00', late = day !== today_() ? 'позже' : '';
    append_(SH.time, [at, who, b.order, b.op, at, m, 'вручную', '', '', '', me.id + ' ' + now_() + (late ? ' · внесено позже' : '')]); return {}; },
  /* ---- SHIFTX (30.11): руководитель правит своё время задним числом (работал «в бегах», смену не включил) — отрезок к смене дня или новая смена; только свои, только руководитель ---- */
  shiftAdd: bossOnly_(function(me, b){ const d = String(b.date || ''), t = today_(); if (!/^\d{4}-\d\d-\d\d$/.test(d) || d > t) throw new Error('День — сегодня или раньше');
    const S0 = String(b.s || ''), E0 = String(b.e || ''), okT = x => /^([01]\d|2[0-3]):[0-5]\d$/.test(x); if (!okT(S0) || !okT(E0) || E0 <= S0) throw new Error('Время: с … по …, конец позже начала');
    if (d === t && E0 > hm_()) throw new Error('Конец — не позже, чем сейчас');
    const day = read_(SH.shifts, 2, 12).filter(r => String(r[0]).slice(0, 10) === d && String(r[1]) === me.id).pop();
    if (!day){ const h = Math.round(segMin_([{ s: S0, e: E0 }]) / 60 * 100) / 100; append_(SH.shifts, [d, me.id, "'" + S0, "'" + E0, h, 'вручную', '', '', '', 'вручную ' + me.name, '', "'" + S0 + '–' + E0]); return { hours: h }; }
    const g = segs_(day); if (g.some(x => !x.e) && d === t) throw new Error('Смена сейчас открыта — сначала закрой её');
    const ov = g.find(x => S0 < (x.e || '24:00') && E0 > x.s); if (ov) throw new Error('Пересекается с отрезком ' + ov.s + '–' + (ov.e || '…'));   // AUD: открытый отрезок тоже
    const G = g.concat([{ s: S0, e: E0 }]).sort((x, y) => x.s < y.s ? -1 : 1), h = Math.round(segMin_(G.filter(x => x.e)) / 60 * 100) / 100, sh = sh_(SH.shifts), m0 = String(day[9] || '');   // AUD: открытый отрезок прошлого дня не теряется
    sh.getRange(day[12], 3, 1, 3).setValues([["'" + G[0].s, G[G.length - 1].e ? "'" + G[G.length - 1].e : '', h]]); sh.getRange(day[12], 10).setValue(m0.indexOf('вручную') >= 0 ? m0 : (m0 ? m0 + ' · ' : '') + 'вручную ' + me.name);
    sh.getRange(day[12], 12).setValue("'" + segStr_(G)); return { hours: h }; }),
  shiftSegDel: bossOnly_(function(me, b){ const d = String(b.date || ''); const day = read_(SH.shifts, 2, 12).filter(r => String(r[0]).slice(0, 10) === d && String(r[1]) === me.id).pop(); if (!day) throw new Error('Смены нет');
    const g = segs_(day), i = +b.i; if (!(i >= 0 && i < g.length) || !g[i].e) throw new Error('Нет такого отрезка'); const G = g.filter((x, k) => k !== i), sh = sh_(SH.shifts);
    if (!G.length){ sh.getRange(day[12], 1, 1, 12).clearContent(); return { hours: 0 }; }
    const h = Math.round(segMin_(G.filter(x => x.e)) / 60 * 100) / 100, last = G[G.length - 1];
    sh.getRange(day[12], 3, 1, 3).setValues([["'" + G[0].s, last.e ? "'" + last.e : '', last.e ? h : '']]); sh.getRange(day[12], 12).setValue("'" + segStr_(G)); return { hours: h }; }),
  shiftExt(me, b){ return shiftExt_(me.id, +b.h); },   // SHIFT21: продлить на +1…+6 ч (не позже 02:00)
  shiftLate(me){ // «работаю дальше» — вечерняя смена, больше не напоминать
    const t = today_(), r = read_(SH.shifts, 2, 11).reverse().find(x => String(x[0]).slice(0, 10) === t && String(x[1]) === me.id && !x[3]);
    if (r) sh_(SH.shifts).getRange(r[11], 11).setValue('да'); return {};
  },
  /* ---- отметки работы: галочка = запись в расчёт ---- */
  mark(me, b){ const r = markOne_(me, b, null); if (!r.dup) taskMsg_(me.id); return r; },
  /* SYNC-W 25.11: пачка отметок (вся операция) — один запрос, одна блокировка, одно сообщение бота; дубли (модуль уже отмечен этой операцией) не пишутся */
  markMany(me, b){ const ex = read_(SH.marks, 2, 12).filter(r => r[11] !== 'да'), rows = (b.items || []).map(x => markOne_(me, x, ex));
    if (rows.some(r => !r.dup)) taskMsg_(me.id); return { rows }; },
  unmark(me, b){
    const s = sh_(SH.marks), r = s.getRange(b.row, 1, 1, 12).getValues()[0];
    if (String(r[1]) !== me.id && !me.boss) throw new Error('Можно снять только свою отметку');
    if (!me.boss && String(cell_(r[0])).slice(0, 10) !== today_()) throw new Error('Снять можно только сегодняшнюю отметку');
    s.getRange(b.row, 12).setValue('да'); return {};
  },
  take(me, b){ append_(SH.takes, [now_(), me.id, b.order, b.op, 'взял']); taskMsg_(me.id); return {}; },
  untake(me, b){
    if (b.row){ const sh = sh_(SH.tasks), r = sh.getRange(+b.row, 1, 1, 5).getValues()[0];   // назначенная/запланированная — отказаться: строка остаётся, исполнитель снимается
      if (String(r[0]).trim() !== String(b.order).trim() || String(r[1]).trim() !== String(b.op) || String(r[2]).trim() !== me.id) throw new Error('Задача уже изменена — обнови');
      sh.getRange(+b.row, 3).setValue(''); sh.getRange(+b.row, 5).setValue(String(r[4] || '') + ' · отказался ' + me.id + ' ' + now_());
      if (!me.boss) notifyBosses_('leave', '↩️ ' + me.name + ' отказался от задачи: ' + opName_(b.order, b.op) + ' · ' + b.order + '.');
      taskMsg_(me.id); return {}; }
    append_(SH.takes, [now_(), me.id, b.order, b.op, 'отменил']); taskMsg_(me.id); return {}; },
  unjoin(me, b){ append_(SH.takes, [now_(), b.who, b.order, b.op, 'отключён ' + me.id]); taskMsg_(String(b.who)); return {}; },
  /* доли участников: задаёт позвавший (взявший задачу) или руководитель; 'доли S1:70,S3:30' или 'доли сброс' */
  /* T-124 ГРУППЫ ОПЕРАЦИЙ (16.12): группа = одна операция в нескольких заказах клиента; журнал — последняя строка по id действует, пустой состав = группа снята */
  opGrpSet(me, b){ const id = String(b.id || '').slice(0, 40) || ('g' + Date.now().toString(36)); const it = (b.items || []).map(String).slice(0, 40);
    let s = sh_(SH.opgrp); if (!s){ s = book_().insertSheet(SH.opgrp); s.appendRow(['Когда', 'Кто', 'Группа', 'Состав (заказ|операция)']); s.setFrozenRows(1); }
    s.appendRow([now_(), me.id, id, it.join(' ; ')]); return { id: id }; },
  /* V-57: руководитель меняет ставку часа станка в «Нормах» — строка листа «Параметры» (нет — дописывается) */
  paramSet: bossOnly_(function(me, b){ const ok = ['Ставка присадки', 'Ставка ЧПУ: фрезеровка', 'Ставка ЧПУ: торцевая'], lab = String(b.label || ''), v = +b.value;
    if (ok.indexOf(lab) < 0) throw new Error('Нельзя менять: ' + lab); if (!(v > 0) || v > 1000) throw new Error('Ставка — число от 0 до 1000');
    const s = sh_(SH.params), last = Math.max(2, s.getLastRow()), A = s.getRange(2, 1, last - 1, 1).getValues();
    const i = A.findIndex(r => String(r[0]).trim().indexOf(lab) === 0); if (i >= 0) s.getRange(i + 2, 2).setValue(v); else s.appendRow([lab, v]); return { label: lab, value: v }; }),
  shareSet(me, b){ const e = Object.entries(b.shares || {}).filter(x => +x[1] > 0);
    if (e.length && Math.abs(e.reduce((a, x) => a + +x[1], 0) - 100) > 0.5) throw new Error('Доли должны давать 100%');
    append_(SH.takes, [now_(), me.id, b.order, b.op, 'доли ' + (e.length ? e.map(x => x[0] + ':' + Math.round(+x[1] * 100) / 100).join(',')   /* SHARE-IN 25.11: дробные доли (33,33) */ : 'сброс')]); return {}; },
  /* ученик просится на операцию: сообщение взявшему (если есть) или руководству и мастеру */
  askJoin(me, b){ const txt = me.name + ' просится помощником: ' + (b.opName || b.op) + ' · ' + b.order + '. Подключить — в списке участников задачи.';
    if (b.to) notifyOne_(String(b.to), txt, 'ask_me'); else { notifyBosses_('ask', txt); const o = read_(SH.orders, 2, 26).find(r => String(r[0]).trim() === String(b.order)); if (o && o[24]) notifyOne_(String(o[24]).trim(), txt); }
    return {}; },
  join(me, b){ if (!b.who || b.who === me.id) throw new Error('Выбери сотрудника'); append_(SH.takes, [now_(), b.who, b.order, b.op, 'подключён ' + me.id]); taskMsg_(String(b.who)); return {}; },
  /* ---- план выхода ---- */
  planSet(me, b){
    const d = b.date; if (!canEditPlan_(d) && !me.boss) throw new Error('Этот день уже не меняется');
    append_(SH.plans, [d, b.who && me.boss ? b.who : me.id, b.clear ? '' : (b.off ? '' : "'" + b.at), b.clear ? '' : (b.off ? 'да' : ''), b.clear ? 'очищено' : (b.reason || ''), now_()]);
    return {};
  },
  planBulk(me, b){
    const rows = []; (b.dates || []).forEach(d => { if (canEditPlan_(d)) rows.push([d, me.id, "'" + b.at, '', '', now_()]); });
    if (rows.length){ const s = sh_(SH.plans); s.getRange(s.getLastRow() + 1, 1, rows.length, 6).setValues(rows); }
    return { n: rows.length };
  },
  /* ---- комплектовка и монтаж ---- */
  kitAdd(me, b){
    if (mountAt_(b.order)) throw new Error('Монтаж начат — список закрыт');
    const row = append_(SH.kit, [b.order, b.sec, b.name, b.qty ? "'" + b.qty : '', me.id, '', '']);
    if (b.toLib) append_(SH.lib, [b.sec, b.name]);
    return { row };
  },
  kitSet(me, b){ // qty / packed / del
    const s = sh_(SH.kit);
    if (b.del || b.qty !== undefined){ const ord = s.getRange(b.row, 1).getValue(); if (mountAt_(ord)) throw new Error('Монтаж начат — список закрыт'); }
    if (b.del) s.getRange(b.row, 7).setValue('да');
    if (b.qty !== undefined) s.getRange(b.row, 4).setValue(b.qty ? "'" + b.qty : '');
    if (b.packed !== undefined) s.getRange(b.row, 6).setValue(b.packed ? 'да' : '');
    return {};
  },
  kitPackAll(me, b){ const s = sh_(SH.kit); read_(SH.kit, 2, 7).forEach(r => { if (String(r[0]) === String(b.order) && r[6] !== 'да') s.getRange(r[7], 6).setValue(b.packed ? 'да' : ''); }); return {}; },
  /* MNT2 30.11: «Выехали на монтаж» — b.crew (кто едет): каждому «Монтаж» взят/подключён и запущен счётчик; часы монтажа — от выезда */
  mountStart(me, b){ const r = findOrderRow_(b.order), op = String(b.op || ''); if (!/\.mont$/.test(op)) throw new Error('Нет операции монтажа');
    const crew = (b.crew || []).map(String).filter((x, i, a) => x && a.indexOf(x) === i && staffById_(x)), boss = isBoss_(me.id);
    if (!boss && crew.indexOf(me.id) < 0) throw new Error('Выезд отмечает тот, кто едет');   // AUD 30.11: права и повтор
    const cur = String(sh_(SH.orders).getRange(r, ORD.mountAt + 1).getValues()[0][0] || '').trim(), at = cur || now_(); if (!cur) sh_(SH.orders).getRange(r, ORD.mountAt + 1).setValue("'" + at);
    if (op) crew.forEach(id => { append_(SH.takes, [now_(), id, b.order, op, id === me.id ? 'взял' : 'подключён ' + me.id]); stopWork_(id);
      append_(SH.time, [Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'), id, b.order, op, '', '', '', '', '', '']); if (id !== me.id) taskMsg_(id); });
    if (crew.length) notifyBosses_('mount', '🚚 Выехали на монтаж: ' + b.order + ' · ' + crew.map(id => (staffById_(id) || [id, id])[1]).join(', ') + '.');
    return { at }; },
  noteAdd(me, b){ append_(SH.notes, [now_(), b.order, me.id, b.text, b.next ? 'да' : '']); return { at: now_() }; },
  /* ---- руководитель: состав заказа и сроки ---- */
  /* ---- новый заказ из приложения: строка в «Заказах»; состав (группы) добавляется уже в карточке ---- */
  orderAdd: bossOnly_(function(me, b){ const id = String(b.id || '').trim(); if (!id) throw new Error('Впиши № заказа');
    const s = sh_(SH.orders), ids = s.getRange(1, 1, s.getLastRow(), 1).getDisplayValues().map(x => String(x[0]).trim());
    if (ids.indexOf(id) >= 0) throw new Error('Заказ № ' + id + ' уже есть');
    if (!String(b.client || '').trim()) throw new Error('Впиши клиента');
    const row = new Array(26).fill(''); const d = v => /^\d{4}-\d\d-\d\d$/.test(String(v || '')) ? v : '';
    row[ORD.id] = "'" + id; row[ORD.client] = String(b.client).trim(); row[ORD.product] = String(b.product || '').trim(); row[ORD.sys] = b.sys === 'm2' ? 'м²' : '%';
    row[ORD.kind] = String(b.kind || 'Кухни, комоды'); row[ORD.cost] = Math.round(+b.cost || 0) || ''; row[ORD.term] = b.hard ? 'жёсткий' : 'мягкий';
    row[ORD.ship] = d(b.ship); row[ORD.ceh] = d(b.ceh); row[ORD.done] = d(b.done); row[ORD.status] = 'в работе'; row[ORD.master] = String(b.master || '');
    if (b.sys !== 'm2' && +b.cost > 0) row[ORD.mat0] = Math.round(+b.cost);   // «Готовые плиты» на всю стоимость — по умолчанию, правится в составе
    s.appendRow(row); return { id }; }),
  orderSet: bossOnly_(function(me, b){ // b.col — номер колонки 1..24 (только разрешённые)
    const allowed = [ORD.ship + 1, ORD.ceh + 1, ORD.done + 1, ORD.off + 1, ORD.prisManual + 1, ORD.team + 1, ORD.status + 1, ORD.master + 1, ORD.shopPct + 1];
    for (let c = ORD.mat0 + 1; c <= ORD.mat0 + 9; c++) allowed.push(c);
    if (allowed.indexOf(+b.col) < 0) throw new Error('Колонка не редактируется из приложения');
    const r = findOrderRow_(b.order), v = b.value;
    sh_(SH.orders).getRange(r, +b.col).setValue(v); return {};
  }),
  /* ---- закупка: добавляют все, статус ведёт руководитель / администратор ---- */
  buyAdd(me, b){ const n = String(b.name || '').trim(); if (!n) throw new Error('Впиши позицию');
    const cat = sh_(SH.buyCat); if (cat && !read_(SH.buyCat, 2, 1).some(r => String(r[0]).trim().toLowerCase() === n.toLowerCase())) cat.appendRow([n, '', 'добавлено из приложения']);
    const row = append_(SH.buy, [now_(), me.id, b.order || '', b.name, b.qty ? "'" + b.qty : '', 'нужно', now_(), me.id]);
    if (!me.boss) bossTgs_('buy_new').forEach(t => tg_('sendMessage', { chat_id: t, text: 'Закупка: ' + n + (b.qty ? ' × ' + b.qty : '') + (b.order ? ' (заказ ' + b.order + ')' : '') + ' — добавил ' + me.name + '.',
      reply_markup: { inline_keyboard: [[{ text: '☐ Куплено', callback_data: 'b:' + row + ':g' }], [{ text: 'Весь список', callback_data: 'list' }]] } }));
    return { row }; },
  /* BUYED 30.11: правка позиции закупки — руководитель или тот, кто добавил */
  buyEdit(me, b){ const s = sh_(SH.buy), row = +b.row; if (!(row >= 2) || row > s.getLastRow()) throw new Error('Нет строки'); const r = s.getRange(row, 1, 1, 8).getValues()[0];
    if (!isBoss_(me.id) && String(r[1]) !== me.id) throw new Error('Править может руководитель или тот, кто добавил'); const n = String(b.name || '').trim(); if (!n) throw new Error('Впиши позицию');
    s.getRange(row, 4, 1, 2).setValues([[n, b.qty ? "'" + String(b.qty) : '']]); if (b.order !== undefined && b.order !== null) s.getRange(row, 3).setValue(String(b.order).trim());   // BUY2 01.12: заказ из карточки
    s.getRange(row, 7, 1, 2).setValues([[now_(), me.id]]); return {}; },
  /* BUYDRAG 30.11: порядок и группы закупки (перетаскивание) — колонки I «группа», J «порядок»; пачкой */
  buyOrder: bossOnly_(function(me, b){ const s = sh_(SH.buy), L = (b.items || []).slice(0, 300), last = s.getLastRow();
    if (!String(s.getRange(1, 9).getValues()[0][0] || '')) s.getRange(1, 9, 1, 2).setValues([['группа', 'порядок']]);
    L.forEach(x => { const row = +x.row; if (row >= 2 && row <= last) s.getRange(row, 9, 1, 2).setValues([[String(x.grp || '').slice(0, 40), +x.ord || 0]]); }); return { n: L.length }; }),
  buySet: bossOnly_(function(me, b){
    const ok = ['нужно', 'заказано', 'получено', 'отменено']; if (ok.indexOf(b.status) < 0) throw new Error('Неизвестный статус');
    const s = sh_(SH.buy); s.getRange(b.row, 6, 1, 3).setValues([[b.status, now_(), me.id]]);
    return {}; }),
  /* ---- назначение задач: руководитель, администратор или мастер заказа ---- */
  taskAssign(me, b){ canAssign_(me, b.order); return { row: append_(SH.tasks, [b.order, b.op, b.who, b.due || '', 'назначил ' + me.id]) }; },
  taskUnassign(me, b){ const s = sh_(SH.tasks), ord = s.getRange(b.row, 1).getDisplayValue(); canAssign_(me, ord); s.getRange(b.row, 1, 1, 5).clearContent(); return {}; },
  /* ---- деньги: аванс просит сотрудник, выдаёт руководитель / администратор; зарплата — по закрытым заказам ---- */
  payRequest(me, b){ const a = Math.round(+b.amount || 0); if (!(a > 0)) throw new Error('Впиши сумму');
    if (read_(SH.pays, 2, 8).some(r => String(r[1]) === me.id && r[4] === 'запрос')) throw new Error('Предыдущий запрос ещё не рассмотрен');
    const row = append_(SH.pays, [now_(), me.id, 'аванс', a, 'запрос', '', '', String(b.note || '')]);
    notifyBosses_('adv', 'Запрос аванса: ' + me.name + ' — ' + a + ' ₾' + (b.note ? ' (' + b.note + ')' : '') + '. Решение — в «Людях».');
    return { row }; },
  payCancel(me, b){ const s = sh_(SH.pays), r = s.getRange(b.row, 1, 1, 8).getValues()[0];
    if (!me.boss && (String(r[1]) !== me.id || r[4] !== 'запрос')) throw new Error('Отменить можно только свой нерассмотренный запрос');   // руководитель — любую (ошибочная выплата)
    s.getRange(b.row, 5, 1, 3).setValues([['отменён', me.id, now_()]]); return {}; },
  payDecide: bossOnly_(function(me, b){ const ok = ['выдано', 'отклонено']; if (ok.indexOf(b.status) < 0) throw new Error('Неизвестное решение');
    const s = sh_(SH.pays), r = s.getRange(b.row, 1, 1, 8).getValues()[0]; if (r[4] !== 'запрос') throw new Error('Запрос уже рассмотрен');
    s.getRange(b.row, 5, 1, 3).setValues([[b.status, me.id, now_()]]);
    notifyOne_(String(r[1]), b.status === 'выдано' ? 'Аванс ' + r[3] + ' ₾ выдан.' : 'Запрос аванса ' + r[3] + ' ₾ отклонён.', 'pay_info'); return {}; }),
  payAdd: bossOnly_(function(me, b){ const a = Math.round(+b.amount || 0); if (!(a > 0)) throw new Error('Впиши сумму');
    const type = b.type === 'аванс' ? 'аванс' : 'зарплата';
    const row = append_(SH.pays, [now_(), b.who, type, a, 'выдано', me.id, now_(), String(b.note || ''), b.order ? "'" + b.order : '']);
    notifyOne_(String(b.who), (type === 'аванс' ? 'Выдан аванс ' : 'Выплачена зарплата ') + a + ' ₾.', 'pay_info'); return { row }; }),
  /* ---- доделки: хвосты, «взять с собой», гарантия — по любому заказу, в т.ч. сданному; оплата — отметкой на исполнителя при «сделано» ---- */
  fixAdd(me, b){ const t = String(b.text || '').trim(); if (!t) throw new Error('Впиши, что сделать'); if (!String(b.order || '').trim()) throw new Error('Нет заказа');
    const type = ['хвост', 'взять', 'гарантия'].indexOf(b.type) >= 0 ? b.type : 'хвост', who = me.boss ? String(b.who || '') : '', pay = me.boss ? Math.max(0, Math.round(+b.pay || 0)) : 0;
    const row = append_(fixSh_(), [now_(), "'" + String(b.order).trim(), me.id, t, type, 'открыта', '', '', who, pay || '', '']);
    if (who && who !== me.id) notifyOne_(who, '🔧 Доделка' + (pay ? ' · ' + pay + ' ₾' : '') + ': ' + t + ' · заказ ' + b.order + '.', 'fix_info'); return { row }; },
  fixEdit: bossOnly_(function(me, b){ const s = sh_(SH.fix), r = s.getRange(+b.row, 1, 1, 11).getValues()[0]; if (r[5] !== 'открыта') throw new Error('Доделка уже закрыта');
    const who = String(b.who || ''), pay = Math.max(0, Math.round(+b.pay || 0)); s.getRange(+b.row, 9, 1, 2).setValues([[who, pay || '']]);
    if (who && who !== me.id && (who !== String(r[8]) || pay !== (+r[9] || 0))) notifyOne_(who, '🔧 Доделка' + (pay ? ' · ' + pay + ' ₾' : '') + ': ' + r[3] + ' · заказ ' + r[1] + '.', 'fix_info'); return {}; }),
  fixDone(me, b){ const s = sh_(SH.fix), r = s.getRange(+b.row, 1, 1, 11).getValues()[0]; if (r[5] !== 'открыта') return {};
    const pay = +r[9] || 0, who = String(r[8] || ''); let mk = '';
    if (pay > 0 && who) mk = append_(SH.marks, [now_(), who, "'" + String(r[1]).trim(), 'korpus', 'fix' + b.row, 'доделка: ' + String(r[3]).slice(0, 60), 100, pay, 0, '', '', '']);
    s.getRange(+b.row, 6, 1, 6).setValues([['сделана', now_(), me.id, who, pay || '', mk]]); return { mark: mk }; },
  fixUndo: bossOnly_(function(me, b){ const s = sh_(SH.fix), r = s.getRange(+b.row, 1, 1, 11).getValues()[0];
    if (r[10]) sh_(SH.marks).getRange(+r[10], 12).setValue('да');   // оплата снимается
    s.getRange(+b.row, 6, 1, 6).setValues([['открыта', '', '', r[8], r[9], '']]); return {}; }),
  fixDel: bossOnly_(function(me, b){ const s = sh_(SH.fix), r = s.getRange(+b.row, 1, 1, 11).getValues()[0]; if (r[10]) sh_(SH.marks).getRange(+r[10], 12).setValue('да');
    s.getRange(+b.row, 6).setValue('удалена'); return {}; }),
  /* премия по заказу — отдельная отметка «премия»: входит в заработок по этому заказу */
  bonusAdd: bossOnly_(function(me, b){ const a = Math.round(+b.amount || 0); if (!(a > 0)) throw new Error('Впиши сумму');
    const row = append_(SH.marks, [now_(), b.who, "'" + b.order, 'korpus', 'premia', 'премия', 100, a, 0, '', '', '']);
    notifyOne_(String(b.who), 'Премия ' + a + ' ₾ по заказу ' + b.order + '.', 'bonus_info'); return { row }; }),
  /* типы сообщений бота для руководителя / админа (свои настройки) — «Сотрудники», колонка J */
  /* свои уведомления: руководство — какие сообщения получать; все — какие напоминания выключить ('-код') */
  notifySet(me, b){ const pos = me.boss ? (b.types || []).filter(x => NTYPES_[x]) : [], neg = (b.types || []).filter(x => x[0] === '-' && ETYPES_[x.slice(1)]);
    const v = me.boss && !pos.length ? ['никаких'].concat(neg) : pos.concat(neg);
    const r = read_(SH.staff, 2, 1).find(x => String(x[0]) === me.id); sh_(SH.staff).getRange(r[1], 10).setValue(v.join(', ')); return {}; },
  payMode: bossOnly_(function(me, b){ const r = read_(SH.staff, 2, 1).find(x => String(x[0]) === String(b.who)); if (!r) throw new Error('Нет сотрудника');
    sh_(SH.staff).getRange(r[1], 9).setValue(b.mode === 'free' ? 'без лимита' : 'до заработанного'); return {}; }),
  /* ---- снимок отставания заказов (считает приложение) — утром бот пишет мастеру ---- */
  lagSnap(me, b){ const pr = PropertiesService.getScriptProperties(); pr.setProperty('LAG', JSON.stringify({ at: now_(), items: (b.items || []).slice(0, 30) })); return {}; },
  /* ---- карта навыков: руководитель выставляет уровни 0–3 прямо из приложения ---- */
  skillSet: bossOnly_(function(me, b){
    const lv = b.level === '' || b.level == null ? '' : +b.level; if (lv !== '' && !(lv >= 0 && lv <= 3)) throw new Error('Уровень 0–3');
    const s = sh_(SH.skills); if (!s) throw new Error('Нет листа «Навыки»');
    const k = skills_(), r = k.rows.find(x => x.code === b.code); if (!r) throw new Error('Нет навыка ' + b.code);
    let c = k.ids.indexOf(String(b.who));
    if (c < 0){ const st = read_(SH.staff, 2, 2).find(x => String(x[0]) === String(b.who)); if (!st) throw new Error('Нет сотрудника ' + b.who);
      c = k.ids.length; s.getRange(1, c + 3).setValue(st[1] + ' ' + b.who); }
    const cell = s.getRange(r.row, c + 3), old = cell.getValue(); cell.setValue(lv);
    if (String(old) !== String(lv)){ let lg = sh_(SH.skillLog); if (!lg){ lg = book_().insertSheet(SH.skillLog); lg.appendRow(['Дата', 'Сотрудник ID', 'Навык', 'Было', 'Стало', 'Кто изменил']); }
      lg.appendRow([now_(), String(b.who), b.code, old === '' ? '' : old, lv, me.id]); }   // история — для флага «без роста»
    cell.setBackground(lv === '' ? '#fcf2cc' : '#d1e6fa'); return {}; }),
  /* ---- SKEDIT (30.11): список навыков правится из приложения — название, новый навык, удаление (код навыка — латиница, для связи с «Операции», колонка K) ---- */
  skillName: bossOnly_(function(me, b){ const nm = String(b.name || '').trim(); if (!nm) throw new Error('Пустое название');
    const k = skills_(); if (!k) throw new Error('Нет листа «Навыки»'); const r = k.rows.find(x => x.code === b.code); if (!r) throw new Error('Нет навыка ' + b.code);
    sh_(SH.skills).getRange(r.row, 1).setValue(nm); return {}; }),
  skillAdd: bossOnly_(function(me, b){ const nm = String(b.name || '').trim(); if (!nm) throw new Error('Пустое название');
    const s = sh_(SH.skills); if (!s) throw new Error('Нет листа «Навыки»'); const k = skills_(), have = new Set(k.rows.map(x => x.code));
    let base = skCode_(nm) || 'skill', code = base, i = 0; const ab = 'abcdefghijklmnopqrstuvwxyz'; while (have.has(code)) { code = base + '_' + ab[i % 26] + (i >= 26 ? ab[Math.floor(i / 26) % 26] : ''); i++; }
    s.getRange(s.getLastRow() + 1, 1, 1, 2).setValues([[nm, code]]); return { code }; }),
  skillDel: bossOnly_(function(me, b){ const k = skills_(); if (!k) throw new Error('Нет листа «Навыки»'); const r = k.rows.find(x => x.code === b.code); if (!r) throw new Error('Нет навыка ' + b.code);
    const used = read_(SH.ops, 2, 11).filter(x => String(x[10]).trim() === b.code).map(x => String(x[5])); if (used.length) throw new Error('Навык нужен операциям: ' + used.slice(0, 3).join(', ') + (used.length > 3 ? '…' : '') + ' — сначала смени им навык в «Нормах»');   // AUD 30.11
    sh_(SH.skills).deleteRow(r.row); return {}; }),
  /* ---- OPEDIT (30.11): руководитель правит операцию — название (F), доля % (G), навык (K); строка сверяется по коду операции (E) ---- */
  opEdit: bossOnly_(function(me, b){ const s = sh_(SH.ops), row = +b.row; if (!(row >= 2) || row > s.getLastRow()) throw new Error('Нет строки операции');
    if (String(s.getRange(row, 5).getValues()[0][0]).trim() !== String(b.code)) throw new Error('Операции сдвинулись — обнови приложение');
    const col = { name: 6, pct: 7, skill: 11 }[b.field]; if (!col) throw new Error('Поле ' + b.field);
    let v = b.value; if (b.field === 'name'){ v = String(v || '').trim(); if (!v) throw new Error('Пустое название'); }
    else if (b.field === 'pct'){ v = v === '' || v === null ? '' : +v; if (v !== '' && !(v >= 0 && v <= 100)) throw new Error('Доля — от 0 до 100 %'); }   // AUD 30.11
    else { v = String(v || 'простая').trim(); const k = skills_(); if (v !== 'простая' && k && !k.rows.some(x => x.code === v)) throw new Error('Нет навыка ' + v); }
    s.getRange(row, col).setValue(v); return {}; }),
  /* ---- план на завтра: задачи на день (лист «Задачи», пометка «план», срок = день плана) ---- */
  planTask(me, b){ const d = String(b.date || ''); if (!/^\d{4}-\d\d-\d\d$/.test(d) || d <= today_()) throw new Error('План — на завтра и дальше');
    const who = b.who && me.boss ? String(b.who) : me.id;
    if (read_(SH.tasks, 2, 5).some(r => String(r[0]).trim() === String(b.order) && String(r[1]).trim() === b.op && String(r[2]).trim() === who && String(r[3]).slice(0, 10) === d)) return {};
    return { row: append_(SH.tasks, ["'" + b.order, b.op, who, d, 'план ' + me.id]) }; },
  planUntask(me, b){ const s = sh_(SH.tasks), r = s.getRange(b.row, 1, 1, 5).getValues()[0];
    if (!me.boss && !(String(r[2]).trim() === me.id && String(r[4]).indexOf('план') === 0)) throw new Error('Эту задачу поставил руководитель — снять может он');
    s.getRange(b.row, 1, 1, 5).clearContent(); return {}; },
  extraAdd: bossOnly_(function(me, b){ return { row: append_(SH.extras, [b.order, b.grp, b.name, b.pct === null || b.pct === '' ? '' : +b.pct, '']) }; }),
  extraDel: bossOnly_(function(me, b){ sh_(SH.extras).getRange(b.row, 1, 1, 5).clearContent(); return {}; })
};

/* ============ BLOCK: DOMAIN HELPERS ============ */
// лист «Навыки»: колонки C… — сотрудники («Имя ID»), строки — навыки с кодом в колонке B
function skCode_(nm){ const T = { а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'c',ч:'ch',ш:'sh',щ:'sch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya' };   // SKEDIT: код навыка из названия — латиница и «_»
  return String(nm).toLowerCase().split('').map(c => T[c] !== undefined ? T[c] : /[a-z0-9]/.test(c) ? c : ' ').join('').trim().split(/\s+/).slice(0, 3).join('_').replace(/_+/g, '_').slice(0, 24).replace(/^_|_$/g, ''); }
function skills_(){ const s = sh_(SH.skills); if (!s) return null;
  const lr = s.getLastRow(), lc = s.getLastColumn(); if (lr < 1 || lc < 3) return { ids: [], rows: [] };
  const v = s.getRange(1, 1, lr, lc).getValues();
  const ids = v[0].slice(2).map(h => (String(h).trim().match(/(\S+)$/) || ['', ''])[1]);
  const rows = []; for (let i = 1; i < v.length; i++){ const code = String(v[i][1]).trim();
    if (/^[a-z_]+$/.test(code)) rows.push({ name: String(v[i][0]), code, vals: v[i].slice(2).map(x => x === '' || x === null ? '' : +x), row: i + 1 }); }
  return { ids, rows }; }
// отрезки смены: колонка L «08:10–12:00, 13:00–»; у старых строк — по «Пришёл/Ушёл»
function segs_(r){ const L = String(r[11] || '').trim();
  if (L) return L.split(',').map(x => { const p = x.trim().split('–'); return { s: p[0], e: p[1] || '' }; });
  return [{ s: String(r[2]), e: r[3] ? String(r[3]) : '' }]; }
function segStr_(g){ return g.map(x => x.s + '–' + x.e).join(', '); }
function segMin_(g, now){ return g.reduce((a, x) => { const e = x.e || now; if (!e) return a; let m = toMin_(e) - toMin_(x.s); if (m < 0) m += 1440; return a + m; }, 0); }
function toMin_(s){ const p = String(s).split(':').map(Number); return p[0] * 60 + (p[1] || 0); }
function latestPlan_(who, date){
  let best = null; read_(SH.plans, 2, 6).forEach(r => { if (String(r[0]).slice(0, 10) === date && String(r[1]) === who) best = r; });
  if (!best || best[4] === 'очищено') return null; return { at: String(best[2]), off: best[3] === 'да', reason: best[4] };
}
function canEditPlan_(d){ const p = params_(), t = today_();
  const diff = dayDiff_(d, t); return diff > 1 || (diff === 1 && toMin_(hm_()) < toMin_(p.planTo)); }
function tookTask_(id, order, op){ order = String(order).trim(); let took = false;
  read_(SH.takes, 2, 5).forEach(r => { if (String(r[1]) !== id || String(r[2]).trim() !== order || String(r[3]).trim() !== op) return; const a = String(r[4]); if (a === 'взял') took = true; else if (a === 'отменил') took = false; });
  if (!took) took = read_(SH.tasks, 2, 5).some(r => String(r[0]).trim() === order && String(r[1]).trim() === op && String(r[2]).trim() === id);
  return took; }
function stopWork_(who, endAt){ const s = sh_(SH.time); if (!s) return; let now = new Date(), endS = now_();   // endAt 'HH:mm' сегодня — остановить задним числом (не позже «сейчас»)
  if (endAt){ const e = utcMs_(today_() + ' ' + endAt); if (e < now.getTime()){ now = new Date(e); endS = today_() + ' ' + endAt; } }
  let hit = false; read_(SH.time, 2, 6).forEach(r => { if (String(r[1]) === who && !r[4]){ hit = true; const st = utcMs_(r[0]); if (st > now.getTime()){ s.getRange(r[6], 5, 1, 2).setValues([[cell_(r[0]), 0]]); return; } s.getRange(r[6], 5, 1, 2).setValues([[endS, Math.max(0, Math.round((now - st) / 6e4))]]); } }); if (hit) msgDrop_(who); }
function utcMs_(s){ const p = String(s).split(/[- :]/).map(Number); return Date.UTC(p[0], p[1] - 1, p[2], p[3] || 0, p[4] || 0) - 4 * 3600e3; }   // время таблицы — Тбилиси (UTC+4)
function canAssign_(me, order){ if (me.boss) return;
  const m = sh_(SH.orders).getRange(findOrderRow_(order), ORD.master + 1).getDisplayValue().trim();
  if (m !== me.id) throw new Error('Назначать задачи может руководитель или мастер заказа'); }
function notifyBuy_(r){ // получено → тем, кто добавил позицию, и тем, кто работает по заказу
  const ids = {}; ids[String(r[1])] = 1; const ord = String(r[2]).trim();
  if (ord){ read_(SH.takes, 2, 5).forEach(x => { if (String(x[2]).trim() === ord) ids[String(x[1])] = 1; });
    read_(SH.tasks, 2, 5).forEach(x => { if (String(x[0]).trim() === ord && x[2]) ids[String(x[2]).trim()] = 1; }); }
  const text = 'Получено: ' + r[3] + (r[4] ? ' × ' + r[4] : '') + (ord ? ' · заказ ' + ord : '');
  staffTg_().filter(x => ids[x.id] && empOn_(x.id, 'buy_got')).forEach(x => { try { send_(x.tg, text); } catch (e) {} }); }
function mountAt_(order){ try { return sh_(SH.orders).getRange(findOrderRow_(order), ORD.mountAt + 1).getDisplayValue(); } catch (e){ return ''; } }

/* ============ BLOCK: TELEGRAM BOT ============ */
function tg_(method, payload){
  const r = UrlFetchApp.fetch('https://api.telegram.org/bot' + token_() + '/' + method, { method: 'post', contentType: 'application/json', payload: JSON.stringify(payload), muteHttpExceptions: true });
  return JSON.parse(r.getContentText());
}
/* триггеры ставятся сами при первом запуске новой версии (без ручного setup) */
function ensureTriggers_(){ const pr = PropertiesService.getScriptProperties(); if (pr.getProperty('TRG') === 'v3') return;
  try { const has = n => ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === n);
    if (!has('remindMorning930')){ const m = toMin_(params_().remindBuy);
      ScriptApp.newTrigger('remindMorning930').timeBased().atHour(Math.floor(m / 60)).nearMinute(m % 60).everyDays(1).inTimezone(TZ).create(); }
    if (!has('checkTimers')) ScriptApp.newTrigger('checkTimers').timeBased().everyMinutes(15).create();
    pr.setProperty('TRG', 'v3'); } catch (e) {} }
/* свой таймер: время вышло — один вопрос в бот (Время: H — план, мин; I — когда спросили) */
function checkTimers(){ try { autoCloseShifts_(); } catch (e) {} const s = sh_(SH.time); if (!s) return; const now = Date.now();   // SHIFT21: робот закрывает смены
  read_(SH.time, 2, 9).forEach(r => { const pl = +r[7] || 0; if (r[4] || !pl || r[8]) return; const el = (now - utcMs_(r[0])) / 6e4; if (el < pl) return;
    const st = staffById_(r[1]); s.getRange(r[9], 9).setValue(now_()); if (!st || !st[3]) return;
    const o = read_(SH.orders, 2, 3).find(x => String(x[0]).trim() === String(r[2]).trim()), lbl = (o ? o[1] + ' · ' + o[2] + ' · ' : '') + opName_(r[2], r[3]);
    const h = Math.floor(el / 60), m = Math.round(el % 60);
    const q = tg_('sendMessage', { chat_id: String(st[3]), text: '⏱ ' + lbl + '\nПрошло ' + (h ? h + ' ч ' : '') + (m ? m + ' мин' : '') + ' — продолжаешь?',
      reply_markup: { inline_keyboard: [[{ text: '+30 мин', callback_data: 'tx:30:' + r[9] }, { text: '+1 ч', callback_data: 'tx:60:' + r[9] }, { text: '+2 ч', callback_data: 'tx:120:' + r[9] }], [{ text: '⏸ Пауза', callback_data: 'p' }]] } });
    if (q && q.ok) msgKeep_('TQ_' + st[0], st[3], q.result.message_id); }); }
/* конструктор → Job, mode:'new': заказа ещё нет — создать строку «Заказы» (клиент, изделие, система, сроки, площади групп из деталей), дальше — как link.
   order: {id?, client, product, sys:'m2'|'pct', kind, cost, hard, ship, ceh, done, modules:[…как в link]}; id пустой — Job выдаёт: инициалы клиента + ДДММ (+ -01, -02 для нескольких изделий) */
function orderNew_(b){ if (b.mode !== 'new') return []; const s = sh_(SH.orders), out = [];
  const ids = () => s.getRange(1, 1, s.getLastRow(), 1).getDisplayValues().map(x => String(x[0]).trim());
  const hdr = s.getRange(1, ORD.mat0 + 1, 1, 9).getDisplayValues()[0].map(h => String(h).split('·').pop().trim());
  const pctG = {}; read_(SH.ops, 2, 2).forEach(r => { if (/%/.test(String(r[0]))) pctG[String(r[1]).trim()] = 1; });
  const pr = b.project || {}, list = b.orders || [], d = v => /^\d{4}-\d\d-\d\d$/.test(String(v || '')) ? v : '';
  list.forEach((o, i) => { let id = String(o.id || '').trim(); const have = ids();
    if (id && have.indexOf(id) >= 0) return;   // уже есть — просто привязка
    const client = String(o.client || pr.client || '').trim(); if (!client) throw new Error('Нет клиента у изделия ' + (o.product || i + 1));
    if (!id){ const ini = client.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join(''), dd = Utilities.formatDate(new Date(), TZ, 'ddMM');
      id = ini + ' ' + dd + (list.length > 1 ? '-' + String(i + 1).padStart(2, '0') : ''); let n = 2; const base = id; while (have.indexOf(id) >= 0) id = base + '-' + String(n++).padStart(2, '0'); }   // второе изделие того же клиента в тот же день — «-02»
    const sys = o.sys === 'pct' ? 'pct' : 'm2', row = new Array(27).fill('');
    row[ORD.id] = "'" + id; row[ORD.client] = client; row[ORD.product] = String(o.product || pr.name || '').trim(); row[ORD.sys] = sys === 'm2' ? 'м²' : '%';
    row[ORD.kind] = String(o.kind || 'Кухни, комоды'); row[ORD.cost] = Math.round(+o.cost || 0) || ''; row[ORD.term] = o.hard ? 'жёсткий' : 'мягкий';
    row[ORD.ship] = d(o.ship); row[ORD.ceh] = d(o.ceh); row[ORD.done] = d(o.done); row[ORD.status] = 'в работе';
    if (o.team) row[ORD.team] = [].concat(o.team).join(', '); if (o.master) row[ORD.master] = String(o.master); if (+o.shopPct > 0 && +o.shopPct < 100) row[ORD.shopPct] = Math.round(+o.shopPct);
    // площади групп по деталям; в системе «%» группы с нормами в % (корпус) получают стоимость, остальные (dop, МДФ…) — площадь, как в ручном заказе
    const area = {}; (o.modules || []).forEach(m => (m.parts || []).forEach(p => { const g = String(p.group || m.group || 'korpus'); area[g] = (area[g] || 0) + (+p.area || 0); }));
    Object.keys(area).forEach(g => { const c = hdr.indexOf(g); if (c < 0 || (sys === 'pct' && pctG[g])) return; row[ORD.mat0 + c] = Math.max(0.01, Math.round(area[g] * 100) / 100); });
    if (sys === 'pct' && +o.cost > 0) row[ORD.mat0] = Math.round(+o.cost);
    s.appendRow(row); o.id = id; out.push({ id, product: row[ORD.product] }); });
  b.mode = 'link'; return out; }
/* сообщения бота с кнопками для идущей задачи (вопрос таймера, «Пора») — после паузы/закрытия кнопки снимаются */
function msgKeep_(key, chat, id){ try { const pr = PropertiesService.getScriptProperties(); let a = []; try { a = JSON.parse(pr.getProperty(key) || '[]'); } catch (e) {}
  a.push({ c: String(chat), id }); pr.setProperty(key, JSON.stringify(a.slice(-10))); } catch (e) {} }
function msgDrop_(who){ try { const pr = PropertiesService.getScriptProperties(); ['TQ_' + who].forEach(key => { const v = pr.getProperty(key); if (!v) return; pr.deleteProperty(key);
  JSON.parse(v).forEach(x => tg_('editMessageReplyMarkup', { chat_id: x.c, message_id: x.id, reply_markup: { inline_keyboard: [] } })); }); } catch (e) {} }
/* ===== BLOCK: START PING — отложенный старт: напоминание точно ко времени (Время: J «Напомнить о старте» = ждёт/отправлено) ===== */
function pingAt_(at){ try { const has = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'startPing').length;
  if (has < 5) ScriptApp.newTrigger('startPing').timeBased().at(new Date(at.getTime() + 20e3)).create(); } catch (e) {} }
function startPing(){ const s = sh_(SH.time); if (!s) return; const now = Date.now(); let next = 0;
  read_(SH.time, 2, 10).forEach(r => { if (r[9] !== 'ждёт' || r[4]) return; const st = utcMs_(r[0]);
    if (st > now + 60e3){ next = next ? Math.min(next, st) : st; return; }
    s.getRange(r[10], 10).setValue('отправлено'); const p = staffById_(r[1]); if (!p || !p[3]) return;
    const o = read_(SH.orders, 2, 3).find(x => String(x[0]).trim() === String(r[2]).trim());
    const q = tg_('sendMessage', { chat_id: String(p[3]), text: '▶ Пора: ' + (o ? o[1] + ' · ' + o[2] + ' · ' : '') + opName_(r[2], r[3]) + '\nВремя пошло.', reply_markup: { inline_keyboard: [[{ text: '⏸ Пауза', callback_data: 'p' }]] } });
    if (q && q.ok) msgKeep_('TQ_' + p[0], p[3], q.result.message_id); });
  try { ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'startPing').forEach(t => ScriptApp.deleteTrigger(t)); } catch (e) {}
  if (next) pingAt_(new Date(next)); }
/* ===== END BLOCK: START PING ===== */
/* утро: закупка, если список не закрыт; отставание заказов — мастеру (нет мастера — руководству) */
function remindMorning930(){
  const need = read_(SH.buy, 2, 8).filter(r => r[5] === 'нужно');
  if (need.length) bossTgs_('buy_morning').forEach(t => sendBuyList_(t, 'Закупка не закрыта'));
  let lag = null; try { lag = JSON.parse(PropertiesService.getScriptProperties().getProperty('LAG') || 'null'); } catch (e) {}
  if (!lag || !lag.items) return; const orders = read_(SH.orders, 2, 26);
  lag.items.filter(x => x.cls === 'bad').forEach(x => { const o = orders.find(r => String(r[0]).trim() === x.order); if (!o || String(o[11]).trim() === 'сдан') return;
    const txt = 'Заказ ' + x.label + ' отстаёт: ' + x.txt + ' до «' + x.dl + '» ' + x.date + '.';
    const m = String(o[24] || '').trim(), mBoss = m && isBoss_(m);
    if (m && !mBoss){ if (String(params_().lagMaster).trim() === 'да') notifyOne_(m, txt, 'lag_master'); } else if (m) { if (wants_(m, 'lag')) notifyOne_(m, txt); } else notifyBosses_('lag', txt); }); }
/* ============ BLOCK: BOT (вебхук: закупка галками в чате) ============ */
function tgSecret_(){ const pr = PropertiesService.getScriptProperties(); let s = pr.getProperty('TG_SECRET'); if (!s){ s = Utilities.getUuid().replace(/-/g, ''); pr.setProperty('TG_SECRET', s); } return s; }
function ensureWebhook_(){ const pr = PropertiesService.getScriptProperties(); if (pr.getProperty('HOOK') === 'v1') return;
  try { const url = ScriptApp.getService().getUrl(); if (!url || !/\/exec$/.test(url)) return;
    const r = tg_('setWebhook', { url: url + '?tg=' + tgSecret_(), allowed_updates: ['message', 'callback_query'], drop_pending_updates: true });
    if (r && r.ok) pr.setProperty('HOOK', 'v1'); } catch (e) {} }
/* типы сообщений руководству; пусто в колонке J — набор по умолчанию */
const NTYPES_ = { arrive: 'Пришёл / вернулся сотрудник', arrive_plan: 'К приходу — план и опоздание', leave: 'Ушёл сотрудник (итог дня)', buy_new: 'Новая закупка — сразу', buy_morning: 'Список закупки утром',
  adv: 'Запрос аванса', ask: 'Просится помощником', lag: 'Заказ отстаёт от срока' };
const NDEF_ = ['arrive', 'buy_new', 'buy_morning', 'adv', 'ask'];
function subsOf_(v){ v = String(v || '').trim(); if (!v) return NDEF_.slice(); return v.split(',').map(x => x.trim()).filter(Boolean); }
/* напоминания сотруднику: включены, пока не выключил сам */
const ETYPES_ = { plan_remind: 'Напоминание о плане на завтра', close_remind: 'Напоминание закрыть смену', morning_remind: 'Незакрытая вчерашняя смена', task_msg: '«Мои задачи» в чате бота',
  pay_info: 'Аванс и выплаты', bonus_info: 'Премии', splash: 'Пиздюли по утрам', ask_me: 'Просятся ко мне помощником', fix_info: 'Мне назначили доделку', lag_master: 'Мой заказ отстаёт (я мастер)' };
function empOn_(id, type){ const r = read_(SH.staff, 2, 10).find(x => String(x[0]) === String(id)); return !r || String(r[9] || '').split(',').map(x => x.trim()).indexOf('-' + type) < 0; }
function isBoss_(id){ const r = read_(SH.staff, 2, 5).find(x => String(x[0]) === String(id)); return !!r && BOSS_ROLES.indexOf(String(r[4]).trim()) >= 0; }
function wants_(id, type){ const r = read_(SH.staff, 2, 10).find(x => String(x[0]) === String(id)); return !!r && subsOf_(r[9]).indexOf(type) >= 0; }
function bossTgs_(type){ const ids = read_(SH.staff, 2, 10).filter(r => BOSS_ROLES.indexOf(String(r[4]).trim()) >= 0 && (!type || subsOf_(r[9]).indexOf(type) >= 0)).map(r => String(r[0]));
  return staffTg_().filter(x => ids.indexOf(x.id) >= 0).map(x => x.tg); }
function bossByTg_(tgId){ return read_(SH.staff, 2, 7).find(r => String(r[3]) === String(tgId) && BOSS_ROLES.indexOf(String(r[4]).trim()) >= 0 && String(r[6]).trim() !== 'нет'); }
/* кнопка позиции: «☐ Название — 6 шт»; подробно — + заказ. Без единицы в кол-ве — «шт» */
function qtyU_(q){ q = String(q || '').trim(); if (!q) return ''; return /[a-zа-я²]/i.test(q) ? q : q + ' шт'; }
function buyBtn_(r, det){ const got = r[5] === 'получено', ord = String(r[2]).trim(), q = qtyU_(r[4]);
  return [{ text: (got ? '✅ ' : '☐ ') + r[3] + (q ? ' — ' + q : '') + (det && ord ? ' · ' + ord : ''), callback_data: 'b:' + r[8] + ':' + (got ? 'n' : 'g') }]; }
function buyKb_(rows, det){ return { inline_keyboard: rows.map(r => buyBtn_(r, det)).concat([[{ text: 'Обновить список', callback_data: 'list' }, { text: det ? 'Кратко' : 'Подробнее', callback_data: det ? 'mc' : 'md' }]]) }; }
function esc_(t){ return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function buyText_(rows, title){ const left = rows.filter(r => r[5] !== 'получено').length;
  return '<b>' + esc_(title || 'Закупка') + '</b> — ' + (left ? 'осталось ' + left + ' из ' + rows.length : 'всё куплено ✅'); }
function sendBuyList_(chatId, title, det){ const need = read_(SH.buy, 2, 8).filter(r => r[5] === 'нужно' || r[5] === 'заказано').slice(0, 40);
  if (!need.length) return tg_('sendMessage', { chat_id: chatId, text: 'Закупка закрыта ✅' });
  return tg_('sendMessage', { chat_id: chatId, text: buyText_(need, title), parse_mode: 'HTML', reply_markup: buyKb_(need, det) }); }
function buyRowsFromKb_(kb){ const all = read_(SH.buy, 2, 8);
  return [].concat.apply([], kb).map(b => { const mm = String(b.callback_data || '').match(/^b:(\d+):/); return mm ? all.find(x => x[8] === +mm[1]) : null; }).filter(Boolean); }
function handleTg_(u){
  if (u.callback_query && /^(w:|p$|t$)/.test(String(u.callback_query.data || ''))){ taskTap_(u.callback_query); return; }
  if (u.callback_query && /^(sc$|sx:[1-6]$)/.test(String(u.callback_query.data || ''))){ shiftTap_(u.callback_query); return; }   // SHIFT21
  if (u.callback_query && /^tx:/.test(String(u.callback_query.data || ''))){ const q = u.callback_query, m = String(q.data).match(/^tx:(\d+):(\d+)$/), s = sh_(SH.time);
    const r = m ? s.getRange(+m[2], 1, 1, 9).getValues()[0] : null, st = read_(SH.staff, 2, 7).find(x => String(x[3]) === String(q.from.id));
    if (!r || !st || String(r[1]) !== String(st[0]) || r[4]){ tg_('answerCallbackQuery', { callback_query_id: q.id, text: 'Счётчик уже остановлен' }); return; }
    const el = (Date.now() - utcMs_(cell_(r[0]))) / 6e4; s.getRange(+m[2], 8, 1, 2).setValues([[Math.round(el) + +m[1], '']]);   // новый срок от текущего момента
    tg_('answerCallbackQuery', { callback_query_id: q.id, text: 'Ок, спрошу через ' + (+m[1] >= 60 ? (+m[1] / 60) + ' ч' : m[1] + ' мин') });
    tg_('editMessageReplyMarkup', { chat_id: q.message.chat.id, message_id: q.message.message_id, reply_markup: { inline_keyboard: [] } }); return; }
  if (u.callback_query){ const q = u.callback_query, boss = bossByTg_(q.from.id), d = String(q.data || '');
    if (!boss){ tg_('answerCallbackQuery', { callback_query_id: q.id, text: 'Только для руководителя' }); return; }
    if (d === 'list'){ tg_('answerCallbackQuery', { callback_query_id: q.id }); sendBuyList_(q.message.chat.id); return; }
    if (d === 'md' || d === 'mc'){ tg_('answerCallbackQuery', { callback_query_id: q.id }); const rows = buyRowsFromKb_((q.message.reply_markup || {}).inline_keyboard || []);
      if (rows.length) tg_('editMessageText', { chat_id: q.message.chat.id, message_id: q.message.message_id, text: buyText_(rows, String(q.message.text || '').split(' — ')[0]), parse_mode: 'HTML', reply_markup: buyKb_(rows, d === 'md') });
      return; }
    const m = d.match(/^b:(\d+):([gn])$/); if (!m){ tg_('answerCallbackQuery', { callback_query_id: q.id }); return; }
    const s = sh_(SH.buy), row = +m[1], r = s.getRange(row, 1, 1, 8).getValues()[0], st = m[2] === 'g' ? 'получено' : 'нужно';
    if (r[5] !== st && r[3]){ s.getRange(row, 6, 1, 3).setValues([[st, now_(), String(boss[0])]]); }   // повтор того же нажатия ничего не меняет
    tg_('answerCallbackQuery', { callback_query_id: q.id, text: (st === 'получено' ? '✅ Куплено: ' : 'Вернул в список: ') + r[3] });
    const kb = (q.message.reply_markup && q.message.reply_markup.inline_keyboard) || [], rows = buyRowsFromKb_(kb);   // перерисовать по таблице
    const det = kb.some(rw => rw.some(b => b.callback_data === 'mc'));   // сейчас открыт подробный вид
    const single = !kb.some(rw => rw.some(b => b.callback_data === 'list' && b.text === 'Обновить список'));   // одиночное сообщение о новой закупке
    if (single && rows.length) tg_('editMessageReplyMarkup', { chat_id: q.message.chat.id, message_id: q.message.message_id, reply_markup: { inline_keyboard: rows.map(r => buyBtn_(r)).concat([[{ text: 'Весь список', callback_data: 'list' }]]) } });
    else if (rows.length){ const title = String(q.message.text || '').split(' — ')[0] || 'Закупка';
      tg_('editMessageText', { chat_id: q.message.chat.id, message_id: q.message.message_id, text: buyText_(rows, title), parse_mode: 'HTML', reply_markup: buyKb_(rows, det) }); }
    return; }
  const msg = u.message; if (!msg || !msg.text) return; const t = msg.text.trim().toLowerCase();
  if (t === '/start' || t === '/buy' || t === 'закупка' || t === '/закупка'){
    if (bossByTg_(msg.from.id)) sendBuyList_(msg.chat.id); else tg_('sendMessage', { chat_id: msg.chat.id, text: 'Открой Akrix Job кнопкой меню внизу чата.' }); }
}
/* ============ BLOCK: «МОИ ЗАДАЧИ» — закреплённое сообщение бота с ▶ / ⏸ (в стиле списка закупки) ============ */
/* отметка модуля: дубль (не снятая отметка того же заказа · группы · операции · модуля) — вернуть существующую строку; ex — прочитанные отметки (пачка) */
function markOne_(me, b, ex){ let who = me.id;
  if (b.op !== 'premia' && !/^fix/.test(String(b.op))){ ex = ex || read_(SH.marks, 2, 12).filter(r => r[11] !== 'да');   // MDUP 01.12: всегда — тот же модуль второй раз и модули после «Весь объём» не пишутся
    const same = ex.filter(r => String(r[2]).trim() === String(b.order).trim() && String(r[3]) === String(b.grp) && String(r[4]) === String(b.op));
    const d = same.find(r => String(r[5]) === String(b.unit) || /^Весь объём/.test(String(r[5])));
    if (d) return { row: d[12], dup: true }; }
  if (b.auto && b.who && staffById_(b.who)) who = String(b.who);   // автоотметка по станку — исполнитель оператор станка
  const dOk = b.mode === 'boss' && /^\d{4}-\d\d-\d\d$/.test(String(b.date || '')) && String(b.date) <= today_() && String(b.date) >= Utilities.formatDate(new Date(Date.now() - 45 * 864e5), TZ, 'yyyy-MM-dd')
    && (isBoss_(me.id) || read_(SH.takes, 2, 5).some(x => String(x[1]) === me.id && String(x[2]).trim() === String(b.order).trim() && /\.(mont|kompl)$/.test(String(x[3]))));   // AUD 30.11: дату задним числом — руководитель или монтажник этого заказа, не глубже 45 дней
  const dt = dOk ? String(b.date) + ' ' + hm_() : now_();   // MNT2 30.11: закрытие за других — реальная дата сдачи операции
  const gt = String(b.gtag || '').slice(0, 300), line = [dt, who, b.order, b.grp, b.op, b.unit, b.pct, b.amount, 0, b.partner || '', b.mode || '', ''].concat(gt ? [gt] : []);   /* T-124: столбец M «Группа» — отметка сделана группой операций клиента */
  if (gt){ const sm = sh_(SH.marks); if (!String(sm.getRange(1, 13).getValues()[0][0])) sm.getRange(1, 13).setValue('Группа'); }
  const row = append_(SH.marks, line);
  if (ex) ex.push(line.slice(0, 12).concat([row])); return { row, at: hm_() }; }
function staffById_(id){ return read_(SH.staff, 2, 7).find(r => String(r[0]) === String(id)); }
function opName_(order, key){ const p = String(key).split('.'), grp = p[0], code = p[1]; if (code === 'sborka_obj') return 'Сборка на объекте'; if (code === 'pogr') return 'Погрузка и доставка';
  if (/^x\d+$/.test(code)){ const ex = sh_(SH.extras); try { return String(ex.getRange(+code.slice(1), 3).getValue()) || code; } catch (e) { return code; } }
  const r = read_(SH.ops, 2, 6).find(x => String(x[1]).trim() === grp && (String(x[4]).trim() === code || (code === 'clean' && String(x[4]).trim() === 'kromki')));   /* 17.12: kromki → clean, старый код — синоним */ return r ? String(r[5]) : code; }
function myTasks_(id){ const t = today_(), keys = {}, add = (o, op) => { o = String(o).trim(); op = String(op).trim(); if (o && op) keys[o + '|' + op] = 1; };
  read_(SH.tasks, 2, 5).forEach(r => { if (String(r[2]).trim() !== id) return; if (String(r[4] || '').indexOf('план') === 0 && String(r[3]).slice(0, 10) > t) return; add(r[0], r[1]); });
  const last = {}; read_(SH.takes, 2, 5).forEach(r => { const a = String(r[4]); if (a.indexOf('доли ') === 0 || String(r[1]) !== id) return; last[String(r[2]).trim() + '|' + String(r[3]).trim()] = a; });
  Object.keys(last).forEach(k => { const a = last[k]; if (a === 'взял' || a.indexOf('подключ') === 0) keys[k] = 1; else if (a === 'отменил' || a.indexOf('отключ') === 0) delete keys[k]; });
  const done = {}; read_(SH.marks, 2, 12).forEach(r => { if (r[11] === 'да') return; const k = String(r[2]).trim() + '|' + String(r[3]).trim() + '.' + String(r[4]).trim(); done[k] = (done[k] || 0) + (+String(r[6]).replace(',', '.') || 0); });
  const ord = {}; read_(SH.orders, 2, 3).forEach(r => ord[String(r[0]).trim()] = r);
  const st = {}; read_(SH.orders, 2, 12).forEach(r => st[String(r[0]).trim()] = String(r[11]).trim());
  return Object.keys(keys).filter(k => (done[k] || 0) < 99.5 && ord[k.split('|')[0]] && st[k.split('|')[0]] !== 'сдан').map(k => { const p = k.split('|'), o = ord[p[0]];
    return { order: p[0], op: p[1], label: String(o[1]) + ' · ' + String(o[2]) + ' · ' + opName_(p[0], p[1]) }; }); }
function runningOf_(id){ const r = read_(SH.time, 2, 6).filter(x => String(x[1]) === id && !x[4]).pop(); return r ? { order: String(r[2]).trim(), op: String(r[3]).trim(), start: String(r[0]).slice(11, 16) } : null; }
function onShift_(id){ const t = today_(); return read_(SH.shifts, 2, 10).some(r => String(r[0]).slice(0, 10) === t && String(r[1]) === id && !r[3]); }
function taskView_(id){ const list = myTasks_(id), run = runningOf_(id);
  const cur = run ? list.find(x => x.order === run.order && x.op === run.op) : null;
  const text = '<b>Мои задачи</b>' + (cur ? ' — 🟢 идёт с ' + run.start + ', нажми её для паузы' : list.length ? ' — нажми ▶, чтобы начать' : ' — задач нет');
  const kb = list.slice(0, 20).map(x => { const on = cur === x, cb = (on ? 'p' : 'w:' + x.order + '|' + x.op);
    return [{ text: (on ? '🟢 ' : '▶ ') + x.label, callback_data: Utilities.newBlob(cb).getBytes().length <= 64 ? cb : 't' }]; });
  kb.push([{ text: 'Открыть Akrix Job', web_app: { url: appUrl_() } }]); return { text, kb }; }
function taskMsg_(id, create){ try { const st = staffById_(id); if (!st || !st[3]) return; if (create && !empOn_(id, 'task_msg')) return; const chat = String(st[3]), pr = PropertiesService.getScriptProperties(), key = 'TM_' + id;
    const v = taskView_(id); let m = null; try { m = JSON.parse(pr.getProperty(key) || 'null'); } catch (e) {}
    if (m && m.d !== today_() && create){ taskMsgClose_(id); m = null; }   // вчерашнее закреплённое — закрыть, сегодня новое
    if (m){ const r = tg_('editMessageText', { chat_id: chat, message_id: m.id, text: v.text, parse_mode: 'HTML', reply_markup: { inline_keyboard: v.kb } });
      if (r && (r.ok || /not modified/.test(r.description || ''))) return; if (!create) return; }
    if (!create) return;
    const r = tg_('sendMessage', { chat_id: chat, text: v.text, parse_mode: 'HTML', reply_markup: { inline_keyboard: v.kb }, disable_notification: true });
    if (r && r.ok){ pr.setProperty(key, JSON.stringify({ id: r.result.message_id, d: today_() })); tg_('pinChatMessage', { chat_id: chat, message_id: r.result.message_id, disable_notification: true }); } } catch (e) {} }
function taskMsgClose_(id){ try { const st = staffById_(id); if (!st || !st[3]) return; const pr = PropertiesService.getScriptProperties(), key = 'TM_' + id; let m = null; try { m = JSON.parse(pr.getProperty(key) || 'null'); } catch (e) {}
    if (!m) return; tg_('editMessageText', { chat_id: String(st[3]), message_id: m.id, text: '<b>Мои задачи</b> — смена закрыта', parse_mode: 'HTML' });
    tg_('unpinChatMessage', { chat_id: String(st[3]), message_id: m.id }); pr.deleteProperty(key); } catch (e) {} }
function taskTap_(q){ const st = read_(SH.staff, 2, 7).find(r => String(r[3]) === String(q.from.id) && String(r[6]).trim() !== 'нет'), d = String(q.data);
  if (!st){ tg_('answerCallbackQuery', { callback_query_id: q.id, text: 'Нет доступа' }); return; } const id = String(st[0]);
  if (d === 't'){ tg_('answerCallbackQuery', { callback_query_id: q.id, text: 'Эту задачу запусти в приложении' }); return; }
  if (d === 'p'){ stopWork_(id); tg_('answerCallbackQuery', { callback_query_id: q.id, text: 'Пауза' }); taskMsg_(id); return; }
  if (!onShift_(id)){ tg_('answerCallbackQuery', { callback_query_id: q.id, text: 'Сначала начни смену в приложении', show_alert: true }); return; }
  const p = d.slice(2).split('|'), run = runningOf_(id);
  if (!(run && run.order === p[0] && run.op === p[1])){ stopWork_(id); append_(SH.time, [now_(), id, p[0], p[1], '', '']); }   // повтор нажатия — без второго запуска
  tg_('answerCallbackQuery', { callback_query_id: q.id, text: '▶ Приступил' }); taskMsg_(id); }
function notifyBosses_(type, text){ const rows = read_(SH.staff, 2, 10).filter(r => BOSS_ROLES.indexOf(String(r[4]).trim()) >= 0 && subsOf_(r[9]).indexOf(type) >= 0), subs = {};
  rows.forEach(r => subs[String(r[0])] = subsOf_(r[9])); const ids = rows.map(r => String(r[0]));
  if (typeof text === 'function'){ staffTg_().filter(x => ids.indexOf(x.id) >= 0).forEach(x => send_(x.tg, text(subs[x.id]), 'Открыть')); return; }
  staffTg_().filter(x => ids.indexOf(x.id) >= 0).forEach(x => send_(x.tg, text, 'Открыть')); }
function fixSh_(){ if (!sh_(SH.fix)){ const s = book_().insertSheet(SH.fix); s.appendRow(['Создана', 'Заказ', 'Кто добавил', 'Что сделать', 'Тип', 'Статус', 'Сделана', 'Кто отметил', 'Исполнитель', 'Оплата, ₾', 'Строка отметки']); } return SH.fix; }
function notifyOne_(id, text, type){ if (type && !empOn_(id, type)) return; const x = staffTg_().find(y => y.id === id); if (x) send_(x.tg, text, 'Открыть'); }
/* сотрудникам — со звуком только на смене; вне смены сообщение приходит беззвучно. Руководству и админам — всегда со звуком */
let QUIET_ = null;
function quiet_(chatId){ if (!QUIET_){ const t = today_(), on = {}; QUIET_ = {};
    read_(SH.shifts, 2, 10).forEach(r => { if (String(r[0]).slice(0, 10) === t && !r[3]) on[String(r[1])] = 1; });
    read_(SH.staff, 2, 5).forEach(r => { if (r[3]) QUIET_[String(r[3])] = BOSS_ROLES.indexOf(String(r[4]).trim()) < 0 && !on[String(r[0])]; }); }
  return !!QUIET_[String(chatId)]; }
function send_(chatId, text, btn){ // btn: 'Текст' или [['Текст', 'go-параметр'], …]
  const p = { chat_id: chatId, text }; if (quiet_(chatId)) p.disable_notification = true;
  const list = !btn ? [] : Array.isArray(btn) ? btn : [[btn, '']];
  if (list.length) p.reply_markup = { inline_keyboard: list.map(x => [{ text: x[0], web_app: { url: appUrl_() + (x[1] ? '&go=' + x[1] : '') } }]) };
  return tg_('sendMessage', p);
}
function staffTg_(){ // кому бот пишет: есть Telegram ID, активен, уведомления не выключены (колонка H)
  return read_(SH.staff, 2, 8).filter(r => r[3] && String(r[6]).trim() !== 'нет' && String(r[7]).trim() !== 'нет').map(r => ({ id: String(r[0]), tg: String(r[3]), boss: String(r[4]).trim() === 'руководитель' })); }
const DAYS_ = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
function isWorkday_(iso){ const off = params_().dayOff.toLowerCase(); return off.indexOf(DAYS_[utc_(iso).getUTCDay()]) < 0; }

/* напоминание: план на завтра не указан */
function remindPlan(){
  const d = addDays_(today_(), 1), to = params_().planTo; if (!isWorkday_(d)) return;
  staffTg_().filter(x => !x.boss && empOn_(x.id, 'plan_remind')).forEach(x => { if (!latestPlan_(x.id, d)) send_(x.tg, 'План на завтра не указан: во сколько выходишь и какие задачи берёшь. Указать до ' + to + '.', 'Указать план'); });
}
/* напоминание вечером: смена открыта — одно сообщение, «работаю дальше» = вечерняя смена, больше не трогаем */
function remindClose(){
  const t = today_(), open = read_(SH.shifts, 2, 12).filter(r => String(r[0]).slice(0, 10) === t && !r[3] && r[10] !== 'да');
  const tg = {}; staffTg_().forEach(x => tg[x.id] = x.tg);
  open.forEach(r => { const g = segs_(r), s0 = g[g.length - 1].s; if (!tg[r[1]] || !empOn_(r[1], 'close_remind') || s0 >= '20:00' || /^\d\d:\d\d$/.test(String(r[10]))) return;   // SHIFT21: без звука; ответ/закрытие — сообщение удаляется
    const q = tg_('sendMessage', { chat_id: String(tg[r[1]]), disable_notification: true, text: '🏁 Смена открыта с ' + s0 + '. Закрыть сейчас или продлить? Без ответа в 21:00 смену закроет робот.',
      reply_markup: { inline_keyboard: [[{ text: '⏹ Закрыть сейчас', callback_data: 'sc' }], [1, 2, 3].map(h => ({ text: '+' + h + ' ч', callback_data: 'sx:' + h })), [4, 5, 6].map(h => ({ text: '+' + h + ' ч', callback_data: 'sx:' + h }))] } });
    if (q && q.ok) PropertiesService.getScriptProperties().setProperty('SQ_' + r[1], JSON.stringify({ c: String(tg[r[1]]), id: q.result.message_id })); });
}
/* ===== BLOCK: SHIFT21 (05.12) — смена закрывается без ввода времени; 20:00 вопрос «закрыть / +1…+6 ч»; робот: продлено до … · иначе 21:00 · начата после 20:00 — 02:00 ===== */
function autoEnd_(r){ const x = String(r[10] || '').trim(); if (/^\d\d:\d\d$/.test(x)) return x; const g = segs_(r); return g[g.length - 1].s < '20:00' ? '21:00' : '02:00'; }
function shiftExt_(id, h){ if (!(h >= 1 && h <= 6)) throw new Error('Продлить можно на 1–6 ч');
  const t = today_(), r = read_(SH.shifts, 2, 11).reverse().find(x => String(x[0]).slice(0, 10) === t && String(x[1]) === id && !x[3]); if (!r) throw new Error('Открытой смены нет');
  const base = Math.max(toMin_(hm_()), toMin_(params_().remindClose)), m = Math.min(base + h * 60, 26 * 60) % 1440, at = ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2);
  sh_(SH.shifts).getRange(r[11], 11).setValue("'" + at); shiftQDrop_(id); return { until: at }; }
function shiftQDrop_(id){ try { const pr = PropertiesService.getScriptProperties(), v = pr.getProperty('SQ_' + id); if (!v) return; pr.deleteProperty('SQ_' + id); const m = JSON.parse(v); tg_('deleteMessage', { chat_id: m.c, message_id: m.id }); } catch (e) {} }
function autoCloseShifts_(){ const nowS = now_();   // из checkTimers (каждые 15 мин)
  read_(SH.shifts, 2, 12).filter(r => r[0] && !r[3]).forEach(r => { const d = String(r[0]).slice(0, 10), g = segs_(r), e = autoEnd_(r), due = (e < g[g.length - 1].s ? addDays_(d, 1) : d) + ' ' + e;
    if (nowS < due) return; const st = staffById_(r[1]); if (!st) return;
    try { API.shiftEnd({ id: String(st[0]), name: String(st[1]), boss: false }, { date: d, at: e, robot: true }); } catch (x) { logPut_('autoClose ' + r[1] + ' ' + x); } }); }
function shiftTap_(q){ const st = read_(SH.staff, 2, 7).find(r => String(r[3]) === String(q.from.id) && String(r[6]).trim() !== 'нет'); if (!st){ tg_('answerCallbackQuery', { callback_query_id: q.id, text: 'Нет доступа' }); return; }
  const id = String(st[0]), d = String(q.data);
  try { if (d === 'sc'){ const r = API.shiftEnd({ id, name: String(st[1]), boss: String(st[4]).trim() === 'руководитель' }, {}); tg_('answerCallbackQuery', { callback_query_id: q.id, text: '✅ Смена закрыта в ' + r.at }); }
    else { const r = shiftExt_(id, +d.slice(3)); tg_('answerCallbackQuery', { callback_query_id: q.id, text: 'Ок, смена до ' + r.until + ' — потом закроет робот' }); } }
  catch (e) { shiftQDrop_(id); tg_('answerCallbackQuery', { callback_query_id: q.id, text: String(e.message || e) }); } }
/* ===== END BLOCK: SHIFT21 ===== */
/* напоминание утром: вчерашняя (или более ранняя) смена так и не закрыта */
function remindMorning(){
  const t = today_(), tg = {}; staffTg_().forEach(x => tg[x.id] = x.tg);
  read_(SH.shifts, 2, 10).filter(r => String(r[0]).slice(0, 10) < t && !r[3]).forEach(r => {
    if (tg[r[1]] && empOn_(r[1], 'morning_remind')) send_(tg[r[1]], 'Смена ' + String(r[0]).slice(8, 10) + '.' + String(r[0]).slice(5, 7) + ' (с ' + r[2] + ') не закрыта. Укажи, во сколько ушёл.', [['Закрыть смену', 'close']]); });
}

/* ============ BLOCK: SETUP (запустить один раз вручную) ============ */
function setup(){
  if (!token_()) throw new Error('Сначала добавьте свойство скрипта BOT_TOKEN');
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  const p = params_();
  p.remindPlan.split(',').map(s => s.trim()).filter(Boolean).forEach(s => { const m = toMin_(s); ScriptApp.newTrigger('remindPlan').timeBased().atHour(Math.floor(m / 60)).nearMinute(m % 60).everyDays(1).inTimezone(TZ).create(); });
  const c = toMin_(p.remindClose); ScriptApp.newTrigger('remindClose').timeBased().atHour(Math.floor(c / 60)).nearMinute(c % 60).everyDays(1).inTimezone(TZ).create();
  const mb = toMin_(p.remindBuy); ScriptApp.newTrigger('remindMorning930').timeBased().atHour(Math.floor(mb / 60)).nearMinute(mb % 60).everyDays(1).inTimezone(TZ).create();
  const mo = toMin_(p.remindMorning); ScriptApp.newTrigger('remindMorning').timeBased().atHour(Math.floor(mo / 60)).nearMinute(mo % 60).everyDays(1).inTimezone(TZ).create();
  const r = tg_('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Akrix Job', web_app: { url: appUrl_() } } });
  Logger.log('Кнопка меню: ' + JSON.stringify(r));
  Logger.log('Триггеры: ' + ScriptApp.getProjectTriggers().length);
}
/* проверка бота: пишет руководителю */
function testBot(){ const b = staffTg_().find(x => x.boss); if (!b) throw new Error('Откройте приложение хотя бы раз — бот запомнит ваш Telegram ID'); Logger.log(JSON.stringify(send_(b.tg, 'Akrix Job: бот работает ✅', 'Открыть Akrix Job'))); }

/* ============ BLOCK: FIN — расчёты с клиентом (конструктор Akrix Furniture, Дмитрий 21.11.2026) ============
   Лист «Расчёты»: договор (из снимка сметы), доп. работы, аванс, доплата, возврат, скидка. Запись — на проект конструктора (P.id) и/или заказ Job.
   Лист «Клиенты — контакты»: телефон, адрес. Всё — только руководитель / администратор (bossOnly_). Удаление — пометкой (столбец «удалено»), строка остаётся. */
SH.fin = 'Расчёты'; SH.cli = 'Клиенты — контакты';
const FIN_H = ['id', 'Дата', 'Проект (id)', 'Заказ', 'Клиент', 'Проект / изделие', 'Тип', 'Сумма', 'Способ', 'Кто внёс', 'Примечание', 'Снимок сметы', 'Создано', 'Удалено'];
const FIN_T = ['договор', 'доп. работы', 'аванс', 'доплата', 'возврат', 'скидка'], FIN_W = ['нал', 'банк', 'карта', ''];
const CLI_H = ['Клиент', 'Телефон', 'Адрес', 'Примечание', 'Обновлено'];
function finSh_(){ let s = sh_(SH.fin); if (!s){ s = book_().insertSheet(SH.fin); s.appendRow(FIN_H); s.setFrozenRows(1); } return s; }
function cliSh_(){ let s = sh_(SH.cli); if (!s){ s = book_().insertSheet(SH.cli); s.appendRow(CLI_H); s.setFrozenRows(1); } return s; }
const finRow_ = r => ({ id: String(r[0]), date: String(r[1]).slice(0, 10), project: String(r[2]), order: String(r[3]).replace(/^'/, ''), client: String(r[4]), name: String(r[5]), type: String(r[6]),
  sum: +String(r[7]).replace(',', '.') || 0, way: String(r[8]), who: String(r[9]), note: String(r[10]), snap: String(r[11]), at: String(r[12]), row: r[r.length - 1] });
Object.assign(RO_, { finList: 1 });
Object.assign(API, {
  /* всё для конструктора: записи, заказы (включая сданные), контакты; b.project / b.order — фильтр (пусто — весь реестр) */
  finList: bossOnly_(function(me, b){ finSh_(); cliSh_();
    const P = String(b.project || ''), O = String(b.order || '');
    const rows = read_(SH.fin, 2, FIN_H.length).filter(r => !String(r[13]).trim()).map(finRow_).filter(x => (!P && !O) || (P && x.project === P) || (O && x.order === O));
    const orders = read_(SH.orders, 2, 27).filter(r => String(r[0]).trim() && !/^пример/.test(String(r[0]))).map(r => ({ id: String(r[0]).trim(), client: String(r[1]), product: String(r[2]),
      cost: +String(r[ORD.cost]).replace(',', '.') || 0, term: String(r[ORD.term]), ship: String(r[ORD.ship]).slice(0, 10), ceh: String(r[ORD.ceh]).slice(0, 10), done: String(r[ORD.done]).slice(0, 10),
      status: String(r[ORD.status] || '').trim(), project: String(r[26] || '') })).filter(o => (!P && !O) || (P && o.project === P) || (O && o.id === O));
    const contacts = read_(SH.cli, 2, CLI_H.length).map(r => ({ client: String(r[0]).trim(), phone: String(r[1]), addr: String(r[2]), note: String(r[3]) }));
    return { rows, orders, contacts, today: today_(), me: me.name }; }),
  finAdd: bossOnly_(function(me, b){ const s = finSh_(), type = String(b.type || '').trim(), sum = Math.round((+String(b.sum).replace(',', '.') || 0) * 100) / 100;
    if (FIN_T.indexOf(type) < 0) throw new Error('Тип записи: ' + FIN_T.join(', '));
    if (!(sum > 0)) throw new Error('Сумма должна быть больше нуля');
    if (!String(b.project || '').trim() && !String(b.order || '').trim()) throw new Error('Нет проекта и заказа');
    const way = FIN_W.indexOf(String(b.way || '')) >= 0 ? String(b.way || '') : '', d = /^\d{4}-\d\d-\d\d$/.test(String(b.date || '')) ? b.date : today_();
    const id = 'F' + Utilities.formatDate(new Date(), TZ, 'yyMMddHHmmss') + Math.floor(Math.random() * 90 + 10);
    s.appendRow([id, d, String(b.project || ''), b.order ? "'" + String(b.order) : '', String(b.client || ''), String(b.name || ''), type, sum, way, me.name, String(b.note || ''), String(b.snap || ''), now_(), '']);
    return { id }; }),
  finDel: bossOnly_(function(me, b){ const s = finSh_(), v = s.getRange(1, 1, s.getLastRow(), 1).getDisplayValues();
    for (let i = 1; i < v.length; i++) if (String(v[i][0]) === String(b.id)){ s.getRange(i + 1, 14).setValue(now_() + ' · ' + me.name); return { id: b.id }; }
    throw new Error('Запись не найдена: ' + b.id); }),
  cliSet: bossOnly_(function(me, b){ const s = cliSh_(), c = String(b.client || '').trim(); if (!c) throw new Error('Нет клиента');
    const v = s.getLastRow() > 1 ? s.getRange(2, 1, s.getLastRow() - 1, 1).getDisplayValues() : [], row = [c, String(b.phone || ''), String(b.addr || ''), String(b.note || ''), now_()];
    for (let i = 0; i < v.length; i++) if (String(v[i][0]).trim().toLowerCase() === c.toLowerCase()){ s.getRange(i + 2, 1, 1, 5).setValues([row]); return { client: c }; }
    s.appendRow(row); return { client: c }; })
});
/* ===== END BLOCK: FIN ===== */

/* ============ BLOCK: FIN2 — реестр заказов: статусы Дмитрия, фиксация «общая / цех», расчёт строк (Дмитрий 21.11.2026, конструктор v1075) ============
   Лист «Реестр заказов»: одна строка на заказ реестра (ключ p:<проект> или o:<заказ Job>) — статус, общая (клиент), цех, источник (авто / ручн), дата фиксации.
   Правила расчёта — ТОЛЬКО здесь (finReg_, чистая функция): finList отдаёт посчитанные строки reg — конструктор и мини-приложение Job показывают одно и то же.
   Лист «Заказы» не трогается: «сдан» в Job → «8. Выполнен» в реестре только при чтении. */
SH.reg = 'Реестр заказов';
const REG_H = ['Ключ', 'Проект (id)', 'Заказ', 'Клиент', 'Проект / изделие', 'Статус', 'Общая', 'Цех', 'Источник', 'Зафиксировано', 'Кто', 'Обновлено'];
/*FINREG>*/
const REG_ST = ['0. Ждем подтверждения', '1. Расчет стоимости', '2. Замер', '3. Проектирование', '4. Деталировка', '5. Раскрой', '6. Сборка', '7. Готов к установке', '8. Выполнен',
  'Ждем оплату $$$', 'Уточнение деталей', 'Слился', 'Отложен', 'Отменен'];
const REG_ZERO = ['0. Ждем подтверждения', '2. Замер', 'Уточнение деталей', 'Слился', 'Отложен', 'Отменен', 'Ждем оплату $$$'];   /* формула Дмитрия: остаток 0 */
function finReg_(rows, orders, reg, today){
  const G = {}, oBy = {}, k0 = (p, o) => p ? 'p:' + p : 'o:' + o;
  const g = k => G[k] || (G[k] = { key: k, E: [], O: [], R: null });
  orders.forEach(o => { oBy[o.id] = o; g(k0(o.project, o.id)).O.push(o); });
  rows.forEach(e => { const o = e.order && oBy[e.order]; g(e.project ? k0(e.project) : o && o.project ? k0(o.project) : k0('', e.order)).E.push(e); });
  reg.forEach(r => { if (r.key) g(r.key).R = r; });
  const sum = (E, t) => E.filter(e => e.type === t).reduce((s, e) => s + e.sum, 0), r2 = v => Math.round(v * 100) / 100;
  const day = (a, b) => Math.round((Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10)) - Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10))) / 864e5);
  return Object.keys(G).map(k => { const x = G[k], E = x.E, O = x.O, R = x.R || {};
    const dg = E.filter(e => e.type === 'договор').sort((a, b) => (a.date + a.at < b.date + b.at ? 1 : -1))[0];
    const ext = sum(E, 'доп. работы'), disc = sum(E, 'скидка'), adv = sum(E, 'аванс'), pay = sum(E, 'доплата') - sum(E, 'возврат');
    const base = R.total > 0 ? +R.total : dg ? dg.sum : null, tot = base != null ? r2(base + ext - disc) : ext > 0 ? r2(ext - disc) : null;
    const lock = O.length > 0 && O.every(o => o.status === 'сдан'), status = lock ? '8. Выполнен' : (R.status || '');
    const inCalc = adv + pay > 0;   /* заказ без поступлений — не в калькуляции */
    const rest = REG_ZERO.indexOf(status) >= 0 ? 0 : tot != null ? r2(tot - adv - pay) : null;
    const open = O.filter(o => o.status !== 'сдан'), dd = (open.length ? open : O).map(o => o.done).filter(Boolean).sort(), done = (open.length ? dd[0] : dd[dd.length - 1]) || '';
    const pays = E.filter(e => e.type === 'аванс' || e.type === 'доплата').map(e => e.date).sort();
    const f = E[0] || {}, o0 = O[0] || {};
    return { key: k, project: k.slice(0, 2) === 'p:' ? k.slice(2) : '', order: o0.id || (k.slice(0, 2) === 'o:' ? k.slice(2) : (f.order || '')), client: R.client || o0.client || f.client || '', name: R.name || o0.product || f.name || '',
      status, lock, tot, base, ceh: R.ceh > 0 ? +R.ceh : null, ext: r2(ext), disc: r2(disc), adv: r2(adv), pay: r2(pay), rest, inCalc, fixed: R.fixed || '', src: R.src || (dg && !(R.total > 0) ? 'договор' : ''),
      done, days: done ? day(done, today) : null, ship: O.map(o => o.ship).filter(Boolean).sort()[0] || '', ord: O.map(o => o.id).join(', '), last: pays[pays.length - 1] || '', E, O: O.map(o => o.id) }; }); }
/*<FINREG*/
function regSh_(){ let s = sh_(SH.reg); if (!s){ s = book_().insertSheet(SH.reg); s.appendRow(REG_H); s.setFrozenRows(1); } return s; }
const regRow_ = r => ({ key: String(r[0]), project: String(r[1]), order: String(r[2]).replace(/^'/, ''), client: String(r[3]), name: String(r[4]), status: String(r[5]),
  total: +String(r[6]).replace(',', '.') || 0, ceh: +String(r[7]).replace(',', '.') || 0, src: String(r[8]), fixed: String(r[9]).slice(0, 10), who: String(r[10]) });
function regKey_(b){ const p = String(b.project || '').trim(), o = String(b.order || '').trim(); if (b.rk) return String(b.rk);   /* rk — ключ реестра (b.key — ключ доступа) */
  if (p) return 'p:' + p; if (!o) throw new Error('Нет проекта и заказа');
  const or = read_(SH.orders, 2, 27).find(r => String(r[0]).trim() === o); return or && String(or[26] || '').trim() ? 'p:' + String(or[26]).trim() : 'o:' + o; }
/* запись строки реестра: v — только переданные поля (status / total / ceh / src / fixed) */
function regPut_(me, key, b, v){ const s = regSh_(), last = s.getLastRow(), keys = last > 1 ? s.getRange(2, 1, last - 1, 1).getDisplayValues().map(x => String(x[0])) : [];
  let i = keys.indexOf(key), row; if (i >= 0) row = s.getRange(i + 2, 1, 1, REG_H.length).getValues()[0];
  else row = [key, key.slice(0, 2) === 'p:' ? key.slice(2) : '', key.slice(0, 2) === 'o:' ? "'" + key.slice(2) : '', '', '', '', '', '', '', '', '', ''];
  if (b.client) row[3] = String(b.client); if (b.name) row[4] = String(b.name);
  if ('status' in v) row[5] = v.status; if ('total' in v) row[6] = v.total; if ('ceh' in v) row[7] = v.ceh; if ('src' in v) row[8] = v.src; if ('fixed' in v) row[9] = v.fixed;
  row[10] = me.name; row[11] = now_();
  if (i >= 0) s.getRange(i + 2, 1, 1, REG_H.length).setValues([row]); else s.appendRow(row); return key; }
const money_ = v => v === '' || v == null ? '' : Math.round((+String(v).replace(',', '.') || 0) * 100) / 100;
Object.assign(API, (function(){ const L0 = API.finList, A0 = API.finAdd;
  return {
    finList: bossOnly_(function(me, b){ const d = L0(me, b); regSh_();
      const reg = read_(SH.reg, 2, REG_H.length).map(regRow_), P = String(b.project || ''), O = String(b.order || '');
      d.reg = finReg_(d.rows, d.orders, reg, d.today).filter(x => (!P && !O) || (P && x.project === P) || (O && (x.order === O || x.O.indexOf(O) >= 0)));
      d.ST = REG_ST; d.ZERO = REG_ZERO; return d; }),
    /* поступление: первое (аванс / доплата) без прежних и без зафиксированной общей → фиксация общая / цех (b.fixTot / b.fixCeh от конструктора; иначе договор / стоимость заказа Job) */
    finAdd: bossOnly_(function(me, b){ const type = String(b.type || '').trim(), pay = type === 'аванс' || type === 'доплата'; let key = null, x = null;
      if (pay){ key = regKey_(b); const all = L0(me, {}), reg = read_(SH.reg, 2, REG_H.length).map(regRow_); x = finReg_(all.rows, all.orders, reg, all.today).find(q => q.key === key) || null; }
      const r = A0(me, b);
      if (pay && !(x && (x.adv + x.pay > 0)) && !(x && x.base != null && x.src !== 'договор')){
        const oc = x ? read_(SH.orders, 2, 27).filter(q => x.O.indexOf(String(q[0]).trim()) >= 0).reduce((s, q) => s + (+String(q[ORD.cost]).replace(',', '.') || 0), 0) : 0;
        const tot = money_(b.fixTot) || (x && x.base) || oc || '', ceh = money_(b.fixCeh) || oc || '';
        regPut_(me, key, b, { total: tot, ceh, src: 'авто', fixed: /^\d{4}-\d\d-\d\d$/.test(String(b.date || '')) ? b.date : today_() }); r.fixed = { total: tot, ceh }; }
      return r; }),
    /* статус, ручная котировка: b.status / b.total / b.ceh (пустая строка — очистить) */
    regSet: bossOnly_(function(me, b){ const key = regKey_(b), v = {};
      if ('status' in b){ const st = String(b.status || ''); if (st && REG_ST.indexOf(st) < 0) throw new Error('Статус: ' + REG_ST.join(', ')); v.status = st; }
      if ('total' in b || 'ceh' in b){ if ('total' in b) v.total = money_(b.total); if ('ceh' in b) v.ceh = money_(b.ceh); v.src = 'ручн'; if (b.fixed !== false) v.fixed = today_(); }
      regPut_(me, key, b, v); return { key }; })
  }; })());
/* ===== END BLOCK: FIN2 ===== */

/* ============ BLOCK: V-57 ПРИЁМ ДАННЫХ (17.12, формат согласован с FDC и R&D) — направления заказа из конструктора, план модулей из Drilling ============
   «Направления» — только дописывается; действует последняя партия заказа (по «Когда»). dir: plity | light | glass | top | alu | rail; warn — расхождение Σ price с ценой заказа > 1 ₾.
   t:'mst' (cncLog) → лист «Присадка модулей» (см. ниже). ============ */
SH.dirs = 'Направления';
const DIRS_H = ['Когда', 'Заказ', 'Изделие', 'Направление', 'Себестоимость', 'Цена', 'Вручную (id позиций)', 'Предупреждение', 'Кол-во, шт'];   /* шт — алюминиевые фасады (20 ₾ × шт) */
const DIR_OK = ['plity', 'sheet', 'hw', 'kompl', 'light', 'glass', 'top', 'alu', 'rail', 'free'];   /* V-57 v24 (FDC v1592): plity — ЛДСП/МДФ/ДВП; sheet — шпон, краска, фанера; hw — фурнитура; kompl — Гола, трубы, крючки, наполнение */
function dirsPut_(oid, dirs, warn){ let s = sh_(SH.dirs); if (!s){ s = book_().insertSheet(SH.dirs); s.appendRow(DIRS_H); s.setFrozenRows(1); }
  const o = read_(SH.orders, 2, 3).find(r => String(r[0]).replace(/^'/, '').trim() === oid), at = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss') + '.' + String(Date.now() % 1000).padStart(3, '0'), prod = o ? String(o[2]) : '';   /* мс — партии одной секунды различимы */
  const rows = dirs.filter(d => d && DIR_OK.indexOf(String(d.dir)) >= 0).map(d => ["'" + at, "'" + oid, prod, String(d.dir), +d.cost || 0, +d.price || 0, (d.man || []).join(', '), '', +d.n || '']);
  if (warn || !rows.length) rows.push(["'" + at, "'" + oid, prod, 'warn', '', '', '', warn || 'нет направлений', '']);
  s.getRange(s.getLastRow() + 1, 1, rows.length, DIRS_H.length).setValues(rows); }
function dirsBoot_(){ if (!sh_(SH.dirs)) return []; const last = {}, R = read_(SH.dirs, 2, 9), k = v => String(v).replace(/^'/, '').trim();
  R.forEach(r => { const o = k(r[1]), t = k(r[0]); if (!last[o] || t > last[o]) last[o] = t; });
  return R.filter(r => k(r[0]) === last[k(r[1])]).map(r => [k(r[1]), String(r[3]), +r[4] || 0, +r[5] || 0, String(r[6] || ''), String(r[7] || ''), +r[8] || 0]); }
/* t:'mst' (Дмитрий 18.12: статус присадки модуля вместо плана времени; формат FDC v1581) → лист «Присадка модулей», только дописывается; действует последнее по ts для заказ + модуль.
   Drilling шлёт счётчики по типу drill | mill | edge: {n — слоёв (торцевая — деталей), done — сделано, by {opId: слоёв}}; free:true — свободная деталь (планки, филлеры).
   Job считает сам: st — na (n=0) | none | part | full; pct = done / n. Вес: с v1582 w / wSum / normH приходят готовыми (время плана; R&D 18.12), иначе запасная формула — слой сверления 1, фрезеровки 1,5, деталь с торцевой 1. by '' — отметка без оператора. */
/* V-58 (Дмитрий 18.12, версия 6): доплата клиента за обработку на станке (150 ₾/ч) — orderPush orders[i].proc [{op, dir, sec, min, price}] → лист «Доплаты»,
   только дописывается; действует последняя партия заказа. Распределение считает клиент: 30 ₾/ч станка — оператору ЧПУ по факту; остаток: 15% — в пул (кроме присадки), остальное — прибыль.
   pay — необязательно; если пришёл и Σ ≠ 1 — предупреждение. База монтажа = цена без доплат. */
SH.proc = 'Доплаты';
const PROC_H = ['Когда', 'Заказ', 'Обработка', 'Направление', 'Время, с', 'Доплата, ₾', 'Кому (JSON)', 'Предупреждение', 'Станок, мин'];
function procPut_(oid, proc){ let s = sh_(SH.proc); if (!s){ s = book_().insertSheet(SH.proc); s.appendRow(PROC_H); s.setFrozenRows(1); }
  const at = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss') + '.' + String(Date.now() % 1000).padStart(3, '0');
  const rows = proc.filter(p => p && +p.price > 0).map(p => { const pay = p.pay && typeof p.pay === 'object' ? p.pay : {}, sum = Object.values(pay).reduce((a, v) => a + (+v || 0), 0);
    return ["'" + at, "'" + oid, String(p.op || ''), String(p.dir || ''), +p.sec || 0, +p.price || 0, JSON.stringify(pay), Object.keys(pay).length && Math.abs(sum - 1) > 0.001 ? 'Σ долей ' + Math.round(sum * 1000) / 1000 + ' ≠ 1' : '', +p.min || (+p.sec ? Math.round(+p.sec / 6) / 10 : 0)]; });
  if (!rows.length) rows.push(["'" + at, "'" + oid, '', '', 0, 0, '{}', 'нет доплат', 0]);
  s.getRange(s.getLastRow() + 1, 1, rows.length, PROC_H.length).setValues(rows); }
function procBoot_(){ if (!sh_(SH.proc)) return []; const last = {}, R = read_(SH.proc, 2, 9), k = v => String(v).replace(/^'/, '').trim();
  R.forEach(r => { const o = k(r[1]), t = k(r[0]); if (!last[o] || t > last[o]) last[o] = t; });
  return R.filter(r => k(r[0]) === last[k(r[1])] && (+r[5] > 0 || String(r[7]))).map(r => { let pay = {}; try { pay = JSON.parse(String(r[6] || '{}')); } catch (err) {} return [k(r[1]), String(r[2]), String(r[3]), +r[4] || 0, +r[5] || 0, pay, String(r[7] || ''), +r[8] || 0]; }); }
SH.mst = 'Присадка модулей';
const MST_H = ['Когда', 'Заказ', 'Модуль (id)', 'Свободная', 'Сверление', 'Фрезеровка', 'Торцевая', 'Вес', 'Данные (JSON)'];
const MST_W = { drill: 1, mill: 1.5, edge: 1 };
function mstCalc_(e){ const o = { wSum: 0, w: {} };
  ['drill', 'mill', 'edge'].forEach(t => { const x = e[t] || {}, n = Math.max(0, +x.n || 0), done = Math.min(n, Math.max(0, +x.done || 0));
    o[t] = { n, done, by: x.by || {}, st: !n ? 'na' : !done ? 'none' : done >= n ? 'full' : 'part', pct: n ? Math.round(done / n * 1000) / 10 : 0 }; o.wSum += n * MST_W[t]; });
  ['drill', 'mill', 'edge'].forEach(t => { o.w[t] = o.wSum ? Math.round(o[t].n * MST_W[t] / o.wSum * 1000) / 1000 : 0; });
  if (e.w && typeof e.w === 'object' && +e.wSum > 0){ o.w = { drill: +e.w.drill || 0, mill: +e.w.mill || 0, edge: +e.w.edge || 0 }; o.wSum = +e.wSum; o.wSrc = 'drilling'; } else o.wSrc = 'job';   /* R&D 18.12 вариант «а»: с FDC v1582 w / wSum / normH — готовые по времени плана; формула 1 / 1,5 / 1 — запасная */
  if (+e.normH > 0) o.normH = +e.normH; return o; }
const mstTxt_ = x => x.st === 'na' ? '—' : x.st === 'part' ? 'part ' + x.done + '/' + x.n : x.st + ' ' + x.n;
function mstPut_(e){ const oid = String(e.order || '').trim(), mid = String((e.module && e.module.id) || e.module || '').replace(/^sp~/, '').replace(/#\d+$/, ''); if (!oid || !mid) return 'mst без заказа или модуля';
  let s = sh_(SH.mst); if (!s){ s = book_().insertSheet(SH.mst); s.appendRow(MST_H); s.setFrozenRows(1); }
  const c = mstCalc_(e);
  s.appendRow(["'" + String(e.ts0 || e.ts || Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss')), "'" + oid, "'" + mid, e.free ? 'да' : '', mstTxt_(c.drill), mstTxt_(c.mill), mstTxt_(c.edge), c.wSum, JSON.stringify(Object.assign({ free: !!e.free, project: String(e.project || '') }, c))]); return ''; }
function mstBoot_(){ if (!sh_(SH.mst)) return []; const last = {}, k = v => String(v).replace(/^'/, '').trim();
  read_(SH.mst, 2, 9).forEach(r => { const key = k(r[1]) + '|' + k(r[2]); if (!last[key] || k(r[0]) >= k(last[key][0])) last[key] = r; });
  return Object.values(last).map(r => { let d = {}; try { d = JSON.parse(String(r[8] || '{}')); } catch (err) {} return [k(r[1]), k(r[2]), k(r[0]), d]; }); }
/* ============ END BLOCK: V-57 ПРИЁМ ДАННЫХ ============ */

/* ============ BLOCK: CNC — журнал станка: операции, время от контроллера, статистика руководителю (Дмитрий 21.11.2026, договор job/TO_JOB_cnc.md) ============
   Лист «Журнал станка» — только дописывается. cncLog пишет ПК станка (любой привязанный ключ, как drillEvents); дубли по eid не пишутся.
   cncStat — только руководитель / администратор: события за период (по умолчанию 30 дней), новые первыми, до 10 000 строк; статистику считает клиент.
   drillEvents / «Журнал присадки» не трогаются. cncLog счётчик изменений не поднимает (данные boot не меняются — клиенты не перечитывают таблицу). */
SH.cnc = 'Журнал станка';
const CNC_H = ['Получено', 'eid', 'Тип', 'ПК', 'Оператор (id)', 'Оператор (имя)', 'Начало', 'Конец', 'Длит., с', 'Заказ', 'Проект', 'Модуль', 'Деталь (key)', 'Название', 'Операция', 'Установка', 'Система', 'Пласть',
  'Отверстий', 'Фрезеровка, мм', 'Материал', 'L', 'W', 'Т', 'Станок, с', 'Установки, с', 'M0', 'Простой, с', 'План, с', 'Итог', 'Источник', 'Переделка', 'Данные (JSON)', 'Отправил'];
/* поле события → столбец (после «Получено»); n — число, s — текст, b — да/нет, j — JSON */
const CNC_F = [['eid', 's'], ['t', 's'], ['pc', 's'], ['op', 's'], ['opName', 's'], ['ts0', 's'], ['ts1', 's'], ['dur', 'n'], ['order', 's'], ['project', 's'], ['module', 's'], ['part', 's'], ['partName', 's'],
  ['kind', 's'], ['setup', 's'], ['sys', 's'], ['side', 's'], ['holes', 'n'], ['millMm', 'n'], ['mat', 's'], ['L', 'n'], ['W', 'n'], ['th', 'n'], ['runSec', 'n'], ['setupSec', 'n'], ['m0', 'n'], ['idleSec', 'n'],
  ['planSec', 'n'], ['result', 's'], ['source', 's'], ['redo', 'b'], ['x', 'j']];
const CNC_T = ['shift', 'run', 'setup', 'part', 'manual', 'fault', 'gap', 'mst'];   /* mst — V-57: статус присадки модуля из Drilling */   /* gap — переход между программами (Drilling v1082) */
function cncSh_(){ let s = sh_(SH.cnc); if (!s){ s = book_().insertSheet(SH.cnc); s.appendRow(CNC_H); s.setFrozenRows(1); } return s; }
function cncCell_(v, k){ if (v === undefined || v === null || v === '') return '';
  if (k === 'n'){ const n = +String(v).replace(',', '.'); return isFinite(n) ? n : ''; }
  if (k === 'b') return v === true || v === 'да' || v === 1 || v === 'true' ? 'да' : '';
  if (k === 'j') return typeof v === 'string' ? v : JSON.stringify(v);
  return "'" + String(v); }   /* текст — с апострофом: таблица не превращает время / номера в даты и числа */
function cncRow_(r){ const e = { at: String(r[0]).replace(/^'/, '') };
  CNC_F.forEach(([f, k], i) => { const v = r[i + 1]; if (k === 'b'){ e[f] = String(v) === 'да'; return; } if (v === '' || v == null) return;
    if (k === 'n') e[f] = +v; else if (k === 'b') e[f] = String(v) === 'да'; else if (k === 'j'){ try { e[f] = JSON.parse(String(v)); } catch (err) { e[f] = String(v); } }
    else e[f] = String(v).replace(/^'/, ''); });
  e.by = String(r[CNC_F.length + 1] || ''); return e; }
Object.assign(RO_, { cncStat: 1, cncLog: 1 });
Object.assign(API, {
  cncLog(me, b){ const ev = (b.events || []).slice(0, 300); if (!ev.length) return { accepted: 0, duplicates: 0 };
    const s = cncSh_(), seen = {}; if (s.getLastRow() > 1) s.getRange(2, 2, s.getLastRow() - 1, 1).getValues().forEach(r => seen[String(r[0]).replace(/^'/, '')] = 1);
    const rows = [], at = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'), bad = []; let planN = 0;
    ev.forEach(e0 => { let e = e0; const id = String(e && e.eid || '').trim(); if (!id){ bad.push('без eid'); return; } if (seen[id]) return; seen[id] = 1;
      if (e.t && CNC_T.indexOf(String(e.t)) < 0) bad.push(id + ': тип ' + e.t);
      if (e.t === 'mst'){ const w = mstPut_(e0); if (w) bad.push(id + ': ' + w); else planN++; e = Object.assign({}, e0, { module: String((e0.module && e0.module.id) || e0.module || ''), x: e0.x || { free: !!e0.free, drill: e0.drill, mill: e0.mill, edge: e0.edge } }); }
      if (e.t === 'run'){ if (!e.op) bad.push(id + ': run без оператора'); if (['drill', 'mill', 'edge'].indexOf(String(e.kind || '')) < 0) bad.push(id + ': run без kind (drill/mill/edge)'); if (!e.side && e.kind !== 'edge') bad.push(id + ': run без side'); }   /* edge — торец, пласти нет (FDC v1580) */   /* V-57: обязательные поля прогона */
      rows.push(["'" + at].concat(CNC_F.map(([f, k]) => cncCell_(f === 'eid' ? id : e[f], k)), [me.id])); });
    if (rows.length) s.getRange(s.getLastRow() + 1, 1, rows.length, CNC_H.length).setValues(rows);
    if (planN) bump_();   /* V-57: статус присадки модулей меняет boot — клиенты перечитают */
    return { accepted: rows.length, duplicates: ev.length - rows.length - bad.filter(x => x === 'без eid').length, warnings: bad }; },
  /* b.from / b.to — 'YYYY-MM-DD' (по дате начала; нет начала — по дате получения); b.project / b.order / b.op / b.pc — точное совпадение */
  cncStat: bossOnly_(function(me, b){ cncSh_(); const today = today_(), D = /^\d{4}-\d\d-\d\d$/;
    const from = D.test(String(b.from || '')) ? String(b.from) : addDays_(today, -30), to = D.test(String(b.to || '')) ? String(b.to) : today;
    const F = ['project', 'order', 'op', 'pc'].filter(k => String(b[k] || '').trim()), LIM = 10000;
    const all = read_(SH.cnc, 2, CNC_H.length).map(cncRow_).filter(e => { const d = String(e.ts0 || e.at || '').slice(0, 10); return d >= from && d <= to && F.every(k => String(e[k] || '') === String(b[k]).trim()); });
    all.sort((a, x) => String(x.ts0 || x.at) < String(a.ts0 || a.at) ? -1 : String(x.ts0 || x.at) > String(a.ts0 || a.at) ? 1 : 0);
    const staff = read_(SH.staff, 2, 7).filter(r => String(r[0]).trim()).map(r => ({ id: String(r[0]), name: String(r[1]), role: String(r[4]).trim() }));
    return { events: all.slice(0, LIM), more: all.length > LIM, total: all.length, from, to, staff, today }; })
});
/* ===== END BLOCK: CNC ===== */

/* ============ BLOCK: VIEW — чертёж конструктора для просмотра в Job / на монтаже (Дмитрий 22.11.2026, job/PLAN_mount_view.md, этап 1) ============
   projGet {project | order, sha?} → текущая версия проекта из GitHub Akrixsoft/akrix-projects (основной ПК синхронизирует раз в 2 мин).
   Файл: projects/<имя>_<id>.json или projects/<id>.json; «версия от» — t из projects/<id>.meta.json (время сохранения), иначе дата последнего коммита файла.
   Токен GitHub — только на чтение, свойство скрипта GH_TOKEN (вставляет Дмитрий). Доступ — любой подключённый сотрудник.
   sha совпал с копией на телефоне — данные не передаются (same: true). Счётчик изменений не поднимает.
   29.11 (job/PLAN_view_asm.md, этап 1): src 'stanok' — рабочая копия ПК у станка work/stanok/<id>.json (+ .meta.json: t — сохранение, wb — версия оригинала, от которой начата);
   копии нет — оригинал с noWork. В ответе src, а для копии станка — stale: оригинал сохранён позже версии, от которой начата копия (t оригинала > wb). Без src — оригинал, как раньше. */
RO_.projGet = 1;
const VIEW_REPO = 'Akrixsoft/akrix-projects';
function ghGet_(path, raw){ const t = PropertiesService.getScriptProperties().getProperty('GH_TOKEN');
  if (!t) throw new Error('Чертёж недоступен: на сервере Job нет токена GitHub (свойство скрипта GH_TOKEN)');
  const r = UrlFetchApp.fetch('https://api.github.com/repos/' + VIEW_REPO + '/' + path, { muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + t, Accept: raw ? 'application/vnd.github.raw' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } });
  const c = r.getResponseCode(); if (c === 404) return null; if (c !== 200) throw new Error('GitHub ' + c + ' — чертёж не получен');
  const s = r.getContentText('UTF-8'); return raw ? s : JSON.parse(s); }
function viewList_(dir){ dir = dir || 'projects'; const ca = CacheService.getScriptCache(), k = dir === 'projects' ? 'viewLs' : 'viewLs_' + dir.replace(/\W/g, '_'), c = ca.get(k); if (c) return JSON.parse(c);
  const l = (ghGet_('contents/' + dir) || []).filter(f => f.type === 'file' && /\.json$/.test(f.name) && !/\.meta\.json$/.test(f.name)).map(f => [f.name, f.sha]);
  try { ca.put(k, JSON.stringify(l), 120); } catch (e) {} return l; }
function viewMetaT_(dir, pid){ const m = ghGet_('contents/' + dir + '/' + pid + '.meta.json', true); let o = {}; try { o = m ? JSON.parse(m) || {} : {}; } catch (e) {} return { t: +o.t || 0, wb: +o.wb || 0 }; }
Object.assign(API, (function(){ const B0 = API.boot;   /* boot + prj: заказ → id проекта (столбец 27) — кнопка 📐 только у связанных заказов */
  return { boot(me, b){ const d = B0(me, b), o = {}; try { read_(SH.orders, 2, 27).forEach(r => { const id = String(r[0]).trim(), p = String(r[26] || '').trim(); if (id && p) o[id] = p; }); } catch (e) {} d.prj = o; return d; } }; })());
Object.assign(API, {
  projGet(me, b){ let pid = String(b.project || '').trim(), oid = String(b.order || '').trim();
    if (!pid){ if (!oid) throw new Error('Нет заказа'); pid = String(sh_(SH.orders).getRange(findOrderRow_(oid), 27).getValues()[0][0] || '').trim();
      if (!pid) throw new Error('Заказ ' + oid + ' не связан с проектом конструктора'); }
    if (!/^[A-Za-z0-9-]{1,40}$/.test(pid)) throw new Error('Неверный id проекта');
    const fnd = dir => viewList_(dir).filter(x => x[0] === pid + '.json' || x[0].slice(-(pid.length + 6)) === '_' + pid + '.json')[0];
    let dir = 'projects', src = 'orig', noWork = false, f = null;
    if (String(b.src || '') === 'stanok'){ f = fnd('work/stanok'); if (f){ dir = 'work/stanok'; src = 'stanok'; } else noWork = true; }
    if (!f) f = fnd('projects');
    if (!f) throw new Error('Проекта нет в общей папке (akrix-projects) — основной ПК ещё не синхронизировал');
    const ca = CacheService.getScriptCache(), vk = 'viewV_' + f[1]; let v = ca.get(vk);
    if (v) v = JSON.parse(v); else {
      const mt = viewMetaT_(dir, pid); let saved = ''; try { if (mt.t > 0) saved = Utilities.formatDate(new Date(mt.t), TZ, 'yyyy-MM-dd HH:mm'); } catch (e) {}
      const cm = ghGet_('commits?per_page=1&path=' + encodeURIComponent(dir + '/' + f[0])), cd = cm && cm[0] && cm[0].commit && cm[0].commit.committer && cm[0].commit.committer.date;
      v = { saved, committed: cd ? Utilities.formatDate(new Date(cd), TZ, 'yyyy-MM-dd HH:mm') : '', wb: mt.wb }; try { ca.put(vk, JSON.stringify(v), 21600); } catch (e) {} }
    const o = { project: pid, order: oid, file: f[0], sha: f[1], saved: v.saved, committed: v.committed, src };
    if (noWork) o.noWork = true;
    if (src === 'stanok'){ const fo = fnd('projects'); if (fo){ const ok = 'viewT_' + fo[1]; let ot = ca.get(ok); if (ot == null){ ot = String(viewMetaT_('projects', pid).t); try { ca.put(ok, ot, 21600); } catch (e) {} }
        if (v.wb > 0 && +ot > v.wb) o.stale = true; } }
    if (b.sha && String(b.sha) === f[1]){ o.same = true; return o; }
    const d = ghGet_('contents/' + dir + '/' + encodeURIComponent(f[0]), true); if (d == null) throw new Error('Файл проекта не найден');
    o.data = d; return o; }
});
/* ===== END BLOCK: VIEW ===== */

/* ============ BLOCK: PULT — пульт станка с телефона (Akrix Пульт ↔ Drilling), 23.11.2026 ============
   Почта — CacheService (быстро, без листов); станок — длинный опрос (wait), команды доходят за доли секунды, БЕЗ общей блокировки и БЕЗ bump_() (иначе все клиенты Job перечитывают таблицу).
   Кто: whoByKey_ (ключ из «pair» — код Job в Telegram), кэш 10 мин. Станок (Drilling): pultMachine — состояние + сообщения помощника, забирает команды.
   Телефон: pultPhone — команды, получает состояние и сообщения. Команда живёт 30 с; станок отбрасывает старше 8 с и повторы по id (у себя). */
function pultJson_(o){ return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function pultWho_(key){ const ca = CacheService.getScriptCache(), k = 'PW_' + key, c = ca.get(k); if (c) return JSON.parse(c);
  const me = whoByKey_(key); ca.put(k, JSON.stringify(me), 600); return me; }
function pultGet_(ca, k, d){ try { const v = ca.get(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
function pult_(b){ const ca = CacheService.getScriptCache(), now = Date.now(), me = pultWho_(b.key), pc = String(b.pc || '').trim().slice(0, 40);
  if (b.action === 'pultMachine'){ if (!pc) throw new Error('Нет имени ПК (Drilling → Akrix Job)');
    ca.put('PS_' + pc, JSON.stringify({ st: b.state || {}, t: now }), 300);
    const L = pultGet_(ca, 'PL', {}); if (!L[pc] || now - L[pc] > 30000){ L[pc] = now; ca.put('PL', JSON.stringify(L), 21600); }
    if (b.out && b.out.length){ const lg = pultGet_(ca, 'PO_' + pc, []); b.out.slice(0, 20).forEach(m => lg.push({ w: String(m.w || '').slice(0, 8), x: String(m.x || '').slice(0, 1500), t: now }));
      ca.put('PO_' + pc, JSON.stringify(lg.slice(-60)), 21600); }
    /* длинный опрос (23.11): пока телефон на связи — ждём команду до b.wait мс (≤ 8 с), проверка кэша каждые 200 мс — команда доходит за доли секунды */
    let q = pultGet_(ca, 'PQ_' + pc, []).filter(c => now - c.t < 30000 && (b.seen || []).indexOf(c.id) < 0);
    const wait = Math.min(8000, Math.max(0, +b.wait || 0)), t0 = Date.now();
    while (!q.length && wait && Date.now() - t0 < wait){ Utilities.sleep(200); q = pultGet_(ca, 'PQ_' + pc, []).filter(c => Date.now() - c.t < 30000 && (b.seen || []).indexOf(c.id) < 0); }
    const n2 = Date.now();
    return { cmds: q.map(c => Object.assign({}, c, { age: n2 - c.t })), phone: +(ca.get('PP_' + pc) || 0) ? n2 - +ca.get('PP_' + pc) : null, now: n2 }; }
  if (b.action === 'pultPhone'){ const L = pultGet_(ca, 'PL', {}), machines = Object.keys(L).filter(k => now - L[k] < 6 * 3600000);
    if (!pc) return { me: { id: me.id, name: me.name }, machines, now };
    ca.put('PP_' + pc, String(now), 600);
    if (b.cmds && b.cmds.length){ const q = pultGet_(ca, 'PQ_' + pc, []).filter(c => now - c.t < 30000);
      b.cmds.slice(0, 10).forEach(c => q.push({ id: String(c.id || '').slice(0, 40), k: String(c.k || '').slice(0, 16), v: c.v == null ? '' : String(c.v).slice(0, 2000), stg: c.stg == null ? '' : String(c.stg).slice(0, 40), op: me.id, opName: me.name, t: now }));
      ca.put('PQ_' + pc, JSON.stringify(q.slice(-30)), 600); }
    const s = pultGet_(ca, 'PS_' + pc, null);
    return { me: { id: me.id, name: me.name }, machines, state: s ? s.st : null, age: s ? now - s.t : null, log: pultGet_(ca, 'PO_' + pc, []).filter(m => m.t > (+b.since || 0)), now }; }
  throw new Error('Нет действия ' + b.action); }
/* в doPost — сразу после строки с b.action === 'pair' (до общей блокировки):
    if (b.action === 'pultMachine' || b.action === 'pultPhone'){ try { return pultJson_({ ok: true, data: pult_(b) }); } catch (err) { return pultJson_({ ok: false, error: String(err && err.message || err) }); } }
*/
/* ===== END BLOCK: PULT ===== */

/* ============ BLOCK: STAFF — доступ сотрудников из режима руководителя (Дмитрий 23.11.2026) ============
   Лист «Сотрудники»: A id · B имя · C Telegram @ник · D Telegram ID (заполняется при первом входе) · E роль · G доступ («нет» — выключен).
   staffAll — список для экрана «Люди → Доступ»; staffAdd — новая строка (ник или числовой Telegram ID); staffSet — роль / ник / имя / доступ. Только руководитель / администратор. */
RO_.staffAll = 1;
function stTg_(v){ const s = String(v || '').trim().replace(/^https?:\/\/t\.me\//i, '').replace(/^@/, '').trim(); return /^\d{5,15}$/.test(s) ? { id: s } : /^[A-Za-z0-9_]{4,32}$/.test(s) ? { un: s } : s ? null : {}; }
function stRows_(){ return read_(SH.staff, 2, 7).filter(r => String(r[0]).trim()); }
Object.assign(API, {
  staffAll: bossOnly_(function(me){ return { staff: stRows_().map(r => ({ id: String(r[0]).trim(), name: String(r[1]), tg: String(r[2] || '').replace(/^@/, '').trim(), tgid: !!String(r[3] || '').trim(), role: String(r[4]).trim(), active: String(r[6]).trim() !== 'нет' })), me: me.id }; }),
  staffAdd: bossOnly_(function(me, b){ const name = String(b.name || '').trim().slice(0, 60), role = String(b.role || '').trim().slice(0, 40) || 'сборщик', t = stTg_(b.tg);
    if (!name) throw new Error('Укажи имя'); if (!t || (!t.un && !t.id)) throw new Error('Telegram: ник (@ivan_petrov) или числовой ID');
    const rows = stRows_();
    if (t.un && rows.some(r => String(r[2] || '').replace('@', '').trim().toLowerCase() === t.un.toLowerCase())) throw new Error('@' + t.un + ' уже есть в списке');
    if (t.id && rows.some(r => String(r[3] || '').trim() === t.id)) throw new Error('Telegram ID ' + t.id + ' уже есть в списке');
    const id = markFree_(markId_(b.base == null ? markAuto_(name) : b.base, b.idx), rows, '');   // MARK 29.11: ID = метка сотрудника (Di или Di[M]) вместо S<N> — счётчик сотрудников не виден
    const s = sh_(SH.staff), row = s.getLastRow() + 1; s.getRange(row, 1, 1, 7).setValues([[id, name, t.un ? '@' + t.un : '', t.id ? "'" + t.id : '', role, '', 'да']]);
    return { id, name, role, tg: t.un || '', tgid: t.id || '' }; }),
  staffSet: bossOnly_(function(me, b){ const r = stRows_().find(x => String(x[0]).trim() === String(b.id || '').trim()); if (!r) throw new Error('Нет сотрудника'); const s = sh_(SH.staff), row = r[7];
    if (b.active != null){ if (String(r[0]).trim() === me.id && !b.active) throw new Error('Себе доступ не выключить'); s.getRange(row, 7).setValue(b.active ? 'да' : 'нет'); }
    if (b.role != null){ const v = String(b.role).trim().slice(0, 40); if (!v) throw new Error('Роль пустая'); if (String(r[0]).trim() === me.id && BOSS_ROLES.indexOf(v) < 0) throw new Error('Себе роль руководителя не снять'); s.getRange(row, 5).setValue(v); }
    if (b.name != null){ const v = String(b.name).trim().slice(0, 60); if (!v) throw new Error('Имя пустое'); s.getRange(row, 2).setValue(v); }
    if (b.tg != null){ const t = stTg_(b.tg); if (!t) throw new Error('Telegram: ник или числовой ID'); if (t.un != null || !b.tg) s.getRange(row, 3).setValue(t.un ? '@' + t.un : ''); if (t.id) s.getRange(row, 4).setValue("'" + t.id); }
    return { id: String(r[0]).trim() }; })
});
/* ===== END BLOCK: STAFF ===== */

/* ============ BLOCK: MARK — метка сотрудника = его ID (Димитрий 29.11.2026) ============
   Метка: 1–2 символа (любой алфавит, цифры) + необязательный 3-й идентификатор: «Di» или «Di[M]». Хранится в столбце A «Сотрудники» — это и есть ID.
   Единственный источник — лист «Сотрудники»; все листы ссылаются на ID. Смена метки (staffMark) переписывает ID во всех местах из MARK_REFS
   и в свойствах скрипта (ключи входа AK_*, закреплённые сообщения TM_*). Метка не освобождается: уволенные (доступ «нет») остаются в реестре.
   Совпадение — без учёта регистра (Di = DI). Новое место хранения ID сотрудника → добавить строку в MARK_REFS. */
SH.markLog = 'Метки — история';
const MARK_REFS = [   // [лист, столбец (1…), вид]: id — ячейка целиком · list — «a, b» · text — ID внутри служебной строки · head — «Имя ID» в шапке
  ['shifts', 2, 'id'], ['time', 2, 'id'], ['time', 11, 'text'], ['takes', 2, 'id'], ['takes', 5, 'text'], ['plans', 2, 'id'],
  ['kit', 5, 'id'], ['notes', 3, 'id'], ['buy', 2, 'id'], ['buy', 8, 'id'], ['tasks', 3, 'id'], ['tasks', 5, 'text'],
  ['pays', 2, 'id'], ['pays', 6, 'id'], ['fix', 3, 'id'], ['fix', 8, 'id'], ['fix', 9, 'id'], ['marks', 2, 'id'], ['marks', 10, 'id'],
  ['skills', 0, 'head'], ['skillLog', 2, 'id'], ['skillLog', 6, 'id'], ['orders', ORD.team + 1, 'list'], ['orders', ORD.master + 1, 'id'],
  ['drill', 13, 'id'], ['drill', 17, 'id'], ['cnc', 5, 'id'], ['cnc', 35, 'id']];
function markRe_(id){ return new RegExp('(^|[^\\p{L}\\p{N}\\[\\]])' + id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\p{N}\\[])', 'gu'); }
function markAuto_(name){ const a = Array.from(String(name || '').replace(/[^\p{L}\p{N}]/gu, '')); return a.length ? a[0].toUpperCase() + (a[1] ? a[1].toLowerCase() : '') : ''; }
function markId_(base, idx){ const ok = v => /^[\p{L}\p{N}]*$/u.test(v), B = String(base || '').trim(), I = String(idx || '').trim();
  if (!B || !ok(B) || Array.from(B).length > 2) throw new Error('Метка: 1–2 буквы или цифры'); if (!ok(I) || Array.from(I).length > 1) throw new Error('Индекс: 1 буква или цифра');
  return B + (I ? '[' + I + ']' : ''); }
function markFree_(id, rows, self){ const k = id.toLowerCase(), r = rows.find(x => String(x[0]).trim().toLowerCase() === k && String(x[0]).trim() !== self);
  if (r) throw new Error('Метка ' + id + ' занята (' + String(r[1]) + (String(r[6]).trim() === 'нет' ? ', уволен' : '') + ') — добавь индекс'); return id; }
function markRename_(from, to){ const re = markRe_(from), n = {};
  const fix = (v, kind) => { const t = String(v); if (kind === 'id') return t.trim() === from ? to : v;
    if (kind === 'list') return t.split(',').map(x => x.trim() === from ? to : x.trim()).join(', ');
    if (kind === 'head') return t.replace(/(\S+)$/, m => m === from ? to : m); return t.replace(re, (m, p) => p + to); };
  MARK_REFS.forEach(([key, col, kind]) => { const s = sh_(SH[key]); if (!s) return; const last = s.getLastRow(); if (last < 1) return;
    if (kind === 'head'){ const lc = s.getLastColumn(); if (lc < 3) return; const g = s.getRange(1, 3, 1, lc - 2), v = g.getValues(), w = v.map(r => r.map(x => fix(x, kind)));
      if (JSON.stringify(v) !== JSON.stringify(w)){ g.setValues(w); n[key] = 1; } return; }
    if (last < 2) return; const g = s.getRange(2, col, last - 1, 1), v = g.getValues(); let c = 0;
    const w = v.map(r => { const x = r[0]; if (x === '' || x == null) return [x]; const y = fix(x, kind); if (y !== x && String(y) !== String(x)){ c++; return [y]; } return [x]; });
    if (c){ g.setValues(w); n[key + ':' + col] = c; } });
  const pr = PropertiesService.getScriptProperties(), all = pr.getProperties ? pr.getProperties() : {};
  Object.keys(all).forEach(k => { if (/^AK_/.test(k) && all[k] === from){ pr.setProperty(k, to); n.keys = (n.keys || 0) + 1; }
    if (k === 'TM_' + from){ pr.setProperty('TM_' + to, all[k]); pr.deleteProperty(k); } });
  return n; }
Object.assign(API, {
  staffMark: bossOnly_(function(me, b){ const rows = stRows_(), from = String(b.id || '').trim(), r = rows.find(x => String(x[0]).trim() === from); if (!r) throw new Error('Нет сотрудника');
    const to = markFree_(markId_(b.base, b.idx), rows, from); if (to === from) return { id: to, changed: {} };
    sh_(SH.staff).getRange(r[7], 1).setValue(to); const changed = markRename_(from, to);
    let lg = sh_(SH.markLog); if (!lg){ lg = book_().insertSheet(SH.markLog); lg.appendRow(['Дата', 'Было', 'Стало', 'Имя', 'Кто изменил', 'Где заменено']); }
    lg.appendRow([now_(), from, to, String(r[1]), me.id === from ? to : me.id, JSON.stringify(changed)]);   // журнал смен меток
    return { id: to, from, changed, me: me.id === from ? to : me.id }; })
});
/* ===== END BLOCK: MARK ===== */
