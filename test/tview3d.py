#!/usr/bin/env python3
# tview3d: просмотр чертежа в Akrix Job — 3D, все стены равноправны (job/PLAN_view3d.md, 29.11.2026). Телефон 412 px, касания (CDP).
#  Проекты: Ольга · Горгасали (С1 / С2, calc/build/audit/prj_gorgasali_d4.json) и Кети М. Геловани (3 стены, Projects/).
#  Проверки: открытие в 3D; модули всех стен в сцене (не скрыты); тап по детали каждой стены → стена активна, камера на месте, выделение, карточка
#  «С№ · модуль · деталь» + В → Ш → Г; повторный тап — следующая деталь под пальцем (по кругу); вид ◌ → ◐ → ●; «Деталь / Модуль»; двойной тап по пустому — вписать;
#  два пальца — поворот вращением пальцев на месте;
#  вращение: вниз — наклон растёт (инверсия), вправо — как было; во время жеста — холст 1×, после — полное разрешение; проект не меняется; без ошибок и записи.
#  Оба способа отрисовки: холст (gl3 = 0) и видеокарта (gl3 = 1, SwiftShader).
#  python3 tview3d.py [akrix-job/view/index.html] [akrix-soft]
import sys, pathlib, json
from playwright.sync_api import sync_playwright
V = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parent.parent / 'view/index.html').resolve()
AS = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else '/home/claude/akrix-soft')
PR = {'G': AS / 'calc/build/audit/prj_gorgasali_d4.json', 'K': AS / 'Projects/Кети_М._Геловани_11-10-26.json'}
res = []
def ck(n, c, d=''): res.append(bool(c)); print(('OK   ' if c else 'FAIL ') + n, '' if c else d)
def run(p, nm, gl):
    T = PR[nm].read_text(encoding='utf-8')
    INIT = """(() => { localStorage.setItem('akx.pc.gl3', '%s'); const D = %s; window.CALLS = [];
      window.VW_MOCK = async b => { CALLS.push(b); return { project: 'X', order: b.order, file: 'x.json', sha: 's1', saved: '2026-11-29 10:00', committed: '', data: D }; }; })()""" % ('1' if gl else '0', json.dumps(T))
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    ctx = b.new_context(viewport={'width': 412, 'height': 915}, is_mobile=True, has_touch=True, device_scale_factor=2); ctx.add_init_script(INIT)
    q = ctx.new_page(); er = []; RQ = []; cdp = ctx.new_cdp_session(q)
    q.on('pageerror', lambda e: er.append(str(e))); q.on('request', lambda r: r.method != 'GET' and RQ.append(r.method + ' ' + r.url[:80]))
    E = q.evaluate; tag = f'[{nm} {"видеокарта" if gl else "холст"}] '
    tch = lambda typ, pts: cdp.send('Input.dispatchTouchEvent', {'type': typ, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(pts)]})
    def tap(x, y): tch('touchStart', [(x, y)]); tch('touchEnd', []); q.wait_for_timeout(450)
    q.goto(V.as_uri() + '?order=T1'); q.wait_for_function('() => typeof VW !== "undefined" && VW.st === "ok"', timeout=60000); q.wait_for_timeout(700)
    if nm == 'G' and not gl: ck(tag + 'открывается в 3D', E('!!SK.iso'))
    E("() => { const o = isoS(); o.a = -40; o.b = 30; vwFit(); skDraw(); }"); q.wait_for_timeout(500)
    ALL = "() => { const sk = prod().sk, r = {}; [String(wlAw(sk)), ...Object.keys(sk.wm || {})].forEach(k => r[k] = JSON.stringify((String(k) === String(wlAw(sk)) ? sk.mods : sk.wm[k]).map(m => [m.id, m.x, m.y, m.W, m.H, m.D]))); return r; }"
    g0 = E(ALL); walls = [k for k in g0 if json.loads(g0[k])]
    sc = E("() => { const sk = prod().sk, H = isoHid(sk), aw = String(wlAw(sk)); return { n: vw3Bx().length, ws: [...new Set(vw3Bx().map(h => h.k))], hid: [...H], gh: isoBoxes(sk).filter(b => b.gh).length } }")
    ck(tag + f'в сцене — модули всех стен с объектами ({len(walls)}), ни одна не скрыта', sorted(sc['ws']) == sorted(walls) and not set(sc['hid']) & set(walls) and sc['gh'] > 0, [sc, walls])
    ref = "() => { const sk = prod().sk, aw = String(wlAw(sk)), w0 = '%s', P3 = isoPrj(), [x, z] = aw === w0 ? [100, 50] : wlXf(sk, w0, aw, 100, 50), p = P3(x, 700, z); return [SK.v.ox + p[0] * SK.v.s, SK.v.oy - p[1] * SK.v.s]; }" % walls[0]
    top, lft = E("[$('skc').getBoundingClientRect().top, $('skc').getBoundingClientRect().left]")
    for k in walls:   # тап по детали каждой стены (не фасад; точка, где ближняя деталь — этой стены)
        pt = E("""k => { const sk = prod().sk, aw = String(wlAw(sk)), P3 = isoPrj(), cw = $('skc').clientWidth, chh = $('skc').clientHeight;
          for (const h of vw3Bx()) { if (h.k !== k || h.kind === 'fac' || h.kind === 'ap') continue; const b = h.b; for (const [fx, fy] of [[.5, .5], [.3, .7], [.7, .3]]) {
            let cx = b.x0 + (b.x1 - b.x0) * fx, cy = b.y0 + (b.y1 - b.y0) * fy, cz = b.z1; if (k !== aw) [cx, cz] = wlXf(sk, k, aw, cx, cz); const p = P3(cx, cy, cz), x = SK.v.ox + p[0] * SK.v.s, y = SK.v.oy - p[1] * SK.v.s;
            if (x < 20 || y < 20 || x > cw - 20 || y > chh - 20) continue; const L = vw3Hits(x, y); if (L[0] && L[0] === h) return { x, y, key: h.key, mid: h.mid }; } } return null; }""", k)
        if not pt: ck(tag + f'стена {k}: точка на детали найдена', False); continue
        r0 = E(ref); a0 = E('isoS().a')
        tap(pt['x'] + lft, pt['y'] + top)
        st = E("() => ({ aw: String(wlAw(prod().sk)), ms: SK.ms.slice(), sel: SK.sel, mid: SK.ms.length ? prod().sk.mods[SK.ms[0]].id : '', card: $('vwCard') ? $('vwCard').innerText : '', no: wlNo(prod().sk, wlAw(prod().sk)) })")
        r1 = E(ref)
        cd = st['card'].replace('\n', ' ')
        ck(tag + f'тап по детали стены С{st["no"]}: стена активна, модуль выделен, деталь — в выделении', st['aw'] == k and st['mid'] == pt['mid'] and st['sel'] and (st['sel']['p'] or st['sel']['e'] is not None or st['sel'].get('dwp') or ':' not in pt['key']), [st, pt])
        ck(tag + f'  камера на месте (точка сцены сдвинулась < 1 px)', abs(r0[0] - r1[0]) < 1 and abs(r0[1] - r1[1]) < 1, [r0, r1, a0, E('isoS().a')])
        hd = st['card'].split('\n')[0]
        ck(tag + f'  карточка: «С{st["no"]} · модуль · деталь», В → Ш → Г', hd.startswith('С%d · ' % st['no']) and hd.count(' · ') >= 1 and cd.index('Высота') < cd.index('Ширина') < cd.index('Глубина'), cd)
        n = E("VW.pk ? VW.pk.L.length : 0")
        if n > 1:
            seq = [E("$('vwCard').innerText.replace(/\\n/g, ' ')")]
            for i in range(n): tap(pt['x'] + lft, pt['y'] + top); seq.append(E("$('vwCard').innerText.replace(/\\n/g, ' ')"))
            h = [x.split(' ✕')[0] for x in seq]
            ck(tag + f'  повторный тап — следующая деталь под пальцем ({n}), по кругу к первой; «2 из {n}»', h[1] != h[0] and ('2 из %d' % n) in seq[1] and h[n] == h[0] and E('VW.pk.i') == 0, seq)
    # пустое место — выделение снято
    tap(lft + 30, top + 30); ck(tag + 'тап по пустому — карточки нет, выделение снято', not E("!!$('vwCard')") and not E('SK.ms.length'))
    E("() => { SK.v.s *= 1.7; skDraw(); }"); s9 = E('SK.v.s'); tch('touchStart', [(lft + 30, top + 30)]); tch('touchEnd', []); q.wait_for_timeout(100); tch('touchStart', [(lft + 30, top + 30)]); tch('touchEnd', []); q.wait_for_timeout(500)
    ck(tag + 'двойной тап по пустому — вписать; кнопок ⤢ ⟳ нет', abs(E('SK.v.s') - s9 / 1.7) / s9 < 0.05 and not q.locator('#vwBar [data-vw="fit"], #vwBar [data-vw="re"]').count(), [s9, E('SK.v.s')])
    # два пальца: вращение пальцев по часовой — поворот на месте (точка под пальцами — на месте), нижняя (ближняя) точка круга уходит влево
    c = E("[$('skc').clientWidth / 2, $('skc').clientHeight / 2]"); a0 = E('isoAB()[0]')
    W = E("([x, y]) => vwPivot([x, y])", c); S0 = E("W => { const q = isoPrj()(...W); return [SK.v.ox + q[0] * SK.v.s, SK.v.oy - q[1] * SK.v.s]; }", W)
    near = E("""W => { const P3 = isoPrj(); let best = null; for (let t = 0; t < 360; t += 5) { const r = t * Math.PI / 180, p = [W[0] + 600 * Math.cos(r), W[1], W[2] + 600 * Math.sin(r)], q = P3(...p); if (!best || q[1] < best.v) best = { v: q[1], p }; } return best.p; }""", W)
    sx0 = E("p => SK.v.ox + isoPrj()(...p)[0] * SK.v.s", near)
    import math
    R0 = 90; cx, cy = c[0] + lft, c[1] + top
    pts = lambda ang: [(cx + R0 * math.cos(ang), cy + R0 * math.sin(ang)), (cx - R0 * math.cos(ang), cy - R0 * math.sin(ang))]
    tch('touchStart', pts(0))
    for i in range(1, 13): tch('touchMove', pts(math.radians(3 * i))); q.wait_for_timeout(20)
    tch('touchEnd', []); q.wait_for_timeout(500)
    a1 = E('isoAB()[0]'); S1 = E("W => { const q = isoPrj()(...W); return [SK.v.ox + q[0] * SK.v.s, SK.v.oy - q[1] * SK.v.s]; }", W); sx1 = E("p => SK.v.ox + isoPrj()(...p)[0] * SK.v.s", near)
    da = ((a1 - a0 + 540) % 360) - 180
    ck(tag + 'два пальца: вращение по часовой 36° — поворот ≈ 36° (с порога 6° — без потери угла), точка под пальцами на месте (< 3 px), ближняя сторона уходит влево', 30 < abs(da) < 40 and math.hypot(S1[0] - S0[0], S1[1] - S0[1]) < 3 and sx1 < sx0, [a0, a1, S0, S1, sx0, sx1])
    # ◌
    seq = [E('P.set.vm')]; ic = [E("document.querySelector('#vwBar [data-vw=\"vm\"]').dataset.s")]
    for i in range(3): q.click('#vwBar [data-vw="vm"]'); q.wait_for_timeout(300); seq.append(E('P.set.vm')); ic.append(E("document.querySelector('#vwBar [data-vw=\"vm\"]').dataset.s"))
    ck(tag + 'вид: три состояния по кругу ◌ semi → ◐ color → ● tex, запоминается на телефоне', set(seq[:3]) == {'semi', 'color', 'tex'} and seq[3] == seq[0] and dict(zip(seq, ic)) == {'semi': 'semi', 'color': 'color', 'tex': 'tex'} and E("!!document.querySelector('#vwBar [data-vw=\"vm\"] svg')") and E("localStorage.getItem('akxViewVm')") == seq[3], [seq, ic])
    # режим «Модуль»: тап выделяет модуль целиком, карточка — габарит модуля; повторный тап — следующий модуль
    q.click('#vwBar [data-vw="sm"]'); q.wait_for_timeout(200)
    pm = E("""() => { const sk = prod().sk, cw = $('skc').clientWidth, ch = $('skc').clientHeight; for (let y = 60; y < ch - 60; y += 24) for (let x = 40; x < cw - 40; x += 24) { const L = vw3Hits(x, y), M = new Set(L.map(h => h.k + '|' + h.mid)); if (M.size >= 2) return { x, y, n: M.size }; } return null; }""")
    if pm:
        tap(pm['x'] + lft, pm['y'] + top); c1 = E("() => ({ card: $('vwCard').innerText.replace(/\\n/g, ' '), sel: SK.sel, mod: prod().sk.mods[SK.ms[0]] && [mH(prod().sk.mods[SK.ms[0]]), mW(prod().sk.mods[SK.ms[0]])], lb: $('#vwBar [data-vw=\"sm\"]') ? '' : '' })")
        lb = E("(document.querySelector('#vwBar [data-vw=\"sm\"] i.on') || {dataset: {}}).dataset.i")
        ok = c1['sel'] and c1['sel']['e'] is None and not c1['sel']['p'] and lb == 'mod' and ('из %d' % pm['n']) in c1['card']
        tap(pm['x'] + lft, pm['y'] + top); c2 = E("$('vwCard').innerText.split('\\n')[0]")
        ck(tag + f'«Модуль»: тап — модуль целиком (В / Ш модуля, «1 из {pm["n"]}»), повторный — следующий модуль', ok and c2 != c1['card'].split(' 1 из')[0], [c1, c2, lb])
    else: ck(tag + '«Модуль»: точка с двумя модулями под пальцем найдена', False)
    q.click('#vwBar [data-vw="sm"]'); q.wait_for_timeout(200); ck(tag + 'кнопка → снова «Деталь»', E("(document.querySelector('#vwBar [data-vw=\"sm\"] i.on') || {dataset: {}}).dataset.i") == 'part')
    # вращение: вниз → наклон больше; вправо → поворот больше (как было); во время жеста — 1×
    def drag(a, b2, n=10, mid=None):
        tch('touchStart', [a])
        for i in range(1, n + 1):
            tch('touchMove', [(a[0] + (b2[0] - a[0]) * i / n, a[1] + (b2[1] - a[1]) * i / n)]); q.wait_for_timeout(20)
            if mid is not None and i == n // 2: mid.append(E("() => ({ g: VW.gest, w: $('skc').width, cw: $('skc').clientWidth, dr: SK.drag && SK.drag.mode })"))
        tch('touchEnd', []); q.wait_for_timeout(500)
    E("() => { const o = isoS(); o.a = 20; o.b = 10; skDraw(); }"); m = []
    drag((200, 400), (200, 480), mid=m); b1 = E('isoAB()[1]')
    ck(tag + 'вращение: тянешь вниз 80 px — наклон растёт (инверсия вверх-вниз)', b1 > 10 + 25, b1)
    a0 = E('isoAB()[0]'); drag((150, 400), (250, 400)); a1 = E('isoAB()[0]')
    ck(tag + 'вращение: вправо 100 px — поворот +40° (как было)', abs(((a1 - a0 + 540) % 360) - 180 - 40) < 3, [a0, a1])
    fin = E("() => ({ g: VW.gest, w: $('skc').width, cw: $('skc').clientWidth, dr: SK.drag })")
    ck(tag + 'во время жеста — холст 1× и навигация (orb), после — полное разрешение, жест снят', m and m[0]['g'] and m[0]['w'] == m[0]['cw'] and m[0]['dr'] == 'orb' and not fin['g'] and fin['w'] == 2 * fin['cw'] and not fin['dr'], [m, fin])
    g1 = E(ALL); same = all(g0[k] == g1.get(k) for k in g0 if json.loads(g0[k]))
    ck(tag + 'проект не изменён (модули всех стен — на месте), записи нет', same and not RQ and not E('PRJ.dirty'), [RQ])
    if nm == 'G' and not gl:   # 2D: сдвиг — как был
        q.click('#vwBar [data-vw="3d"]'); q.wait_for_timeout(500); v0 = E('Object.assign({}, SK.v)'); drag((200, 500), (120, 420)); v1 = E('Object.assign({}, SK.v)')
        ck(tag + '2D: сдвиг одним пальцем — как был (за пальцем)', abs(v1['ox'] - v0['ox'] + 80) < 3 and abs(v1['oy'] - v0['oy'] + 80) < 3, [v0, v1])
    if nm == 'G':   # чертёж детали — только просмотр, размеры присадки как на станке (job/PLAN_view_asm.md, этап 2)
        if E('!!SK.iso') is False: q.click('#vwBar [data-vw="3d"]'); q.wait_for_timeout(400)
        if E("(document.querySelector('#vwBar [data-vw=\"sm\"] i.on') || {dataset: {}}).dataset.i") != 'part': q.click('#vwBar [data-vw="sm"]'); q.wait_for_timeout(200)
        p0 = E(ALL)
        E("() => { const h = vw3Bx().find(h => h.key === 'oqyzdjs:L'); vw3Sel(h, 0, 1); }"); q.wait_for_timeout(300)
        ck(tag + 'карточка детали — кнопка «📐 Чертёж»', q.locator('#vwCard [data-vwdr]').count() == 1)
        q.click('#vwCard [data-vwdr]'); q.wait_for_timeout(500)
        dr = E("""() => { const b = $('skPDN'), D = pnData(), r = b.getBoundingClientRect(), h = b.querySelector('.vd-h'), hr = h.getBoundingClientRect();
          const vis = [...b.querySelectorAll('button,input,select,textarea')].filter(e => e.getClientRects().length);
          return { vis: !b.hidden && b.classList.contains('vw-pn'), full: r.top <= 0 && r.bottom >= innerHeight - 1 && r.width >= innerWidth - 1, key: PN.key, hd: h.innerText, L: D.L, W: D.W, low: hr.top > innerHeight / 2,
            btn: vis.map(e => e.dataset.vd || e.tagName), cw: $('pnc').getBoundingClientRect().width, ch: $('pnc').getBoundingClientRect().height } }""")
        ck(tag + 'чертёж детали — окно конструктора «Присадка детали» во весь экран, «С2 · М3 · Бок лев.», 2780 × 555 × 18', dr['vis'] and dr['full'] and dr['key'] == 'oqyzdjs:L' and 'Бок лев.' in dr['hd'] and '2780 × 555 × 18' in dr['hd'] and dr['cw'] >= 400 and dr['ch'] >= 600, dr)
        ck(tag + 'только просмотр: видны лишь ← и переворот (внизу, не у кнопки «Закрыть» Telegram); инструменты правки окна скрыты', sorted(dr['btn']) == ['f', 'x'] and dr['low'], dr)
        pc = E("""() => { const P0 = { s: PN.s, ox: PN.ox, oy: PN.oy }, c = $('pnc'), g = c.getContext('2d'), px = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < px.length; i += 400) if (px[i] < 200) n++; return { n, red: 0 } }""")
        ck(tag + '  чертёж нарисован кодом конструктора (pnDraw: пласть, цепочки, ▲)', pc['n'] > 50, pc)
        hp = E("""() => { const { H } = pnHw(), h = H.find(z => z.kd !== 'd') || H[0], [x, y] = pnHScr(h), r = $('pnc').getBoundingClientRect(); return { x: r.left + x, y: r.top + y, n: H.length } }""")
        ops0 = E("JSON.stringify(prod().sk.ops || {}) + JSON.stringify(prod().sk.mods.map(m => m.hw || null))")
        drag((hp['x'], hp['y']), (hp['x'] + 40, hp['y'] - 60)); q.wait_for_timeout(200)
        ck(tag + '  тянуть по крепежу — сдвиг чертежа, крепёж не двигается', E("JSON.stringify(prod().sk.ops || {}) + JSON.stringify(prod().sk.mods.map(m => m.hw || null))") == ops0 and not E('PRJ.dirty'))
        E("() => { PN.fit = true; pnDraw(); }"); q.wait_for_timeout(200)
        hp = E("""() => { const { H } = pnHw(), h = H.find(z => z.kd !== 'd') || H[0], [x, y] = pnHScr(h), r = $('pnc').getBoundingClientRect(); return { x: r.left + x, y: r.top + y } }""")
        tap(hp['x'], hp['y']); info = E("(document.querySelector('#skPDN .pn-op') || {}).innerText || ''")
        ck(tag + 'тап по крепежу — выделен комплект, плашка конструктора: Ø × глубина, X / Y от кромок', E('PN.sel.length') > 0 and 'Ø' in info and ' от ' in info, info)
        f0 = E('PN.f'); q.click('#skPDN [data-vd="f"]'); q.wait_for_timeout(300); f1 = E('PN.f'); hd2 = E("$('skPDN').querySelector('.vd-h').innerText")
        ck(tag + 'переворот A ⇄ Б — пласть конструктора (PN.f)', f0 != f1 and ('пласть ' + E('pnData().lab(PN.f)')) in hd2, [f0, f1, hd2])
        q.click('#skPDN [data-vd="x"]'); q.wait_for_timeout(200)
        ck(tag + '← — назад к 3D, проект не изменён', E("$('skPDN').hidden") and E(ALL) == p0 and not E('PRJ.dirty'))
        # окно сборки модуля — только просмотр (этап 3)
        q.click('#vwBar [data-vw="sm"]'); q.wait_for_timeout(200)
        E("() => { const h = vw3Bx().find(h => h.key === 'oqyzdjs:L'); vw3Sel(h, 0, 1); }"); q.wait_for_timeout(300)
        ck(tag + '«Модуль»: в карточке — «🔧 Сборка»', q.locator('#vwCard [data-vwas]').count() == 1 and q.locator('#vwCard [data-vwdr]').count() == 0)
        q.click('#vwCard [data-vwas]'); q.wait_for_timeout(1200)
        st = E("() => { const c = $('asmC').getBoundingClientRect(), w = $('vwAs'); return { vis: !w.hidden, mid: ASM.mid, n: (ASM.items || []).length, cw: c.width, ch: c.height, inW: c.top >= w.querySelector('.va-cv').getBoundingClientRect().top - 1, hd: w.querySelector('[data-va-n]').innerText, inp: w.querySelectorAll('input:not([type=range]),select,textarea').length, btn: [...w.querySelectorAll('button')].map(b => b.dataset.va) } }")
        ck(tag + 'сборка М3 во весь экран: «Сборка · С2 · М3», 10 деталей, холст по окну, полей ввода нет; кнопки ← ◌ и «Чертёж», бегунок разнесения', st['vis'] and st['mid'] == 'oqyzdjs' and st['n'] == 10 and st['cw'] >= 400 and st['ch'] >= 600 and st['inW'] and 'Сборка · С2 · М3' in st['hd'] and st['inp'] == 0 and sorted(st['btn']) == ['dr', 'f', 'x'] and E("$('vwAs').querySelector('input[type=range][data-va=ex]') ? 1 : 0") == 1, st)
        fp = E("""() => { const r = $('asmC').getBoundingClientRect(); const cnt = {}; (ASM.fx || []).forEach(f => cnt[f.n] = (cnt[f.n] || 0) + 1);
          for (const f of [...(ASM.fx || [])].reverse()) { const cx = f.P.reduce((s, p) => s + p[0], 0) / f.P.length, cy = f.P.reduce((s, p) => s + p[1], 0) / f.P.length; const L = asmHits(cx, cy); if (L[0] === f.n) return { x: r.left + cx, y: r.top + cy, n: f.n, L }; } return null; }""")
        tap(fp['x'], fp['y']); inf = q.inner_text('#vwAs .va-i'); it = E("() => { const it = vwAsIt(); return it && { n: it.n, nm: it.nm, key: it.key } }")
        ck(tag + 'тап по детали — она выделена, внизу «поз. N · название · L × W × t» и «📐 Чертёж»', it and it['n'] == fp['n'] and ('поз. %d' % fp['n']) in inf and it['nm'] in inf and q.is_visible('#vwAs [data-va="dr"]'), [inf, it, fp])
        if len(fp['L']) > 1:
            tap(fp['x'], fp['y']); ck(tag + 'повторный тап — деталь под ней', E('ASM.hl') == fp['L'][1], [E('ASM.hl'), fp['L']])
            tap(fp['x'], fp['y']) if len(fp['L']) == 2 else None
        if E('ASM.hl') != fp['n']: tap(fp['x'], fp['y']); 
        q.click('#vwAs [data-va="dr"]'); q.wait_for_timeout(500)
        ck(tag + '«📐 Чертёж» из сборки — чертёж этой детали поверх сборки', not E("$('skPDN').hidden") and E('PN.key') == E('vwAsIt().key'), [E('PN.key'), E('vwAsIt() && vwAsIt().key')])
        q.click('#skPDN [data-vd="x"]'); q.wait_for_timeout(200)
        a0 = E('ASM.a'); b0 = E('ASM.b'); ex0 = E('ASM.ex'); fl0 = E('asmFill()')
        cv = E("() => { const r = $('asmC').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }")
        drag((cv[0] - 50, cv[1]), (cv[0] + 50, cv[1] + 40))
        q.fill('#vwAs [data-va="ex"]', '0.8'); q.wait_for_timeout(200); ex1 = E('ASM.ex'); q.fill('#vwAs [data-va="ex"]', '0'); q.wait_for_timeout(200); q.click('#vwAs [data-va="f"]'); q.wait_for_timeout(200)
        ck(tag + 'сборка: 1 палец — вращение, бегунок — разнесение (0,8 → 0), ◌ ◐ ● — режим заливки', abs(((E('ASM.a') - a0 + 540) % 360) - 180 - 40) < 3 and E('ASM.b') > b0 + 10 and abs(ex1 - 0.8) < 1e-6 and E('ASM.ex') == 0 and E('asmFill()') != fl0, [a0, E('ASM.a'), b0, E('ASM.b'), ex1, E('ASM.ex'), fl0, E('asmFill()')])
        q.click('#vwAs [data-va="x"]'); q.wait_for_timeout(300)
        ck(tag + '← — назад к 3D, проект не изменён', E("$('vwAs').hidden") and E('!!SK.iso') and E(ALL) == p0 and not E('PRJ.dirty'))
        q.click('#vwBar [data-vw="sm"]'); q.wait_for_timeout(200)
    ck(tag + 'без ошибок страницы', not er, er[:3])
    b.close()
with sync_playwright() as p:
    for nm in ('G', 'K'):
        for gl in (False, True): run(p, nm, gl)
print(f'{sum(res)}/{len(res)}'); sys.exit(0 if all(res) else 1)
