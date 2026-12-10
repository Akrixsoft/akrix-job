#!/usr/bin/env python3
# t107_sys: Akrix Job — T-107 (Дмитрий 10.12): руководитель меняет систему расчёта заказа (м² / %, «Кухни, комоды / Прочее») в «Составе заказа», «было / станет» и подтверждение.
#  ПК и телефон — руководитель s1. Снимки — shots_t107/. python3 test/t107_sys.py
import sys, pathlib, json, re
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'index.html').resolve()
GS = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else ROOT / 'server/Code.gs').read_text(encoding='utf-8'); res = []
SHOTS = ROOT / 'shots_t107'; SHOTS.mkdir(exist_ok=True)
def ck(n, c, d=''): res.append(bool(c)); print(('OK   ' if c else 'FAIL ') + n, '' if c else d)
SRC = (ROOT / 'test' / 'tjob_reg.py').read_text(encoding='utf-8')
INIT = re.search(r'INIT = r"""(.*?)""" % json\.dumps\(GS\)', SRC, re.S).group(1) % json.dumps(GS)
# заказ К 2111: корпус 10 м² × 30 ₾ = 300 ₾; доли: доставка 10, присадка 20, сборка транспортируемых 30, монтаж 40
# модули: М1 3 м², М2 2 м², М3 5 м² (в М3 ящики: 2 из 5 м² деталей); с 01.12 — оплата по модулям
INIT = INIT.replace("REQ.length = 0; })();", """const Z = BOOK.s['Заказы']; Z.d[0][12] = 'Корпус, м² · korpus'; Z.d[1][12] = 10; Z.d[1][10] = 's1, s2, s3';
  BOOK.s['Операции'].d = [['h'], ['м²', 'korpus', 'Готовые плиты', 30, 'dost', 'Доставка деталей', 10, '', '', '', 'простая'], ['м²', 'korpus', 'Готовые плиты', 30, 'pris', 'Присадка', 20, '', '', '', 'простая'],
    ['м²', 'korpus', 'Готовые плиты', 30, 'sborka', 'Сборка транспортируемых', 30, '', '', '', 'простая'], ['м²', 'korpus', 'Готовые плиты', 30, 'mont', 'Монтаж', 40, '', '', '', 'простая'], ['%', 'korpus', 'Корпус (система %)', '', 'pris', 'Присадка', 4, '', '', '', 'простая'], ['%', 'korpus', 'Корпус (система %)', '', 'sborka', 'Сборка транспортируемых', 3, '', '', '', 'простая'], ['%', 'korpus', 'Корпус (система %)', '', 'mont', 'Монтаж', 5, '', '', '', 'простая']];
  BOOK.s['Отметки'].appendRow(['2026-12-09 10:00', 's1', "'К 2111", 'korpus', 'pris', 'М1', 30, 12.6, 0, '', 'auto', '']);
  Z.d[1][3] = 'м²'; Z.d[1][4] = 'Кухни, комоды';
  { const r = new Array(27).fill(''); r[0] = "'Б 0912"; r[1] = 'Бека'; r[2] = 'Шкаф'; r[3] = 'м²'; r[4] = 'Кухни, комоды'; r[11] = 'в работе'; r[12] = 6; Z.appendRow(r); }
  { const g0 = Sheet.prototype.getRange; Sheet.prototype.getRange = function(r, c, nr, nc){ const m = typeof r === 'string' && r.match(/^([A-Z])(\\d+):([A-Z])(\\d+)$/); if (!m) return g0.call(this, r, c, nr, nc);   // A1-диапазон (лист «Параметры»)
    return g0.call(this, +m[2], m[1].charCodeAt(0) - 64, +m[4] - +m[2] + 1, m[3].charCodeAt(0) - m[1].charCodeAt(0) + 1); }; }
  { const g1 = Sheet.prototype.getRange; Sheet.prototype.getRange = function(...a){ const R = g1.apply(this, a); R.getValue = () => R.getValues()[0][0]; R.clearContent = () => R; return R; }; }   // getValue — для orderPush
  BOOK.s['Параметры'].d = [['h'], ['Оплата по модулям с', '2026-12-01'], ['Ставка присадки, ₾/ч', 21], ['Ставка сборки, ₾/ч', '']];
  BOOK.s['Модули'].d = [['h'], ["'К 2111", 'korpus', 'М1', 3, 'из проекта', 'М1', 'm1'], ["'К 2111", 'korpus', 'М2', 2, 'из проекта', 'М2', 'm2'], ["'К 2111", 'korpus', 'М3', 5, 'из проекта', 'М3', 'm3'], ["'К 2111", 'korpus', 'М21', 4, 'нет в проекте', 'М21', 'm21']];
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
    ROW = """(id) => { const r = BOOK.s['Заказы'].d.find(x => String(x[0]).replace(/^'/, '') === id); return [r[3], r[4], r[5], r[12]]; }"""
    OPEN = "(id) => { S.role = 'boss'; S.tab = 'borders'; S.openOrd = id; S.openCompose = id; S.sysEdit = null; render(); }"
    # ---------- 1. ПК: м² → %
    pc = page(1280, 900, False, INIT); E = pc.evaluate
    ck('исходно: К 2111 — м², Кухни, комоды, стоимость 9000, корпус 10 м²', E(ROW, 'К 2111') == ['м²', 'Кухни, комоды', 9000, 10], E(ROW, 'К 2111'))
    E(OPEN, 'К 2111'); pc.wait_for_timeout(300)
    t = pc.inner_text('.sysb')
    ck('«Состав заказа»: блок «Система расчёта» — сейчас м² · Кухни, комоды; кнопки м² / %, ставка корпуса', 'сейчас: м² · Кухни, комоды' in t and pc.locator('[data-act=sysPick]').count() == 2 and pc.locator('[data-act=sysKind]').count() == 2, t)
    pc.click('[data-act=sysPick][data-v=pct]'); pc.wait_for_timeout(300)
    t = pc.inner_text('.sysb')
    ck('% : было / станет — присадка 60 (сделано 18) → 360 (сделано 108), фонд 300 → 1 080', re.search(r'Присадка\s*60\s*сделано 18\s*360\s*сделано 108', t) and re.search(r'Фонд заказа\s*300\s*1\s080', t), t)
    ck('предупреждение о пересчёте отмеченного и кнопка «Подтвердить пересчёт»', 'Уже отмеченные работы пересчитаются: сделано 18 ₾ → 108 ₾' in t and 'Подтвердить пересчёт' in t, t)
    pc.locator('.sysb').screenshot(path=str(SHOTS / 'pc_m2_to_pct.png')); pc.screenshot(path=str(SHOTS / 'pc_m2_to_pct_full.png'))
    ck('до подтверждения ничего не записано', not E("() => REQ.some(q => q.action === 'orderSys')") and E(ROW, 'К 2111')[0] == 'м²')
    pc.click('[data-act=sysApply]'); pc.wait_for_timeout(1200)
    ck('записано: D «%», M = стоимость 9000, F не тронута', E(ROW, 'К 2111') == ['%', 'Кухни, комоды', 9000, 9000], E(ROW, 'К 2111'))
    r = E("() => { const o = ORDERS.find(x => x.id === 'К 2111'), l = o.lines[0]; return [o.sys, l.sys, l.base, Math.round(orderStats(o).fund)]; }")
    ck('после перечитки: заказ в системе %, корпус 9000 ₾, фонд 1 080', r == ['pct', 'pct', 9000, 1080], r)
    # ---------- 2. % → м², «Прочее»
    E(OPEN, 'К 2111'); pc.wait_for_timeout(300)
    pc.click('[data-act=sysPick][data-v=m2]'); pc.wait_for_timeout(200); pc.click('[data-act=sysKind][data-v="Прочее"]'); pc.wait_for_timeout(300)
    t = pc.inner_text('.sysb')
    ck('% → м² «Прочее»: площадь из «Модулей» 10 м² (М21 «нет в проекте» не в счёт) → фонд 1 080 → 250 (10 × 25)', re.search(r'Фонд заказа\s*1\s080\s*250', t), t)
    pc.locator('.sysb').screenshot(path=str(SHOTS / 'pc_pct_to_m2.png'))
    pc.click('[data-act=sysApply]'); pc.wait_for_timeout(1200)
    ck('записано: D «м²», E «Прочее», M = 10 м², F 9000 не тронута', E(ROW, 'К 2111') == ['м²', 'Прочее', 9000, 10], E(ROW, 'К 2111'))
    # ---------- 3. «Связать с Job» систему не меняет
    r = E("""() => { MOCK_API({ action: 'orderPush', mode: 'link', project: { id: 'PRJ1' }, orders: [{ id: 'К 2111', modules: [{ id: 'm1', code: 'М1', name: 'М1', group: 'korpus', area: 3, jobName: 'М1', parts: [{ key: 'a', group: 'korpus', area: 3 }] }] }] }); const r = BOOK.s['Заказы'].d.find(x => String(x[0]).replace(/^'/, '') === 'К 2111'); return [r[3], r[4], r[5], r[12]]; }""")
    ck('«Связать с Job» (orderPush link): система, ставка, стоимость и площадь заказа не меняются', r == ['м²', 'Прочее', 9000, 10], r)
    # ---------- 4. м² → % без стоимости
    E("() => reload()"); pc.wait_for_timeout(1200); E(OPEN, 'Б 0912'); pc.wait_for_timeout(300)
    pc.click('[data-act=sysPick][data-v=pct]'); pc.wait_for_timeout(300)
    t = pc.inner_text('.sysb')
    ck('нет стоимости: «Нужна стоимость заказа», поле ввода, кнопка неактивна', 'Нужна стоимость заказа' in t and pc.locator('[data-act=sysCost]').count() == 1 and pc.locator('[data-act=sysApply]').is_disabled(), t)
    pc.locator('.sysb').screenshot(path=str(SHOTS / 'pc_need_cost.png'))
    pc.fill('[data-act=sysCost]', '5000'); pc.press('[data-act=sysCost]', 'Tab'); pc.wait_for_timeout(300)
    ck('после ввода 5000 — кнопка активна, «Применить» (отметок нет)', not pc.locator('[data-act=sysApply]').is_disabled() and 'Применить' in pc.inner_text('[data-act=sysApply]'), pc.inner_text('.sysb'))
    pc.click('[data-act=sysApply]'); pc.wait_for_timeout(1200)
    ck('записано: D «%», F = 5000, M = 5000', E(ROW, 'Б 0912') == ['%', 'Кухни, комоды', 5000, 5000], E(ROW, 'Б 0912'))
    r = E("() => MOCK_API({ action: 'orderSys', order: 'Б 0912', sys: 'x' })")
    ck('сервер: неверная система — отказ', r.get('ok') is False, r)
    pc.context.close()
    # ---------- 5. сервер: не руководитель — отказ
    pg = page(390, 844, True, INIT.replace("const KB = 'a'.repeat(48); props['AK_' + KB] = 's1';", "props['AK_' + 'a'.repeat(48)] = 's1'; const KB = 'b'.repeat(48); props['AK_' + KB] = 's2';"), 'b'); E = pg.evaluate
    r = E("() => MOCK_API({ action: 'orderSys', order: 'К 2111', sys: 'pct', kind: 'Кухни, комоды', cost: '', vals: { 13: 9000 } })")
    ck('сервер: сотрудник (s2) — orderSys запрещён, лист не изменён', r.get('ok') is False and E(ROW, 'К 2111')[0] == 'м²', [r, E(ROW, 'К 2111')])
    ck('у сотрудника блока «Система расчёта» нет', E("() => { S.role = 'emp'; S.tab = 'today'; render(); return document.querySelectorAll('.sysb').length; }") == 0)
    pg.context.close()
    # ---------- 6. телефон, руководитель
    ph = page(390, 844, True, INIT); E = ph.evaluate
    E(OPEN, 'К 2111'); ph.wait_for_timeout(300)
    ph.click('[data-act=sysPick][data-v=pct]'); ph.wait_for_timeout(300)
    ph.locator('.sysb').scroll_into_view_if_needed(); ph.screenshot(path=str(SHOTS / 'phone_m2_to_pct.png')); ph.locator('.sysb').screenshot(path=str(SHOTS / 'phone_m2_to_pct_box.png'))
    ck('телефон: блок без горизонтальной прокрутки', E("() => document.documentElement.scrollWidth <= innerWidth + 1"))
    ph.click('[data-act=sysCancel]'); ph.wait_for_timeout(200)
    ck('«Отмена» — предпросмотр закрыт, ничего не записано', ph.locator('.sysed').count() == 0 and not E("() => REQ.some(q => q.action === 'orderSys')"))
    ph.context.close()
    ck('без ошибок', not errs, errs[:3])
    b.close()
print('ИТОГ', sum(res), '/', len(res)); sys.exit(0 if all(res) else 1)
