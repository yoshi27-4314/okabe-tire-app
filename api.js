// ============================================================
// api.js — API接続（キャッシュ付き）
// ============================================================

var API_URL = 'https://aitiovcgjntqjdxiuxpy.supabase.co/functions/v1/api';

function getSessionId() { return localStorage.getItem('sessionId') || ''; }
function getStaffId() { return localStorage.getItem('staffId') || ''; }
function getStaffName() { return localStorage.getItem('staffName') || ''; }

var _apiCallCount = 0;
function _showSpinner() {
  var el = document.getElementById('globalSpinner');
  if (!el) {
    el = document.createElement('div');
    el.id = 'globalSpinner';
    el.innerHTML = '<div class="sp-circle"></div><div class="sp-text">読み込み中...</div>';
    document.body.appendChild(el);
  }
  _apiCallCount++;
  el.classList.add('show');
}
function _hideSpinner() {
  _apiCallCount--;
  if (_apiCallCount <= 0) {
    _apiCallCount = 0;
    var el = document.getElementById('globalSpinner');
    if (el) el.classList.remove('show');
  }
}

// キャッシュ対象の読み取り系アクション
var _CACHEABLE = {
  'home_summary': 30,
  'warehouse_top': 30,
  'warehouse_outboundList': 30,
  'warehouse_storeList': 30,
  'warehouse_pendingList': 30,
  'warehouse_rackList': 60,
  'warehouse_searchTires': 10,
  'reception_list': 30,
  'contract_list': 30,
  'contract_completedList': 30,
  'contract_detail': 30,
  'customer_search': 10,
  'customer_detail': 30,
  'vehicle_search': 10,
  'vehicle_detail': 30,
  'overdue_list': 60,
  'admin_staffList': 60,
  'admin_masterTop': 60,
  'admin_scheduleList': 30,
  'admin_liftAssignment': 30,
  'search_tires': 10,
  'discountGroup_list': 60,
};

function _cacheKey(action, params) {
  var p = Object.assign({}, params || {});
  delete p.sessionId;
  return 'api_' + action + '_' + JSON.stringify(p);
}

function _getCache(key) {
  try {
    var raw = sessionStorage.getItem(key);
    if (!raw) return null;
    var obj = JSON.parse(raw);
    if (Date.now() - obj.t > (obj.ttl * 1000)) {
      sessionStorage.removeItem(key);
      return null;
    }
    return obj.d;
  } catch (e) { return null; }
}

function _setCache(key, data, ttl) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ d: data, t: Date.now(), ttl: ttl }));
  } catch (e) { /* sessionStorage full */ }
}

// コールバック: キャッシュ表示後にAPIの最新データで画面更新する関数を登録
var _onFreshData = null;
function onFreshData(fn) { _onFreshData = fn; }

async function callAPI(action, params) {
  var ttl = _CACHEABLE[action];
  var key = ttl ? _cacheKey(action, params) : null;

  // キャッシュがあれば即返す（スピナーなし）
  if (key) {
    var cached = _getCache(key);
    if (cached) {
      // 裏で最新を取りに行く
      _fetchFresh(action, params, key, ttl);
      return cached;
    }
  }

  // キャッシュなし → 普通に取得
  _showSpinner();
  try {
    var body = Object.assign({ action: action, sessionId: getSessionId() }, params || {});
    var res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    var result = await res.json();
    if (key && result.ok) _setCache(key, result, ttl);
    return result;
  } catch (e) {
    return { ok: false, code: 'NETWORK_ERROR', message: 'ネットワークエラーです。接続を確認してください。' };
  } finally {
    _hideSpinner();
  }
}

// 裏でAPIを呼んでキャッシュ更新+画面更新
async function _fetchFresh(action, params, key, ttl) {
  try {
    var body = Object.assign({ action: action, sessionId: getSessionId() }, params || {});
    var res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    var result = await res.json();
    if (result.ok) {
      _setCache(key, result, ttl);
      if (_onFreshData) _onFreshData(action, result);
    }
  } catch (e) { /* silent */ }
}

// 書き込み後にキャッシュをクリア
function clearCache(actionPrefix) {
  var keys = [];
  for (var i = 0; i < sessionStorage.length; i++) {
    var k = sessionStorage.key(i);
    if (k && k.startsWith('api_' + (actionPrefix || ''))) keys.push(k);
  }
  for (var j = 0; j < keys.length; j++) sessionStorage.removeItem(keys[j]);
}

function requireLogin() {
  if (!getSessionId()) {
    location.href = 'index.html';
    return false;
  }
  return true;
}

function generateIdempotencyKey() {
  return 'IK-' + Date.now() + '-' + Math.random().toString(36).substr(2, 8);
}
