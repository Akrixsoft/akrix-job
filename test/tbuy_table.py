#!/usr/bin/env python3
# tbuy_table: Akrix Job — BUYT (30.11.2026, вариант Б): закупка — таблица «что · кол-во · зак. · пол.», заказ и кто запросил — по касанию названия.
#  Сервер — server/Code.gs в моке таблицы (tjob_reg.py INIT). python3 test/tbuy_table.py
import sys, pathlib, json, re
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'index.html').resolve()
GS = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else ROOT / 'server/Code.gs').read_text(encoding='utf-8'); res = []
def ck(n, c, d=''): res.append(bool(c)); print(('OK   ' if c else 'FAIL ') + n, '' if c else d)
SRC = (ROOT / 'test' / 'tjob_reg.py').read_text(encoding='utf-8')
INIT = re.search(r'INIT = r"""(.*?)""" % json\.dumps\(GS\)', SRC, re.S).group(1) % json.dumps(GS)
INIT = INIT.replace("REQ.length = 0; })();", """BOOK.s['Закупка'] = new Sheet('Закупка'); BOOK.s['Закупка'].d = [['h'], ['2026-11-29 10:00', 's1', 'К 2111', 'Саморез 4×30', "'500 шт", 'нужно', '', ''], ['2026-11-28 11:00', 's1', '', 'Петля Blum', "'12 шт", 'заказано', '', ''], ['2026-11-27 11:00', 's1', '', 'Кромка ПВХ', "'50 м", 'получено', '2026-11-28 10:00', '']]; REQ.length = 0; })();""")
ST = "n => BOOK.s['Закупка'].d.find(r => r[3] === n)[5]"
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 412, 'height': 900}, device_scale_factor=2); ctx.add_init_script(INIT); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); E = pg.evaluate
    pg.goto(PAGE.as_uri() + '?key=' + 'a' * 48); pg.wait_for_timeout(1500)
    E("() => { S.role = 'boss'; S.tab = 'buy'; render(); }"); pg.wait_for_timeout(300)
    hd = E("() => [...document.querySelectorAll('.btab thead th')].map(t => t.textContent.trim())")
    ck('таблица: что · кол-во · зак. · пол.; в работе 2, «Получено 1»', hd == ['что · 2', 'кол-во', 'зак.', 'пол.', ''] and E("() => document.querySelectorAll('.btab tbody:first-of-type tr[data-brow]').length") == 2 and 'Получено 1' in pg.inner_text('.bdone'), hd)
    ck('в строке нет заказа и «кто» (только по касанию)', 'Дмитрий' not in pg.inner_text('.btab tbody') and 'заказ:' not in pg.inner_text('.btab'))
    pg.click('.btab td.bn:has-text("Саморез")'); pg.wait_for_timeout(200)
    ck('BUYED: касание по названию — «заказ: … · запросил …» и поля правки; ✕ — отдельной колонкой справа', 'заказ:' in pg.inner_text('.btab') and 'запросил' in pg.inner_text('.btab') and pg.locator('#be-n').count() == 1 and pg.locator('.btab [data-act=buyDel]').count() == 2)
    pg.fill('#be-q', '250 шт'); pg.click('[data-act=buyEdit]'); pg.wait_for_timeout(700)
    ck('правка позиции → buyEdit, кол-во обновилось в таблице', E("() => REQ.some(q => q.action === 'buyEdit' && q.qty === '250 шт')") and '250 шт' in pg.inner_text('.btab'))
    pg.locator('.btab [data-act=buyDel]').first.click(); pg.wait_for_timeout(200)
    ck('✕ первое касание — только «Да?», ничего не отменено', pg.locator('.bxd.arm').count() == 1 and not E("() => REQ.some(q => q.action === 'buySet' && q.status === 'отменено')"))
    pg.locator('.bxd.arm').click(); pg.wait_for_timeout(600)
    ck('второе касание — отменено; в «Отменено 1» можно вернуть ↺', E("() => REQ.some(q => q.action === 'buySet' && q.status === 'отменено')") and 'Отменено 1' in pg.inner_text('.btab'))
    pg.click('[data-act=buyCanc]'); pg.wait_for_timeout(200); pg.click('.bcanc [data-v="нужно"]'); pg.wait_for_timeout(600)
    ck('↺ вернуть → позиция снова в списке на своём месте', E("() => REQ.some(q => q.action === 'buySet' && q.status === 'нужно')") and pg.locator('.btab tbody').first.locator('[data-act=buyDel]').count() == 2)
    row = E("() => BUY.find(x => x.name === 'Саморез 4×30').row")
    pg.click(f'.bcb[data-row="{row}"][data-v="заказано"]'); pg.wait_for_timeout(600)
    ck('«зак.» — заказано (лист)', E(ST, 'Саморез 4×30') == 'заказано')
    pg.click(f'.bcb[data-row="{row}"][data-v="заказано"]'); pg.wait_for_timeout(600)
    ck('повторно «зак.» — снова нужно (ошибочная галка снимается)', E(ST, 'Саморез 4×30') == 'нужно')
    pg.click(f'.bcb[data-row="{row}"][data-v="получено"]'); pg.wait_for_timeout(600)
    ck('купили сразу — одна галка «пол.» → получено; BUYFIX: строка осталась на месте до следующего открытия', E(ST, 'Саморез 4×30') == 'получено' and 'Получено 1' in pg.inner_text('.bdone') and pg.locator('.btab tbody').first.locator('tr', has_text='Саморез 4×30').count() == 1)
    order0 = pg.locator('.btab tbody').first.locator('td.bn b').all_inner_texts()
    E("() => { S.buyOrd = null; render(); }"); pg.wait_for_timeout(200)
    ck('новая сессия: полученная строка ушла в «Получено 2»', 'Получено 2' in pg.inner_text('.bdone'))
    o1 = pg.locator('.btab tbody').first.locator('td.bn b').all_inner_texts()
    E("() => { BUY.push({row: 900, name: 'Клей ПВА', qty: '1 л', status: 'нужно', at: '2026-11-01 09:00', by: 's2', order: ''}); render(); }"); pg.wait_for_timeout(200); o1 = pg.locator('.btab tbody').first.locator('td.bn b').all_inner_texts()
    pg.locator('.btab tbody').first.locator('tr', has_text='Клей ПВА').locator('.bcb[data-v="заказано"]').click(); pg.wait_for_timeout(500)
    o2 = pg.locator('.btab tbody').first.locator('td.bn b').all_inner_texts()
    ck('галка «зак.» не переставляет строки в сессии', o1 == o2 and len(o1) > 1, [o1, o2])
    pg.click('.bdone td'); pg.wait_for_timeout(200)
    pg.click(f'.bcb[data-row="{row}"][data-v="получено"]'); pg.wait_for_timeout(600)
    ck('в «Получено» снять «пол.» — обратно в заказано', E(ST, 'Саморез 4×30') == 'заказано')
    E("() => { IS_BOSS = false; S.role = 'emp'; render(); }"); pg.wait_for_timeout(200)
    ck('сотрудник: галки только для просмотра', E("() => [...document.querySelectorAll('.bcb')].every(x => x.disabled)") and 'Отмечает руководитель' in pg.inner_text('#view'))
    ck('без ошибок', not errs, errs[:3])
    b.close()
print('ИТОГ', sum(res), '/', len(res)); sys.exit(0 if all(res) else 1)
