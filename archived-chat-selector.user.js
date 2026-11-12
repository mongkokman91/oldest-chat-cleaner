// ==UserScript==
// @name         ChatGPT Archived Chat Selector
// @namespace    https://github.com/mongkokman91/oldest-chat-cleaner
// @version      0.1.0
// @description  Select archived web conversations and delete a reviewed batch through ChatGPT's visible controls.
// @match        https://chatgpt.com/*
// @homepageURL  https://github.com/mongkokman91/oldest-chat-cleaner
// @supportURL   https://github.com/mongkokman91/oldest-chat-cleaner/issues
// @updateURL    https://raw.githubusercontent.com/mongkokman91/oldest-chat-cleaner/main/archived-chat-selector.user.js
// @downloadURL  https://raw.githubusercontent.com/mongkokman91/oldest-chat-cleaner/main/archived-chat-selector.user.js
// @grant        none
// @run-at       document-idle
// ==/UserScript==
(() => {
  'use strict';
  const ID = 'archived-chat-selector';
  if (document.getElementById(ID)) return;
  const host = document.createElement('div');
  host.id = ID;
  document.documentElement.append(host);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    :host{all:initial;font:14px/1.45 system-ui,sans-serif;color:#edf1fa}
    section{position:fixed;right:18px;bottom:18px;z-index:2147483646;width:min(460px,calc(100vw - 36px));background:#172033;border:1px solid #61708d;border-radius:14px;box-shadow:0 8px 40px #0007;padding:16px;box-sizing:border-box}
    h2{font-size:17px;margin:0 0 8px}p{margin:8px 0;color:#d2dbea}button,input{font:inherit}button{border:1px solid #8797b4;border-radius:7px;padding:7px 10px;background:#273650;color:white;cursor:pointer}button:disabled{opacity:.5;cursor:default}button.danger{background:#942d3b}button.stop{background:#8b510c}nav{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}.rows{max-height:32vh;overflow:auto;border-block:1px solid #4e5f7b;margin:10px 0}label.row{display:flex;gap:9px;padding:8px 3px;border-bottom:1px solid #33425a;overflow-wrap:anywhere}input[type=checkbox]{min-width:18px;height:18px}.small{font-size:12px}.status{white-space:pre-wrap;overflow-wrap:anywhere}#review{max-height:25vh;overflow:auto;padding-left:24px}#phrase{width:100%;box-sizing:border-box;padding:8px;border-radius:6px}header{display:flex;justify-content:space-between;align-items:center}#minimize{padding:2px 8px} [hidden]{display:none!important}
  </style><section hidden><header><h2>Archived chat selector</h2><button id="minimize" aria-label="Minimize selector">−</button></header><div id="body">
    <p class="small">Web conversations only. Select all applies to <b>currently loaded, deletable rows</b>, not the whole account. Scroll ChatGPT’s archive to load more. Desktop-only and cloud-task rows are not supported.</p>
    <nav><button id="all">Select all loaded</button><button id="none">Clear selection</button><button id="refresh">Refresh</button></nav>
    <div id="rows" class="rows"></div><p id="counts"></p>
    <button id="prepare" class="danger" disabled>Review deletion</button>
    <div id="confirmation" hidden><p><b>Permanent deletion. Cannot be undone.</b> Only the titles listed below will be processed, one at a time.</p><ol id="review"></ol><p id="instruction"></p><input id="phrase" autocomplete="off" spellcheck="false" aria-label="Deletion confirmation phrase"><nav><button id="cancel">Cancel</button><button id="execute" class="danger" disabled>Delete reviewed batch</button></nav></div>
    <button id="stop" class="stop" hidden>Stop after current chat</button><p id="status" class="status" role="status" aria-live="polite">Nothing selected. No chats have been deleted.</p>
  </div></section>`;
  const $ = (id) => root.getElementById(id);
  const panel = root.querySelector('section');
  const selected = new Set();
  let catalog = new Map(), reviewed = [], busy = false, stop = false;
  let lastSignature = '', scheduled = false;
  const normalize = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const visible = (e) => !!e && e.isConnected && e.getClientRects().length > 0;
  const onArchive = () => location.hostname === 'chatgpt.com' && location.pathname.replace(/\/$/, '') === '/settings/archived-chats';
  const accessibleName = (e) => normalize(e.getAttribute('aria-label') || e.textContent);
  const status = (s) => { $('status').textContent = s; };
  const pause = (ms) => new Promise(resolve => setTimeout(resolve, ms));
  function collect() {
    const entries = new Map();
    if (!onArchive()) return entries;
    for (const link of document.querySelectorAll('a[href]')) {
      let url;
      try { url = new URL(link.getAttribute('href'), location.origin); } catch { continue; }
      if (url.origin !== location.origin || !/^\/c\/[0-9a-f-]{36}$/i.test(url.pathname) || !visible(link)) continue;
      const title = normalize(link.textContent);
      if (!title) continue;
      const label = `Delete archived chat ${title}`;
      // Scope to the smallest row with exactly one conversation link and one matching delete control.
      for (let row = link.parentElement, depth = 0; row && depth < 7; row = row.parentElement, depth++) {
        const controls = [...row.querySelectorAll('button')].filter(b => accessibleName(b) === label);
        if (!controls.length) continue;
        const links = [...row.querySelectorAll('a[href]')].filter(a => /\/c\/[0-9a-f-]{36}$/i.test(a.getAttribute('href') || ''));
        if (controls.length === 1 && links.length === 1 && visible(controls[0])) {
          const key = url.pathname;
          if (entries.has(key)) entries.set(key, null); // Ambiguous duplicate IDs fail closed.
          else entries.set(key, { key, title, button: controls[0], link });
        }
        break;
      }
    }
    return new Map([...entries].filter(([, value]) => value));
  }
  function refresh(force = false) {
    if (!onArchive()) {
      panel.hidden = true;
      stop = true;
      selected.clear(); catalog.clear(); reviewed = [];
      $('confirmation').hidden = true;
      return;
    }
    panel.hidden = false;
    if (busy) return;
    const next = collect();
    const signature = JSON.stringify([...next].map(([key, row]) => [key, row.title, row.button.disabled]));
    if (!force && signature === lastSignature) return;
    lastSignature = signature;
    for (const key of selected) if (!next.has(key) || next.get(key).title !== catalog.get(key)?.title) selected.delete(key);
    catalog = next;
    $('confirmation').hidden = true;
    reviewed = [];
    render();
  }
  function render() {
    $('rows').replaceChildren(...[...catalog.values()].map(row => {
      const label = document.createElement('label'); label.className = 'row';
      const box = document.createElement('input'); box.type = 'checkbox'; box.checked = selected.has(row.key); box.disabled = busy || row.button.disabled;
      box.addEventListener('change', () => {
        if (box.checked) selected.add(row.key); else selected.delete(row.key);
        $('confirmation').hidden = true; reviewed = []; counts();
      });
      const text = document.createElement('span'); text.textContent = row.title;
      label.append(box, text); return label;
    }));
    counts();
  }
  function counts() {
    $('counts').textContent = `${catalog.size} loaded deletable conversations · ${selected.size} selected`;
    $('prepare').disabled = busy || !selected.size;
  }
  function lock(value) {
    busy = value;
    for (const id of ['all', 'none', 'refresh', 'prepare', 'minimize']) $(id).disabled = value;
    $('stop').hidden = !value;
    for (const box of $('rows').querySelectorAll('input')) box.disabled = value;
  }
  async function waitFor(check, message, timeout = 20000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (!onArchive()) throw new Error('Archive page changed. Stopped.');
      const result = check(); if (result) return result;
      await pause(150);
    }
    throw new Error(message);
  }
  function nativeConfirmation(title) {
    // Match the visible native dialog AND its exact irreversible-action sentence.
    const expected = normalize(`This will permanently delete ${title}. This can’t be undone.`);
    const matches = [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].filter(dialog => {
      if (!visible(dialog)) return false;
      const text = normalize(dialog.textContent);
      return text.includes('Delete chat?') && text.includes(expected);
    });
    if (matches.length !== 1) return null;
    const buttons = [...matches[0].querySelectorAll('button')].filter(b => accessibleName(b) === 'Delete chat' && visible(b));
    return buttons.length === 1 ? { dialog: matches[0], button: buttons[0] } : null;
  }
  $('all').onclick = () => { refresh(true); for (const row of catalog.values()) if (!row.button.disabled) selected.add(row.key); render(); };
  $('none').onclick = () => { selected.clear(); $('confirmation').hidden = true; reviewed = []; render(); };
  $('refresh').onclick = () => refresh(true);
  $('minimize').onclick = () => { $('body').hidden = !$('body').hidden; $('minimize').textContent = $('body').hidden ? '+' : '−'; };
  $('prepare').onclick = () => {
    refresh(true);
    reviewed = [...selected].map(key => catalog.get(key)).filter(Boolean).map(({key,title}) => ({key,title}));
    if (!reviewed.length) return;
    $('review').replaceChildren(...reviewed.map(row => { const item = document.createElement('li'); item.textContent = row.title; return item; }));
    $('instruction').textContent = `Type DELETE ${reviewed.length} to confirm this exact batch.`;
    $('phrase').value = ''; $('execute').disabled = true; $('confirmation').hidden = false; $('phrase').focus();
  };
  $('phrase').oninput = () => { $('execute').disabled = busy || $('phrase').value !== `DELETE ${reviewed.length}` || !reviewed.length; };
  $('cancel').onclick = () => { reviewed = []; $('phrase').value = ''; $('confirmation').hidden = true; };
  $('stop').onclick = () => { stop = true; status('Stopping. A deletion already submitted may still finish.'); };
  $('execute').onclick = async () => {
    if (busy || !reviewed.length || $('phrase').value !== `DELETE ${reviewed.length}`) return;
    const batch = reviewed.map(row => ({...row}));
    reviewed = []; $('confirmation').hidden = true; stop = false; lock(true);
    let completed = 0;
    try {
      for (const target of batch) {
        if (stop || !onArchive()) break;
        const current = collect().get(target.key);
        if (!current || current.title !== target.title || current.button.disabled) throw new Error(`Row changed or unavailable: “${target.title}”. Refresh and review again.`);
        status(`Deleting ${completed + 1}/${batch.length}: ${target.title}`);
        current.button.click();
        const confirmation = await waitFor(() => nativeConfirmation(target.title), 'No matching confirmation appeared. No further actions were taken.');
        if (stop) throw new Error('Stopped before confirmation. Cancel the open native dialog if needed.');
        await waitFor(() => !confirmation.button.disabled && visible(confirmation.button), 'Confirmation did not become available.');
        if (stop) throw new Error('Stopped before confirmation. Cancel the open native dialog if needed.');
        const rechecked = nativeConfirmation(target.title);
        if (!rechecked || rechecked.button !== confirmation.button) throw new Error('Confirmation changed. Stopped without submitting.');
        confirmation.button.click();
        // Do not retry an uncertain destructive request. Require dialog dismissal and absence of the exact link.
        await waitFor(() => !visible(confirmation.dialog) && ![...document.querySelectorAll('a[href]')].some(a => {
          try { return new URL(a.getAttribute('href'), location.origin).pathname === target.key; } catch { return false; }
        }), `Could not verify removal of “${target.title}”. Stopped without retrying.`);
        completed++; selected.delete(target.key);
      }
      status(`${stop ? 'Stopped' : 'Finished'}: ${completed}/${batch.length} conversations removed from the archive. Newly loaded rows were not selected or deleted.`);
    } catch (error) {
      status(`${completed}/${batch.length} verified removed. ${error.message}`);
    } finally {
      lock(false); lastSignature = ''; refresh(true);
    }
  };
  function scheduleRefresh() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => { scheduled = false; refresh(); }, 150);
  }
  new MutationObserver(scheduleRefresh).observe(document.body, {childList:true,subtree:true,attributes:true,attributeFilter:['disabled','aria-label']});
  setInterval(() => refresh(), 1000);
  refresh(true);
})();
