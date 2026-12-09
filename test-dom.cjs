const { JSDOM } = require('jsdom');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const script = fs.readFileSync(__dirname+'/archived-chat-selector.user.js','utf8');
const ids = ['11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222','33333333-3333-3333-3333-333333333333'];
function fixture(){return `<!doctype html><title>Synthetic archive fixture (no account)</title><style>body{font:16px system-ui;background:#eef0f5;padding:30px}article{display:flex;gap:20px;margin:10px} [role=dialog]{position:fixed;top:10px;left:10px;padding:20px;background:white;z-index:9}</style><h1>Archived chats</h1><main></main><script>
window.deleted=[];window.slow=30;window.addAfter=false;window.failRemove=false;window.fileControl='absent';
function add(id,title,canDelete=true){let row=document.createElement('article');row.dataset.id=id;let link=document.createElement('a');link.href='/c/'+id;link.textContent=title;row.append(link);let un=document.createElement('button');un.textContent='Unarchive';row.append(un);if(canDelete){let del=document.createElement('button');del.setAttribute('aria-label','Delete archived chat '+title);del.textContent='Trash';del.onclick=()=>{let dlg=document.createElement('div');dlg.setAttribute('role','dialog');let head=document.createElement('h2');head.textContent='Delete chat?';let p=document.createElement('p');p.textContent='This will permanently delete '+title+'. This can’t be undone.';let cancel=document.createElement('button');cancel.textContent='Cancel';cancel.onclick=()=>dlg.remove();let ok=document.createElement('button');ok.textContent='Delete chat';ok.onclick=()=>{ok.disabled=true;setTimeout(()=>{window.deleted.push(id);dlg.remove();if(!window.failRemove)row.remove();if(window.addAfter){window.addAfter=false;add('${ids[2]}','Newly loaded row')}} ,window.slow)};dlg.append(head,p,cancel,ok);if(window.fileControl!=='absent'){
const lab=document.createElement('label');lab.textContent=window.fileControl==='unknown'?'Unclear option':'Also delete files uploaded or created in this chat';
if(window.fileControl!=='missing'){const cb=document.createElement('input');cb.type='checkbox';cb.checked=window.fileControl==='checked';cb.indeterminate=window.fileControl==='mixed';lab.append(cb)}
dlg.append(lab)}document.body.append(dlg)};row.append(del)}document.querySelector('main').append(row)}
add('${ids[0]}','First fixture chat');add('${ids[1]}','Keep this fixture chat');add('44444444-4444-4444-4444-444444444444','Cloud task',false);
</script>`}

const pause = ms => new Promise(r=>setTimeout(r,ms));
async function until(test){for(let n=0;n<100;n++){if(test())return;await pause(30)}throw new Error('Fixture timeout')}
function page(strict=false){const dom=new JSDOM(fixture(),{url:'https://chatgpt.com/settings/archived-chats',runScripts:'dangerously'});const w=dom.window;w.HTMLElement.prototype.getClientRects=function(){return this.isConnected&&!this.hidden?[{}]:[]};w.eval(script);const root=w.document.getElementById('archived-chat-selector').shadowRoot;if(!strict){const box=root.getElementById('restrict');box.checked=false;box.dispatchEvent(new w.Event('change'))}return {w,root,$:id=>root.getElementById(id),close:()=>w.close()}}
function phrase(p,text){p.$('phrase').value=text;p.$('phrase').dispatchEvent(new p.w.Event('input'))}
function prepare(p,n){p.$('prepare').click();phrase(p,'DELETE '+n)}
(async()=>{const tests=[];let p=page();
assert.match(p.$('counts').textContent,/2 loaded/);assert.equal(p.w.deleted.length,0);p.$('all').click();assert.match(p.$('counts').textContent,/2 selected/);
const second=p.$('rows').querySelectorAll('input')[1];second.checked=false;second.dispatchEvent(new p.w.Event('change'));prepare(p,2);assert.equal(p.$('execute').disabled,true);assert.equal(p.$('review').children.length,1);p.$('cancel').click();assert.equal(p.w.deleted.length,0);tests.push('select all loaded, deselect, typed-count guard, cancel; unsupported rows excluded');
p.w.addAfter=true;prepare(p,1);p.$('execute').click();await until(()=>p.$('status').textContent.startsWith('Finished'));
assert.deepEqual(Array.from(p.w.deleted),[ids[0]]);assert.equal(p.w.document.querySelectorAll('main article').length,3);tests.push('only exact selected fixture removed; unselected and newly loaded untouched');p.close();
p=page();p.w.slow=600;p.$('all').click();prepare(p,2);p.$('execute').click();await until(()=>p.w.document.querySelector('[role=dialog] button:last-child')?.disabled);p.$('stop').click();await until(()=>p.$('status').textContent.startsWith('Stopped:'));assert.deepEqual(Array.from(p.w.deleted),[ids[0]]);tests.push('stop after in-flight verification prevents next action');p.close();
p=page();p.$('all').click();prepare(p,2);p.w.document.querySelector('main a').textContent='Changed title';await pause(350);assert.equal(p.$('confirmation').hidden,true);assert.equal(p.w.deleted.length,0);tests.push('changed title invalidates stale selection and approval');p.w.history.pushState({},'','/');await pause(1100);assert.equal(p.root.querySelector('section').hidden,true);tests.push('navigation hides panel and clears pending review');p.close();
p=page();p.$('all').click();prepare(p,2);p.w.document.querySelector('main article').remove();p.$('execute').click();await pause(100);assert.equal(p.w.deleted.length,0);assert.match(p.$('status').textContent,/Row changed or unavailable/);tests.push('missing row stops without clicking another title');p.close();
p=page();const clone=p.w.document.querySelector('main article').cloneNode(true);p.w.document.querySelector('main').append(clone);await pause(350);assert.match(p.$('counts').textContent,/1 loaded/);tests.push('ambiguous duplicate IDs excluded');p.close();
p=page();p.w.failRemove=true;let tick=0;p.w.Date.now=()=>tick+=5000;p.$('all').click();prepare(p,2);p.$('execute').click();await until(()=>p.$('status').textContent.includes('Could not verify removal'));assert.deepEqual(Array.from(p.w.deleted),[ids[0]]);assert.match(p.$('status').textContent,/0\/2 verified/);tests.push('uncertain result stops without retrying or starting next deletion');p.close();
p=page();p.w.add('55555555-5555-5555-5555-555555555555','<img src=x onerror=alert(1)>');await pause(350);assert.equal(p.$('rows').querySelectorAll('img').length,0);tests.push('chat titles rendered as text, not HTML');p.close();
p=page(true);
assert.equal(p.$('restrict').checked,true);
assert.match(p.$('counts').textContent,/0 loaded/);
function shortlistInput(value){p.$('shortlist').value=value;p.$('shortlist').dispatchEvent(new p.w.Event('input'))}
const oldDate=new Date(Date.now()-120*86400000).toISOString().slice(0,10);
const archivedDate=new Date(Date.now()-30*86400000).toISOString().slice(0,10);
const candidate=id=>({url:'https://chatgpt.com/c/'+id,createdByDot:true,status:'closed',hasOpenWork:false,hasUniqueContent:false,hasScheduledTask:false,protected:false,lastActivity:oldDate,archivedOn:archivedDate});
const setRows=(...rows)=>shortlistInput(JSON.stringify(rows));
setRows(candidate(ids[0]),{...candidate(ids[1]),url:'https://example.com/c/'+ids[1]});
assert.match(p.$('shortlistStatus').textContent,/Invalid candidate list/);
assert.equal(p.$('all').disabled,true);
setRows(candidate(ids[0]),candidate(ids[0]));
assert.equal(p.$('all').disabled,true);
for(const change of [{createdByDot:undefined},{hasOpenWork:true},{hasUniqueContent:true},{hasScheduledTask:true},{hasScheduledTask:undefined},{protected:true},{lastActivity:archivedDate},{archivedOn:new Date().toISOString().slice(0,10)},{lastActivity:'2020-02-31'},{status:'active'}]){
  setRows({...candidate(ids[1]),...change});
  assert.match(p.$('shortlistStatus').textContent,/1 candidates kept/);
  assert.equal(p.$('all').disabled,true);
}
setRows(candidate(ids[0]),candidate(ids[2]));
assert.match(p.$('shortlistStatus').textContent,/1 of 2 eligible/);
p.$('all').click();prepare(p,1);
setRows(candidate(ids[2]));
assert.equal(p.$('confirmation').hidden,true);
assert.equal(p.$('execute').disabled,true);
assert.match(p.$('counts').textContent,/0 selected/);
setRows(candidate(ids[0]),candidate(ids[2]));
p.w.addAfter=true;p.$('all').click();prepare(p,1);p.$('execute').click();
await until(()=>p.$('status').textContent.startsWith('Finished'));
assert.deepEqual(Array.from(p.w.deleted),[ids[0]]);
assert.match(p.$('counts').textContent,/1 loaded deletable conversations · 0 selected/);
tests.push('exact shortlist fails closed, invalidates stale approval, excludes new rows and protects other chats');p.close();
for(const option of ['checked','mixed','unknown','missing']){
  p=page();p.w.fileControl=option;p.$('all').click();prepare(p,2);p.$('execute').click();
  await until(()=>p.$('status').textContent.includes('File retention could not be verified'));
  assert.equal(p.w.deleted.length,0);p.close();
}
tests.push('checked, indeterminate, missing and unknown file controls block submission');
p=page();p.w.fileControl='unchecked';p.$('all').click();prepare(p,2);p.$('execute').click();
await until(()=>p.$('status').textContent.startsWith('Finished'));
assert.deepEqual(Array.from(p.w.deleted),ids.slice(0,2));p.close();
tests.push('recognized unchecked file option permits the exact native confirmation');
assert(!/fetch\(|XMLHttpRequest|localStorage|sessionStorage/.test(script));tests.push('script has no backend requests or credential/storage access');
console.log(JSON.stringify({passed:tests.length,tests},null,2));})().catch(e=>{console.error(e);process.exit(1)});
