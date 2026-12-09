#!/usr/bin/env python3
# t13_modpay: Akrix Job — T-13 (09.12.2026, ответы Дмитрия 10.12: модуль — один человек, ящики — только цех, переключатель «по модулям / общий», монтаж — по выбору): отметка модулей (присадка, сборка в цеху / на объекте), пул операции делится по отмеченному.
#  Телефон (iPhone, 390) — сотрудник; ПК (1280) — руководитель. Снимки — shots_t13/. python3 test/t13_modpay.py [index.html] [server/Code.gs]
import sys, pathlib, json, re
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'index.html').resolve()
GS = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else ROOT / 'server/Code.gs').read_text(encoding='utf-8'); res = []
SHOTS = ROOT / 'shots_t13'; SHOTS.mkdir(exist_ok=True)
def ck(n, c, d=''): res.append(bool(c)); print(('OK   ' if c else 'FAIL ') + n, '' if c else d)
SRC = (ROOT / 'test' / 'tjob_reg.py').read_text(encoding='utf-8')
INIT = re.search(r'INIT = r"""(.*?)""" % json\.dumps\(GS\)', SRC, re.S).group(1) % json.dumps(GS)
# заказ К 2111: корпус 10 м² × 30 ₾ = 300 ₾; доли: доставка 10, присадка 20, сборка транспортируемых 30, монтаж 40
# модули: М1 3 м², М2 2 м², М3 5 м² (в М3 ящики: 2 из 5 м² деталей); с 01.12 — оплата по модулям
INIT = INIT.replace("REQ.length = 0; })();", """const Z = BOOK.s['Заказы']; Z.d[0][12] = 'Корпус, м² · korpus'; Z.d[1][12] = 10; Z.d[1][10] = 's1, s2, s3';
  BOOK.s['Операции'].d = [['h'], ['м²', 'korpus', 'Готовые плиты', 30, 'dost', 'Доставка деталей', 10, '', '', '', 'простая'], ['м²', 'korpus', 'Готовые плиты', 30, 'pris', 'Присадка', 20, '', '', '', 'простая'],
    ['м²', 'korpus', 'Готовые плиты', 30, 'sborka', 'Сборка транспортируемых', 30, '', '', '', 'простая'], ['м²', 'korpus', 'Готовые плиты', 30, 'mont', 'Монтаж', 40, '', '', '', 'простая']];
  { const g0 = Sheet.prototype.getRange; Sheet.prototype.getRange = function(r, c, nr, nc){ const m = typeof r === 'string' && r.match(/^([A-Z])(\\d+):([A-Z])(\\d+)$/); if (!m) return g0.call(this, r, c, nr, nc);   // A1-диапазон (лист «Параметры»)
    return g0.call(this, +m[2], m[1].charCodeAt(0) - 64, +m[4] - +m[2] + 1, m[3].charCodeAt(0) - m[1].charCodeAt(0) + 1); }; }
  BOOK.s['Параметры'].d = [['h'], ['Оплата по модулям с', '2026-12-01']];
  BOOK.s['Модули'].d = [['h'], ["'К 2111", 'korpus', 'М1', 3, 'из проекта', 'М1', 'm1'], ["'К 2111", 'korpus', 'М2', 2, 'из проекта', 'М2', 'm2'], ["'К 2111", 'korpus', 'М3', 5, 'из проекта', 'М3', 'm3']];
  BOOK.s['Детали'].d = [['h'], ["'К 2111", 'm1', 'М1', 'm1:L#0', '', 'ЛДСП 16', 'korpus', 3, 'PRJ1'], ["'К 2111", 'm2', 'М2', 'm2:L#0', '', 'ЛДСП 16', 'korpus', 2, 'PRJ1'],
    ["'К 2111", 'm3', 'М3', 'm3:L#0', '', 'ЛДСП 16', 'korpus', 3, 'PRJ1'], ["'К 2111", 'm3', 'М3', 'm3:dw0#0', '', 'ЛДСП 16', 'korpus', 1, 'PRJ1'], ["'К 2111", 'm3', 'М3', 'm3:dw0r#0', '', 'ЛДСП 16', 'korpus', 1, 'PRJ1']];
  BOOK.s['Взятые задачи'].appendRow(['2026-12-09 09:00', 's1', "'К 2111", 'korpus.pris', 'взял']); BOOK.s['Взятые задачи'].appendRow(['2026-12-09 09:00', 's1', "'К 2111", 'korpus.sborka', 'взял']);
  BOOK.s['Взятые задачи'].appendRow(['2026-12-09 09:05', 's3', "'К 2111", 'korpus.pris', 'подключён s1']); BOOK.s['Взятые задачи'].appendRow(['2026-12-09 09:05', 's2', "'К 2111", 'korpus.pris', 'взял']); props['AK_' + 'b'.repeat(48)] = 's2';
  REQ.length = 0; })();""")
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    def page(w, h, mobile, init, key='a'):
        c = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, is_mobile=mobile, has_touch=mobile); c.add_init_script(init); pg = c.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto(PAGE.as_uri() + '?key=' + key * 48); pg.wait_for_timeout(1500); return pg
    def snap(pg):   # листы «сервера» этой страницы → init для следующей (тот же сервер)
        book = pg.evaluate("() => JSON.stringify(Object.fromEntries(Object.entries(BOOK.s).map(([k, s]) => [k, s.d])))")
        return INIT.replace("REQ.length = 0; })();", "Object.entries(JSON.parse(%s)).forEach(([k, d]) => { if (BOOK.s[k]) BOOK.s[k].d = d; }); REQ.length = 0; })();" % json.dumps(book), 1)
    FUND = """() => { render(); const o = ORDERS[0], l = o.lines[0], R = x => Math.round(x * 100) / 100; const by = orderFund(o.id);
      return { by: Object.fromEntries(Object.entries(by).filter(([p, v]) => v > 0.004).map(([p, v]) => [p, R(v)])), ops: opsOf(o, l).map(x => x[0] + ':' + R(opAmount(o, l, x))),
        dn: Object.fromEntries(opsOf(o, l).map(x => [x[0], R(opDone(o, l, x))])), sbA: l.sbAuto }; }"""
    # ---------- 1. телефон, сотрудник s1
    pg = page(390, 844, True, INIT); E = pg.evaluate
    r = E("() => { const o = ORDERS[0], l = o.lines[0]; return [l.sbAuto, l.sbUnits.map(u => u.name + ':' + u.a), opsOf(o, l).map(x => x[0] + ':' + Math.round(x[2] * 100) / 100), ['pris','sborka','sborka_obj','mont'].map(c => payOf(o.id, 'korpus', c))]; }")
    ck('по умолчанию: присадка и сборка — по модулям, монтаж — общий; М3 → корпус 3 + ящики 2; цех 100% пока не отмечено на объекте (10.12: без деления по %)', r[0] and r[1] == ['М1:3', 'М2:2', 'М3 · корпус:3', 'М3 · ящики:2'] and 'sborka:30' in r[2] and 'sborka_obj:0' in r[2] and r[3] == ['модули', 'модули', 'модули', 'общий'], r)
    E("() => { S.role = 'emp'; S.tab = 'today'; S.onShift = true; S.tasksOpen = true; render(); }"); pg.wait_for_timeout(300)
    ck('в задаче «Присадка» — кнопка 🧩 0/3', pg.locator('.tmod[data-k="К 2111|korpus.pris"]').count() == 1 and '0/3' in pg.inner_text('.tmod[data-k="К 2111|korpus.pris"]'))
    pg.click('.tmod[data-k="К 2111|korpus.pris"]'); pg.wait_for_timeout(200)
    t = pg.inner_text('.mods')
    ck('сотрудник: выбор исполнителя модуля — по умолчанию «я» (доработка 11.12)', 'Со мной' not in t and pg.locator('.mods [data-act=modWho][data-who=s1][aria-pressed=true]').count() == 1, t)
    pg.check('.mchk[data-op="korpus.pris"][data-u="0"]'); pg.wait_for_timeout(300)
    pg.check('.mchk[data-op="korpus.pris"][data-u="1"]'); pg.wait_for_timeout(300)
    pg.screenshot(path=str(SHOTS / 't13_phone_pris.png'), full_page=False); pg.locator('.mods').screenshot(path=str(SHOTS / 't13_phone_pris_list.png'))
    M = E("() => REQ.filter(q => q.action === 'markMany' || q.action === 'mark').flatMap(q => q.items || [q]).map(x => [x.op, x.unit, x.partner, x.amount])")
    ck('записано на одного: М1 12,6 ₾, М2 8,4 ₾, без напарников', ['pris', 'М1', '', 12.6] in M and ['pris', 'М2', '', 8.4] in M, M)
    E("() => { S.modOpen = 'К 2111|korpus.sborka'; render(); }"); pg.wait_for_timeout(200)
    pg.check('.mchk[data-op="korpus.sborka"][data-u="0"]'); pg.wait_for_timeout(300)
    pg.check('.mchk[data-op="korpus.sborka"][data-u="3"]'); pg.wait_for_timeout(300)
    t = pg.inner_text('.mods')
    ck('сборка в цеху: пул 90 ₾, в цеху 50% · 45 ₾', 'Пул сборки' in t and '90 ₾' in t and '50% · 45 ₾' in t, t)
    pg.locator('.mods').screenshot(path=str(SHOTS / 't13_phone_sborka_list.png')); pg.screenshot(path=str(SHOTS / 't13_phone_sborka.png'), full_page=False)
    init2 = snap(pg); pg.context.close()
    # ---------- 2. телефон, другой сотрудник s2: занятый модуль повторно не отметить
    pg = page(390, 844, True, init2.replace("const KB = 'a'.repeat(48); props['AK_' + KB] = 's1';", "props['AK_' + 'a'.repeat(48)] = 's1'; const KB = 'b'.repeat(48); props['AK_' + KB] = 's2';"), 'b'); E = pg.evaluate
    ck('вторая страница — сотрудник s2 (Гия)', E("() => ME") == 's2', E("() => ME"))
    E("() => { S.role = 'emp'; S.tab = 'today'; S.onShift = true; S.tasksOpen = true; S.modOpen = 'К 2111|korpus.pris'; render(); }"); pg.wait_for_timeout(300)
    t = pg.inner_text('.mods')
    ck('s2: М1 отмечен Дмитрием — галка недоступна, видно кто отметил', pg.locator('.mchk[data-op="korpus.pris"][data-u="0"]').is_disabled() and 'Дмитрий' in t, t)
    r = E("() => { tickUnit(0, 'korpus.pris', 0, true, true); const u = ORDERS[0].lines[0].units[0]; return [u.done.pris.who, REQ.filter(q => /mark/.test(q.action)).length]; }")
    ck('s2: попытка отметить занятый модуль в обход — не записывается', r == ['s1', 0], r)
    r = E("() => { tickUnit(0, 'korpus.pris', 0, false, true); return [ORDERS[0].lines[0].units[0].done.pris && ORDERS[0].lines[0].units[0].done.pris.who, REQ.filter(q => q.action === 'unmark').length]; }")
    ck('s2: снять чужую отметку нельзя', r == ['s1', 0], r)
    pg.locator('.mods').screenshot(path=str(SHOTS / 't13_phone_s2_busy.png')); pg.context.close()
    # ---------- 3. ПК, руководитель
    pc = page(1280, 900, False, init2); E = pc.evaluate
    E("() => { S.role = 'boss'; S.tab = 'borders'; S.openOrd = ORDERS[0].id; S.modOpen = 'К 2111|korpus.sborka_obj|b'; render(); }"); pc.wait_for_timeout(300)
    t = pc.inner_text('.mods')
    ck('ящики М3 на «Сборке на объекте» недоступны — только цех', pc.locator('.mchk[data-op="korpus.sborka_obj"][data-u="3"]').is_disabled() and 'собран в цеху' in t, t)
    r = E("() => { const l = ORDERS[0].lines[0], u = l.sbUnits[3]; delete u.done.sborka; render(); const ok = sbFree(l, 'sborka_obj', u); bossModTick(0, 'korpus.sborka_obj', 3, true); const r = [ok, !!u.done.sborka_obj]; reload(); return r; }")
    pc.wait_for_timeout(800)
    ck('ящики не отмечаются на объекте даже не отмеченные в цеху', r == [False, False], r)
    E("() => { S.role = 'boss'; S.tab = 'borders'; S.openOrd = ORDERS[0].id; S.modOpen = 'К 2111|korpus.sborka_obj|b'; render(); }"); pc.wait_for_timeout(300)
    pc.click('.mchk[data-op="korpus.sborka_obj"][data-u="1"]'); pc.wait_for_timeout(300)
    ck('без выбора «Кто делал» — не отмечается', not pc.locator('.mchk[data-op="korpus.sborka_obj"][data-u="1"]').is_checked())
    pc.click('.mods [data-act=modWho][data-who=s2]'); pc.wait_for_timeout(150); pc.click('.mods [data-act=modWho][data-who=s3]'); pc.wait_for_timeout(150)
    ck('«Кто делал» — один человек (выбор Гии снят, выбрана Ника)', pc.locator('.mods [data-act=modWho][aria-pressed=true]').count() == 1 and pc.locator('.mods [data-act=modWho][data-who=s3][aria-pressed=true]').count() == 1)
    pc.check('.mchk[data-op="korpus.sborka_obj"][data-u="1"]'); pc.wait_for_timeout(400)
    pc.evaluate("() => document.getElementById('toast').hidden = true"); pc.locator('.mods').scroll_into_view_if_needed(); pc.screenshot(path=str(SHOTS / 't13_pc_boss_obj.png'), full_page=False); pc.locator('.mods').screenshot(path=str(SHOTS / 't13_pc_boss_obj_list.png'))
    # монтаж: по модулям
    E("() => { S.openCompose = ORDERS[0].id; S.modOpen = null; render(); }"); pc.wait_for_timeout(200)
    ck('«Состав заказа»: переключатель оплаты для присадки, сборки, монтажа', pc.locator('[data-act=payMode]').count() == 6 and pc.locator('[data-act=payMode][data-k="korpus.mont"][data-v="общий"][aria-pressed=true]').count() == 1)
    pc.evaluate("() => document.getElementById('toast').hidden = true"); pc.locator('.pmr').first.scroll_into_view_if_needed(); pc.screenshot(path=str(SHOTS / 't13_pc_boss_paymode.png'), full_page=False)
    pc.click('[data-act=payMode][data-k="korpus.mont"][data-v="модули"]'); pc.wait_for_timeout(1200)
    r = E("() => [payOf(ORDERS[0].id, 'korpus', 'mont'), String(BOOK.s['Заказы'].d[1][21])]")
    ck('монтаж → по модулям: записано в заказ («korpus.mont=модули»)', r[0] == 'модули' and 'korpus.mont=модули' in r[1], r)
    E("() => { S.role = 'boss'; S.tab = 'borders'; S.openOrd = ORDERS[0].id; S.modOpen = 'К 2111|korpus.mont|b'; S.modWith = {'К 2111|korpus.mont': ['s2']}; render(); }"); pc.wait_for_timeout(300)
    ck('у «Монтажа» появилась кнопка 🧩', pc.locator('.tmod[data-k="К 2111|korpus.mont|b"]').count() == 1)
    pc.check('.mchk[data-op="korpus.mont"][data-u="2"]'); pc.wait_for_timeout(400)   # М3 — Гия
    pc.locator('.mods').screenshot(path=str(SHOTS / 't13_pc_boss_mont_list.png'))
    E("() => reload()"); pc.wait_for_timeout(1200)
    r = E(FUND); print('   по модулям:', r)
    ck('по модулям: s1 = 12,6 + 8,4 + 27 + 18 = 66; s3 = 18 (М2 на объекте); s2 = 60 (монтаж М3: 120 × 5/10)', r['by'] == {'s1': 66, 's3': 18, 's2': 60}, r['by'])
    ck('сумма выплат = пул × доля сделанного: присадка 21 из 42, сборка 63 из 90, монтаж 60 из 120; остаток не распределён', round(sum(r['by'].values()), 2) == 144 and r['dn']['sborka'] + r['dn']['sborka_obj'] == 63, r)
    # «Закрыть цех» и галка всей операции руководителем: модуль — одному человеку, поровну не делится
    r = E("() => [bossTick(0, 'korpus.pris', true), ORDERS[0].lines[0].units[2].done.pris || null, [...PART['К 2111|korpus.pris']].sort()]")
    ck('галка всей «Присадки» руководителем при 3 участниках — отказ (модуль одному человеку)', r[0] is False and r[1] is None, r)
    E("""() => { const o = ORDERS[0]; S.cehClose = o.id; S.cehSel = null; const h = vCehClose(o, 0); S.cehSel.v['korpus.dost'].on = false; S.cehSel.v['korpus.pris'].ppl = ['s2', 's3']; S.cehSel.v['korpus.sborka'].ppl = ['s2', 's3'];
      const d = document.createElement('div'); d.id = 'cehT'; d.style.cssText = 'position:fixed;inset:0;overflow:auto;background:var(--bg);z-index:50;padding:16px;max-width:560px;margin:auto'; d.innerHTML = vCehClose(o, 0); document.body.appendChild(d); }""")
    pc.wait_for_timeout(200)
    t = pc.inner_text('#cehT')
    ck('«Закрыть цех», 2 человека на операции: у каждого неотмеченного модуля — выбор одного («— не отмечать»)', pc.locator('#cehT select[data-cehu="korpus.pris"]').count() == 1 and pc.locator('#cehT select[data-cehu="korpus.sborka"]').count() == 1 and 'не отмечать' in t, t)
    pc.select_option('#cehT select[data-cehu="korpus.pris"]', 's3'); pc.wait_for_timeout(200)
    E("() => { const d = document.getElementById('cehT'); d.innerHTML = vCehClose(ORDERS[0], 0); document.getElementById('toast').hidden = true; }"); pc.wait_for_timeout(100)
    pc.locator('#cehT').screenshot(path=str(SHOTS / 't13_pc_ceh_close.png'))
    E("() => { window.N0 = REQ.length; cehDo(0); document.getElementById('cehT').remove(); }"); pc.wait_for_timeout(600)
    r = E("() => REQ.slice(N0).filter(q => /mark/.test(q.action)).flatMap(q => q.items || [q]).map(x => [x.op, x.unit, x.partner, x.amount])")
    ck('«Закрыть цех» записал только М3 присадки на Нику целиком (21 ₾); сборка без выбора — не отмечена', r == [['pris', 'М3', 's3', 21]], r)
    E("() => reload()"); pc.wait_for_timeout(1200)
    r = E(FUND); print('   после «Закрыть цех»:', r)
    ck('после «Закрыть цех»: Ника 18 + 21 = 39, остальные без изменений, поровну не делилось', r['by'] == {'s1': 66, 's3': 39, 's2': 60}, r['by'])
    # присадка → общий: прежний расчёт (доли участников s1, s2, s3 поровну)
    E("() => { S.openCompose = ORDERS[0].id; render(); }"); pc.wait_for_timeout(200)
    pc.click('[data-act=payMode][data-k="korpus.pris"][data-v="общий"]'); pc.wait_for_timeout(1500)
    r = E(FUND); print('   присадка общий:', r)
    ck('присадка «общий»: 42 ₾ по долям участников (s1, s2, s3 по 14), остальное без изменений', r['by'] == {'s1': 59, 's3': 32, 's2': 74}, r['by'])
    ck('присадка «общий»: кнопки 🧩 у присадки нет', E("() => { S.role = 'boss'; S.tab = 'borders'; S.openOrd = ORDERS[0].id; render(); return document.querySelectorAll('.tmod[data-k^=\"К 2111|korpus.pris\"]').length; }") == 0)
    # сборка → общий: ручной % цеха (по умолчанию 50)
    E("() => { S.openCompose = ORDERS[0].id; render(); }"); pc.wait_for_timeout(200)
    pc.click('[data-act=payMode][data-k="korpus.sborka"][data-v="общий"]'); pc.wait_for_timeout(1500)
    E("() => { S.role = 'boss'; S.tab = 'borders'; S.openOrd = ORDERS[0].id; S.openCompose = ORDERS[0].id; render(); }"); pc.wait_for_timeout(300)
    r = E(FUND); print('   сборка общий:', r)
    ck('сборка «общий»: снова ручной % цеха (поле в «Составе»), цех 45 / объект 45 по 50%', not r['sbA'] and pc.locator('input[data-act=shopPct]').count() == 1 and 'sborka:45' in r['ops'] and 'sborka_obj:45' in r['ops'], r)
    pc.locator('input[data-act=shopPct]').scroll_into_view_if_needed(); pc.screenshot(path=str(SHOTS / 't13_pc_boss_order.png'), full_page=False)
    ck('без ошибок', not errs, errs[:3])
    b.close()
print('ИТОГ', sum(res), '/', len(res)); sys.exit(0 if all(res) else 1)
