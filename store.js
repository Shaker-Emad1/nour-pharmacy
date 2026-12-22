/* store.js — الحالة، الحفظ في المتصفح، والحسابات المشتقة */

(function () {
  'use strict';

  var KEY = 'nour-pharmacy-db-v1';
  var db = null;

  /* ---------- أدوات تنسيق ---------- */

  var moneyFmt = new Intl.NumberFormat('ar-EG-u-nu-latn', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var intFmt = new Intl.NumberFormat('ar-EG-u-nu-latn', { maximumFractionDigits: 0 });
  var dayFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
  var monthFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { month: 'long', year: 'numeric' });
  var weekdayFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  var timeFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit', hour12: true });

  function money(v) { return moneyFmt.format(Number(v) || 0) + ' جنيه'; }
  function moneyShort(v) { return moneyFmt.format(Number(v) || 0); }
  function int(v) { return intFmt.format(Number(v) || 0); }
  function dateLong(d) { return dayFmt.format(new Date(d)); }
  function dateWeekday(d) { return weekdayFmt.format(new Date(d)); }
  function monthLabel(ym) {
    var p = String(ym).split('-');
    return monthFmt.format(new Date(Number(p[0]), Number(p[1]) - 1, 1));
  }
  function timeLabel(d) { return timeFmt.format(new Date(d)); }

  /* ---------- التواريخ والصلاحية ---------- */

  function startOfDay(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x; }

  // تنتهي التشغيلة في آخر يوم من شهر الانتهاء.
  function expiryEnd(ym) {
    var p = String(ym).split('-');
    return new Date(Number(p[0]), Number(p[1]), 1, 0, 0, 0, 0); // أول يوم من الشهر التالي
  }

  function isExpired(ym, now) {
    return expiryEnd(ym).getTime() <= startOfDay(now || new Date()).getTime();
  }

  function daysLeft(ym, now) {
    var ms = expiryEnd(ym).getTime() - startOfDay(now || new Date()).getTime();
    return Math.round(ms / 86400000);
  }

  function inDays(ym, days, now) {
    var d = daysLeft(ym, now);
    return d > 0 && d <= days;
  }

  /* ---------- بناء قاعدة البيانات ---------- */

  function uid(prefix) {
    return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  function buildFromSeed() {
    var S = window.SEED;
    var data = {
      version: 1,
      settings: JSON.parse(JSON.stringify(S.settings)),
      suppliers: JSON.parse(JSON.stringify(S.suppliers)),
      medicines: [],
      batches: [],
      sales: [],
      purchases: [],
      seq: { sale: 1000, purchase: 400 }
    };

    S.medicines.forEach(function (row) {
      var m = {
        id: row[0], nameAr: row[1], nameEn: row[2], form: row[3], strength: row[4],
        pack: row[5], barcode: row[6], supplierId: row[7],
        cost: row[8], price: row[9], minQty: row[10]
      };
      data.medicines.push(m);
      row[11].forEach(function (b) {
        data.batches.push({
          id: 'b-' + m.id + '-' + b[0],
          medicineId: m.id,
          batchNo: b[0],
          expiry: b[1],
          qty: b[2],
          cost: m.cost
        });
      });
    });

    // فواتير شراء سابقة
    S.purchases.forEach(function (p) {
      var at = new Date(); at.setDate(at.getDate() - p[0]); at.setHours(9, 30, 0, 0);
      var items = p[2].map(function (it) {
        var med = byId(data.medicines, it[0]);
        return { medicineId: it[0], name: med ? med.nameAr : it[0], qty: it[1], cost: it[2], batchNo: it[3], expiry: it[4] };
      });
      data.purchases.push({
        id: uid('pur'), no: ++data.seq.purchase, at: at.toISOString(),
        supplierId: p[1], items: items,
        total: items.reduce(function (s, i) { return s + i.qty * i.cost; }, 0)
      });
    });

    // فواتير بيع سابقة
    S.sales.forEach(function (s) {
      var at = new Date(); at.setDate(at.getDate() - s[0]);
      var hm = s[1].split(':');
      at.setHours(Number(hm[0]), Number(hm[1]), 0, 0);
      var items = s[3].map(function (it) {
        var med = byId(data.medicines, it[0]);
        return {
          medicineId: it[0], name: med ? med.nameAr : it[0],
          qty: it[1], price: med ? med.price : 0, cost: med ? med.cost : 0
        };
      });
      data.sales.push({
        id: uid('sale'), no: ++data.seq.sale, at: at.toISOString(),
        items: items, payment: s[2],
        prescription: s[4] ? JSON.parse(JSON.stringify(s[4])) : null,
        total: items.reduce(function (sum, i) { return sum + i.qty * i.price; }, 0)
      });
    });

    data.sales.sort(function (a, b) { return new Date(a.at) - new Date(b.at); });
    return data;
  }

  function byId(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function load() {
    var raw = null;
    try { raw = window.localStorage.getItem(KEY); } catch (e) { raw = null; }
    if (raw) {
      try {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.version === 1 && Array.isArray(parsed.medicines)) { db = parsed; return; }
      } catch (e) { /* بيانات تالفة: نبدأ من جديد */ }
    }
    db = buildFromSeed();
    save();
  }

  function save() {
    try { window.localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* التخزين غير متاح */ }
  }

  function reset() { db = buildFromSeed(); save(); }

  // السيرفر (أوروبا) بيكتب الوقت المحلي بدون offset؛ نضيف +01:00 عشان المتصفح يحوّله لوقت القاهرة صح
  var SERVER_OFFSET = 'Z';   // السيرفر بيخزّن UTC بدون لاحقة، فنضيف Z عشان المتصفح يحوّلها لوقت القاهرة
  function withOffset(x) {
    if (!x || !x.at) return x;
    var at = String(x.at);
    if (/[zZ]$|[+-]\d{2}:\d{2}$/.test(at)) return x;
    var y = Object.assign({}, x);
    y.at = at + SERVER_OFFSET;
    return y;
  }

  // استبدال الحالة القادمة من الـAPI (المصدر الحقيقي: قاعدة البيانات على السيرفر)
  function hydrate(state) {
    if (!state || !Array.isArray(state.medicines)) return false;
    db = {
      version: 1,
      source: state.source || 'api',
      settings: state.settings || db.settings,
      suppliers: state.suppliers || [],
      medicines: state.medicines || [],
      batches: (state.batches || []).map(function (b) {
        return { id: b.id, medicineId: b.medicineId, batchNo: b.batchNo, expiry: b.expiry, qty: b.qty, cost: b.cost };
      }),
      sales: (state.sales || []).map(function (x) { return withOffset(x); }),
      purchases: (state.purchases || []).map(function (x) { return withOffset(x); }),
      seq: state.seq || { sale: 1000, purchase: 400 }
    };
    save();
    return true;
  }

  /* ---------- استعلامات المخزون ---------- */

  function medicine(id) { return byId(db.medicines, id); }
  function supplier(id) { return byId(db.suppliers, id); }
  function supplierName(id) { var s = supplier(id); return s ? s.name : '—'; }

  function batchesOf(id) {
    return db.batches.filter(function (b) { return b.medicineId === id; });
  }

  function stockOf(id) {
    return batchesOf(id).reduce(function (s, b) { return s + b.qty; }, 0);
  }

  function sellableOf(id, now) {
    return batchesOf(id).reduce(function (s, b) {
      return s + (b.qty > 0 && !isExpired(b.expiry, now) ? b.qty : 0);
    }, 0);
  }

  function expiredQtyOf(id, now) {
    return batchesOf(id).reduce(function (s, b) {
      return s + (b.qty > 0 && isExpired(b.expiry, now) ? b.qty : 0);
    }, 0);
  }

  function stockValue() {
    return db.batches.reduce(function (s, b) { return s + b.qty * b.cost; }, 0);
  }

  function statusOf(med, now) {
    var sellable = sellableOf(med.id, now);
    var expired = expiredQtyOf(med.id, now);
    if (sellable <= 0 && expired > 0) return 'expired';
    if (sellable <= 0) return 'out';
    if (sellable <= med.minQty) return 'low';
    return 'ok';
  }

  function statusLabel(st) {
    return { expired: 'منتهي الصلاحية', out: 'غير متوفر', low: 'قارب النفاد', ok: 'متاح' }[st] || '—';
  }

  function statusClass(st) {
    return { expired: 'chip-danger', out: 'chip-danger', low: 'chip-warn', ok: 'chip-ok' }[st] || 'chip-mute';
  }

  function searchMedicines(q, limit) {
    var query = String(q || '').trim().toLowerCase();
    var list = db.medicines;
    if (query) {
      list = list.filter(function (m) {
        return m.nameAr.toLowerCase().indexOf(query) > -1 ||
          (m.nameEn || '').toLowerCase().indexOf(query) > -1 ||
          (m.barcode || '').indexOf(query) > -1;
      });
    }
    return limit ? list.slice(0, limit) : list;
  }

  function findByBarcode(code) {
    var c = String(code || '').trim();
    if (!c) return null;
    return db.medicines.filter(function (m) { return m.barcode === c; })[0] || null;
  }

  /* ---------- البيع ---------- */

  // تخصيص الكمية من أقدم تشغيلة صالحة (FEFO)، مع تجاهل المنتهي.
  function allocate(medId, qty, now) {
    var pool = batchesOf(medId)
      .filter(function (b) { return b.qty > 0 && !isExpired(b.expiry, now); })
      .sort(function (a, b) { return expiryEnd(a.expiry) - expiryEnd(b.expiry); });
    var need = qty, out = [];
    for (var i = 0; i < pool.length && need > 0; i++) {
      var take = Math.min(need, pool[i].qty);
      if (take > 0) { out.push({ batchId: pool[i].id, qty: take, cost: pool[i].cost }); need -= take; }
    }
    return { lines: out, missing: need };
  }

  function sell(cart, payment, prescription) {
    if (!cart.length) throw new Error('السلة فاضية');
    var now = new Date();
    var items = [];

    cart.forEach(function (line) {
      var med = medicine(line.medicineId);
      if (!med) throw new Error('صنف غير موجود');
      var alloc = allocate(med.id, line.qty, now);
      if (alloc.missing > 0) {
        throw new Error('الكمية الصالحة من «' + med.nameAr + '» ' + int(sellableOf(med.id, now)) + ' فقط');
      }
      items.push({
        medicineId: med.id, name: med.nameAr, qty: line.qty,
        price: med.price, cost: alloc.lines.reduce(function (s, l) { return s + l.cost * l.qty; }, 0) / line.qty,
        batches: alloc.lines
      });
    });

    // خصم المخزون
    items.forEach(function (it) {
      it.batches.forEach(function (l) {
        var b = byId(db.batches, l.batchId);
        if (b) b.qty = Math.max(0, b.qty - l.qty);
      });
    });

    var sale = {
      id: uid('sale'), no: ++db.seq.sale, at: now.toISOString(),
      items: items, payment: payment || 'cash',
      prescription: prescription && (prescription.doctor || prescription.patient)
        ? { doctor: prescription.doctor || '', patient: prescription.patient || '', note: prescription.note || '' }
        : null,
      total: items.reduce(function (s, i) { return s + i.qty * i.price; }, 0)
    };
    db.sales.push(sale);
    save();
    return sale;
  }

  /* ---------- المشتريات ---------- */

  function receivePurchase(supplierId, lines) {
    if (!supplierId) throw new Error('اختر المورد');
    if (!lines.length) throw new Error('أضف صنفًا واحدًا على الأقل');
    var items = lines.map(function (l) {
      var med = medicine(l.medicineId);
      if (!med) throw new Error('صنف غير موجود');
      if (!l.expiry || !/^\d{4}-\d{2}$/.test(l.expiry)) throw new Error('تاريخ انتهاء غير صحيح');
      if (isExpired(l.expiry)) throw new Error('لا يمكن استلام تشغيلة منتهية الصلاحية');
      return {
        medicineId: med.id, name: med.nameAr, qty: Number(l.qty), cost: Number(l.cost),
        batchNo: l.batchNo || ('B-' + Math.floor(Math.random() * 9000 + 1000)), expiry: l.expiry
      };
    });

    items.forEach(function (it) {
      var existing = db.batches.filter(function (b) {
        return b.medicineId === it.medicineId && b.batchNo === it.batchNo && b.expiry === it.expiry;
      })[0];
      if (existing) {
        existing.qty += it.qty;
        existing.cost = it.cost;
      } else {
        db.batches.push({
          id: uid('b'), medicineId: it.medicineId, batchNo: it.batchNo,
          expiry: it.expiry, qty: it.qty, cost: it.cost
        });
      }
      var med = medicine(it.medicineId);
      if (med) med.cost = it.cost; // آخر تكلفة شراء
    });

    var purchase = {
      id: uid('pur'), no: ++db.seq.purchase, at: new Date().toISOString(),
      supplierId: supplierId, items: items,
      total: items.reduce(function (s, i) { return s + i.qty * i.cost; }, 0)
    };
    db.purchases.push(purchase);
    save();
    return purchase;
  }

  /* ---------- الأصناف ---------- */

  function saveMedicine(input) {
    var isNew = !input.id;
    var med = isNew ? { id: uid('m') } : medicine(input.id);
    if (!med) throw new Error('الصنف غير موجود');
    med.nameAr = String(input.nameAr || '').trim();
    if (!med.nameAr) throw new Error('اسم الصنف مطلوب');
    med.nameEn = input.nameEn || '';
    med.form = input.form || 'أقراص';
    med.strength = input.strength || '';
    med.pack = input.pack || '';
    med.barcode = String(input.barcode || '').trim();
    med.supplierId = input.supplierId || (db.suppliers[0] && db.suppliers[0].id);
    med.cost = Number(input.cost) || 0;
    med.price = Number(input.price) || 0;
    med.minQty = Number(input.minQty) || 0;
    if (isNew) db.medicines.push(med);
    save();
    return med;
  }

  /* ---------- تجميعات لوحة التحكم ---------- */

  function salesBetween(from, to) {
    var a = from.getTime(), b = to.getTime();
    return db.sales.filter(function (s) { var t = new Date(s.at).getTime(); return t >= a && t < b; });
  }

  function todaySales(now) {
    var n = now || new Date();
    var from = startOfDay(n), to = new Date(from); to.setDate(to.getDate() + 1);
    return salesBetween(from, to);
  }

  function sumTotal(list) { return list.reduce(function (s, x) { return s + x.total; }, 0); }

  function topSellers(list, limit) {
    var map = {};
    list.forEach(function (s) {
      s.items.forEach(function (it) {
        if (!map[it.medicineId]) map[it.medicineId] = { name: it.name, qty: 0, revenue: 0 };
        map[it.medicineId].qty += it.qty;
        map[it.medicineId].revenue += it.qty * it.price;
      });
    });
    return Object.keys(map).map(function (k) { return map[k]; })
      .sort(function (a, b) { return b.qty - a.qty; })
      .slice(0, limit || 5);
  }

  function expiringBatches(days, now) {
    var n = now || new Date();
    return db.batches
      .filter(function (b) { return b.qty > 0 && !isExpired(b.expiry, n) && daysLeft(b.expiry, n) <= days; })
      .map(function (b) { return decorateBatch(b, n); })
      .sort(function (a, b) { return a.daysLeft - b.daysLeft; });
  }

  function expiredBatches(now) {
    var n = now || new Date();
    return db.batches
      .filter(function (b) { return b.qty > 0 && isExpired(b.expiry, n); })
      .map(function (b) { return decorateBatch(b, n); })
      .sort(function (a, b) { return a.daysLeft - b.daysLeft; });
  }

  function decorateBatch(b, now) {
    var med = medicine(b.medicineId) || { nameAr: 'صنف محذوف', form: '', strength: '', supplierId: null };
    return {
      id: b.id, medicineId: b.medicineId, name: med.nameAr, form: med.form, strength: med.strength,
      supplier: supplierName(med.supplierId), batchNo: b.batchNo, expiry: b.expiry, qty: b.qty,
      cost: b.cost, value: b.qty * b.cost, daysLeft: daysLeft(b.expiry, now),
      expired: isExpired(b.expiry, now)
    };
  }

  function lowStock(now) {
    var n = now || new Date();
    return db.medicines
      .map(function (m) {
        return { med: m, sellable: sellableOf(m.id, n), stock: stockOf(m.id), status: statusOf(m, n) };
      })
      .filter(function (x) { return x.status === 'low' || x.status === 'out' || x.status === 'expired'; })
      .sort(function (a, b) { return a.sellable - b.sellable; });
  }

  function prescriptionsOn(list) {
    return list.filter(function (s) { return !!s.prescription; });
  }

  window.Store = {
    load: load, save: save, reset: reset, hydrate: hydrate,
    get db() { return db; },
    medicine: medicine, supplier: supplier, supplierName: supplierName,
    batchesOf: batchesOf, stockOf: stockOf, sellableOf: sellableOf, expiredQtyOf: expiredQtyOf,
    statusOf: statusOf, statusLabel: statusLabel, statusClass: statusClass, stockValue: stockValue,
    searchMedicines: searchMedicines, findByBarcode: findByBarcode,
    sell: sell, receivePurchase: receivePurchase, saveMedicine: saveMedicine,
    todaySales: todaySales, sumTotal: sumTotal, topSellers: topSellers,
    expiringBatches: expiringBatches, expiredBatches: expiredBatches, lowStock: lowStock,
    prescriptionsOn: prescriptionsOn,
    money: money, moneyShort: moneyShort, int: int, dateLong: dateLong, dateWeekday: dateWeekday,
    monthLabel: monthLabel, timeLabel: timeLabel, daysLeft: daysLeft, isExpired: isExpired,
    startOfDay: startOfDay, uid: uid
  };
})();
