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
    var net = document.getElementById('net');
    var sel = '';
    var hubEls = net.querySelectorAll('.hub');
    var citEls = net.querySelectorAll('.cit');
    var lines = net.querySelectorAll('line');
    var $ = function (id) { return document.getElementById(id); };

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
    function setSel(next) { sel = (sel === next) ? '' : next; render(); }
    function render() {
      var kind = sel.charAt(0);
      var idx = parseInt(sel.slice(1), 10);
      var selH = kind === 'h' ? idx : -1;
      var selC = kind === 'c' ? idx : -1;
      var hubOn = {}, citOn = {};
      D.edges.forEach(function (e) {
        if (selH === e[0] || selC === e[1]) { hubOn[e[0]] = true; citOn[e[1]] = true; }
      });
      net.classList.toggle('has-sel', sel !== '');
      hubEls.forEach(function (el, i) {
        el.setAttribute('aria-pressed', selH === i ? 'true' : 'false');
        el.classList.toggle('dim', sel !== '' && !hubOn[i]);
      });
      citEls.forEach(function (el, i) {
        el.setAttribute('aria-pressed', selC === i ? 'true' : 'false');
        el.classList.toggle('dim', sel !== '' && !citOn[i]);
      });
      lines.forEach(function (ln) {
        var on = selH === +ln.getAttribute('data-h') || selC === +ln.getAttribute('data-c');
        ln.classList.toggle('on', sel !== '' && on);
        ln.classList.toggle('dim', sel !== '' && !on);
      });
      $('net-hint').textContent = sel ? T.hint_sel : T.hint;
      var list = $('p-list'); list.textContent = '';
      var link = $('p-link'); link.hidden = true;
      if (selH >= 0) {
        var h = D.hubs[selH];
        $('p-kind').textContent = T.kind_paper;
        $('p-title').textContent = h.title;
        $('p-meta').textContent = h.meta + ' · ' + (h.z ? T.linked : T.openalex).replace('{n}', h.count);
        var rel = D.cits.map(function (c, i) { return { c: c, i: i }; }).filter(function (o) { return o.c.hubs.indexOf(selH) > -1; });
        $('p-list-h').textContent = T.list_cit.replace('{n}', rel.length);
        rel.forEach(function (o) { list.appendChild(item(o.c.label, o.c.title, function () { setSel('c' + o.i); })); });
      } else if (selC >= 0) {
        var c = D.cits[selC];
        $('p-kind').textContent = T.kind_cit;
        $('p-title').textContent = c.title;
        $('p-meta').textContent = c.label;
        if (c.href) { link.href = c.href; link.textContent = T.open_work; link.hidden = false; }
        $('p-list-h').textContent = T.list_papers;
        c.hubs.forEach(function (hi) { list.appendChild(item(D.hubs[hi].short, D.hubs[hi].title, function () { setSel('h' + hi); })); });
      } else {
        $('p-kind').textContent = T.kind_none;
        $('p-title').textContent = T.none_title;
        $('p-meta').textContent = T.none_meta;
        $('p-list-h').textContent = T.list_mine;
        D.hubs.forEach(function (hb, i) { list.appendChild(item(hb.short, hb.count + ' ' + (hb.z ? T.cit_unit_z : T.cit_unit), function () { setSel('h' + i); })); });
      }
    }
    hubEls.forEach(function (el, i) { el.addEventListener('click', function () { setSel('h' + i); }); });
    citEls.forEach(function (el, i) { el.addEventListener('click', function () { setSel('c' + i); }); });
    $('net-clear').addEventListener('click', function () { sel = ''; render(); });
    render();
  }
})();
