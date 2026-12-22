/* views-more.js — الصلاحية والمشتريات */

(function () {
  'use strict';

  var S = window.Store;
  var esc = window.UI.esc;
  var statCard = window.Views.statCard;

  /* ---------------- الصلاحية ---------------- */

  var expiryFilter = 90;

  function expiry(root) {
    var now = new Date();
    var soon = S.expiringBatches(3650, now);
    var expired = S.expiredBatches(now);
    var in30 = soon.filter(function (b) { return b.daysLeft <= 30; });
    var in90 = soon.filter(function (b) { return b.daysLeft <= 90; });
    var valueAtRisk = in90.reduce(function (s, b) { return s + b.value; }, 0);
    var expiredValue = expired.reduce(function (s, b) { return s + b.value; }, 0);

    var list = expiryFilter === 0 ? expired : soon.filter(function (b) { return b.daysLeft <= expiryFilter; });

    var band = '<section class="band">' +
      '<img src="expiry-hands.jpg" alt="إيد بتاخد كبسولات من علبة دواء">' +
      '<div class="band-in"><h2><span data-count="' + expired.length + '">0</span> تشغيلة منتهية موقوفة عن البيع</h2>' +
      '<p>و' + S.int(in90.length) + ' تشغيلة تنتهي خلال 90 يوم بقيمة ' + S.money(valueAtRisk) + '</p></div></section>';

    var html = band + '<div class="stats">' +
      statCard('منتهي — موقوف', S.int(expired.length), 'تشغيلة', S.money(expiredValue)) +
      statCard('خلال 30 يوم', S.int(in30.length), 'تشغيلة', S.money(in30.reduce(function (s, b) { return s + b.value; }, 0))) +
      statCard('خلال 90 يوم', S.int(in90.length), 'تشغيلة', 'قيمة ' + S.money(valueAtRisk)) +
      statCard('إجمالي التشغيلات', S.int(S.db.batches.length), 'تشغيلة', 'في المخزون') +
      '</div>';

    html += '<section class="card"><div class="card-head"><h2>تشغيلات حسب تاريخ الانتهاء</h2>' +
      '<div class="seg" id="exp-seg">' +
      [['30', '30 يوم'], ['90', '90 يوم'], ['0', 'المنتهي']].map(function (p) {
        return '<button type="button" data-days="' + p[0] + '" class="' + (String(expiryFilter) === p[0] ? 'is-on' : '') + '">' + p[1] + '</button>';
      }).join('') + '</div></div><div class="card-body">' +
      (list.length
        ? '<div class="lrows">' + list.map(function (b) {
            var tone = b.expired ? 'chip-danger' : b.daysLeft <= 30 ? 'chip-warn' : 'chip-mute';
            var label = b.expired ? 'منتهي — موقوف' : 'باقي ' + S.int(b.daysLeft) + ' يوم';
            return '<div class="lrow expiry">' +
              '<div class="l-main"><div class="t">' + esc(b.name) + '</div>' +
              '<div class="s">' + esc([b.form, b.strength].filter(Boolean).join(' · ')) + '</div></div>' +
              '<div class="cell"><span class="k">التشغيلة</span><span class="v num">' + esc(b.batchNo) + '</span></div>' +
              '<div class="cell"><span class="k">الانتهاء</span><span class="v">' + S.monthLabel(b.expiry) + '</span></div>' +
              '<div class="cell"><span class="k">الكمية</span><span class="v num">' + S.int(b.qty) + '</span></div>' +
              '<div class="cell"><span class="k">القيمة</span><span class="v num">' + S.moneyShort(b.value) + '</span></div>' +
              '<div class="end"><span class="chip ' + tone + '">' + label + '</span></div>' +
              '</div>';
          }).join('') + '</div>'
        : '<div class="empty">لا توجد تشغيلات في هذه الفترة.</div>') +
      '</div></section>' +
      '<p class="hint" style="margin-top:14px">التشغيلة المنتهية لا يمكن بيعها من الكاشير إطلاقًا، وتظهر هنا للتصريف مع المورد. ' +
      'التاريخ المعروض هو آخر شهر صلاحية مسجل على العلبة.</p>';

    root.innerHTML = html;

    root.querySelector('#exp-seg').addEventListener('click', function (e) {
      var b = e.target.closest('[data-days]');
      if (!b) return;
      expiryFilter = Number(b.getAttribute('data-days'));
      expiry(root);
    });
  }

  /* ---------------- المشتريات ---------------- */

  var draft = { supplierId: null, lines: [] };

  function purchases(root) {
    if (!draft.supplierId) draft.supplierId = S.db.suppliers[0].id;
    var total = draft.lines.reduce(function (s, l) { return s + l.qty * l.cost; }, 0);
    var recent = S.db.purchases.slice().sort(function (a, b) { return new Date(b.at) - new Date(a.at); }).slice(0, 6);

    var html = '<div class="pos">' +
      '<section class="card"><div class="card-head"><h2>استلام بضاعة</h2><span class="muted">يرفع المخزون ويسجل التكلفة</span></div>' +
      '<div class="card-body">' +
        '<div class="grid-2">' +
          '<div class="field"><label for="p-sup">المورد</label><select class="select" id="p-sup">' +
            S.db.suppliers.map(function (s) { return '<option value="' + esc(s.id) + '"' + (s.id === draft.supplierId ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="field"><label for="p-med">الصنف</label><select class="select" id="p-med">' +
            S.db.medicines.map(function (m) { return '<option value="' + esc(m.id) + '">' + esc(m.nameAr) + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="field"><label for="p-qty">الكمية</label><input class="input" id="p-qty" inputmode="numeric" value="10"></div>' +
          '<div class="field"><label for="p-cost">تكلفة العبوة (جنيه)</label><input class="input" id="p-cost" inputmode="decimal" value=""></div>' +
          '<div class="field"><label for="p-batch">رقم التشغيلة</label><input class="input" id="p-batch" placeholder="مثال: PN-2401"></div>' +
          '<div class="field"><label for="p-exp">تاريخ الانتهاء</label><input class="input" id="p-exp" type="month" value=""></div>' +
        '</div>' +
        '<button class="btn btn-block" type="button" id="p-add" style="margin-top:12px">إضافة للفاتورة</button>' +
        (draft.lines.length
          ? '<div class="basket-totals" style="margin-top:14px">' + draft.lines.map(function (l, i) {
              var m = S.medicine(l.medicineId);
              return '<div class="total-row"><span>' + esc(m ? m.nameAr : '') + ' · ' + S.int(l.qty) + ' × ' + S.moneyShort(l.cost) +
                ' <span class="hint">(' + esc(l.batchNo || 'بدون رقم') + ' · ' + S.monthLabel(l.expiry) + ')</span></span>' +
                '<span class="row-actions"><span class="num">' + S.money(l.qty * l.cost) + '</span>' +
                '<button class="btn btn-ghost btn-sm" type="button" data-rm="' + i + '">حذف</button></span></div>';
            }).join('') +
            '<div class="total-row grand"><span>إجمالي الفاتورة</span><span class="num">' + S.money(total) + '</span></div>' +
            '<button class="btn btn-primary btn-block btn-lg" type="button" id="p-save" style="margin-top:10px">حفظ الفاتورة واستلام البضاعة</button>' +
            '</div>'
          : '') +
      '</div></section>' +

      '<aside class="card"><div class="card-head"><h2>آخر فواتير الشراء</h2></div><div class="card-body">' +
        (recent.length
          ? '<div class="mini-list">' + recent.map(function (p) {
              return '<div class="mini-row"><div class="mini-main"><div class="name">' + esc(S.supplierName(p.supplierId)) + '</div>' +
                '<div class="sub">#' + S.int(p.no) + ' · ' + S.dateLong(p.at) + ' · ' + S.int(p.items.length) + ' صنف</div></div>' +
                '<div class="mini-side"><span class="num">' + S.money(p.total) + '</span></div></div>';
            }).join('') + '</div>'
          : '<div class="empty">لا توجد فواتير شراء بعد.</div>') +
      '</div></aside></div>' +
      '<p class="hint" style="margin-top:14px">كل فاتورة شراء تضيف تشغيلة جديدة بتاريخ انتهائها، وتحدّث آخر تكلفة للصنف. ' +
      'لا يمكن استلام تشغيلة منتهية الصلاحية.</p>';

    root.innerHTML = html;

    var medSel = root.querySelector('#p-med');
    var costInput = root.querySelector('#p-cost');
    function syncCost() {
      var m = S.medicine(medSel.value);
      if (m && !costInput.value) costInput.value = m.cost;
    }
    medSel.addEventListener('change', function () { costInput.value = ''; syncCost(); });
    syncCost();

    root.querySelector('#p-sup').addEventListener('change', function (e) { draft.supplierId = e.target.value; });

    root.querySelector('#p-add').addEventListener('click', function () {
      var qty = Number(root.querySelector('#p-qty').value);
      var cost = Number(costInput.value);
      var exp = root.querySelector('#p-exp').value;
      var batchNo = root.querySelector('#p-batch').value.trim();
      if (!medSel.value) return window.UI.toast('اختر الصنف', 'err');
      if (!qty || qty <= 0) return window.UI.toast('اكتب كمية صحيحة', 'err');
      if (!exp) return window.UI.toast('اكتب تاريخ الانتهاء', 'err');
      if (S.isExpired(exp)) return window.UI.toast('التشغيلة منتهية الصلاحية — لا تُستلم', 'err');
      draft.lines.push({ medicineId: medSel.value, qty: qty, cost: cost, batchNo: batchNo, expiry: exp });
      purchases(root);
    });

    root.querySelectorAll('[data-rm]').forEach(function (b) {
      b.addEventListener('click', function () {
        draft.lines.splice(Number(b.getAttribute('data-rm')), 1);
        purchases(root);
      });
    });

    var saveBtn = root.querySelector('#p-save');
    if (saveBtn) saveBtn.addEventListener('click', async function () {
      saveBtn.disabled = true;
      try {
        await API.purchase({ supplierId: draft.supplierId, lines: draft.lines });
        S.hydrate(await API.state());
        draft = { supplierId: draft.supplierId, lines: [] };
        window.UI.toast('تم استلام البضاعة وحفظها على السيرفر', 'ok');
        purchases(root);
      } catch (err) {
        window.UI.toast(err.message, 'err');
        saveBtn.disabled = false;
      }
    });
  }

  window.Views.expiry = expiry;
  window.Views.purchases = purchases;
})();
