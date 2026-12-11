/* Workmatik helpers. Nothing is sent or stored: details are held in memory only and are cleared when the page closes. */
(function (root) {
  'use strict';

  var listeners = [];

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

  // Letters and digits only; any other run of characters becomes one hyphen.
  function clean(s, max) {
    s = String(s == null ? '' : s).trim().replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return s.slice(0, max || 40).replace(/-+$/, '');
  }
  var memory = { org: '', unit: '', by: '' };
  function current() { return memory; }
  function set(patch) {
    var c = memory, k;
    for (k in patch) { if (Object.prototype.hasOwnProperty.call(patch, k)) c[k] = String(patch[k] == null ? '' : patch[k]); }
    listeners.forEach(function (fn) { try { fn(c); } catch (e) { /* ignore listener errors */ } });
    return c;
  }
  function onChange(fn) { listeners.push(fn); }

  // File name: Organisation_BusinessUnit_toolkey_YYYY-MM-DD.ext (unit omitted when blank).
  function fileName(toolKey, ext) {
    var c = current(), parts = [clean(c.org) || 'Organisation'];
    if (clean(c.unit)) parts.push(clean(c.unit));
    parts.push(toolKey, today());
    return parts.join('_') + '.' + (ext || 'xlsx');
  }

  // Call before any export or save. Stops with a clear message if the organisation is blank.
  function requireOrg() {
    if (current().org) return true;
    notify('Enter the organisation at the top of the page first, so the file is named correctly.', { title: 'Organisation needed' });
    var i = document.querySelector('.org-block input');
    if (i) i.focus();
    return false;
  }

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  // Draws the organisation block into host. Safe to call once per page.
  function renderOrgBlock(host) {
    if (!host) return;
    var c = current();
    host.className = (host.className ? host.className + ' ' : '') + 'org-block';
    host.setAttribute('role', 'group');
    host.setAttribute('aria-label', 'Organisation');
    var wrap = el('div', 'org-inner');
    var defs = [['org', 'Organisation', 'Required: the organisation these answers are for'], ['unit', 'Business unit or company', 'Optional'], ['by', 'Prepared by', 'Optional']];
    var inputs = {};
    defs.forEach(function (d) {
      var lab = el('label', 'org-field'), name = el('span', 'org-label', d[1]), inp = el('input');
      inp.type = 'text'; inp.value = c[d[0]]; inp.placeholder = d[2]; inp.autocomplete = 'off'; inp.maxLength = 80;
      inp.addEventListener('input', function () { var p = {}; p[d[0]] = inp.value; set(p); sync(); });
      lab.appendChild(name); lab.appendChild(inp); wrap.appendChild(lab); inputs[d[0]] = inp;
    });
    var chip = el('p', 'org-chip'); chip.setAttribute('aria-live', 'polite');
    wrap.appendChild(chip);
    host.appendChild(wrap);
    function sync() {
      var cur = current();
      ['org', 'unit', 'by'].forEach(function (k) { if (inputs[k].value !== cur[k]) inputs[k].value = cur[k]; });
      chip.textContent = cur.org ? 'File name starts: ' + fileName('tool').replace(/_tool_.*$/, '') : 'Enter the organisation so your results file is named correctly.';
      chip.className = 'org-chip' + (cur.org ? '' : ' org-missing');
    }
    onChange(sync);
    sync();
  }

  // Dialogs. One look for every pop-up. dialog() resolves with the id of the button chosen.
  var dlgSeq = 0;
  function dialog(o) {
    return new Promise(function (resolve) {
      var prev = document.activeElement, id = 'wmDlg' + (++dlgSeq);
      var ov = el('div', 'wm-modal'), box = el('div', 'wm-modal-box');
      box.setAttribute('role', o.alert ? 'alertdialog' : 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', id + 't');
      var h = el('h3', '', o.title || 'Please note'); h.id = id + 't'; box.appendChild(h);
      [].concat(o.text || []).forEach(function (t) { box.appendChild(el('p', 'wm-modal-text', t)); });
      if (o.list && o.list.length) { var ul = el('ul', 'wm-modal-list'); o.list.forEach(function (t) { ul.appendChild(el('li', '', t)); }); box.appendChild(ul); }
      if (o.hint) box.appendChild(el('p', 'wm-modal-hint', o.hint));
      var act = el('div', 'wm-modal-actions'), btns = [], first = null;
      (o.actions || [{ id: 'ok', label: 'OK', primary: true }]).forEach(function (a) {
        var b = el('button', 'wm-btn' + (a.primary ? ' primary' : '') + (a.danger ? ' danger' : ''), a.label); b.type = 'button'; b.setAttribute('data-id', a.id);
        b.addEventListener('click', function () { close(a.id); }); act.appendChild(b); btns.push(b); if (a.primary && !first) first = b;
      });
      box.appendChild(act); ov.appendChild(box);
      function close(v) { document.removeEventListener('keydown', key, true); if (ov.parentNode) ov.parentNode.removeChild(ov); if (prev && prev.focus) { try { prev.focus(); } catch (e) {} } resolve(v); }
      function key(e) {
        var all = document.querySelectorAll('.wm-modal'); if (all[all.length - 1] !== ov) return;
        if (e.key === 'Escape') { e.preventDefault(); close(o.dismiss || (btns[0] && btns[0].getAttribute('data-id'))); }
        else if (e.key === 'Tab' && btns.length) {
          var i = btns.indexOf(document.activeElement); e.preventDefault();
          btns[(i + (e.shiftKey ? -1 : 1) + btns.length) % btns.length].focus();
        }
      }
      document.addEventListener('keydown', key, true);
      document.body.appendChild(ov); (first || btns[0]).focus();
    });
  }
  function confirmDialog(text, o) {
    o = o || {};
    return dialog({ title: o.title || 'Please confirm', text: text, list: o.list, hint: o.hint, dismiss: 'cancel',
      actions: [{ id: 'cancel', label: o.cancel || 'Cancel' }, { id: 'ok', label: o.ok || 'Continue', primary: true, danger: !!o.danger }] }).then(function (id) { return id === 'ok'; });
  }
  function notify(text, o) {
    o = o || {};
    return dialog({ title: o.title || 'Please note', text: text, list: o.list, hint: o.hint, alert: true, dismiss: 'ok', actions: [{ id: 'ok', label: o.ok || 'OK', primary: true }] });
  }
  function confirmDialog(text, o) {
    o = o || {};
    return dialog({ title: o.title || 'Please confirm', text: text, dismiss: 'cancel',
      actions: [{ id: 'cancel', label: o.cancel || 'Cancel' }, { id: 'ok', label: o.ok || 'Continue', primary: true, danger: !!o.danger }] }).then(function (id) { return id === 'ok'; });
  }
  function notify(text, o) {
    o = o || {};
    return dialog({ title: o.title || 'Please note', text: text, alert: true, dismiss: 'ok', actions: [{ id: 'ok', label: o.ok || 'OK', primary: true }] });
  }

  // Everything is lost when the page closes, so ask before leaving once details have been entered.
  root.addEventListener('beforeunload', function (e) {
    if (memory.org || memory.unit || memory.by) { e.preventDefault(); e.returnValue = ''; }
  });
  // A page restored by the Back button would still hold the old answers, so load it fresh.
  root.addEventListener('pageshow', function (e) { if (e.persisted) root.location.reload(); });

  root.Workmatik = { today: today, get: current, set: set, onChange: onChange, fileName: fileName, requireOrg: requireOrg,
    renderOrgBlock: renderOrgBlock, confirm: confirmDialog, notify: notify };
})(window);
