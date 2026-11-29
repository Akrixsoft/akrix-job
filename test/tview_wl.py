#!/usr/bin/env python3
# tview_wl: просмотр чертежа в Akrix Job — режим «Стены» (точки крепежа для монтажа, job/TO_JOB_wallpts.md, 29.11.2026). Телефон 412 px, касания.
#  Проект calc/build/audit/prj_wallpts.json (С1 — 20 точек, С2 — 4). Данные — функции конструктора mntWallPts / mntWallOpens / mntFloor, окно только показывает.
#  Проверки: кнопка «Стены»; стены-чипы с числом точек; все точки стены на чертеже; тап по точке — «слева x · снизу by», выноски; «от прав.» — L − x, запоминается;
#  уровни: каждая высота — строка, точки от края по порядку, между соседними — разница; тап по строке — уровень; повторный тап в точку — следующая рядом;
#  пол с перепадом (bx / bh) и проём между краем и точкой — пояснения; ← — назад; проект не меняется, записи нет, ошибок нет.
#  python3 tview_wl.py [akrix-job/view/index.html] [akrix-soft]
import sys, pathlib, json
from playwright.sync_api import sync_playwright
V = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parent.parent / 'view/index.html').resolve()
AS = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else '/home/claude/akrix-soft')
T = (AS / 'calc/build/audit/prj_wallpts.json').read_text(encoding='utf-8')
res = []
def ck(n, c, d=''): res.append(bool(c)); print(('OK   ' if c else 'FAIL ') + n, '' if c else d)
INIT = """(() => { const D = %s; window.VW_MOCK = async b => ({ project: 'X', order: b.order, file: 'x.json', sha: 's1', saved: '2026-11-29 10:00', committed: '', data: D }); })()""" % json.dumps(T)
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 412, 'height': 915}, is_mobile=True, has_touch=True, device_scale_factor=2); ctx.add_init_script(INIT)
    q = ctx.new_page(); er = []; RQ = []
    q.on('pageerror', lambda e: er.append(str(e))); q.on('request', lambda r: r.method != 'GET' and RQ.append(r.method + ' ' + r.url[:80]))
    E = q.evaluate
    q.goto(V.as_uri() + '?order=T1'); q.wait_for_function('() => typeof VW !== "undefined" && VW.st === "ok"', timeout=60000); q.wait_for_timeout(500)
    ALL = "() => JSON.stringify(prod().sk)"; p0 = E(ALL)
    ck('панель: кнопка «Стены»', q.is_visible('#vwBar [data-vw="wl"]'))
    q.click('#vwBar [data-vw="wl"]'); q.wait_for_timeout(400)
    st = E("""() => { const w = document.getElementById('vwWl'), r = w.getBoundingClientRect(), P = mntWallPts(prod().sk); return { vis: !w.hidden, full: r.top <= 0 && r.bottom >= innerHeight - 1,
      chips: [...w.querySelectorAll('[data-vk]')].map(b => b.innerText.replace(/\\s+/g, '')), k: VWW.k, n: vwWl().pts.length, nP: P.filter(p => p.k === VWW.k).length, wn: vwWl().wn,
      low: w.querySelector('.vl-h').getBoundingClientRect().top > innerHeight / 2 } }""")
    ck('окно «Стены» во весь экран; чипы С1 20 · С2 4 · С3; на стене — все её точки из mntWallPts; кнопки внизу', st['vis'] and st['full'] and st['chips'] == ['С120', 'С24', 'С3'] and st['n'] == st['nP'] == 20 and st['low'], st)
    E("() => { try { localStorage.removeItem('akxViewWlSide'); } catch (e) {} VWW.side = 'L'; vwWlUi(); }")
    rb = E("""() => VWW.W.map(w => [w.wn, w.o, w.L, w.ch])""")
    ck('лента помещения: стены по обходу С1 → С2 → С3 подряд (начало следующей — конец предыдущей), углы помечены', [r[0] for r in rb] == ['С1', 'С2', 'С3'] and rb[1][1] == rb[0][1] + rb[0][2] and rb[2][1] == rb[1][1] + rb[1][2] and not rb[0][3] and rb[1][3] and rb[2][3], rb)
    pl = E("""() => { const c = document.getElementById('vwWp'), r = c.getBoundingClientRect(), V = VWW.pv, w = VWW.W.find(w => w.wn === 'С2'); return { h: r.height, top: r.top, x: r.left + (V.X(w.V[0]) + V.X(w.E[0])) / 2, y: r.top + (V.Y(w.V[1]) + V.Y(w.E[1])) / 2 } }""")
    ck('план помещения сверху', pl['h'] > 100 and pl['top'] < 60, pl)
    q.mouse.click(pl['x'], pl['y']); q.wait_for_timeout(250)
    cx = E("() => { const v = VWW.v, W = vwWl(), c = document.getElementById('vwWc'); return [W.wn, Math.abs(v.ox + (W.o + W.L / 2) * v.s - c.clientWidth / 2)]; }")
    ck('тап по стене на плане — стена С2 выбрана и по центру ленты', cx[0] == 'С2' and cx[1] < 2, cx)
    q.click('#vwWl [data-vk]:nth-child(1)'); q.wait_for_timeout(200)
    def pxy(js):
        return E("""() => { const W = vwWl(), v = VWW.v, p = (%s)(W), r = document.getElementById('vwWc').getBoundingClientRect(); return [r.left + v.ox + (W.o + p.x) * v.s, r.top + v.oy - p.y * v.s, p.x, p.by, W.L]; }""" % js)
    def tap(x, y): q.touchscreen.tap(x, y); q.wait_for_timeout(350)
    x, y, px, pby, L = pxy("W => W.pts.find(p => p.mod === 'С1·М16' && p.n === 'C' && p.side === 'лев.')")
    E("([x, y]) => { const r = document.getElementById('vwWc').getBoundingClientRect(), cx = x - r.left, cy = y - r.top, v = VWW.v; v.s *= 4; v.ox = cx - (cx - v.ox) * 4; v.oy = cy - (cy - v.oy) * 4; vwWlDraw(); }", [x, y])   # приблизить у точки: C и A не сливаются
    x, y, px, pby, L = pxy("W => W.pts.find(p => p.mod === 'С1·М16' && p.n === 'C' && p.side === 'лев.')")
    tap(x, y); c = E("document.querySelector('#vwWl .vl-c').innerText.replace(/\\n/g, ' ')")
    ck('тап по точке — «С1·М16 · WP2 · C», слева %d · снизу %d (данные mntWallPts)' % (px, pby), E('VWW.sel && VWW.sel.mod') == 'С1·М16' and 'WP2 · C' in c and ('слева %d' % px) in c and ('снизу %d' % pby) in c, c)
    pc = E("""() => { const c = document.getElementById('vwWc'), g = c.getContext('2d'), d = devicePixelRatio, W = vwWl(), v = VWW.v, s = VWW.sel, y = Math.round((v.oy - s.y * v.s - 1) * d), x0 = Math.round((v.ox + (W.o + 5) * v.s) * d), x1 = Math.round((v.ox + (W.o + s.x - 8) * v.s) * d);
      let n = 0, k = 0; for (let x = Math.max(0, x0); x < Math.min(c.width, x1); x += 3) { const q = g.getImageData(x, y, 1, 3).data; k++; for (let i = 0; i < 12; i += 4) if (q[i] > 150 && q[i + 2] < 60 && q[i + 1] < 120) { n++; break; } } return { n, k }; }""")
    ck('  выноска от левого края до точки на её высоте — на чертеже', pc['k'] > 5 and pc['n'] > pc['k'] * 0.7, pc)
    lv = E("""() => { const L = [...document.querySelectorAll('#vwWl .vl-l [data-vy]')], W = vwWl(), ys = [...new Set(W.pts.map(p => p.by))].sort((a, b) => b - a), r = L.find(e => e.classList.contains('on'));
      const nums = r ? [...r.querySelectorAll('b')].map(b => +b.textContent) : [], gaps = r ? [...r.querySelectorAll('u')].map(u => +u.textContent) : [];
      return { rows: L.map(e => +e.querySelector('em').textContent.replace('↑', '')), ys, nums, gaps, want: W.pts.filter(p => p.by === VWW.sel.by).map(p => p.x).sort((a, b) => a - b) } }""")
    ck('уровни: строка на каждую высоту (сверху вниз), выбранная подсвечена: точки от края по порядку, между соседними — разница', lv['rows'] == lv['ys'] and lv['nums'] == lv['want'] and lv['gaps'] == [lv['want'][i + 1] - lv['want'][i] for i in range(len(lv['want']) - 1)], lv)
    E("() => { VWW.v = null; VWW.hit = null; vwWlDraw(); }"); x2, y2 = pxy("W => W.pts.find(p => p.mod === 'С1·М16' && p.n === 'C' && p.side === 'лев.')")[:2]
    tap(x2, y2); s1 = E('VWW.sel && [VWW.sel.n, VWW.sel.mod, VWW.hit.L.length]'); tap(x2, y2); s2 = E('VWW.sel && [VWW.sel.n, VWW.sel.mod]')
    ck('вписано (точки рядом сливаются): повторный тап в ту же точку — следующая рядом (C ⇄ A того же навеса)', s1 and s1[2] >= 2 and s2 and s2[0] != s1[0] and s2[1] == 'С1·М16', [s1, s2])
    E("([x, y]) => { const r = document.getElementById('vwWc').getBoundingClientRect(), cx = x - r.left, cy = y - r.top, v = VWW.v; v.s *= 4; v.ox = cx - (cx - v.ox) * 4; v.oy = cy - (cy - v.oy) * 4; vwWlDraw(); }", [x2, y2])
    q.click('#vwWl [data-vl="s"]'); q.wait_for_timeout(200); tap(x, y); tap(x, y)
    c = E("document.querySelector('#vwWl .vl-c').innerText.replace(/\\n/g, ' ')"); sel = E('VWW.sel && [VWW.sel.x, VWW.sel.by]')
    ck('«от прав.» — справа = L − x (%d − x), кнопка «от прав.»' % L, ('справа %d' % (L - sel[0])) in c and q.inner_text('#vwWl [data-vl="s"]') == 'от прав.' and E("localStorage.getItem('akxViewWlSide')") == 'R', [c, sel])
    lv2 = E("() => { const r = document.querySelector('#vwWl .vl-l [data-vy].on'); return r ? [...r.querySelectorAll('b')].map(b => +b.textContent) : []; }")
    ck('  уровни — тоже от правого края, по порядку от него', lv2 == sorted(lv2) and lv2[0] == min(L - p for p in E("() => vwWl().pts.filter(p => p.by === VWW.sel.by).map(p => p.x)")), lv2)
    k0 = E("() => document.querySelectorAll('#vwWl .vl-l [data-vy]')[0].dataset.vy"); q.click('#vwWl .vl-l [data-vy]'); q.wait_for_timeout(200)
    ck('тап по строке уровня — уровень выбран (линия на чертеже), точка другого уровня снята', E('VWW.lv') == k0 and (E('VWW.sel') is None or E('vwWlLk(VWW.sel)') == k0))
    q.click('#vwWl [data-vk]:nth-child(2)'); q.wait_for_timeout(200)
    ck('чип С2 — стена С2: 4 точки, выделение снято', E('vwWl().wn') == 'С2' and E('vwWl().pts.length') == 4 and E('VWW.sel') is None)
    # пол с перепадом и проём — данные конструктора подменены на время проверки (формат v1249: bx / bh / by, mntWallOpens)
    E("""() => { const p0 = mntWallPts, o0 = mntWallOpens; window.__R = () => { mntWallPts = p0; mntWallOpens = o0; };
      mntWallPts = sk => p0(sk).map(p => p.wn === 'С2' ? { ...p, bx: 1500, bh: 20, by: p.y - 20 } : p);
      mntWallOpens = sk => [{ k: vwWl().k, wn: 'С2', t: 'win', x0: 100, x1: 300, y0: 900, y1: 2000 }]; vwWlOpen(); }""")
    q.click('#vwWl [data-vl="s"]'); q.wait_for_timeout(150)   # от лев.
    x, y, px, pby, L = pxy("W => W.pts.find(p => p.n === 'C' && p.side === 'лев.')"); tap(x, y)
    c = E("document.querySelector('#vwWl .vl-c').innerText.replace(/\\n/g, ' ')")
    ck('пол с перепадом: снизу — от пола в базе (by), где база и уровень, от нуля проекта; проём между краем и точкой — ⚠', ('снизу %d' % pby) in c and 'Пол с перепадом' in c and '1500 слева' in c and '+20' in c and '⚠ Между краем и точкой — окно 100–300' in c, c)
    E("() => { __R(); vwWlOpen(); }")
    q.click('#vwWl [data-vl="x"]'); q.wait_for_timeout(200)
    ck('← — назад к 3D; проект не изменён, записи нет', E("document.getElementById('vwWl').hidden") and E(ALL) == p0 and not RQ and not E('PRJ.dirty'), RQ)
    ck('без ошибок страницы', not er, er[:3])
    b.close()
print(f'{sum(res)}/{len(res)}'); sys.exit(0 if all(res) else 1)
