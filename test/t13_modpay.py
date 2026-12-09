#!/usr/bin/env python3
# t13_modpay: Akrix Job — T-13 (09.12.2026): отметка модулей (присадка, сборка в цеху / на объекте), пул операции делится по отмеченному.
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
  REQ.length = 0; })();""")
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    def page(w, h, mobile):
        c = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, is_mobile=mobile, has_touch=mobile); c.add_init_script(INIT); pg = c.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto(PAGE.as_uri() + '?key=' + 'a' * 48); pg.wait_for_timeout(1500); return pg
    pg = page(390, 844, True); E = pg.evaluate   # iPhone 12/13/14
    r = E("() => { const o = ORDERS[0], l = o.lines[0]; return [l.sbAuto, l.sbUnits.map(u => u.name + ':' + u.a), opsOf(o, l).map(x => x[0] + ':' + Math.round(x[2] * 100) / 100)]; }")
    ck('модули из листа; М3 → корпус 3 + ящики 2 (по площади деталей); сборка — по модулям: цех 20% (ящики), объект 80%', r[0] and r[1] == ['М1:3', 'М2:2', 'М3 · корпус:3', 'М3 · ящики:2'] and 'sborka:6' in r[2] and 'sborka_obj:24' in r[2], r)
    E("() => { S.role = 'emp'; S.tab = 'today'; S.onShift = true; S.tasksOpen = true; render(); }"); pg.wait_for_timeout(300)
    ck('в задаче «Присадка» — кнопка 🧩 0/3', pg.locator('.tmod[data-k="К 2111|korpus.pris"]').count() == 1 and '0/3' in pg.inner_text('.tmod[data-k="К 2111|korpus.pris"]'))
    pg.click('.tmod[data-k="К 2111|korpus.pris"]'); pg.wait_for_timeout(200)
    t = pg.inner_text('.mods')
    ck('список модулей присадки: М1 12,6 ₾ (42 × 3/10), пул 42 ₾, не распределено 42', 'М1' in t and '13 ₾' in t and 'Пул операции' in t and '42 ₾' in t, t)
    pg.click('.mods [data-act=modWho][data-who=s2]'); pg.wait_for_timeout(150)
    pg.check('.mchk[data-op="korpus.pris"][data-u="0"]'); pg.wait_for_timeout(300)   # М1 — я + Гия
    pg.click('.mods [data-act=modWho][data-who=s2]'); pg.wait_for_timeout(150)
    pg.check('.mchk[data-op="korpus.pris"][data-u="1"]'); pg.wait_for_timeout(300)   # М2 — один
    pg.screenshot(path=str(SHOTS / 't13_phone_pris.png'), full_page=False)
    pg.locator('.mods').screenshot(path=str(SHOTS / 't13_phone_pris_list.png'))
    M = E("() => REQ.filter(q => q.action === 'markMany' || q.action === 'mark').flatMap(q => q.items || [q]).map(x => [x.op, x.unit, x.partner, x.amount])")
    ck('записано: М1 с напарником s2 (12,6 ₾), М2 один (8,4 ₾)', ['pris', 'М1', 's2', 12.6] in M and ['pris', 'М2', '', 8.4] in M, M)
    E("() => { S.modOpen = 'К 2111|korpus.sborka'; render(); }"); pg.wait_for_timeout(200)
    pg.check('.mchk[data-op="korpus.sborka"][data-u="0"]'); pg.wait_for_timeout(300)   # М1 в цеху
    pg.check('.mchk[data-op="korpus.sborka"][data-u="3"]'); pg.wait_for_timeout(300)   # М3 · ящики в цеху
    t = pg.inner_text('.mods')
    ck('сборка в цеху: пул 90 ₾, в цеху 50% · 45 ₾, не распределено 45', 'Пул сборки' in t and '90 ₾' in t and '50% · 45 ₾' in t, t)
    pg.locator('.mods').screenshot(path=str(SHOTS / 't13_phone_sborka_list.png'))
    pg.screenshot(path=str(SHOTS / 't13_phone_sborka.png'), full_page=False)
    r = E("() => { const o = ORDERS[0], l = o.lines[0]; return opsOf(o, l).filter(x => x[0].startsWith('sborka')).map(x => x[0] + ':' + Math.round(opAmount(o, l, x) * 100) / 100); }")
    ck('доля цеха из отметок вместо ручного %: «Сборка транспортируемых» 45 ₾, «Сборка на объекте» 45 ₾', r == ['sborka:45', 'sborka_obj:45'], r)
    # ПК, руководитель: тот же сервер — открываем отдельную страницу на копии листов
    book = E("() => JSON.stringify(Object.fromEntries(Object.entries(BOOK.s).map(([k, s]) => [k, s.d])))")
    pg.context.close()
    INIT2 = INIT.replace("REQ.length = 0; })();", "Object.entries(JSON.parse(%s)).forEach(([k, d]) => { if (BOOK.s[k]) BOOK.s[k].d = d; }); REQ.length = 0; })();" % json.dumps(book), 1)
    INIT2 = INIT2[:INIT2.rfind("REQ.length = 0; })();")] + "REQ.length = 0; })();"
    c2 = b.new_context(viewport={'width': 1280, 'height': 900}, device_scale_factor=2); c2.add_init_script(INIT2); pc = c2.new_page(); pc.on('pageerror', lambda e: errs.append(str(e)))
    pc.goto(PAGE.as_uri() + '?key=' + 'a' * 48); pc.wait_for_timeout(1500); E = pc.evaluate
    r = E("() => { const l = ORDERS[0].lines[0]; return l.sbUnits.map(u => u.name + ':' + Object.keys(u.done).join(',')).concat(l.units.map(u => u.name + ':' + Object.keys(u.done).join(','))); }")
    ck('после перечитывания с сервера отметки на месте', r == ['М1:sborka', 'М2:', 'М3 · корпус:', 'М3 · ящики:sborka', 'М1:pris', 'М2:pris', 'М3:'], r)
    E("() => { S.role = 'boss'; S.tab = 'borders'; S.openOrd = ORDERS[0].id; S.modOpen = 'К 2111|korpus.sborka_obj|b'; render(); }"); pc.wait_for_timeout(300)
    t = pc.inner_text('.mods')
    ck('ПК, руководитель: «Сборка на объекте» — М1 и ящики М3 недоступны (в цеху), «Кто делал»', 'собран в цеху' in t and 'Кто делал' in t and pc.locator('.mchk[data-op="korpus.sborka_obj"][data-u="0"]').is_disabled(), t)
    pc.click('.mchk[data-op="korpus.sborka_obj"][data-u="1"]'); pc.wait_for_timeout(300)
    ck('без выбора «Кто делал» — не отмечается', not pc.locator('.mchk[data-op="korpus.sborka_obj"][data-u="1"]').is_checked())
    pc.click('.mods [data-act=modWho][data-who=s3]'); pc.wait_for_timeout(150)
    pc.check('.mchk[data-op="korpus.sborka_obj"][data-u="1"]'); pc.wait_for_timeout(400)   # М2 на объекте — Ника
    pc.locator('.mods').scroll_into_view_if_needed(); pc.screenshot(path=str(SHOTS / 't13_pc_boss_obj.png'), full_page=False)
    pc.locator('.mods').screenshot(path=str(SHOTS / 't13_pc_boss_obj_list.png'))
    E("() => reload()"); pc.wait_for_timeout(1200)
    r = E("""() => { render(); const o = ORDERS[0], l = o.lines[0], by = orderFund(o.id), R = x => Math.round(x * 100) / 100, pool = k => { const f = findOp(o, 'korpus.' + k); return payParts(opAmount(o, f.line, f.op), f.op, prisPct(o, f.line, f.op)).fix; };
      const marks = MARKS.filter(m => String(m[2]).trim() === o.id), sum = k => R(marks.filter(m => m[4] === k).reduce((a, m) => a + num(m[7]), 0));
      return { by: Object.fromEntries(Object.entries(by).map(([p, v]) => [p, R(v)])), pris: [R(pool('pris')), sum('pris')], sb: [R(sbPool(o, l)), R(sum('sborka') + sum('sborka_obj'))], ops: opsOf(o, l).map(x => x[0] + ':' + R(opAmount(o, l, x))),
        st: R(orderStats(o).done) }; }""")
    print('   итог:', r)
    ck('выплаты: s1 = 6,3 + 8,4 + 27 + 18 = 59,7; s2 = 6,3 (М1 пополам); s3 = 18 (М2 на объекте)', r['by'] == {'s1': 59.7, 's2': 6.3, 's3': 18}, r['by'])
    ck('присадка: пул сотрудникам 42 ₾, распределено 21 = 42 × (3+2)/10; остаток 21 не распределён', r['pris'] == [42, 21], r['pris'])
    ck('сборка: пул 90 ₾, распределено 63 = 90 × (3+2+2)/10; остаток 27 (М3 · корпус) не распределён', r['sb'] == [90, 63], r['sb'])
    ck('сумма выплат = пул × доля сделанного (21 + 63 = 84)', round(sum(r['by'].values()), 2) == 84 and r['st'] >= 84, r)
    ck('операции: в цеху 45 (М1 + ящики), на объекте 45 (остаток)', 'sborka:45' in r['ops'] and 'sborka_obj:45' in r['ops'], r['ops'])
    E("() => { S.openCompose = ORDERS[0].id; render(); }"); pc.wait_for_timeout(200)
    t = pc.inner_text('.regc') if pc.locator('.regc').count() else pc.inner_text('#view')
    ck('«Состав заказа»: ручной % сборки заменён — «по отмеченным модулям 🧩» 50%', 'по отмеченным модулям' in t and pc.locator('input[data-act=shopPct]').count() == 0, t[-600:])
    pc.locator('.mods').scroll_into_view_if_needed(); pc.screenshot(path=str(SHOTS / 't13_pc_boss_order.png'), full_page=False)
    ck('без ошибок', not errs, errs[:3])
    b.close()
print('ИТОГ', sum(res), '/', len(res)); sys.exit(0 if all(res) else 1)
