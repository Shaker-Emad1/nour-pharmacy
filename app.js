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
    d.el.querySelector('#rst-ok').addEventListener('click', function () {
      S.reset();
      d.close();
      render();
      UI.toast('تمت إعادة البيانات التجريبية', 'ok');
    });
  };

  function boot() {
    S.load();
    document.getElementById('today-label').textContent = S.dateWeekday(new Date());

    document.getElementById('reset-btn').addEventListener('click', function () { window.resetDemoData(); });

    window.addEventListener('hashchange', render);
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
