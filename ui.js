/* ui.js — أدوات الواجهة، شاشة الكاشير، والإيصال */

window.UI = (function () {
  'use strict';

  var view = document.getElementById('view');
  var dialogs = document.getElementById('dialogs');
  var toasts = document.getElementById('toasts');
  var S = window.Store;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function toast(msg, type) {
    var t = document.createElement('div');
    t.className = 'toast' + (type === 'ok' ? ' is-ok' : type === 'err' ? ' is-err' : '');
    t.textContent = msg;
    toasts.appendChild(t);
    setTimeout(function () {
      t.style.transition = 'opacity .2s ease';
      t.style.opacity = '0';
      setTimeout(function () { t.remove(); }, 220);
    }, 3200);
  }

  function dialog(title, bodyHtml, footHtml, opts) {
    opts = opts || {};
    var d = document.createElement('dialog');
    d.innerHTML =
      '<div class="dlg-head"><h2>' + esc(title) + '</h2>' +
      '<button class="dlg-close" type="button" aria-label="إغلاق">×</button></div>' +
      '<div class="dlg-body">' + bodyHtml + '</div>' +
      (footHtml ? '<div class="dlg-foot">' + footHtml + '</div>' : '');
    dialogs.appendChild(d);
    var close = function () { if (d.open) d.close(); d.remove(); };
    d.querySelector('.dlg-close').addEventListener('click', close);
    d.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
    d.addEventListener('click', function (e) { if (e.target === d && !opts.sticky) close(); });
    d.showModal();
    return { el: d, close: close };
  }

  /* ---------- الكاشير ---------- */

  var cart = [];          // [{medicineId, qty}]
  var payment = 'cash';
  var rxOpen = false;
  var rx = { doctor: '', patient: '', note: '' };
  var query = '';

  function cartQty() { return cart.reduce(function (s, l) { return s + l.qty; }, 0); }
  function cartTotal() {
    return cart.reduce(function (s, l) {
      var m = S.medicine(l.medicineId);
      return s + (m ? m.price * l.qty : 0);
    }, 0);
  }

  function addToCart(medId, qty) {
    var med = S.medicine(medId);
    if (!med) return;
    var now = new Date();
    var sellable = S.sellableOf(medId, now);
    if (sellable <= 0) {
      toast(S.expiredQtyOf(medId, now) > 0
        ? '«' + med.nameAr + '» منتهي الصلاحية — البيع موقوف'
        : '«' + med.nameAr + '» غير متوفر في المخزون', 'err');
      return;
    }
    var line = cart.filter(function (l) { return l.medicineId === medId; })[0];
    var already = line ? line.qty : 0;
    var add = qty || 1;
    if (already + add > sellable) {
      if (already >= sellable) {
        toast('الكمية الصالحة من «' + med.nameAr + '» ' + S.int(sellable) + ' فقط', 'err');
        return;
      }
      add = sellable - already;
      toast('تمت إضافة المتاح فقط (' + S.int(add) + ')', 'err');
    }
    if (line) line.qty += add; else cart.push({ medicineId: medId, qty: add });
    renderPOS(true);
  }

  function setQty(medId, qty) {
    var line = cart.filter(function (l) { return l.medicineId === medId; })[0];
    if (!line) return;
    if (qty <= 0) { cart = cart.filter(function (l) { return l.medicineId !== medId; }); }
    else {
      var sellable = S.sellableOf(medId, new Date());
      line.qty = Math.min(qty, sellable);
    }
    renderPOS(false);
  }

  function resultsHtml() {
    var now = new Date();
    var list = S.searchMedicines(query, query ? 20 : 8);
    if (!list.length) {
      return '<div class="empty">لا يوجد صنف بهذا الاسم أو الباركود.<br><span class="hint">جرّب اسمًا آخر أو امسح الباركود مرة أخرى.</span></div>';
    }
    return list.map(function (m) {
      var sellable = S.sellableOf(m.id, now);
      var expired = S.expiredQtyOf(m.id, now);
      var blocked = sellable <= 0;
      var sub = [m.form, m.strength].filter(Boolean).join(' · ');
      var stockChip = blocked
        ? '<span class="chip chip-danger">' + (expired > 0 ? 'منتهي الصلاحية' : 'غير متوفر') + '</span>'
        : '<span class="chip ' + (sellable <= m.minQty ? 'chip-warn' : 'chip-mute') + '">متاح ' + S.int(sellable) + '</span>';
      return '<div class="result' + (blocked ? ' is-blocked' : '') + '" data-med="' + esc(m.id) + '">' +
        '<div><div class="result-name">' + esc(m.nameAr) + '</div>' +
        '<div class="result-sub">' + esc(sub) + (m.pack ? ' · ' + esc(m.pack) : '') + '</div></div>' +
        '<div class="result-side">' + stockChip +
        '<span class="price">' + S.money(m.price) + '</span>' +
        '<button class="add-btn" type="button" data-add="' + esc(m.id) + '" aria-label="أضف ' + esc(m.nameAr) + '"' +
        (blocked ? ' disabled' : '') + '>+</button></div></div>';
    }).join('');
  }

  function basketHtml() {
    if (!cart.length) {
      return '<div class="empty">السلة فاضية.<br><span class="hint">ابحث عن دواء أو امسح الباركود لإضافته.</span></div>';
    }
    return cart.map(function (l) {
      var m = S.medicine(l.medicineId);
      if (!m) return '';
      return '<div class="bline" data-line="' + esc(m.id) + '">' +
        '<div><div class="bline-name">' + esc(m.nameAr) + '</div>' +
        '<div class="bline-sub">' + S.money(m.price) + ' × ' + S.int(l.qty) + '</div></div>' +
        '<div class="bline-ctl">' +
        '<button class="qty-btn" type="button" data-dec="' + esc(m.id) + '" aria-label="تقليل">−</button>' +
        '<span class="qty-val num">' + S.int(l.qty) + '</span>' +
        '<button class="qty-btn" type="button" data-inc="' + esc(m.id) + '" aria-label="زيادة">+</button>' +
        '<span class="bline-total num">' + S.money(m.price * l.qty) + '</span>' +
        '</div></div>';
    }).join('');
  }

  function renderPOS(keepSearchFocus) {
    var total = cartTotal();
    var today = S.todaySales(new Date());
    var strip = '<div class="numstrip">' +
      '<div><div class="k">مبيعات اليوم</div><div class="v num">' + S.moneyShort(S.sumTotal(today)) + '</div></div>' +
      '<div><div class="k">فواتير اليوم</div><div class="v num">' + S.int(today.length) + '</div></div>' +
      '<div><div class="k">أصناف تحتاج طلب</div><div class="v num">' + S.int(S.lowStock(new Date()).length) + '</div></div>' +
      '</div>';

    view.innerHTML = strip +
      '<div class="pos">' +
        '<section class="card">' +
          '<div class="card-head"><h2>ابحث عن دواء</h2><span class="muted">الاسم أو الباركود</span></div>' +
          '<div class="card-body">' +
            '<div class="pos-search"><span class="search-ico" aria-hidden="true">⌕</span>' +
            '<input id="pos-q" class="input" type="search" inputmode="search" autocomplete="off" ' +
            'placeholder="مثال: بنادول — أو امسح الباركود" value="' + esc(query) + '" aria-label="بحث عن دواء"></div>' +
            '<div class="results" id="pos-results">' + resultsHtml() + '</div>' +
          '</div>' +
        '</section>' +
        '<aside class="card basket">' +
          '<figure class="pos-photo"><img src="pos-counter.jpg" alt="صيدلي واقف ورا كاونتر الصيدلية"><figcaption>صيدلية النور — الكاشير</figcaption></figure>' +
          '<div class="card-head"><h2>السلة <span class="muted num">(' + S.int(cart.length) + ')</span></h2>' +
            (cart.length ? '<button class="btn btn-ghost btn-sm" type="button" id="cart-clear">إفراغ</button>' : '') +
          '</div>' +
          '<div class="card-body">' +
            '<div class="basket-lines">' + basketHtml() + '</div>' +
            '<div class="basket-totals">' +
              '<div class="total-row"><span>عدد القطع</span><span class="num">' + S.int(cartQty()) + '</span></div>' +
              '<div class="total-row grand"><span>الإجمالي</span><span class="num">' + S.money(total) + '</span></div>' +
            '</div>' +
            '<div class="pay-toggle" role="group" aria-label="طريقة الدفع">' +
              '<button class="pay-opt' + (payment === 'cash' ? ' is-on' : '') + '" type="button" data-pay="cash">كاش</button>' +
              '<button class="pay-opt' + (payment === 'card' ? ' is-on' : '') + '" type="button" data-pay="card">كارت / محفظة</button>' +
            '</div>' +
            (rxOpen
              ? '<div class="rx-box"><div class="grid-2">' +
                  '<div class="field"><label for="rx-doc">اسم الطبيب</label>' +
                  '<input class="input" id="rx-doc" value="' + esc(rx.doctor) + '" placeholder="د. ..."></div>' +
                  '<div class="field"><label for="rx-pat">تليفون المريض</label>' +
                  '<input class="input" id="rx-pat" inputmode="tel" value="' + esc(rx.patient) + '" placeholder="01..."></div>' +
                '</div>' +
                '<div class="field" style="margin-top:10px"><label for="rx-note">ملاحظة (اختياري)</label>' +
                '<input class="input" id="rx-note" value="' + esc(rx.note) + '" placeholder="مثال: جرعة مرتين يوميًا"></div>' +
                '<div class="row-actions" style="margin-top:8px">' +
                '<button class="btn btn-ghost btn-sm" type="button" id="rx-off">إلغاء الروشتة</button></div></div>'
              : '<button class="btn btn-ghost btn-sm btn-block" type="button" id="rx-on" style="margin-top:8px">+ إضافة روشتة على الفاتورة</button>') +
            '<button class="btn btn-primary btn-block btn-lg" type="button" id="checkout" style="margin-top:12px"' +
              (cart.length ? '' : ' disabled') + '>تحصيل ' + (cart.length ? S.money(total) : '') + '</button>' +
          '</div>' +
        '</aside>' +
      '</div>';

    var input = view.querySelector('#pos-q');
    input.addEventListener('input', function () {
      query = input.value;
      var box = view.querySelector('#pos-results');
      box.innerHTML = resultsHtml();
    });
    input.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      var typed = input.value.trim();
      if (!typed) return;
      var byCode = S.findByBarcode(typed);
      if (byCode) { query = ''; addToCart(byCode.id, 1); return; }
      var first = S.searchMedicines(typed, 1)[0];
      if (first) { query = ''; addToCart(first.id, 1); }
      else toast('لا يوجد صنف مطابق', 'err');
    });

    view.querySelector('#pos-results').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-add]');
      if (btn && !btn.disabled) { addToCart(btn.getAttribute('data-add'), 1); return; }
      var row = e.target.closest('[data-med]');
      if (row) addToCart(row.getAttribute('data-med'), 1);
    });

    view.querySelector('.basket').addEventListener('click', function (e) {
      var t = e.target;
      var inc = t.closest('[data-inc]'), dec = t.closest('[data-dec]');
      if (inc) {
        var id = inc.getAttribute('data-inc');
        var line = cart.filter(function (l) { return l.medicineId === id; })[0];
        setQty(id, (line ? line.qty : 0) + 1);
        return;
      }
      if (dec) {
        var id2 = dec.getAttribute('data-dec');
        var line2 = cart.filter(function (l) { return l.medicineId === id2; })[0];
        setQty(id2, (line2 ? line2.qty : 0) - 1);
        return;
      }
      var pay = t.closest('[data-pay]');
      if (pay) { payment = pay.getAttribute('data-pay'); renderPOS(false); return; }
      if (t.closest('#cart-clear')) { cart = []; renderPOS(false); return; }
      if (t.closest('#rx-on')) { rxOpen = true; renderPOS(false); return; }
      if (t.closest('#rx-off')) { rxOpen = false; rx = { doctor: '', patient: '', note: '' }; renderPOS(false); return; }
      if (t.closest('#checkout')) checkout();
    });

    if (keepSearchFocus) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }

    ['rx-doc', 'rx-pat', 'rx-note'].forEach(function (id) {
      var el = view.querySelector('#' + id);
      if (!el) return;
      el.addEventListener('input', function () {
        if (id === 'rx-doc') rx.doctor = el.value;
        if (id === 'rx-pat') rx.patient = el.value;
        if (id === 'rx-note') rx.note = el.value;
      });
    });
  }

  async function checkout() {
    if (!cart.length) return;
    var btn = view.querySelector('#checkout');
    if (btn) { btn.disabled = true; btn.textContent = 'جارٍ الحفظ…'; }
    var payload = {
      items: cart.map(function (l) { return { medicineId: l.medicineId, qty: l.qty }; }),
      payment: payment,
      prescription: (rx.doctor || rx.patient) ? { doctor: rx.doctor, patient: rx.patient, note: rx.note } : null
    };
    try {
      var res = await API.sell(payload);
      S.hydrate(await API.state());
      cart = [];
      rx = { doctor: '', patient: '', note: '' };
      rxOpen = false;
      query = '';
      renderPOS(true);
      var sale = S.db.sales.filter(function (x) { return x.no === res.no; })[0] ||
        S.db.sales[S.db.sales.length - 1];
      showReceipt(sale, true);
      toast('تم البيع وحُفظ على السيرفر — فاتورة رقم ' + S.int(res.no), 'ok');
    } catch (err) {
      toast(err.message || 'تعذّر إتمام البيع', 'err');
      renderPOS(true);
    }
  }

  /* ---------- الإيصال ---------- */

  function receiptHtml(sale) {
    var s = S.db.settings;
    var rows = sale.items.map(function (it) {
      return '<div class="receipt-line"><span class="l">' + esc(it.name) +
        '<small>' + S.int(it.qty) + ' × ' + S.money(it.price) + '</small></span>' +
        '<span class="num">' + S.money(it.qty * it.price) + '</span></div>';
    }).join('');
    return '<div class="receipt" id="receipt-print">' +
      '<div class="receipt-head"><strong>' + esc(s.pharmacyName) + '</strong>' +
      '<span>' + esc(s.branch) + ' · ' + esc(s.phone) + '</span></div>' +
      '<div style="display:flex;justify-content:space-between;font-size:12px;color:#6d7a74;padding:8px 0">' +
      '<span>فاتورة رقم ' + S.int(sale.no) + '</span><span>' + S.dateLong(sale.at) + ' — ' + S.timeLabel(sale.at) + '</span></div>' +
      '<div class="receipt-lines">' + rows + '</div>' +
      '<div class="receipt-tot"><span>الإجمالي</span><span class="num">' + S.money(sale.total) + '</span></div>' +
      '<div style="font-size:12px;color:#6d7a74;padding-top:6px">طريقة الدفع: ' +
      (sale.payment === 'card' ? 'كارت / محفظة' : 'كاش') + '</div>' +
      (sale.prescription
        ? '<div style="font-size:12px;color:#6d7a74;padding-top:6px">روشتة: ' +
          esc(sale.prescription.doctor || '—') + ' · مريض: ' + esc(sale.prescription.patient || '—') +
          (sale.prescription.note ? '<br>ملاحظة: ' + esc(sale.prescription.note) : '') + '</div>'
        : '') +
      '<div class="receipt-foot">شكرًا لزيارتكم — نسخة تجريبية</div></div>';
  }

  function showReceipt(sale, afterSale) {
    var d = dialog(
      afterSale ? 'تم البيع' : 'فاتورة رقم ' + S.int(sale.no),
      receiptHtml(sale),
      '<button class="btn btn-primary" type="button" id="print-receipt">طباعة الإيصال</button>' +
      '<button class="btn" type="button" id="close-receipt">' + (afterSale ? 'فاتورة جديدة' : 'إغلاق') + '</button>'
    );
    d.el.querySelector('#print-receipt').addEventListener('click', function () { window.print(); });
    d.el.querySelector('#close-receipt').addEventListener('click', function () { d.close(); });
    return d;
  }

  return {
    esc: esc, toast: toast, dialog: dialog, view: view,
    renderPOS: renderPOS, showReceipt: showReceipt, receiptHtml: receiptHtml
  };
})();
