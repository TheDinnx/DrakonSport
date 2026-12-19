const STYLE = `
:root{color-scheme:dark;--bg:#080c1e;--card:#0e1530;--card2:#151e40;--line:#243063;--text:#eef3ff;--dim:#a9b7e0;--accent:#35c9ff;--accent2:#7adcff;--ink:#04122a;--bad:#ff4f6d;--font:'IBM Plex Sans Arabic','Figtree',system-ui,-apple-system,'Segoe UI',sans-serif}
*{box-sizing:border-box}
html,body{margin:0;background:var(--bg);color:var(--text);font-family:var(--font);font-size:15px;line-height:1.5}
body{min-height:100vh;padding:24px 16px 64px}
main{max-width:720px;margin:0 auto;display:grid;gap:18px}
h1{margin:8px 0 0;font-size:26px;letter-spacing:-0.02em}
h2{margin:0 0 4px;font-size:17px}
p{margin:0;color:var(--dim)}
.card{display:grid;gap:14px;padding:18px;background:var(--card);border:1px solid var(--line);border-radius:14px}
.row{display:grid;gap:10px;padding:14px;background:var(--card2);border:1px solid var(--line);border-radius:10px}
.top{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.name{font-weight:700}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;color:var(--dim);direction:ltr;unicode-bidi:isolate}
.badge{padding:2px 10px;border-radius:999px;font-size:12px;font-weight:700;background:var(--line);color:var(--dim)}
.badge[data-on="1"]{background:var(--accent);color:var(--ink)}
.line{display:flex;gap:8px;flex-wrap:wrap}
input{flex:1;min-width:0;padding:11px 12px;background:var(--bg);border:1px solid var(--line);border-radius:9px;color:var(--text);font:inherit;direction:ltr;text-align:start}
input:focus{outline:2px solid var(--accent);outline-offset:1px}
button{padding:10px 16px;background:var(--card2);border:1px solid var(--line);border-radius:9px;color:var(--text);font:inherit;font-weight:700;cursor:pointer}
button:hover{border-color:var(--accent)}
button.primary{background:var(--accent);border-color:var(--accent);color:var(--ink)}
button.danger{color:var(--bad)}
button:disabled{opacity:.5;cursor:default}
.note{min-height:22px;color:var(--accent2);font-weight:600}
.note[data-bad="1"]{color:var(--bad)}
ul{margin:0;padding:0;list-style:none;display:grid;gap:6px}
li.log{display:flex;justify-content:space-between;gap:10px;color:var(--dim);font-size:13px}
`;

const SCRIPT = `
var L=(navigator.language||'en').toLowerCase().indexOf('ar')===0?'ar':'en';
var D={
en:{title:'Developer',unlockTitle:'Unlock',unlockHint:'Enter the passphrase to continue.',pass:'Passphrase',unlock:'Unlock',lock:'Lock',secrets:'Saved keys',secretsHint:'Values are encrypted before they are stored and are never shown again.',set:'Saved',empty:'Empty',value:'New value',save:'Save',remove:'Remove',add:'Add a custom key',addName:'NAME_IN_CAPITALS',add2:'Add',target:'Cloudflare target',targetHint:'Account ID and Pages project name.',account:'Account ID',project:'Project name',saveTarget:'Save target',verify:'Check token',send:'Send to Cloudflare',sendHint:'Sent as encrypted production secrets. Redeploy afterwards to apply them.',activity:'Recent activity',ok:'Done',bad:'Failed',denied:'Wrong passphrase',slow:'Too many attempts, wait a while',noToken:'Save the Cloudflare key first',invalid:'Check the values',sent:'Sent: ',valid:'Token is valid',invalidToken:'Token was rejected'},
ar:{title:'المطوّر',unlockTitle:'فتح',unlockHint:'اكتب عبارة المرور حتى تكمل.',pass:'عبارة المرور',unlock:'فتح',lock:'قفل',secrets:'المفاتيح المحفوظة',secretsHint:'القيم تُشفَّر قبل الحفظ ولا تظهر مرة ثانية.',set:'محفوظ',empty:'فارغ',value:'قيمة جديدة',save:'حفظ',remove:'حذف',add:'إضافة مفتاح مخصص',addName:'NAME_IN_CAPITALS',add2:'إضافة',target:'وجهة Cloudflare',targetHint:'معرّف الحساب واسم مشروع Pages.',account:'معرّف الحساب',project:'اسم المشروع',saveTarget:'حفظ الوجهة',verify:'فحص التوكن',send:'إرسال إلى Cloudflare',sendHint:'تُرسل كأسرار إنتاج مشفرة. أعد النشر بعدها حتى تتفعل.',activity:'آخر النشاط',ok:'تم',bad:'فشل',denied:'عبارة المرور غلط',slow:'محاولات كثيرة، انتظر شوية',noToken:'احفظ مفتاح Cloudflare أول',invalid:'تأكد من القيم',sent:'تم إرسال: ',valid:'التوكن صالح',invalidToken:'التوكن مرفوض'}
}[L];
document.documentElement.lang=L;
document.documentElement.dir=L==='ar'?'rtl':'ltr';
document.title='Drakon Sport';
var root=document.getElementById('root');
function h(tag,attrs){
  var el=document.createElement(tag);
  if(attrs)for(var k in attrs){
    if(k==='text')el.textContent=attrs[k];
    else if(k.indexOf('on')===0)el.addEventListener(k.slice(2),attrs[k]);
    else el.setAttribute(k,attrs[k]);
  }
  for(var i=2;i<arguments.length;i++){var c=arguments[i];if(c)el.appendChild(typeof c==='string'?document.createTextNode(c):c)}
  return el;
}
async function api(path,method,body){
  var r=await fetch('/admin/api/'+path,{method:method||'GET',credentials:'same-origin',headers:{'X-Dev':'1','Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
  var data={};
  try{data=await r.json()}catch(e){data={}}
  return {ok:r.ok,status:r.status,data:data};
}
var note=h('p',{class:'note'});
function say(text,bad){note.textContent=text;note.setAttribute('data-bad',bad?'1':'0')}
function when(sec){return sec?new Date(sec*1000).toLocaleString(L==='ar'?'ar-IQ-u-nu-latn':'en-GB'):''}
function unlockView(){
  var input=h('input',{type:'password',autocomplete:'off',placeholder:D.pass,'aria-label':D.pass});
  async function go(){
    var r=await api('unlock','POST',{passphrase:input.value});
    input.value='';
    if(r.ok)return load();
    say(r.status===429?D.slow:D.denied,true);
  }
  input.addEventListener('keydown',function(e){if(e.key==='Enter')go()});
  root.replaceChildren(h('h1',{text:D.title}),h('div',{class:'card'},h('div',null,h('h2',{text:D.unlockTitle}),h('p',{text:D.unlockHint})),h('div',{class:'line'},input,h('button',{class:'primary',text:D.unlock,onclick:go})),note));
  input.focus();
}
function slotView(slot){
  var input=h('input',{type:'password',autocomplete:'new-password',placeholder:D.value,'aria-label':slot.label});
  var save=h('button',{class:'primary',text:D.save,onclick:async function(){
    if(!input.value)return;
    var r=await api('secret','PUT',{name:slot.name,value:input.value});
    input.value='';
    if(r.ok){say(D.ok);load(true)}else say(D.invalid,true);
  }});
  var line=h('div',{class:'line'},input,save);
  if(slot.set)line.appendChild(h('button',{class:'danger',text:D.remove,onclick:async function(){
    var r=await api('secret','DELETE',{name:slot.name});
    if(r.ok){say(D.ok);load(true)}else say(D.bad,true);
  }}));
  return h('div',{class:'row'},
    h('div',{class:'top'},h('div',null,h('div',{class:'name',text:slot.label}),h('div',{class:'mono',text:slot.name})),h('span',{class:'badge','data-on':slot.set?'1':'0',text:slot.set?D.set:D.empty})),
    slot.set?h('p',{class:'mono',text:when(slot.updated)}):null,
    line);
}
function vaultView(s){
  var custName=h('input',{placeholder:D.addName,autocomplete:'off',spellcheck:'false'});
  var custValue=h('input',{type:'password',autocomplete:'new-password',placeholder:D.value});
  var account=h('input',{placeholder:D.account,autocomplete:'off',value:s.target.account,spellcheck:'false'});
  var project=h('input',{placeholder:D.project,autocomplete:'off',value:s.target.project,spellcheck:'false'});
  var list=h('div',{class:'card'},h('div',null,h('h2',{text:D.secrets}),h('p',{text:D.secretsHint})));
  s.slots.forEach(function(slot){list.appendChild(slotView(slot))});
  var custom=h('div',{class:'card'},h('h2',{text:D.add}),h('div',{class:'line'},custName,custValue,h('button',{class:'primary',text:D.add2,onclick:async function(){
    var r=await api('secret','PUT',{name:custName.value.trim().toUpperCase(),value:custValue.value});
    custValue.value='';
    if(r.ok){custName.value='';say(D.ok);load(true)}else say(D.invalid,true);
  }})));
  var target=h('div',{class:'card'},h('div',null,h('h2',{text:D.target}),h('p',{text:D.targetHint})),h('div',{class:'line'},account),h('div',{class:'line'},project),
    h('div',{class:'line'},
      h('button',{text:D.saveTarget,onclick:async function(){
        var r=await api('target','PUT',{account:account.value,project:project.value});
        say(r.ok?D.ok:D.invalid,!r.ok);
      }}),
      h('button',{text:D.verify,onclick:async function(){
        var r=await api('verify','POST');
        if(r.status===400)return say(D.noToken,true);
        say(r.data.ok?D.valid:D.invalidToken,!r.data.ok);
      }}),
      h('button',{class:'primary',text:D.send,onclick:async function(){
        var r=await api('sync','POST');
        if(r.ok)say(D.sent+r.data.names.length);
        else say(r.status===400?D.noToken:D.bad,true);
        load(true);
      }})),
    h('p',{text:D.sendHint}));
  var log=h('ul',null);
  s.audit.forEach(function(a){log.appendChild(h('li',{class:'log'},h('span',{text:a.action+(a.target&&a.target!=='-'?' '+a.target:'')}),h('span',{text:when(a.at)})))});
  var activity=h('div',{class:'card'},h('h2',{text:D.activity}),log);
  var lock=h('button',{text:D.lock,onclick:async function(){await api('lock','POST');load()}});
  root.replaceChildren(h('div',{class:'top'},h('h1',{text:D.title}),lock),note,list,custom,target,activity);
}
async function load(keep){
  var r=await api('state');
  if(!keep)say('');
  if(r.data&&r.data.unlocked)vaultView(r.data);else unlockView();
}
load();
`;

export const page = (nonce: string): string =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><meta name="referrer" content="no-referrer"><title>Drakon Sport</title><link rel="icon" href="data:,"><style nonce="${nonce}">${STYLE}</style></head><body><main id="root"></main><script nonce="${nonce}">${SCRIPT}</script></body></html>`;
