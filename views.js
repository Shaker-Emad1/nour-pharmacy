/* views.js — لوحة التحكم والمخزون */

window.Views = (function () {
  'use strict';

  var S = window.Store;
  var esc = window.UI.esc;

  function statCard(label, num, unit, sub, alert) {
    return '<div class="card stat' + (alert ? ' is-alert' : '') + '">' +
      '<div class="label">' + esc(label) + '</div>' +
      '<div class="value"><span class="n num">' + num + '</span>' + (unit ? '<small>' + esc(unit) + '</small>' : '') + '</div>' +
      (sub ? '<div class="sub">' + esc(sub) + '</div>' : '') + '</div>';
  }

  /* ---------------- لوحة التحكم ---------------- */

  function dashboard(root) {
    var now = new Date();
    var today = S.todaySales(now);
    var takings = S.sumTotal(today);
    var low = S.lowStock(now);
    var soon = S.expiringBatches(90, now);
    var expired = S.expiredBatches(now);
    var top = S.topSellers(today, 5);
    var rxToday = S.prescriptionsOn(today);
    var maxQty = top.length ? top[0].qty : 1;
    var recent = S.db.sales.slice().sort(function (a, b) { return new Date(b.at) - new Date(a.at); }).slice(0, 6);
    var soonValue = soon.reduce(function (s, b) { return s + b.value; }, 0);

    var stats = '<div class="stats">' +
      statCard('مبيعات اليوم', S.moneyShort(takings), 'جنيه', S.int(today.length) + ' فاتورة اليوم') +
      statCard('متوسط الفاتورة', S.moneyShort(today.length ? takings / today.length : 0), 'جنيه', 'على فواتير اليوم') +
      statCard('أصناف تحتاج طلب', S.int(low.length), 'صنف', 'تحت حد الطلب أو غير متوفرة') +
      statCard('تنتهي خلال 90 يوم', S.int(soon.length), 'تشغيلة', 'بقيمة ' + S.money(soonValue), soon.length > 0) +
      '</div>';

    var cardTop = '<section class="card"><div class="card-head"><h2>الأكثر مبيعًا اليوم</h2>' +
      '<span class="muted">' + S.int(today.length) + ' فاتورة</span></div><div class="card-body">' +
      (top.length
        ? '<div class="bars">' + top.map(function (t) {
            return '<div class="bar-row"><div class="bar-meta"><div class="name">' + esc(t.name) + '</div>' +
              '<div class="bar-track"><div class="bar-fill" style="width:' + Math.round(t.qty / maxQty * 100) + '%"></div></div></div>' +
              '<div class="bar-value num">' + S.int(t.qty) + ' قطعة</div></div>';
          }).join('') + '</div>'
        : '<div class="empty">لا توجد مبيعات اليوم بعد.</div>') +
      '</div></section>';

    var cardSoon = '<section class="card"><div class="card-head"><h2>تنتهي قريبًا</h2>' +
      '<a class="btn btn-ghost btn-sm" href="#/expiry">كل التشغيلات</a></div><div class="card-body">' +
      (soon.length
        ? '<div class="mini-list">' + soon.slice(0, 5).map(function (b) {
            return '<div class="mini-row"><div class="mini-main"><div class="name">' + esc(b.name) + '</div>' +
              '<div class="sub">تشغيلة ' + esc(b.batchNo) + ' · ' + S.int(b.qty) + ' عبوة</div></div>' +
              '<div class="mini-side"><span class="chip ' + (b.daysLeft <= 30 ? 'chip-danger' : 'chip-warn') + '">' +
              'باقي ' + S.int(b.daysLeft) + ' يوم</span>' +
              '<span class="num muted">' + S.monthLabel(b.expiry) + '</span></div></div>';
          }).join('') + '</div>'
        : '<div class="empty">لا شيء ينتهي خلال 90 يومًا.</div>') +
      '</div></section>';

    var cardReorder = '<section class="card"><div class="card-head"><h2>يحتاج إعادة طلب</h2>' +
      '<a class="btn btn-ghost btn-sm" href="#/stock">المخزون</a></div><div class="card-body">' +
      (low.length
        ? '<div class="mini-list">' + low.slice(0, 5).map(function (x) {
            return '<div class="mini-row"><div class="mini-main"><div class="name">' + esc(x.med.nameAr) + '</div>' +
              '<div class="sub">' + esc(S.supplierName(x.med.supplierId)) + ' · حد الطلب ' + S.int(x.med.minQty) + '</div></div>' +
              '<div class="mini-side"><span class="chip ' + S.statusClass(x.status) + '">' + S.statusLabel(x.status) + '</span>' +
              '<span class="num">' + S.int(x.sellable) + '</span></div></div>';
          }).join('') + '</div>'
        : '<div class="empty">كل الأصناف فوق حد الطلب.</div>') +
      '</div></section>';

    var cardInvoices = '<section class="card"><div class="card-head"><h2>آخر الفواتير</h2>' +
      '<span class="muted">اليوم ويوم أمس</span></div><div class="card-body">' +
      (recent.length
        ? '<div class="lrows">' + recent.map(function (s) {
            return '<div class="lrow invoice">' +
              '<div class="cell hide-sm"><span class="v num">#' + S.int(s.no) + '</span></div>' +
              '<div class="l-main"><div class="t">' + S.dateLong(s.at) + ' — ' + S.timeLabel(s.at) + '</div>' +
              '<div class="s">' + esc(s.items.map(function (i) { return i.name; }).join('، ')) +
              (s.prescription ? ' · روشتة' : '') + '</div></div>' +
              '<div class="cell"><span class="k">الإجمالي</span><span class="v num">' + S.money(s.total) + '</span></div>' +
              '<div class="end"><button class="btn btn-ghost btn-sm" type="button" data-receipt="' + esc(s.id) + '">عرض</button></div>' +
              '</div>';
          }).join('') + '</div>'
        : '<div class="empty">لا توجد فواتير بعد.</div>') +
      '</div></section>';

    var cardRx = '<section class="card"><div class="card-head"><h2>روشتات اليوم</h2>' +
      '<span class="muted num">' + S.int(rxToday.length) + '</span></div><div class="card-body">' +
      (rxToday.length
        ? '<div class="mini-list">' + rxToday.map(function (s) {
            return '<div class="mini-row"><div class="mini-main"><div class="name">' + esc(s.prescription.doctor || 'بدون اسم طبيب') + '</div>' +
              '<div class="sub">' + esc(s.prescription.patient || 'بدون رقم مريض') +
              (s.prescription.note ? ' · ' + esc(s.prescription.note) : '') + '</div></div>' +
              '<div class="mini-side"><span class="num muted">#' + S.int(s.no) + '</span>' +
              '<button class="btn btn-ghost btn-sm" type="button" data-receipt="' + esc(s.id) + '">عرض</button></div></div>';
          }).join('') + '</div>'
        : '<div class="empty">لا توجد روشتات مسجلة اليوم.</div>') +
      '</div></section>';

    var hero = '<section class="hero">' +
      '<img class="hero-img" src="hero.jpg" alt="رفوف أدوية بإضاءة دافئة في صيدلية">' +
      '<div class="hero-in">' +
        '<p class="hero-kicker">صيدلية النور · فرع الجيزة</p>' +
        '<h2 class="hero-title">النهارده في الصيدلية</h2>' +
        '<div class="hero-nums">' +
          '<div><span class="hero-n" data-count="' + takings.toFixed(2) + '">0</span><span class="hero-u">جنيه مبيعات</span></div>' +
          '<div><span class="hero-n" data-count="' + today.length + '">0</span><span class="hero-u">فاتورة</span></div>' +
          '<div><span class="hero-n" data-count="' + soon.length + '">0</span><span class="hero-u">تشغيلة تنتهي خلال 90 يوم</span></div>' +
        '</div>' +
      '</div></section>';

    root.innerHTML = hero + stats +
      '<div class="dash-grid"><div class="dash-col">' + cardTop + cardInvoices + '</div>' +
      '<div class="dash-col">' + cardSoon + cardReorder + cardRx + '</div></div>' +
      '<div class="page-foot"><p class="hint">نسخة تجريبية: الأصناف والأسعار والموردون والمرضى بيانات توضيحية، وكل التغييرات محفوظة في متصفح هذا الجهاز فقط' +
      (expired.length ? ' — ويوجد ' + S.int(expired.length) + ' تشغيلة منتهية موقوفة عن البيع.' : '.') + '</p>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-reset>إعادة تعيين البيانات التجريبية</button></div>';

    root.querySelectorAll('[data-receipt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var sale = S.db.sales.filter(function (s) { return s.id === btn.getAttribute('data-receipt'); })[0];
        if (sale) window.UI.showReceipt(sale, false);
      });
    });
    var resetBtn = root.querySelector('[data-reset]');
    if (resetBtn) resetBtn.addEventListener('click', function () { window.resetDemoData(); });
  }

  /* ---------------- المخزون ---------------- */

  var stockFilter = 'all';
  var stockQuery = '';

  function stockRows() {
    var now = new Date();
    var q = stockQuery.trim().toLowerCase();
    return S.db.medicines
      .map(function (m) {
        return {
          med: m,
          sellable: S.sellableOf(m.id, now),
          expired: S.expiredQtyOf(m.id, now),
          status: S.statusOf(m, now)
        };
      })
      .filter(function (r) {
        if (q && (r.med.nameAr.toLowerCase().indexOf(q) === -1) &&
            ((r.med.nameEn || '').toLowerCase().indexOf(q) === -1) &&
            (r.med.barcode || '').indexOf(q) === -1) return false;
        if (stockFilter === 'low') return r.status === 'low';
        if (stockFilter === 'out') return r.status === 'out' || r.status === 'expired';
        if (stockFilter === 'expired') return r.expired > 0;
        return true;
      })
      .sort(function (a, b) { return a.sellable - b.sellable; });
  }

  function stock(root) {
    var rows = stockRows();
    var html = '<section class="card"><div class="card-head">' +
      '<h2>الأصناف <span class="muted num">' + S.int(rows.length) + '</span></h2>' +
      '<div class="row-actions"><button class="btn btn-primary btn-sm" type="button" id="add-med">+ صنف جديد</button></div>' +
      '</div><div class="card-body">' +
      '<div class="filters" style="margin-bottom:6px">' +
      '<input class="input" id="stock-q" type="search" placeholder="ابحث بالاسم أو الباركود" value="' + esc(stockQuery) + '" style="max-width:280px">' +
      '<div class="seg" id="stock-seg">' +
      [['all', 'الكل'], ['low', 'قارب النفاد'], ['out', 'غير متوفر'], ['expired', 'به منتهي']].map(function (kv) {
        return '<button type="button" data-filter="' + kv[0] + '" class="' + (stockFilter === kv[0] ? 'is-on' : '') + '">' + kv[1] + '</button>';
      }).join('') +
      '</div></div>' +
      (rows.length
        ? '<div class="lrows">' + rows.map(function (r) {
            var m = r.med;
            return '<div class="lrow stock">' +
              '<div class="l-main"><div class="t">' + esc(m.nameAr) + '</div>' +
              '<div class="s">' + esc([m.form, m.strength, m.pack].filter(Boolean).join(' · ')) +
              (r.expired ? ' · ' + S.int(r.expired) + ' منتهي' : '') + '</div></div>' +
              '<div class="cell"><span class="k">المتاح</span><span class="v num">' + S.int(r.sellable) + '</span></div>' +
              '<div class="cell cost"><span class="k">التكلفة</span><span class="v num">' + S.moneyShort(m.cost) + '</span></div>' +
              '<div class="cell"><span class="k">سعر البيع</span><span class="v num">' + S.moneyShort(m.price) + '</span></div>' +
              '<div class="cell supplier"><span class="k">المورد</span><span class="v">' + esc(S.supplierName(m.supplierId)) + '</span></div>' +
              '<div class="end"><span class="chip ' + S.statusClass(r.status) + '">' + S.statusLabel(r.status) + '</span>' +
              '<button class="btn btn-ghost btn-sm" type="button" data-edit="' + esc(m.id) + '">تعديل</button></div>' +
              '</div>';
          }).join('') + '</div>'
        : '<div class="empty">لا يوجد صنف مطابق للبحث.</div>') +
      '</div></section>' +
      '<p class="hint" style="margin-top:14px">المتاح = مجموع كميات التشغيلات الصالحة. التشغيلات المنتهية تُذكر منفصلة ولا تُحسب للبيع. ' +
      'قيمة المخزون بالتكلفة: ' + S.money(S.stockValue()) + '.</p>';

    root.innerHTML = html;

    var q = root.querySelector('#stock-q');
    q.addEventListener('input', function () { stockQuery = q.value; stock(root); });

    root.querySelector('#stock-seg').addEventListener('click', function (e) {
      var b = e.target.closest('[data-filter]');
      if (!b) return;
      stockFilter = b.getAttribute('data-filter');
      stock(root);
    });

    root.querySelector('#add-med').addEventListener('click', function () { medicineDialog(null, function () { stock(root); }); });
    root.querySelectorAll('[data-edit]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        medicineDialog(S.medicine(btn.getAttribute('data-edit')), function () { stock(root); });
      });
    });
  }

  function medicineDialog(med, done) {
    var m = med || { nameAr: '', nameEn: '', form: 'أقراص', strength: '', pack: '', barcode: '', supplierId: S.db.suppliers[0].id, cost: '', price: '', minQty: 6 };
    var forms = ['أقراص', 'كبسولات', 'شراب', 'أمبولات', 'بخاخ', 'كريم', 'مرهم', 'جل', 'قطرة', 'محلول', 'أقراص فوارة', 'لبوس'];
    var body =
      '<div class="field"><label for="f-name">الاسم بالعربي *</label><input class="input" id="f-name" value="' + esc(m.nameAr) + '"></div>' +
      '<div class="grid-2">' +
        '<div class="field"><label for="f-en">الاسم بالإنجليزي</label><input class="input" id="f-en" value="' + esc(m.nameEn) + '"></div>' +
        '<div class="field"><label for="f-form">الشكل</label><select class="select" id="f-form">' +
          forms.map(function (f) { return '<option' + (f === m.form ? ' selected' : '') + '>' + f + '</option>'; }).join('') +
        '</select></div>' +
        '<div class="field"><label for="f-strength">التركيز</label><input class="input" id="f-strength" value="' + esc(m.strength) + '"></div>' +
        '<div class="field"><label for="f-pack">العبوة</label><input class="input" id="f-pack" value="' + esc(m.pack) + '"></div>' +
        '<div class="field"><label for="f-barcode">الباركود</label><input class="input" id="f-barcode" inputmode="numeric" value="' + esc(m.barcode) + '"></div>' +
        '<div class="field"><label for="f-sup">المورد</label><select class="select" id="f-sup">' +
          S.db.suppliers.map(function (s) { return '<option value="' + esc(s.id) + '"' + (s.id === m.supplierId ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') +
        '</select></div>' +
        '<div class="field"><label for="f-cost">سعر التكلفة (جنيه)</label><input class="input" id="f-cost" inputmode="decimal" value="' + esc(m.cost) + '"></div>' +
        '<div class="field"><label for="f-price">سعر البيع (جنيه)</label><input class="input" id="f-price" inputmode="decimal" value="' + esc(m.price) + '"></div>' +
        '<div class="field"><label for="f-min">حد الطلب</label><input class="input" id="f-min" inputmode="numeric" value="' + esc(m.minQty) + '"></div>' +
      '</div>';

    var d = window.UI.dialog(med ? 'تعديل صنف' : 'صنف جديد', body,
      '<button class="btn btn-primary" type="button" id="f-save">حفظ</button>' +
      '<button class="btn" type="button" id="f-cancel">إلغاء</button>');

    d.el.querySelector('#f-cancel').addEventListener('click', d.close);
    d.el.querySelector('#f-save').addEventListener('click', async function () {
      try {
        var payload = {
          id: med ? med.id : null,
          nameAr: d.el.querySelector('#f-name').value,
          nameEn: d.el.querySelector('#f-en').value,
          form: d.el.querySelector('#f-form').value,
          strength: d.el.querySelector('#f-strength').value,
          pack: d.el.querySelector('#f-pack').value,
          barcode: d.el.querySelector('#f-barcode').value,
          supplierId: d.el.querySelector('#f-sup').value,
          cost: d.el.querySelector('#f-cost').value,
          price: d.el.querySelector('#f-price').value,
          minQty: d.el.querySelector('#f-min').value
        };
        await API.saveMedicine(payload);
        S.hydrate(await API.state());
        window.UI.toast('تم حفظ الصنف على السيرفر', 'ok');
        d.close();
        if (done) done();
      } catch (err) { window.UI.toast(err.message, 'err'); }
    });
  }

  return { dashboard: dashboard, stock: stock, statCard: statCard };
})();
