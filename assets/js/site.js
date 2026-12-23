/* Small, dependency-free helpers: language switch, filters, abstracts, citation network. */
(function () {
  'use strict';

  // ---- current page in the nav, and the page in the other language --------------------------
  // Works at the root of a domain and inside a sub-folder (e.g. username.github.io/test-repo/):
  // the page is found by matching the end of the address against the known page names.
  var pairs = window.SITE_PAGES || [];
  function locate(path) {
    if (/\/$/.test(path)) { path += 'index.html'; }
    if (!/\.html$/.test(path)) { path += '.html'; }
    var best = null;
    pairs.forEach(function (pr) {
      [0, 1].forEach(function (i) {
        var f = pr[i];
        if ((path === f || path.slice(-(f.length + 1)) === '/' + f) && (!best || f.length > best.file.length)) {
          best = { file: f, prefix: path.slice(0, path.length - f.length), other: pr[1 - i] };
        }
      });
    });
    return best;
  }
  var here = locate(location.pathname);
  var sw = document.getElementById('lang-switch');
  if (sw && here) { sw.setAttribute('href', here.prefix + (here.other === 'index.html' ? '' : here.other)); }
  document.querySelectorAll('.nav a[data-nav]').forEach(function (a) {
    var t = locate(a.pathname);
    if (here && t && t.file === here.file) { a.setAttribute('aria-current', 'page'); }
  });

  // ---- CV side menu: highlight the section being read -------------------------------------------
  (function () {
    var links = Array.prototype.slice.call(document.querySelectorAll('.side .jump a[href^="#cv-"]'));
    if (!links.length || !('IntersectionObserver' in window)) { return; }
    var heads = links.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
    function mark(id) {
      links.forEach(function (a) {
        if (a.getAttribute('href') === '#' + id) { a.setAttribute('aria-current', 'true'); } else { a.removeAttribute('aria-current'); }
      });
    }
    function update() {
      var current = heads[0];
      heads.forEach(function (h) { if (h && h.getBoundingClientRect().top <= 140) { current = h; } });
      if (current) { mark(current.id); }
    }
    window.addEventListener('scroll', update, { passive: true });
    update();
  })();

  // ---- filters (publications, projects) -------------------------------------------------------
  document.querySelectorAll('[data-filter-root]').forEach(function (root) {
    var name = root.getAttribute('data-filter-root');
    var list = document.querySelector('[data-filter-list="' + name + '"]');
    if (!list) { return; }
    var items = Array.prototype.slice.call(list.querySelectorAll('[data-type],[data-cat]'));
    var count = document.querySelector('.count');
    var empty = document.querySelector('.empty');
    var state = {};
    function matches(el, group, val) {
      if (val === '*') { return true; }
      var attr = group === 'type' ? 'data-type' : group === 'lang' ? 'data-lang' : 'data-cat';
      var raw = el.getAttribute(attr) || '';
      if (group === 'type') { return raw === val; }  // type names can hold a space, e.g. "Book Chapter"
      return raw.split(' ').indexOf(val) > -1;
    }
    function apply() {
      var shown = 0;
      items.forEach(function (el) {
        var ok = Object.keys(state).every(function (g) { return matches(el, g, state[g]); });
        el.hidden = !ok;
        if (ok) { shown++; }
      });
      list.querySelectorAll('.year-group').forEach(function (sec) {
        sec.hidden = !sec.querySelector('.pub:not([hidden])');
      });
      if (count) {
        var tpl = count.getAttribute('data-count-tpl');
        if (tpl) { count.textContent = tpl.replace('{a}', shown).replace('{b}', count.getAttribute('data-total')); }
      }
      if (empty) { empty.hidden = shown !== 0; }
    }
    root.addEventListener('click', function (ev) {
      var b = ev.target.closest('.chip');
      if (!b) { return; }
      var g = b.getAttribute('data-group');
      state[g] = b.getAttribute('data-value');
      root.querySelectorAll('.chip[data-group="' + g + '"]').forEach(function (c) { c.setAttribute('aria-pressed', c === b ? 'true' : 'false'); });
      apply();
    });
  });

  // ---- abstracts -------------------------------------------------------------------------------
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('.btn-abs');
    if (!b) { return; }
    var panel = document.getElementById(b.getAttribute('aria-controls'));
    var open = b.getAttribute('aria-expanded') === 'true';
    b.setAttribute('aria-expanded', open ? 'false' : 'true');
    panel.hidden = open;
    b.querySelector('.lbl').textContent = b.getAttribute(open ? 'data-label-closed' : 'data-label-open');
    b.querySelector('.chev').textContent = open ? '▾' : '▴';
  });

  // ---- citation network --------------------------------------------------------------------------
  var dataEl = document.getElementById('net-data');
  if (dataEl) {
    var D = JSON.parse(dataEl.textContent);
    var T = D.t;
    var $ = function (id) { return document.getElementById(id); };
    var net = $('net'), view = $('net-view'), tip = $('net-tip');
    var hubEls = Array.prototype.slice.call(net.querySelectorAll('.hub'));
    var citEls = Array.prototype.slice.call(net.querySelectorAll('.cit'));
    var lines = Array.prototype.slice.call(net.querySelectorAll('line, polygon'));
    var nodes = hubEls.concat(citEls);
    var sel = '', peek = '', query = '';
    var matchH = {}, matchC = {};
    var layer = true;
    function hubOn(i) { return layer || !D.hubs[i].x; }
    function citOn(i) { return layer || D.cits[i].kind !== 'ref'; }

    function keyOf(el) { return el.getAttribute('data-id'); }
    function neighbours(key) {
      var on = { h: {}, c: {} };
      if (!key) { return on; }
      var kind = key.charAt(0), idx = parseInt(key.slice(1), 10);
      on[kind][idx] = true;
      D.edges.forEach(function (e) {
        if (kind === 'h' && e[0] === idx) { on.c[e[1]] = true; }
        if (kind === 'c' && e[1] === idx) { on.h[e[0]] = true; }
      });
      if (kind === 'h' && layer) {
        D.hedges.forEach(function (e) {
          if (e[0] === idx) { on.h[e[1]] = true; }
          if (e[1] === idx) { on.h[e[0]] = true; }
        });
      }
      return on;
    }

    // colours, dimming and pressed state for the current selection / hover / search
    function paint() {
      var key = peek || sel;
      var on = neighbours(key);
      var active = key !== '';
      var searching = query !== '' && !active;
      var kind = key.charAt(0), idx = parseInt(key.slice(1), 10);
      net.classList.toggle('has-sel', active || searching);
      hubEls.forEach(function (el, i) {
        var lit = active ? !!on.h[i] : (searching ? !!matchH[i] : true);
        el.classList.toggle('dim', !lit);
        el.classList.toggle('match', searching && !!matchH[i]);
        el.setAttribute('aria-pressed', sel === 'h' + i ? 'true' : 'false');
      });
      citEls.forEach(function (el, i) {
        var lit = active ? !!on.c[i] : (searching ? !!matchC[i] : true);
        el.classList.toggle('dim', !lit);
        el.classList.toggle('match', searching && !!matchC[i]);
        el.setAttribute('aria-pressed', sel === 'c' + i ? 'true' : 'false');
      });
      lines.forEach(function (ln) {
        var h = +ln.getAttribute('data-h'), c = +ln.getAttribute('data-c'), h2 = +ln.getAttribute('data-h2');
        var lit = active ? ((kind === 'h' && (h === idx || h2 === idx)) || (kind === 'c' && c === idx))
                         : (searching && (!!matchH[h] || (c > -1 && !!matchC[c]) || (h2 > -1 && !!matchH[h2])));
        ln.classList.toggle('on', (active || searching) && lit);
        ln.classList.toggle('dim', (active || searching) && !lit);
      });
    }

    function item(label, title, onClick) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'p-item';
      var l = document.createElement('b'); l.textContent = label;
      var t = document.createElement('span'); t.textContent = title;
      b.appendChild(l); b.appendChild(t);
      b.addEventListener('click', onClick);
      return b;
    }
    function panel() {
      if (!$('p-kind')) { $('net-hint').textContent = sel ? T.hint_sel : T.hint; return; }
      var kind = sel.charAt(0), idx = parseInt(sel.slice(1), 10);
      var selH = kind === 'h' ? idx : -1, selC = kind === 'c' ? idx : -1;
      $('net-hint').textContent = sel ? T.hint_sel : T.hint;
      var list = $('p-list'); list.textContent = '';
      var link = $('p-link'); link.hidden = true;
      var cur = list, nsec = 0;
      function sub(text) { var d = document.createElement('details'); d.className = 'p-sec'; d.open = true; nsec++; var s = document.createElement('summary'); s.textContent = text; d.appendChild(s); list.appendChild(d); cur = d; }
      function plain(r) {
        var d = document.createElement('div'); d.className = 'p-ref';
        var l = document.createElement('b'); l.textContent = r.label;
        var t = r.href ? document.createElement('a') : document.createElement('span');
        t.textContent = r.title; if (r.href) { t.href = r.href; }
        d.appendChild(l); d.appendChild(t); return d;
      }
      $('p-list-h').textContent = '';
      if (selH >= 0) {
        var h = D.hubs[selH];
        $('p-kind').textContent = T.kind_paper;
        $('p-title').textContent = h.title;
        $('p-meta').textContent = h.meta;
        var all = D.cits.map(function (c, i) { return { c: c, i: i }; }).filter(function (o) { return o.c.hubs.indexOf(selH) > -1 && citOn(o.i); });
        var citing = all.filter(function (o) { return o.c.kind === 'cit'; }), shared = all.filter(function (o) { return o.c.kind === 'ref'; });
        if (citing.length) { sub(T.list_cit.replace('{n}', citing.length)); citing.forEach(function (o) { cur.appendChild(item(o.c.label, o.c.title, function () { setSel('c' + o.i); })); }); }
        if (layer) {
          var cites = [], by = [];
          D.hedges.forEach(function (e) { if (e[0] === selH) { cites.push(e[1]); } if (e[1] === selH) { by.push(e[0]); } });
          if (cites.length) { sub(T.list_cites); cites.forEach(function (hi) { cur.appendChild(item(D.hubs[hi].short, D.hubs[hi].title, function () { setSel('h' + hi); })); }); }
          if (by.length) { sub(T.list_citedby); by.forEach(function (hi) { cur.appendChild(item(D.hubs[hi].short, D.hubs[hi].title, function () { setSel('h' + hi); })); }); }
          if (shared.length) { sub(T.list_ref.replace('{n}', shared.length)); shared.forEach(function (o) { cur.appendChild(item(o.c.label, o.c.title, function () { setSel('c' + o.i); })); }); }
          if (h.refs.length) { sub(T.list_other.replace('{n}', h.refs.length)); h.refs.forEach(function (r) { cur.appendChild(plain(r)); }); }
        }
      } else if (selC >= 0) {
        var c = D.cits[selC];
        $('p-kind').textContent = c.kind === 'ref' ? T.kind_ref : T.kind_cit;
        $('p-title').textContent = c.title;
        $('p-meta').textContent = c.label;
        if (c.href) { link.href = c.href; link.textContent = T.open_work; link.hidden = false; }
        sub(c.kind === 'ref' ? T.list_refby : T.list_papers);
        c.hubs.forEach(function (hi) { cur.appendChild(item(D.hubs[hi].short, D.hubs[hi].title, function () { setSel('h' + hi); })); });
      } else {
        $('p-kind').textContent = T.kind_none;
        $('p-title').textContent = T.none_title;
        $('p-meta').textContent = T.none_meta;
        sub(T.list_mine);
        D.hubs.forEach(function (hb, i) { if (hubOn(i)) { cur.appendChild(item(hb.short, hb.meta, function () { setSel('h' + i); })); } });
      }
    }
    function render() { paint(); panel(); refreshTip(); }
    function setSel(next) { sel = next; render(); if (next) { var pn = document.querySelector('.net-panel'); var r = pn ? pn.getBoundingClientRect() : null; if (r && r.top > window.innerHeight - 120) { pn.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } } }

    // ---- small label next to the node under the pointer or keyboard focus ----------------------
    function nodeText(el) {
      var key = keyOf(el), i = parseInt(key.slice(1), 10);
      if (key.charAt(0) === 'h' && !D.hubs[i].x && D.hubs[i].href) { var hh = D.hubs[i]; return hh.title + (hh.meta ? ' · ' + hh.meta.split(' · ')[0] : '') + (sel === key && !peek ? ' — ' + T.open_hint : ''); }
      if (key.charAt(0) === 'h') { var h = D.hubs[i]; return h.short + (h.meta ? ' · ' + h.meta.split(' · ')[0] : ''); }
      var c = D.cits[i]; return c.label + ' — ' + (c.title.length > 110 ? c.title.slice(0, 107) + '…' : c.title);
    }
    function showTip(el) {
      tip.textContent = nodeText(el);
      tip.hidden = false;
      var nr = net.getBoundingClientRect(), er = el.getBoundingClientRect();
      var w = tip.offsetWidth, h = tip.offsetHeight;
      var x = er.left + er.width / 2 - nr.left - w / 2;
      x = Math.max(6, Math.min(nr.width - w - 6, x));
      var y = er.bottom - nr.top + 6;
      if (el.classList.contains('hub')) { y = er.bottom - nr.top + 26; }
      if (y + h > nr.height - 4) { y = er.top - nr.top - h - 6; }
      tip.style.left = x + 'px';
      tip.style.top = Math.max(4, y) + 'px';
    }
    function hideTip() { tip.hidden = true; }
    function refreshTip() { var cur2 = peek || sel; if (!cur2) { hideTip(); return; } var el2 = net.querySelector('[data-id="' + cur2 + '"]'); if (el2) { showTip(el2); } }

    // ---- keyboard: one tab stop, arrow keys move to the nearest node in that direction -----------
    var cur = hubEls[0];
    function setCur(el) { cur = el; nodes.forEach(function (n) { n.setAttribute('tabindex', n === el ? '0' : '-1'); }); }
    function center(el) { var r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
    function nearest(from, dir) {
      var f = center(from), best = null, bestScore = Infinity;
      nodes.forEach(function (n) {
        if (n === from || n.offsetParent === null) { return; }
        var c = center(n), dx = c.x - f.x, dy = c.y - f.y, along, across;
        if (dir === 'ArrowRight') { along = dx; across = dy; }
        else if (dir === 'ArrowLeft') { along = -dx; across = dy; }
        else if (dir === 'ArrowDown') { along = dy; across = dx; }
        else { along = -dy; across = dx; }
        if (along <= 1) { return; }
        var score = along + 2 * Math.abs(across);
        if (score < bestScore) { bestScore = score; best = n; }
      });
      return best;
    }
    function clearAll() {
      sel = ''; query = ''; $('net-find').value = ''; matchH = {}; matchC = {};
      $('net-status').textContent = ''; filterList(); render();
    }
    nodes.forEach(function (el) {
      var key = keyOf(el);
      el.addEventListener('click', function () {
        var i = parseInt(key.slice(1), 10), h = key.charAt(0) === 'h' ? D.hubs[i] : null;
        if (sel === key && h && h.href) { window.location.href = h.href; return; }
        setSel(key);
      });
      el.addEventListener('mouseenter', function () { peek = key; paint(); showTip(el); });
      el.addEventListener('mouseleave', function () { peek = ''; paint(); refreshTip(); });
      el.addEventListener('focus', function () { setCur(el); peek = key; paint(); showTip(el); });
      el.addEventListener('blur', function () { peek = ''; paint(); refreshTip(); });
      el.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          var n = nearest(el, e.key);
          if (n) { n.focus(); }
        } else if (e.key === 'Escape') { clearAll(); }
        else if (e.key === 'Home') { e.preventDefault(); hubEls[0].focus(); }
      });
    });
    setCur(hubEls[0]);

    // ---- search ----------------------------------------------------------------------------------
    var findEl = $('net-find');
    var hubText = D.hubs.map(function (h) { return (h.short + ' ' + h.title + ' ' + h.meta).toLowerCase(); });
    var citText = D.cits.map(function (c) { return (c.label + ' ' + c.title).toLowerCase(); });
    function filterList() {}
    findEl.addEventListener('input', function () {
      query = findEl.value.trim().toLowerCase();
      matchH = {}; matchC = {};
      var n = 0;
      if (query) {
        hubText.forEach(function (t, i) { if (hubOn(i) && t.indexOf(query) > -1) { matchH[i] = true; n++; } });
        citText.forEach(function (t, i) { if (citOn(i) && t.indexOf(query) > -1) { matchC[i] = true; n++; } });
        $('net-status').textContent = n ? T.matches.replace('{n}', n) : T.no_match;
      } else { $('net-status').textContent = ''; }
      filterList();
      paint();
    });
    findEl.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { clearAll(); }
      else if (e.key === 'Enter' && query) {
        var first = null, i;
        for (i = 0; i < D.hubs.length && !first; i++) { if (matchH[i]) { first = 'h' + i; } }
        for (i = 0; i < D.cits.length && !first; i++) { if (matchC[i]) { first = 'c' + i; } }
        if (first) { sel = first; render(); }
      }
    });

    $('net-clear').addEventListener('click', clearAll);
    if ($('net-refs')) { $('net-refs').addEventListener('click', function () {
      layer = !layer;
      this.setAttribute('aria-pressed', layer ? 'true' : 'false');
      net.classList.toggle('no-refs', !layer);
      view.classList.toggle('no-refs', !layer);
      if (!layer && document.activeElement && document.activeElement.offsetParent === null) { hubEls[0].focus(); }
      clearAll();
    }); }
    // a click on empty space inside the network (not on a node) clears the selection
    net.addEventListener('click', function (e) { if (!e.target.closest('.hub, .cit')) { sel = ''; render(); } });
    view.addEventListener('keydown', function (e) { if (e.key === 'Escape' && e.target.tagName !== 'INPUT') { clearAll(); } });
    render();
  }
})();

(function () {
  var f = document.querySelector('.site-footer');
  if (!f) { return; }
  function pad() { document.body.style.paddingBottom = getComputedStyle(f).position === 'fixed' ? f.offsetHeight + 'px' : ''; }
  pad(); window.addEventListener('resize', pad); window.addEventListener('load', pad);
})();
