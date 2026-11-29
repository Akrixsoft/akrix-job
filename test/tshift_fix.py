#!/usr/bin/env python3
# tshift_fix: Akrix Job — SHIFTX (30.11.2026): руководитель в режиме сотрудника правит своё время задним числом (отрезок к смене дня или новая смена, ✕ — убрать отрезок).
#  Сервер — server/Code.gs в моке таблицы (tjob_reg.py INIT). Сотрудникам — недоступно (bossOnly_ на сервере, блока нет на экране).
#  python3 test/tshift_fix.py [index.html] [server/Code.gs]
import sys, pathlib, json, re
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'index.html').resolve()
GS = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else ROOT / 'server/Code.gs').read_text(encoding='utf-8'); res = []
def ck(n, c, d=''): res.append(bool(c)); print(('OK   ' if c else 'FAIL ') + n, '' if c else d)
SRC = (ROOT / 'test' / 'tjob_reg.py').read_text(encoding='utf-8')
INIT = re.search(r'INIT = r"""(.*?)""" % json\.dumps\(GS\)', SRC, re.S).group(1) % json.dumps(GS)
SH = "() => BOOK.s['Смены'].d.slice(1).filter(r => r && r[0] && String(r[1]) === ME).map(r => [String(r[0]).slice(0, 10), String(r[11]).replace(/^'/, ''), r[4], String(r[9] || '')])"
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 412, 'height': 900}, device_scale_factor=2); ctx.add_init_script(INIT); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); E = pg.evaluate
    pg.goto(PAGE.as_uri() + '?key=' + 'a' * 48); pg.wait_for_timeout(1500)
    ck('вход руководителем', E('IS_BOSS'))
    E("() => { S.role = 'emp'; S.tab = 'today'; S.sfOpen = true; render(); }"); pg.wait_for_timeout(300)
    ck('«Сегодня» (режим сотрудника): блок «✎ Моё время задним числом»', pg.locator('details.sfix').count() == 1 and 'задним числом' in pg.inner_text('details.sfix summary'))
    yd = E("() => iso(addD(TODAY, -1))")
    pg.select_option('#sf-d', yd); pg.fill('#sf-s', '10:00'); pg.fill('#sf-e', '12:30'); pg.click('[data-act=sfAdd]'); pg.wait_for_timeout(1500)
    sh = E(SH); r = [x for x in sh if x[0] == yd]
    ck('вчера 10:00–12:30 → новая смена в листе «Смены»: отрезок, 2,5 ч, пометка «вручную»', r and r[-1][1] == '10:00–12:30' and abs(float(r[-1][2]) - 2.5) < 1e-6 and 'вручную' in r[-1][3], sh)
    pg.select_option('#sf-d', yd); pg.fill('#sf-s', '14:00'); pg.fill('#sf-e', '15:00'); pg.click('[data-act=sfAdd]'); pg.wait_for_timeout(1500)
    r = [x for x in E(SH) if x[0] == yd]
    ck('ещё отрезок к той же смене: 10:00–12:30, 14:00–15:00 · 3,5 ч (перерыв не считается)', len(r) == 1 and r[0][1] == '10:00–12:30, 14:00–15:00' and abs(float(r[0][2]) - 3.5) < 1e-6, r)
    pg.select_option('#sf-d', yd); pg.fill('#sf-s', '12:00'); pg.fill('#sf-e', '13:00'); pg.click('[data-act=sfAdd]'); pg.wait_for_timeout(1200)
    ck('пересечение с отрезком — отказ, смена не меняется', [x for x in E(SH) if x[0] == yd][0][1] == '10:00–12:30, 14:00–15:00')
    ck('на экране — строка вчерашнего дня с отрезками и 3,5 ч', '10:00–12:30' in pg.inner_text('details.sfix') and '3,5 ч' in pg.inner_text('details.sfix'), pg.inner_text('details.sfix'))
    pg.click(f'[data-act=sfDel][data-d="{yd}"][data-i="1"]'); pg.wait_for_timeout(300); pg.click(f'[data-act=sfDel][data-d="{yd}"][data-i="1"]'); pg.wait_for_timeout(1500)
    r = [x for x in E(SH) if x[0] == yd]
    ck('✕ (два нажатия) — отрезок 14:00–15:00 убран, 2,5 ч', r and r[0][1] == '10:00–12:30' and abs(float(r[0][2]) - 2.5) < 1e-6, r)
    ck('сервер: правка своего времени — только руководитель (bossOnly_)', bool(re.search(r"shiftAdd: bossOnly_\(", GS)) and bool(re.search(r"shiftSegDel: bossOnly_\(", GS)))
    E("() => { IS_BOSS = false; render(); }"); pg.wait_for_timeout(200)
    ck('у сотрудника блока нет', pg.locator('details.sfix').count() == 0)
    ck('без ошибок', not errs, errs[:3])
    b.close()
print('ИТОГ', sum(res), '/', len(res)); sys.exit(0 if all(res) else 1)
