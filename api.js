/* api.js — طبقة الاتصال بـ ASP.NET Core API (SQLite على السيرفر) */

window.API = (function () {
  'use strict';

  // عنوان الـAPI: يُضبط من window.PHARMACY_API أو من ?api=... وإلا نفس الأصل + /api
  function resolveBase() {
    var q = new URLSearchParams(location.search).get('api');
    if (q) return q.replace(/\/$/, '');
    if (window.PHARMACY_API) return String(window.PHARMACY_API).replace(/\/$/, '');
    return '';   // نفس الأصل + /api — يُضبط window.PHARMACY_API أو ?api= عند وجود API على نطاق آخر
  }

  var BASE = resolveBase();
  var online = false;
  var lastError = null;

  async function call(path, options) {
    var res = await fetch(BASE + path, Object.assign({
      headers: { 'Content-Type': 'application/json' }
    }, options || {}));
    var text = await res.text();
    var body = null;
    try { body = text ? JSON.parse(text) : null; } catch (e) { body = { raw: text }; }
    if (!res.ok) {
      var msg = (body && (body.error || body.title)) || ('خطأ من السيرفر (' + res.status + ')');
      var err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return body;
  }

  return {
    get base() { return BASE; },
    get online() { return online; },
    get lastError() { return lastError; },

    async ping() {
      try {
        var h = await call('/api/health', { method: 'GET' });
        online = h && h.status === 'ok';
        lastError = null;
        return online;
      } catch (e) { online = false; lastError = e.message; return false; }
    },

    async state() {
      var s = await call('/api/state', { method: 'GET' });
      online = true; lastError = null;
      return s;
    },

    sell(payload) { return call('/api/sales', { method: 'POST', body: JSON.stringify(payload) }); },
    purchase(payload) { return call('/api/purchases', { method: 'POST', body: JSON.stringify(payload) }); },
    saveMedicine(payload) { return call('/api/medicines', { method: 'POST', body: JSON.stringify(payload) }); },
    reset() { return call('/api/reset', { method: 'POST', body: '{}' }); }
  };
})();
