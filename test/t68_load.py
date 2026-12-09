#!/usr/bin/env python3
# t68_load: Akrix Job — T-68 (Дмитрий 05.12, 10.12; переделка 11.12): «Погрузка и доставка» в «Монтаже» — обычная строка листа «Операции» (pogr); старые заказы — доля погрузки в присадке.
#  ПК — руководитель; телефон (iPhone, 390) — сотрудники s2 и s1. Снимки — shots_t68/. python3 test/t68_load.py [index.html] [server/Code.gs]
import sys, pathlib, json, re
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'index.html').resolve()
GS = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else ROOT / 'server/Code.gs').read_text(encoding='utf-8'); res = []
SHOTS = ROOT / 'shots_t68'; SHOTS.mkdir(exist_ok=True)
def ck(n, c, d=''): res.append(bool(c)); print(('OK   ' if c else 'FAIL ') + n, '' if c else d)
SRC = (ROOT / 'test' / 'tjob_reg.py').read_text(encoding='utf-8')
INIT = re.search(r'INIT = r"""(.*?)""" % json\.dumps\(GS\)', SRC, re.S).group(1) % json.dumps(GS)
# % система: корпус 10 000 ₾; лист: присадка 3% (было 4), комплектовка 1%, монтаж 5%, погрузка 1% (строка в конце листа — порядок задаёт код); авто присадки 70%
#  К 2111, Б 0912 (бонус 50) — новые; Л 0512 — отметка 05.12 (до «Погрузка и доставка с») → без погрузки, присадка 4% как раньше
INIT = INIT.replace("REQ.length = 0; })();", r"""
  { const g0 = Sheet.prototype.getRange; Sheet.prototype.getRange = function(r, c, nr, nc){ const m = typeof r === 'string' && r.match(/^([A-Z])(\d+):([A-Z])(\d+)$/); if (!m) return g0.call(this, r, c, nr, nc);
    return g0.call(this, +m[2], m[1].charCodeAt(0) - 64, +m[4] - +m[2] + 1, m[3].charCodeAt(0) - m[1].charCodeAt(0) + 1); }; }
  BOOK.s['Параметры'].d = [['h'], ['Присадка по выгрузке', 70], ['Погрузка и доставка с', '2026-12-08'], ['Оплата по модулям с', '2026-12-01']];
  const Z = BOOK.s['Заказы']; Z.d[0][12] = 'Корпус · korpus'; const d3 = new Date(Date.now() + 3 * 864e5), ship = d3.getFullYear() + '-' + String(d3.getMonth() + 1).padStart(2, '0') + '-' + String(d3.getDate()).padStart(2, '0');
  const fix = (r, id, cl, bonus) => { r[0] = "'" + id; r[1] = cl; r[2] = 'Кухня'; r[3] = '%'; r[5] = 10000; r[7] = ship; r[10] = 's1, s2, s3'; r[11] = 'в работе'; r[12] = 10000; r[23] = bonus; return r; };
  fix(Z.d[1], 'К 2111', 'Костя', '');
  Z.appendRow(fix(new Array(27).fill(''), 'Б 0912', 'Бека', 50)); Z.appendRow(fix(new Array(27).fill(''), 'Л 0512', 'Лиза', ''));
  BOOK.s['Операции'].d = [['h'], ['%', 'korpus', 'Корпус (система %)', '', 'pris', 'Присадка', 3, '', '', '', 'простая'], ['%', 'korpus', 'Корпус (система %)', '', 'kompl', 'Комплектовка', 1, '', '', '', 'простая'],
    ['%', 'korpus', 'Корпус (система %)', '', 'mont', 'Монтаж', 5, '', '', '', 'простая'], ['%', 'korpus', 'Корпус (система %)', '', 'pogr', 'Погрузка и доставка', 1, '', '', '', 'простая']];
  BOOK.s['Отметки'].appendRow(['2026-12-05 10:00', 's3', "'Л 0512", 'korpus', 'kompl', 'Весь объём', 100, 100, 0, '', '', '']);
  BOOK.s['Взятые задачи'].appendRow(['2026-12-09 09:00', 's1', "'К 2111", 'korpus.pogr', 'взял']); props['AK_' + 'b'.repeat(48)] = 's2';
  REQ.length = 0; })();""")
OPS = """() => Object.fromEntries(ORDERS.map(o => { const l = o.lines[0], R = x => Math.round(x * 100) / 100, pr = findOp(o, 'korpus.pris').op;
  return [o.id, { ops: opsOf(o, l).map(x => x[0] + ':' + R(opAmount(o, l, x))), worker: R(payParts(opAmount(o, l, pr), pr, prisPct(o, l, pr)).fix), free: R(prisFree(o, l, pr)), old: l.loadOld }]; }))"""
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    def page(w, h, mobile, init, key='a'):
        c = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, is_mobile=mobile, has_touch=mobile); c.add_init_script(init); pg = c.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto(PAGE.as_uri() + '?key=' + key * 48); pg.wait_for_timeout(1500); return pg
    def snap(pg, who='a'):
        book = pg.evaluate("() => JSON.stringify(Object.fromEntries(Object.entries(BOOK.s).map(([k, s]) => [k, s.d])))")
        i = INIT.replace("REQ.length = 0; })();", "Object.entries(JSON.parse(%s)).forEach(([k, d]) => { if (BOOK.s[k]) BOOK.s[k].d = d; }); REQ.length = 0; })();" % json.dumps(book), 1)
        return i if who == 'a' else i.replace("const KB = 'a'.repeat(48); props['AK_' + KB] = 's1';", "props['AK_' + 'a'.repeat(48)] = 's1'; const KB = 'b'.repeat(48); props['AK_' + KB] = 's2';")
    hide = "() => { const t = document.getElementById('toast'); if (t) t.hidden = true; }"
    # ---------- 1. ПК, руководитель: суммы
    pc = page(1280, 900, False, INIT); E = pc.evaluate
    r = E(OPS); print('   ', r)
    k = r['К 2111']
    ck('новый заказ: «Погрузка и доставка» из листа = 1% = 100 ₾, после комплектовки, перед монтажом; монтаж 500 ₾', k['ops'] == ['pris:300', 'kompl:100', 'pogr:100', 'mont:500'] and not k['old'], k)
    ck('присадка новая: пул 300, сотруднику 210 (70%), свободно для бонуса 90', k['worker'] == 210 and k['free'] == 90, k)
    ck('фонд заказа 1 000 ₾ (доли листа = 10%)', E("() => Math.round(orderStats(ORDERS[0]).fund)") == 1000)
    bq = r['Б 0912']
    ck('бонус 50: присадка 300, сотруднику 210 + 50 = 260; погрузка 100 — без «?»', bq['ops'] == ['pris:300', 'kompl:100', 'pogr:100', 'mont:500'] and bq['worker'] == 260 and bq['free'] == 90, bq)
    old = r['Л 0512']
    ck('старый заказ (отметка 05.12): погрузки нет, доля в присадке — 400, сотруднику 280, свободно 120 (как раньше)', old['ops'] == ['pris:400', 'kompl:100', 'mont:500'] and old['worker'] == 280 and old['free'] == 120 and old['old'], old)
    ck('старый заказ: фонд тот же 1 000 ₾', E("() => Math.round(orderStats(ORDERS[2]).fund)") == 1000)
    E("() => { S.role = 'boss'; S.tab = 'borders'; S.openOrd = ORDERS[0].id; S.openCompose = ORDERS[0].id; render(); }"); pc.wait_for_timeout(300)
    t = pc.inner_text('.regc')
    ck('ПК: в карточке заказа строка «Погрузка и доставка 100 ₾ ⏱»; бонус присадки «из 90 ₾»', re.search(r'Погрузка и доставка\s*100 ₾', t) and 'из 90 ₾' in t, t[:900])
    E(hide); pc.locator('.regc .tg').scroll_into_view_if_needed(); pc.screenshot(path=str(SHOTS / 't68_pc_order.png'), full_page=False)
    E("() => { S.openOrd = ORDERS[2].id; S.openCompose = ORDERS[2].id; render(); }"); pc.wait_for_timeout(300)
    t = pc.inner_text('.regc')
    ck('ПК: старый заказ — без «Погрузки и доставки» (и в «Составе»), присадка в «Составе» 4%', 'Погрузка и доставка' not in t and re.search(r'Присадка\s*4%', t), t[:1500])
    E(hide); pc.locator('.regc .tg').scroll_into_view_if_needed(); pc.screenshot(path=str(SHOTS / 't68_pc_order_old.png'), full_page=False)
    v = E("() => { const el = document.querySelector('[data-act=prisBonus]'); return el ? el.max : null; }")
    init2 = snap(pc, 'b'); pc.context.close()
    # ---------- 2. телефон, s2: «Монтаж» → «Я участвую»
    pg = page(390, 844, True, init2, 'b'); E = pg.evaluate
    ck('телефон: сотрудник s2', E("() => ME") == 's2')
    E("() => { S.role = 'emp'; S.tab = 'mount'; S.mountOrder = 'К 2111'; S.onShift = true; render(); }"); pg.wait_for_timeout(300)
    t = pg.inner_text('#view')
    ck('«Монтаж» → раздел «Погрузка и доставка»: пул 100 ₾, «🚚 Я участвую»', 'Погрузка и доставка' in t and 'Пул 100 ₾' in t and pg.locator('[data-act=tkJoin][data-op="korpus.pogr"]').count() == 1, t[:800])
    pg.click('[data-act=tkJoin][data-op="korpus.pogr"]'); pg.wait_for_timeout(500)
    E("() => { S.tab = 'mount'; render(); }"); pg.wait_for_timeout(200)
    ck('s2 присоединился (take), в участниках', E("() => REQ.some(q => q.action === 'take' && q.op === 'korpus.pogr')") and 'Гия' in pg.inner_text('#view'))
    E(hide); pg.screenshot(path=str(SHOTS / 't68_phone_s2_join.png'), full_page=False)
    init3 = snap(pg); pg.context.close()
    # ---------- 3. телефон, s1: отметка «выполнена»
    pg = page(390, 844, True, init3); E = pg.evaluate
    E("() => { S.role = 'emp'; S.tab = 'mount'; S.mountOrder = 'К 2111'; S.onShift = true; render(); }"); pg.wait_for_timeout(300)
    pg.check('.ochk[data-whole][data-op="korpus.pogr"]'); pg.wait_for_timeout(600)
    E(hide); pg.screenshot(path=str(SHOTS / 't68_phone_s1_done.png'), full_page=False)
    E("() => reload()"); pg.wait_for_timeout(1200)
    r = E("() => { render(); const by = orderFund('К 2111'), R = x => Math.round(x * 100) / 100; return Object.fromEntries(Object.entries(by).map(([p, v]) => [p, R(v)])); }")
    ck('пул 100 ₾ делят участники по отметкам: s1 50, s2 50', r == {'s1': 50, 's2': 50}, r)
    ck('погрузка — работа на объекте: в цеховой срок не входит', E("() => isMontOp('pogr')"))
    ck('без ошибок', not errs, errs[:3])
    b.close()
print('ИТОГ', sum(res), '/', len(res)); sys.exit(0 if all(res) else 1)
