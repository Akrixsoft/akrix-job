#!/usr/bin/env python3
# taudfix: Akrix Job — исправления по аудиту 30.11: новые строки сразу кликабельны (закупка, план, аванс); нормочасов нет в операциях, плане и отчёте.
import sys, pathlib, json, re
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'index.html').resolve()
src = (ROOT / 'test' / 'ttakew.py').read_text(encoding='utf-8'); res = []
def ck(n, c, d=''): res.append(bool(c)); print(('OK   ' if c else 'FAIL ') + n, '' if c else d)
GS = (ROOT / 'server/Code.gs').read_text(encoding='utf-8')
head = src[src.index('SRC = '):src.index('with sync_playwright() as p:')]
exec(head)
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 412, 'height': 900}); ctx.add_init_script(INIT); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); E = pg.evaluate
    pg.goto(PAGE.as_uri() + '?key=' + 'a' * 48); pg.wait_for_timeout(1500)
    E("() => { S.role = 'boss'; S.tab = 'buy'; render(); }"); pg.wait_for_timeout(300)
    pg.fill('#buy-n', 'Петли Blum'); pg.click('[data-act=buyAdd]'); pg.wait_for_timeout(1000)
    pg.locator('.bcb[data-v="заказано"]').first.click(); pg.wait_for_timeout(700)
    ck('закупка: новая позиция → «зак.» сразу уходит на сервер', E("() => REQ.some(q => q.action === 'buySet')"), E("() => REQ.map(q => q.action)"))
    E("() => { S.role = 'emp'; S.tab = 'orders'; S.openOrd = ORDERS[0].id; render(); }"); pg.wait_for_timeout(300)
    ck('«Заказы» сотрудника: у операций только ₾, без «ч»', ' ч' not in ' '.join(pg.locator('.onum').all_inner_texts()) and pg.locator('.onum').count() > 0, pg.locator('.onum').all_inner_texts()[:3])
    E("() => { S.tab = 'today'; S.planOpen = true; render(); }"); pg.wait_for_timeout(300)
    ck('«Завтра»: «из 8 ч» и часы задач не показываются', ' из 8 ч' not in pg.inner_text('#view'))
    E("() => { S.role = 'boss'; S.tab = 'staff'; S.rep = 'works'; render(); }"); pg.wait_for_timeout(300)
    ck('отчёт «Работы и выработка» без столбца «ч норма»', 'ч норма' not in pg.inner_text('#view'))
    err = lambda js: E("async () => { try { await " + js + "; return 'ok'; } catch (e) { return String(e.message || e); } }")
    ck('сервер opEdit: доля 500 % — отказ', 'от 0 до 100' in err("api('opEdit', {row: 2, code: 'dost', field: 'pct', value: 500})"))
    ck('сервер opEdit: несуществующий навык — отказ', 'Нет навыка' in err("api('opEdit', {row: 2, code: 'dost', field: 'skill', value: 'нет_такого'})"))
    ck('сервер skillDel: навык нужен операции «Лак» — отказ', 'нужен операциям' in err("api('skillDel', {code: 'mal_lak'})"))
    ck('сервер shiftAdd: время 25:99 — отказ', 'конец позже' in err("api('shiftAdd', {date: iso(addD(TODAY, -1)), s: '25:99', e: '26:00'})"))
    ck('сервер mountStart без операции монтажа — отказ', 'монтажа' in err("api('mountStart', {order: 'К 2111', crew: ['s1']})"))
    ck('без ошибок', not errs, errs[:3])
    b.close()
print('ИТОГ', sum(res), '/', len(res)); sys.exit(0 if all(res) else 1)
