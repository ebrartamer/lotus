/* Lotus · tiny runtime for the site's design templates.
 * Renders <template data-dc="Name"> with the matching component class registered in LotusDC.define().
 * Supports: {{path}} in text and attributes, <sc-for list as>, <sc-raw-*> (table tags),
 * sc-camel-on-click, sc-camel-view-box, and <dc-import name ...props> (rendered in a shadow root).
 * Re-renders patch the existing DOM in place, so colour transitions run and open <details> stay open.
 * Motion (soft colour changes, fade on changed text/images, scroll reveal, hover lift) is off when the
 * visitor prefers reduced motion.
 */
(function () {
  var defs = {};
  var STORE_KEY = 'lotus-character';
  var CHARS = ['pixi', 'mia', 'nova', 'flora'];
  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var MOTION_CSS =
    '@keyframes dcFade{from{opacity:0;translate:0 6px}to{opacity:1;translate:0 0}}' +
    '@keyframes dcFloat{0%,100%{translate:0 0}50%{translate:0 -8px}}' +
    '@media (prefers-reduced-motion: no-preference){' +
      '*,*::before,*::after{transition:background-color .5s ease,border-color .5s ease,color .5s ease,box-shadow .25s ease}' +
      '.press{transition:transform .12s ease,filter .12s ease,background-color .5s ease,border-color .5s ease,color .5s ease}' +
      '.dc-fade{animation:dcFade .5s ease both}' +
      '.dc-reveal{opacity:0;translate:0 18px;transition:opacity .7s ease,translate .7s cubic-bezier(.2,.7,.2,1),background-color .5s ease,border-color .5s ease,color .5s ease}' +
      '.dc-reveal.dc-in{opacity:1;translate:0 0}' +
      '.dc-lift{transition:opacity .7s ease,translate .3s ease,box-shadow .3s ease,background-color .5s ease,border-color .5s ease,color .5s ease}' +
      '.dc-lift.dc-in:hover{translate:0 -4px;box-shadow:0 24px 36px -26px rgba(43,36,48,.45)}' +
      '[data-anim="float"]{animation:dcFloat 6s ease-in-out infinite}' +
      'details[open]>:not(summary){animation:dcFade .35s ease both}' +
    '}';

  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (patch) {
    Object.assign(this.state, patch);
    if (patch && patch.ch && CHARS.indexOf(patch.ch) >= 0) {
      try { localStorage.setItem(STORE_KEY, patch.ch); } catch (e) {}
    }
    if (this.__rerender) this.__rerender();
  };
  DCLogic.prototype.renderVals = function () { return {}; };
  DCLogic.reducedMotion = REDUCED;
  window.DCLogic = DCLogic;

  function lookup(scope, path) {
    var parts = path.trim().split('.');
    var v = scope;
    for (var i = 0; i < parts.length; i++) {
      if (v == null) return undefined;
      v = v[parts[i]];
    }
    return v;
  }
  var RX = /\{\{\s*([\w.$]+)\s*\}\}/g;
  function interp(str, scope) {
    return str.replace(RX, function (_, p) { var v = lookup(scope, p); return v == null ? '' : String(v); });
  }
  function single(str) { var m = /^\s*\{\{\s*([\w.$]+)\s*\}\}\s*$/.exec(str); return m ? m[1] : null; }

  /* ---------- template → nodes ---------- */
  function expand(node, scope) {
    if (node.nodeType === 3) {
      return [document.createTextNode(node.nodeValue.indexOf('{{') >= 0 ? interp(node.nodeValue, scope) : node.nodeValue)];
    }
    if (node.nodeType !== 1) return [];
    var tag = node.localName;

    if (tag === 'sc-for') {
      var list = lookup(scope, single(node.getAttribute('list')) || '') || [];
      var as = node.getAttribute('as');
      var out = [];
      list.forEach(function (item, i) {
        var s = Object.create(scope); s[as] = item; s.$index = i;
        node.childNodes.forEach(function (c) { out = out.concat(expand(c, s)); });
      });
      return out;
    }

    if (tag === 'dc-import') {
      var host = document.createElement('div');
      host.setAttribute('data-dc-import', node.getAttribute('name'));
      var props = {};
      Array.prototype.forEach.call(node.attributes, function (a) {
        if (a.name === 'name' || a.name.indexOf('hint-') === 0) return;
        props[a.name] = interp(a.value, scope);
      });
      host.__dcProps = props;
      return [host];
    }

    var el;
    if (tag.indexOf('sc-raw-') === 0) el = document.createElement(tag.slice(7));
    else if (node.namespaceURI === 'http://www.w3.org/2000/svg') el = document.createElementNS(node.namespaceURI, node.tagName);
    else el = document.createElement(tag);

    Array.prototype.forEach.call(node.attributes, function (a) {
      var n = a.name, v = a.value;
      if (n.indexOf('hint-') === 0) return;
      if (n === 'sc-camel-on-click') {
        var fn = lookup(scope, single(v) || '');
        if (typeof fn === 'function') {
          el.__dcClick = fn;
          el.addEventListener('click', function (e) { if (el.__dcClick) el.__dcClick(e); });
        }
        return;
      }
      if (n === 'sc-camel-view-box') { el.setAttribute('viewBox', interp(v, scope)); return; }
      el.setAttribute(n, v.indexOf('{{') >= 0 ? interp(v, scope) : v);
    });
    node.childNodes.forEach(function (c) { expand(c, scope).forEach(function (k) { el.appendChild(k); }); });
    return [el];
  }

  /* ---------- in-place patching ---------- */
  function fade(el) {
    if (REDUCED || !el || !el.classList) return;
    el.classList.remove('dc-fade');
    void el.offsetWidth;
    el.classList.add('dc-fade');
  }
  function sameKind(a, b) {
    if (a.nodeType !== b.nodeType) return false;
    if (a.nodeType !== 1) return true;
    if (a.localName !== b.localName || a.namespaceURI !== b.namespaceURI) return false;
    return a.getAttribute('data-dc-import') === b.getAttribute('data-dc-import');
  }
  function syncAttrs(oldEl, newEl) {
    Array.prototype.slice.call(oldEl.attributes).forEach(function (a) {
      if (newEl.hasAttribute(a.name)) return;
      if (a.name === 'open' && oldEl.localName === 'details') return; // keep the visitor's open answers
      if (a.name === 'class') return;
      if (a.name === 'style' && oldEl.classList && oldEl.classList.contains('dc-reveal')) return;
      oldEl.removeAttribute(a.name);
    });
    Array.prototype.forEach.call(newEl.attributes, function (a) {
      if (a.name === 'class') {
        var keep = Array.prototype.filter.call(oldEl.classList, function (c) { return c.indexOf('dc-') === 0; });
        var next = (a.value + ' ' + keep.join(' ')).trim();
        if (oldEl.getAttribute('class') !== next) oldEl.setAttribute('class', next);
        return;
      }
      if (a.name === 'style') {
        var delay = oldEl.style && oldEl.style.transitionDelay;
        if (oldEl.getAttribute('style') !== a.value) {
          oldEl.setAttribute('style', a.value);
          if (delay) oldEl.style.transitionDelay = delay;
        }
        return;
      }
      if (oldEl.getAttribute(a.name) !== a.value) {
        oldEl.setAttribute(a.name, a.value);
        if (a.name === 'src' && oldEl.localName === 'img') fade(oldEl);
      }
    });
  }
  function patchNode(oldN, newN) {
    if (oldN.nodeType === 3) {
      if (oldN.nodeValue !== newN.nodeValue) {
        oldN.nodeValue = newN.nodeValue;
        if (newN.nodeValue.trim()) fade(oldN.parentNode);
      }
      return;
    }
    if (oldN.hasAttribute && oldN.hasAttribute('data-dc-import')) {
      if (JSON.stringify(oldN.__dcProps) !== JSON.stringify(newN.__dcProps)) {
        oldN.__dcProps = newN.__dcProps;
        if (oldN.__dcUpdate) oldN.__dcUpdate(newN.__dcProps);
      }
      return;
    }
    syncAttrs(oldN, newN);
    oldN.__dcClick = newN.__dcClick;
    patchChildren(oldN, newN);
  }
  function patchChildren(oldP, newP) {
    var news = Array.prototype.slice.call(newP.childNodes);
    for (var i = 0; i < news.length; i++) {
      var o = oldP.childNodes[i];
      var n = news[i];
      if (!o) { oldP.appendChild(n); mountImports(n); continue; }
      if (sameKind(o, n)) patchNode(o, n);
      else { oldP.replaceChild(n, o); mountImports(n); }
    }
    while (oldP.childNodes.length > news.length) oldP.removeChild(oldP.lastChild);
  }
  function mountImports(root) {
    if (!root || root.nodeType !== 1) return;
    var hosts = root.hasAttribute('data-dc-import') ? [root] : Array.prototype.slice.call(root.querySelectorAll('[data-dc-import]'));
    hosts.forEach(function (h) { if (!h.shadowRoot) mount(h, h.getAttribute('data-dc-import'), h.__dcProps, true); });
  }

  /* ---------- scroll reveal ---------- */
  var io = null;
  function reveal(root) {
    if (REDUCED || !('IntersectionObserver' in window)) return;
    if (!io) {
      io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting) { e.target.classList.add('dc-in'); io.unobserve(e.target); }
        });
      }, { threshold: 0.05, rootMargin: '0px 0px -40px 0px' });
    }
    root.querySelectorAll('h1, h2, article, figure, details, table').forEach(function (el) {
      if (el.classList.contains('dc-reveal')) return;
      if (el.parentNode.closest && el.parentNode.closest('.dc-reveal')) return; // one fade per block
      el.classList.add('dc-reveal');
      if (el.localName === 'article') el.classList.add('dc-lift');
      var sibs = Array.prototype.filter.call(el.parentNode.children, function (c) { return c.localName === el.localName; });
      var idx = Math.min(sibs.indexOf(el), 5);
      if (idx > 0) el.style.transitionDelay = (idx * 70) + 'ms';
      io.observe(el);
    });
  }

  /* ---------- mounting ---------- */
  function mount(target, name, props, shadow) {
    var def = defs[name];
    if (!def) { console.error('[lotus-dc] missing component', name); return null; }
    var Comp = def.cls || DCLogic;
    var inst = new Comp(props || {});
    var root = shadow ? target.attachShadow({ mode: 'open' }) : target;
    var first = true;
    function build() {
      var vals = inst.renderVals();
      var frag = document.createElement('div');
      if (shadow) {
        var st = document.createElement('style'); st.textContent = (def.css || '') + MOTION_CSS; frag.appendChild(st);
      }
      def.tpl.content.childNodes.forEach(function (c) { expand(c, vals).forEach(function (k) { frag.appendChild(k); }); });
      return frag;
    }
    function render() {
      var frag = build();
      if (first) {
        first = false;
        while (root.firstChild) root.removeChild(root.firstChild);
        while (frag.firstChild) root.appendChild(frag.firstChild);
        Array.prototype.forEach.call(root.childNodes, mountImports);
        if (inst.componentDidMount) inst.componentDidMount(root);
      } else {
        patchChildren(root, frag);
      }
    }
    inst.__rerender = render;
    if (shadow) target.__dcUpdate = function (p) { inst.props = p; render(); };
    render();
    return root;
  }

  window.LotusDC = {
    define: function (name, cls) {
      var tpl = document.querySelector('template[data-dc="' + name + '"]');
      var css = document.querySelector('[data-dc-css="' + name + '"]');
      defs[name] = { tpl: tpl, cls: cls, css: css ? css.textContent : '' };
    },
    mount: function (target, name) {
      var st = document.createElement('style'); st.textContent = MOTION_CSS; document.head.appendChild(st);
      var saved = null;
      try { saved = localStorage.getItem(STORE_KEY); } catch (e) {}
      var props = {};
      if (saved && CHARS.indexOf(saved) >= 0) props.character = saved;
      mount(target, name, props, false);
      reveal(target);
      if (location.hash) {
        var t = document.getElementById(decodeURIComponent(location.hash.slice(1)));
        if (t) t.scrollIntoView();
      }
    }
  };
})();
