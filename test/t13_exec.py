#!/usr/bin/env python3
# t13_exec: Akrix Job — T-13 доработка 11.12: выбор исполнителя(ей) у каждого модуля (присадка 1–2, сборка/монтаж 1), групповое назначение, строки «нет в проекте» скрыты, orderPush link обновляет площадь.
# (основа — t13_modpay) T-13 (09.12.2026, ответы Дмитрия 10.12: модуль — один человек, ящики — только цех, переключатель «по модулям / общий», монтаж — по выбору): отметка модулей (присадка, сборка в цеху / на объекте), пул операции делится по отмеченному.
#  Телефон (iPhone, 390) — сотрудник; ПК (1280) — руководитель. Снимки — shots_t13/. python3 test/t13_modpay.py [index.html] [server/Code.gs]
import sys, pathlib, json, re
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'index.html').resolve()
GS = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else ROOT / 'server/Code.gs').read_text(encoding='utf-8'); res = []
SHOTS = ROOT / 'shots_t13x'; SHOTS.mkdir(exist_ok=True)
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
    def snap(pg):
        book = pg.evaluate("() => JSON.stringify(Object.fromEntries(Object.entries(BOOK.s).map(([k, s]) => [k, s.d])))")
        return INIT.replace("REQ.length = 0; })();", "Object.entries(JSON.parse(%s)).forEach(([k, d]) => { if (BOOK.s[k]) BOOK.s[k].d = d; }); REQ.length = 0; })();" % json.dumps(book), 1)
    FUND = "() => { const R = x => Math.round(x * 100) / 100, by = orderFund(ORDERS[0].id); return Object.fromEntries(Object.entries(by).filter(([p, v]) => v > 0.004).map(([p, v]) => [p, R(v)])); }"
    MARKS = "() => REQ.filter(q => q.action === 'markMany' || q.action === 'mark').flatMap(q => q.items || [q]).map(x => [x.op, x.unit, x.partner, x.amount])"
    # ---------- 1. телефон, сотрудник s1 (присадка: s1, s2, s3)
    pg = page(390, 844, True, INIT); E = pg.evaluate
    r = E("() => { const l = ORDERS[0].lines[0]; return [l.units.map(u => u.name + ':' + u.a), unitsOf(l, 'pris').length]; }")
    ck('строка М21 «нет в проекте» не показывается и не в весах (М1 3, М2 2, М3 5)', r == [['М1:3', 'М2:2', 'М3:5'], 3], r)
    E("() => { S.role = 'emp'; S.tab = 'today'; S.onShift = true; S.tasksOpen = true; S.modOpen = 'К 2111|korpus.pris'; render(); }"); pg.wait_for_timeout(300)
    t = pg.inner_text('.mods')
    ck('присадка: «Исполнители (1–2)» — участники операции, по умолчанию «я»', 'Исполнители (1–2)' in t and pg.locator('.mods [data-act=modWho]').count() == 3 and pg.locator('.mods [data-act=modWho][data-who=s1][aria-pressed=true]').count() == 1 and 'отмечено 0 из 3' in t, t)
    pg.click('.mods [data-act=modWho][data-who=s2]'); pg.wait_for_timeout(150)
    pg.check('.mchk[data-op="korpus.pris"][data-u="0"]'); pg.wait_for_timeout(300)
    t = pg.inner_text('.mods'); pg.locator('.mods').screenshot(path=str(SHOTS / 'phone_pris_two.png'))
    ck('М1 вдвоём (я + Гия): записано «=s1,s2», 12,6 ₾, в строке «Дмитрий + Гия»', ['pris', 'М1', '=s1,s2', 12.6] in E(MARKS) and 'Дмитрий + Гия' in t, [E(MARKS), t])
    r = E("() => [P.rateOp, RATE_H, [...document.querySelectorAll('.mods .mrow')].map(x => x.querySelector('.mt').textContent), document.querySelector('.mods .msum').innerText, [...document.querySelectorAll('.trow')].map(x => x.querySelector('.tn').textContent + '|' + (x.querySelector('.tnorm') || {}).textContent)]")
    ck('⏱ ставка присадки 21 ₾/ч из Параметров; М1 вдвоём 12,6 ₾ → 00:36, по 00:18; М2 при выборе двоих — 00:24 · по 00:12', r[0]['pris'] == 21 and r[2][0] == '⏱ 00:36 · по 00:18' and r[2][1] == '⏱ 00:24 · по 00:12', r)
    ck('⏱ операция: норма 02:00 (42 ₾ ÷ 21), осталось 01:24; в строке задачи «Присадка ⏱ 02:00»', 'Норма времени · 21 ₾/ч' in r[3] and '02:00' in r[3] and 'Осталось по норме\t01:24' in r[3].replace('\n', '\t') and 'Присадка|⏱ 02:00' in r[4], r)
    q = E("() => { const o = ORDERS[0], l = o.lines[0], op = opsOf(o, l).find(x => x[0] === 'sborka'); return [opRate('sborka'), fmtHM(payParts(opAmount(o, l, op), op, 0).fix / 15)]; }")
    ck('⏱ сборка: ставка пустая → общая 15 ₾/ч', q[0] == 15 and 'Сборка транспортируемых|⏱ ' + q[1] in r[4], [q, r[4]])
    pg.click('.mods [data-act=modWho][data-who=s3]'); pg.wait_for_timeout(150)
    r = E("() => S.modWith['К 2111|korpus.pris']")
    ck('третий выбранный вытесняет первого — не больше двух', r == ['s2', 's3'], r)
    pg.click('.mods [data-act=modWho][data-who=s2]'); pg.wait_for_timeout(150)
    e0 = E("() => S.todayEarned"); pg.check('.mchk[data-op="korpus.pris"][data-u="1"]'); pg.wait_for_timeout(300)
    ck('М2 на одну Нику (отметил Дмитрий): «=s3», мне в «Сегодня» 0', ['pris', 'М2', '=s3', 8.4] in E(MARKS) and abs(E("() => S.todayEarned") - e0) < 0.01, E(MARKS))
    E('() => reload()'); pg.wait_for_timeout(900); f = E(FUND); E('() => { S.onShift = true; render(); }')
    ck('пул по площади между исполнителями: Дмитрий 6,3, Гия 6,3, Ника 8,4', f == {'s1': 6.3, 's2': 6.3, 's3': 8.4}, f)
    # групповое: М2 (моя сегодняшняя) и М3 → Гия
    pg.click('.mods [data-act=modMulti]'); pg.wait_for_timeout(150)
    pg.click('.mods [data-act=modWho][data-who=s3]'); pg.click('.mods [data-act=modWho][data-who=s2]'); pg.wait_for_timeout(150)
    pg.check('.mpick[data-op="korpus.pris"][data-u="1"]'); pg.check('.mpick[data-op="korpus.pris"][data-u="2"]'); pg.wait_for_timeout(150)
    ck('режим «Выбрать несколько»: М1 (вдвоём) тоже можно переназначить, кнопка «Отметить выбранные (2) → Гия»', 'Отметить выбранные (2) → Гия' in pg.inner_text('.mods'), pg.inner_text('.mods'))
    pg.screenshot(path=str(SHOTS / 'phone_pris_group.png')); pg.locator('.mods').screenshot(path=str(SHOTS / 'phone_pris_group_list.png'))
    pg.click('.mods [data-act=modAssign]'); pg.wait_for_timeout(800)
    pg.screenshot(path=str(SHOTS / 'phone_pris_after.png'))
    M = E(MARKS); U = E("() => REQ.filter(q => q.action === 'unmark').length")
    ck('групповое назначение: М3 → «=s2» 21 ₾, М2 снят и переписан на Гию', ['pris', 'М3', '=s2', 21] in M and M.count(['pris', 'М2', '=s2', 8.4]) == 1 and U == 1, [M, U])
    E('() => reload()'); pg.wait_for_timeout(900); f = E(FUND); E('() => { S.onShift = true; render(); }')
    ck('после переназначения: Дмитрий 6,3, Гия 6,3 + 8,4 + 21 = 35,7, Ники нет', f == {'s1': 6.3, 's2': 35.7}, f)
    r = E("() => BOOK.s['Отметки'].d.filter(r => r[4] === 'pris' && r[11] !== 'да').map(r => r[5] + ':' + r[9])")
    ck('на «сервере» по присадке 3 живые строки (М1 =s1,s2; М2 =s2; М3 =s2)', sorted(r) == ['М1:=s1,s2', 'М2:=s2', 'М3:=s2'], r)
    # сборка: один исполнитель
    E("() => { S.modOpen = 'К 2111|korpus.sborka'; render(); }"); pg.wait_for_timeout(200)
    t = pg.inner_text('.mods')
    ck('сборка: «Исполнитель:» (один)', 'Исполнитель:' in t and 'Исполнители' not in t, t)
    init2 = snap(pg); pg.context.close()
    # ---------- 2. ПК, руководитель
    pc = page(1280, 900, False, init2); E = pc.evaluate
    r = E("() => { const o = ORDERS[0], l = o.lines[0]; return [l.units[0].done.pris && l.units[0].done.pris.partner, modExD('pris', l.units[0].done.pris)]; }")
    ck('после перезагрузки: М1 — исполнители Дмитрий и Гия', r == ['=s1,s2', ['s1', 's2']], r)
    E("() => { S.role = 'boss'; S.tab = 'borders'; S.openOrd = ORDERS[0].id; S.modOpen = 'К 2111|korpus.sborka|b'; render(); }"); pc.wait_for_timeout(300)
    ck('руководитель: выбор из всех сотрудников, по умолчанию никто', pc.locator('.mods [data-act=modWho]').count() == 3 and pc.locator('.mods [data-act=modWho][aria-pressed=true]').count() == 0)
    pc.click('.mods [data-act=modWho][data-who=s2]'); pc.click('.mods [data-act=modWho][data-who=s3]'); pc.wait_for_timeout(150)
    ck('сборка: второй выбор заменяет первого (один человек)', E("() => S.modWith['К 2111|korpus.sborka']") == ['s3'])
    pc.click('.mods [data-act=modMulti]'); pc.wait_for_timeout(150)
    for u in (0, 1, 2): pc.check(f'.mpick[data-op="korpus.sborka"][data-u="{u}"]')
    pc.wait_for_timeout(150); pc.screenshot(path=str(SHOTS / 'pc_sborka_group.png')); pc.locator('.mods').screenshot(path=str(SHOTS / 'pc_sborka_group_list.png'))
    pc.click('.mods [data-act=modAssign]'); pc.wait_for_timeout(600)
    M = E(MARKS)
    ck('руководитель разом: М1, М2, М3 корпус в цеху → Ника (mode boss)', all(any(m[0] == 'sborka' and m[1] == n and m[2] == 's3' for m in M) for n in ('М1', 'М2', 'М3 · корпус')), M)
    pc.locator('.mods').screenshot(path=str(SHOTS / 'pc_sborka_after.png'))
    # ---------- 3. Code.gs orderPush link: площадь «из проекта» обновляется
    r = E("""() => { const mod = (id, code, parts) => ({ id, code, name: code, group: 'korpus', area: parts.reduce((s, p) => s + p.area, 0), jobName: code, parts: parts.map((p, i) => ({ key: id + ':' + i, group: p.g || 'korpus', area: p.area })) });
      BOOK.s['Модули'].d.push(["'К 2111", 'korpus', 'Ручной', 7, '', '', '']);
      const res = MOCK_API({ action: 'orderPush', mode: 'link', project: { id: 'PRJ1' }, orders: [{ id: 'К 2111', modules: [mod('m1', 'М1', [{ area: 3 }, { area: 0.4 }]), mod('m2', 'М2', [{ area: 2 }, { area: 0.5, g: 'fasad' }]), mod('m3', 'М3', [{ area: 5 }])], unmatchedJob: ['Ручной'] }] });
      return [(res.data || {}).linked ?? JSON.stringify(res), BOOK.s['Модули'].d.slice(1).map(r => r[2] + ':' + r[1] + ':' + r[3] + ':' + r[4])]; }""")
    ck('link: М1 3 → 3,4 (планка в модуле), М2 корпус 2 (фасад отдельной строкой 0,5), ручная строка площадь не меняет', r[0] == 3 and 'М1:korpus:3.4:из проекта' in r[1] and 'М2:korpus:2:из проекта' in r[1] and 'М2:fasad:0.5:из проекта · детали fasad' in r[1] and 'Ручной:korpus:7:нет в проекте' in r[1] and 'М21:korpus:4:нет в проекте' in r[1], r)
    r = E("""() => { BOOK.s['Модули'].d.find(r => r[2] === 'М2' && r[1] === 'fasad')[3] = 9; MOCK_API({ action: 'orderPush', mode: 'link', project: { id: 'PRJ1' }, orders: [{ id: 'К 2111', modules: [{ id: 'm2', code: 'М2', name: 'М2', group: 'korpus', area: 2.7, jobName: 'М2', parts: [{ key: 'a', group: 'korpus', area: 2 }, { key: 'b', group: 'fasad', area: 0.7 }] }] }] });
      return BOOK.s['Модули'].d.filter(r => r[2] === 'М2').map(r => r[1] + ':' + r[3]); }""")
    ck('link повторно: строка фасада М2 обновлена до 0,7, не задублирована', sorted(r) == ['fasad:0.7', 'korpus:2'], r)
    pc.context.close()
    ck('без ошибок', not errs, errs)
    b.close()
print('ИТОГ', sum(res), '/', len(res)); sys.exit(0 if all(res) else 1)
