// tpc_install: Akrix Job на компьютере (T-109, 13.12): вход по коду в браузере, манифест установки, блок «Этот компьютер», выход. node test/tpc_install.js
const {chromium}=require('playwright'),fs=require('fs');
const path=require('path'),ROOT=path.resolve(__dirname,'..'),OUT=require('os').tmpdir();let ok=0,bad=0;const ck=(n,c,d='')=>{c?ok++:bad++;console.log((c?'OK   ':'FAIL ')+n,c?'':d)};
const GS=fs.readFileSync(ROOT+'/server/Code.gs','utf8'),SRC=fs.readFileSync(ROOT+'/test/tjob_reg.py','utf8');
const INIT=SRC.match(/INIT = r"""([\s\S]*?)""" % json\.dumps\(GS\)/)[1].replace('%s',()=>JSON.stringify(GS)).replace(/%%/g,'%');
(async()=>{const b=await chromium.launch(),errs=[];
// 1) чистый браузер без ключа и без Telegram: экран входа по коду; сервер — подменённый fetch
const c=await b.newContext({viewport:{width:1280,height:800}});let posted=null;
await c.route('https://script.google.com/**',async r=>{posted=JSON.parse(r.request().postData()||'{}');const good=posted.code==='123456';await r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(good?{ok:true,data:{key:'k'.repeat(48),name:'Дмитрий'}}:{ok:true,data:{error:'Код не подошёл или истёк'}})});});
await c.route('https://telegram.org/**',r=>r.fulfill({status:200,contentType:'text/javascript',body:''}));
const p=await c.newPage();p.on('pageerror',e=>errs.push(String(e)));
await p.goto('file://'+ROOT+'/index.html');await p.waitForTimeout(800);
ck('браузер без ключа → экран входа по коду', await p.evaluate(()=>!!document.getElementById('pc-code')));
await p.screenshot({path:OUT+'/pw_login.png'});
await p.fill('#pc-code','111 111');await p.click('#pc-go');await p.waitForTimeout(400);
ck('неверный код → сообщение', /не подошёл/.test(await p.textContent('#pc-err')), await p.textContent('#pc-err'));
ck('запрос pair с кодом без пробела', posted&&posted.action==='pair'&&posted.code==='111111');
await p.fill('#pc-code','123 456');await p.press('#pc-code','Enter');await p.waitForTimeout(800);
ck('верный код (Enter) → ключ сохранён на компьютере', await p.evaluate(()=>localStorage.getItem('akrixKey'))==='k'.repeat(48));
ck('манифест подключён', await p.evaluate(()=>!!document.querySelector('link[rel=manifest][href="job.webmanifest"]')));
const man=JSON.parse(fs.readFileSync(ROOT+'/job.webmanifest','utf8'));ck('манифест: имя, standalone, значки есть', man.name==='Akrix Job'&&man.display==='standalone'&&man.icons.every(i=>fs.existsSync(ROOT+'/'+i.src)));
// 2) настройки в браузере (мок-сервер): блок «Этот компьютер», выход
const c2=await b.newContext({viewport:{width:1280,height:800}});await c2.addInitScript(INIT);const q=await c2.newPage();q.on('pageerror',e=>errs.push(String(e)));
await q.goto('file://'+ROOT+'/index.html?key='+'a'.repeat(48));await q.waitForTimeout(1800);
await q.evaluate(()=>{S.role='boss';S.settings=true;render();});await q.waitForTimeout(400);
ck('настройки: блок «Этот компьютер»', /Этот компьютер/.test(await q.textContent('#view')));
await q.screenshot({path:OUT+'/pw_set.png'});
await q.click('[data-act=pcOut]');await q.waitForTimeout(200);ck('выход — с подтверждением', await q.evaluate(()=>S.pcOutAsk===true&&!!localStorage.getItem('akrixKey')));
// 3) в Telegram (имитация initData) — блок с кодом
await q.evaluate(()=>{ window.TG_SAVE=TG; });
console.log('ошибки',errs.slice(0,3),ok,'/',ok+bad);await b.close();})();
