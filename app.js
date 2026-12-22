/* app.js — التوجيه وتشغيل التطبيق */

(function () {
  'use strict';

  var S = window.Store;
  var UI = window.UI;

  var ROUTES = {
    pos: { title: 'الكاشير', sub: 'بيع سريع بالاسم أو الباركود، والبيع موقوف على أي دواء منتهي الصلاحية', render: function (r) { UI.renderPOS(); } },
    stock: { title: 'المخزون', sub: 'الكميات المتاحة، التكلفة وسعر البيع، والمورد لكل صنف', render: function (r) { window.Views.stock(r); } },
    expiry: { title: 'الصلاحية', sub: 'كل تشغيلة بتاريخ انتهائها، وما ينتهي خلال 90 يومًا', render: function (r) { window.Views.expiry(r); } },
    purchases: { title: 'المشتريات', sub: 'استلام بضاعة من المورد: يرفع الكمية ويسجل التكلفة والتشغيلة', render: function (r) { window.Views.purchases(r); } },
    dashboard: { title: 'لوحة التحكم', sub: 'مبيعات اليوم، الأكثر مبيعًا، وما ينتهي وما يحتاج طلبًا', render: function (r) { window.Views.dashboard(r); } }
  };

  var view = document.getElementById('view');
  var titleEl = document.getElementById('page-title');
  var subEl = document.getElementById('page-sub');

  function currentRoute() {
    var hash = (location.hash || '').replace(/^#\/?/, '').split('?')[0];
    return ROUTES[hash] ? hash : 'pos';
  }

  var nfCount = new Intl.NumberFormat('ar-EG-u-nu-latn', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

  function animateCounts(root) {
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    root.querySelectorAll('[data-count]').forEach(function (el) {
      var raw = el.getAttribute('data-count');
      var target = parseFloat(raw) || 0;
      var dec = (raw.split('.')[1] || '').length;
      var fmt = function (v) {
        return new Intl.NumberFormat('ar-EG-u-nu-latn', { minimumFractionDigits: dec, maximumFractionDigits: dec }).format(v);
      };
      if (reduce || target === 0) { el.textContent = fmt(target); return; }
      var start = null, dur = 850;
      var step = function (t) {
        if (start === null) start = t;
        var p = Math.min(1, (t - start) / dur);
        var e = 1 - Math.pow(1 - p, 3);
        el.textContent = fmt(target * e);
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  function render() {
    var key = currentRoute();
    var route = ROUTES[key];
    titleEl.textContent = route.title;
    subEl.textContent = route.sub;
    document.querySelectorAll('.nav-link').forEach(function (a) {
      a.classList.toggle('is-active', a.getAttribute('data-route') === key);
      if (a.getAttribute('data-route') === key) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    view.innerHTML = '';
    route.render(view);
    animateCounts(view);
    window.scrollTo(0, 0);
    document.title = route.title + ' — ' + S.db.settings.pharmacyName;
  }

  window.resetDemoData = function () {
    var d = UI.dialog('إعادة تعيين البيانات التجريبية',
      '<p>سيتم حذف كل الفواتير والتعديلات التي عملتها في هذا المتصفح، وإرجاع البيانات التجريبية الأصلية.</p>' +
      '<p class="hint">لا يمكن التراجع عن هذه الخطوة.</p>',
      '<button class="btn" type="button" id="rst-cancel">إلغاء</button>' +
      '<button class="btn btn-primary" type="button" id="rst-ok">إعادة التعيين</button>');
    d.el.querySelector('#rst-cancel').addEventListener('click', d.close);
    d.el.querySelector('#rst-ok').addEventListener('click', async function () {
      try {
        await API.reset();
        S.hydrate(await API.state());
      } catch (e) {
        S.reset();
      }
      d.close();
      render();
      UI.toast('تمت إعادة البيانات التجريبية', 'ok');
    });
  };

  var THEMES = ['nour', 'night', 'souq', 'rosha', 'mizan'];

  function applyTheme(name) {
    var t = THEMES.indexOf(name) > -1 ? name : 'nour';
    document.documentElement.setAttribute('data-theme', t);
    var sel = document.getElementById('theme-select');
    if (sel) sel.value = t;
    try { localStorage.setItem('nour-theme', t); } catch (e) { /* التخزين غير متاح */ }
    return t;
  }

  async function boot() {
    S.load();

    // البيانات تأتي من ASP.NET Core API إن كان متاحًا، وإلا نعمل بالبيانات التجريبية محليًا مع تنبيه ظاهر
    var apiOk = false;
    try {
      if (await API.ping()) {
        var state = await API.state();
        S.hydrate(state);
        apiOk = true;
      }
    } catch (e) {
      console.warn('API غير متاح، تشغيل محلي:', e.message);
    }
    document.documentElement.setAttribute('data-backend', apiOk ? 'server' : 'local');
    var banner = document.getElementById('backend-banner');
    if (banner) {
      banner.hidden = apiOk;
      if (!apiOk) banner.textContent = 'قاعدة البيانات غير متصلة الآن — بتشتغل على بيانات تجريبية في المتصفح، وأي بيع مش هيتحفظ على السيرفر.';
    }

    var param = new URLSearchParams(location.search).get('theme');
    var stored = null;
    try { stored = localStorage.getItem('nour-theme'); } catch (e) { stored = null; }
    applyTheme(param || stored || 'nour');
    var sel = document.getElementById('theme-select');
    if (sel) sel.addEventListener('change', function () { applyTheme(sel.value); render(); });
    document.getElementById('today-label').textContent = S.dateWeekday(new Date());

    document.getElementById('reset-btn').addEventListener('click', function () { window.resetDemoData(); });

    window.addEventListener('hashchange', render);
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
