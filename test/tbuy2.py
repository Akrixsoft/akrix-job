#!/usr/bin/env python3
# tbuy2: Akrix Job — закупка по превью Дмитрия (BUY2, 01.12.2026): ввод + Enter, единица по памяти, свайпы мышью (заказано / снять / удалить с подтверждением, ↺),
#  галка «пол.» (серый), карточка (кол-во + единица + заказ), зона кол-ва/галки не открывает карточку, перетаскивание за левый край, сотрудник — без свайпов. Сервер — настоящий Code.gs.
import sys, pathlib, re, json
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'index.html').resolve()
src = (ROOT / 'test' / 'ttakew.py').read_text(encoding='utf-8'); res = []
def ck(n, c, d=''): res.append(bool(c)); print(('OK   ' if c else 'FAIL ') + n, '' if c else d)
GS = (ROOT / 'server/Code.gs').read_text(encoding='utf-8')
exec(src[src.index('SRC = '):src.index('with sync_playwright() as p:')])
INIT = INIT.replace("REQ.length = 0; })();", """const B = BOOK.s['Закупка']; [['Петли 110', '10 шт'], ['Уайт Спирит', '2 л'], ['Ножки 30-50', '4 шт'], ['Рулон тряпок', '']].forEach(([n, q], i) => B.appendRow(['2026-11-2' + i + ' 09:00', 's1', '', n, q, 'нужно', '', 's1'])); REQ.length = 0; })();""")
names = lambda pg: pg.locator('#buy-list .bnm').all_inner_texts()
srv = lambda pg, n: pg.evaluate("n => (BOOK.s['Закупка'].d.find(r => r[3] === n) || [])", n)
srvL = lambda pg, n: pg.evaluate("n => (BOOK.s['Закупка'].d.filter(r => r[3] === n).pop() || [])", n)
rowL = lambda pg, n: pg.locator('#buy-list .brw').filter(has=pg.locator('.bnm', has_text=re.compile('^' + re.escape(n) + '$'))).first
def swipe(pg, n, dx):
    bb = rowL(pg, n).locator('.bfg').bounding_box(); y = bb['y'] + bb['height'] / 2; x = bb['x'] + 120
    pg.mouse.move(x, y); pg.mouse.down(); pg.mouse.move(x + dx / 2, y, steps=4); pg.mouse.move(x + dx, y, steps=4); pg.mouse.up(); pg.wait_for_timeout(500)
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 412, 'height': 900}); ctx.add_init_script(INIT); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); E = pg.evaluate
    pg.goto(PAGE.as_uri() + '?key=' + 'a' * 48); pg.wait_for_timeout(1500)
    E("() => { S.role = 'boss'; S.tab = 'buy'; render(); }"); pg.wait_for_timeout(300)
    ck('сверху: что · кол-во · ＋, без выбора заказа и единицы', pg.locator('#buy-n').count() == 1 and pg.locator('#buy-q').count() == 1 and pg.locator('#buy-o').count() == 0 and pg.locator('#buy-u').count() == 0)
    pg.locator('#buy-n').fill('Уайт спирит канистра'); pg.locator('#buy-n').press('Enter')
    ck('Enter в «что» → курсор в кол-во; единица фоном по памяти (л)', E("() => document.activeElement.id") == 'buy-q' and pg.locator('#buy-uo').inner_text() == 'л', pg.locator('#buy-uo').inner_text())
    pg.keyboard.type('3'); pg.keyboard.press('Enter'); pg.wait_for_timeout(700)
    ck('Enter в кол-во добавил «3 л»', [str(x).lstrip("'") for x in srv(pg, 'Уайт спирит канистра')[4:6]] == ['3 л', 'нужно'], srv(pg, 'Уайт спирит канистра'))
    ck('после добавления поля пустые, курсор в «что»', pg.locator('#buy-n').input_value() == '' and pg.locator('#buy-q').input_value() == '' and E("() => document.activeElement.id") == 'buy-n')
    swipe(pg, 'Петли 110', 140)
    ck('свайп вправо мышью → «заказано», синий текст', srv(pg, 'Петли 110')[5] == 'заказано' and 'ordered' in rowL(pg, 'Петли 110').get_attribute('class')
       and E("() => getComputedStyle(document.querySelector('#buy-list .ordered .bnm')).color") == 'rgb(47, 111, 214)')
    swipe(pg, 'Петли 110', 140)
    ck('повторный свайп вправо — снято', srv(pg, 'Петли 110')[5] == 'нужно' and 'ordered' not in rowL(pg, 'Петли 110').get_attribute('class'))
    swipe(pg, 'Ножки 30-50', -140)
    ck('свайп влево → подтверждение, статус не меняется', pg.locator('.bdel').count() == 1 and srv(pg, 'Ножки 30-50')[5] == 'нужно')
    pg.locator('.bdel .y').click(); pg.wait_for_timeout(500)
    ck('«Удалить?» → отменено, строки в списке нет', srv(pg, 'Ножки 30-50')[5] == 'отменено' and 'Ножки 30-50' not in names(pg))
    pg.locator('.bfold', has_text='Отменено').click(); pg.locator('.bcanc2 button').first.click(); pg.wait_for_timeout(500)
    ck('↺ вернул', srv(pg, 'Ножки 30-50')[5] == 'нужно')
    q = rowL(pg, 'Петли 110').locator('.bqt').bounding_box(); pg.mouse.click(q['x'] + 4, q['y'] + q['height'] / 2); pg.wait_for_timeout(200)
    ck('тап по кол-ву — карточка не открылась', pg.locator('.bcard').count() == 0)
    rowL(pg, 'Петли 110').locator('.bcb2').click(); pg.wait_for_timeout(400)
    ck('галка «пол.» → получено, серый текст, строка на месте', srv(pg, 'Петли 110')[5] == 'получено' and 'got' in rowL(pg, 'Петли 110').get_attribute('class') and 'Петли 110' in names(pg))
    rowL(pg, 'Петли 110').locator('.bnm').click(); pg.wait_for_timeout(300)
    ck('полученное: в карточке не правится, есть «Купить снова»', pg.locator('#be-n').count() == 0 and pg.locator('[data-act=buyAgain]').count() == 1 and pg.locator('#be-q').input_value() == '')
    pg.locator('#be-q').fill('20'); pg.locator('#be-q').press('Enter'); pg.wait_for_timeout(700)
    rr = E("() => BOOK.s['Закупка'].d.filter(r => r[3] === 'Петли 110').map(r => [String(r[4]).replace(/^'/, ''), r[5]])")
    ck('«Купить снова» — новая строка «20 шт · нужно», старая остаётся полученной', ['20 шт', 'нужно'] in rr and ['10 шт', 'получено'] in rr, rr)
    rowL(pg, 'Уайт Спирит').locator('.bnm').click(); pg.wait_for_timeout(300)
    ck('тап по названию — карточка, число выделено, единица отдельно', pg.locator('.bcard').count() == 1 and E("() => { const q = document.getElementById('be-q'); return document.activeElement === q && q.selectionEnd - q.selectionStart === q.value.length && q.value === '2'; }") and pg.locator('#be-u').input_value() == 'л')
    pg.locator('#be-q').fill('5'); pg.locator('#be-u').select_option('уп'); pg.locator('#be-o').select_option(index=1); pg.locator('.bcard [data-act=buyEdit]').click(); pg.wait_for_timeout(600)
    r = srv(pg, 'Уайт Спирит')
    ck('сохранено: «5 уп» и заказ', str(r[4]).lstrip("'") == '5 уп' and r[2] != '', r)
    n0 = names(pg); h = pg.locator('#buy-list .brw .bfg').nth(len(n0) - 1).bounding_box(); t = pg.locator('#buy-list .brw .bfg').nth(1).bounding_box()
    pg.mouse.move(h['x'] + 12, h['y'] + 15); pg.mouse.down(); pg.mouse.move(h['x'] + 12, h['y'] - 20, steps=4); pg.mouse.move(h['x'] + 12, t['y'] + 4, steps=6); pg.mouse.up(); pg.wait_for_timeout(600)
    ck('перетаскивание за левый край → вверх, buyOrder', names(pg)[1] == n0[-1] and names(pg) != n0 and E("() => REQ.some(q => q.action === 'buyOrder')"), [n0, names(pg)])
    E("() => { IS_BOSS = false; S.role = 'emp'; render(); }"); pg.wait_for_timeout(200)
    nm = names(pg)[1]; st0 = srv(pg, nm)[5]; swipe(pg, nm, 140)
    ck('сотрудник: свайп ничего не меняет, галка неактивна', srv(pg, nm)[5] == st0 and pg.locator('.bund').count() == 0 and pg.locator('.bcb2[disabled]').count() > 0)
    pg.screenshot(path='/tmp/buy2.png')
    ck('без ошибок', not errs, errs[:3])
    b.close()
print('ИТОГ', sum(res), '/', len(res)); sys.exit(0 if all(res) else 1)
