/* PR Worker — UI (app + web preview) */
(function () {
  'use strict';

  var IS_APP = typeof window.Android !== 'undefined';
  var S = {
    state: null,
    route: null,
    filter: 'all',
    seq: 0,
    pending: {}
  };

  var P = { bg: 'black', bgc: '#3a4a5a', accent: 'green', size: 'm', rad: 'm', lang: 'ar' };
  var BGS = { black: '#0F1113', gray: '#1A1E21', navy: '#0C1726', forest: '#0B1512', beige: '#F4EFE6', white: '#FFFFFF', wheat: '#E8D6B4', custom: null };
  var BGNAME = { black: 'أسود', gray: 'رمادي غامق', navy: 'كحلي', forest: 'أخضر غامق', beige: 'بيج', white: 'أبيض', wheat: 'طحيني', custom: 'لون تاني' };
  var SIZENAME = { s: 'صغير', m: 'متوسط', l: 'كبير' };
  var RADNAME = { s: 'حادة', m: 'متوسطة', l: 'دائرية' };
  var ACCENTS = {
    green:  ['#0B8368', 'أخضر'],
    blue:   ['#2F6FED', 'أزرق'],
    purple: ['#7C4DFF', 'بنفسجي'],
    orange: ['#E07B2A', 'برتقالي'],
    red:    ['#D9574A', 'أحمر']
  };

  function hexA(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function loadPrefs() {
    try {
      var r = JSON.parse(localStorage.getItem('prw.prefs') || '{}');
      ['theme', 'accent', 'lang', 'bg', 'size', 'rad'].forEach(function (k) { if (r[k]) P[k] = r[k]; });
      if (r.bgc) P.bgc = r.bgc;
    } catch (e) {}
    sanitizePrefs();
    var q = location.search || '';
    var m;
    if ((m = q.match(/[?&]theme=(dark|light)/))) P.theme = m[1];
    if ((m = q.match(/[?&]accent=([a-z]+)/)) && ACCENTS[m[1]]) P.accent = m[1];
    if ((m = q.match(/[?&]bg=([a-z]+)/)) && BGS[m[1]] !== undefined) P.bg = m[1];
    if ((m = q.match(/[?&]lang=(ar|en)/))) P.lang = m[1];
  }
  function savePrefs() {
    try { localStorage.setItem('prw.prefs', JSON.stringify(P)); } catch (e) {}
  }
  function hx(c) {
    c = String(c).replace('#', '');
    if (c.length === 3) c = c.split('').map(function (x) { return x + x; }).join('');
    return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
  }
  function mix(a, b, t) {
    var A = hx(a), B = hx(b);
    return 'rgb(' + A.map(function (v, i) { return Math.round(v + (B[i] - v) * t); }).join(',') + ')';
  }
  function lum(c) { var A = hx(c); return (0.2126 * A[0] + 0.7152 * A[1] + 0.0722 * A[2]) / 255; }

  function ch(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  function lumRgb(c) { return 0.2126 * ch(c[0]) + 0.7152 * ch(c[1]) + 0.0722 * ch(c[2]); }
  function crRgb(a, b) { var L1 = lumRgb(a), L2 = lumRgb(b); if (L1 < L2) { var t = L1; L1 = L2; L2 = t; } return (L1 + 0.05) / (L2 + 0.05); }
  function mixRgb(a, b, t) {
    var A = hx(a), B = hx(b);
    return [Math.round(A[0] + (B[0] - A[0]) * t), Math.round(A[1] + (B[1] - A[1]) * t), Math.round(A[2] + (B[2] - A[2]) * t)];
  }
  function rgbHex(c) { return '#' + c.map(function (v) { return ('0' + Math.max(0, Math.min(255, Math.round(v))).toString(16)).slice(-2); }).join(''); }
  function alphaFor(baseHex, bgRgb, target) {
    var last = 1;
    for (var a = 1; a >= 0.25; a -= 0.02) {
      if (crRgb(mixRgb(baseHex, rgbHex(bgRgb), 1 - a), bgRgb) >= target) last = a; else break;
    }
    return Math.round(last * 100) / 100;
  }
  function inkFor(bgRgb, baseHex, towardHex, target) {
    for (var t = 0; t <= 0.9; t += 0.05) {
      var c = mixRgb(baseHex, towardHex, t);
      if (crRgb(c, bgRgb) >= target) return rgbHex(c);
    }
    return rgbHex(mixRgb(baseHex, towardHex, 0.9));
  }

  var BG_ALIAS = { plain: 'black', gradient: 'black', dots: 'black', grid: 'black', mesh: 'black' };
  function isHex(c) { return typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c); }
  function sanitizePrefs() {
    if (BG_ALIAS[P.bg]) P.bg = BG_ALIAS[P.bg];
    if (P.bg !== 'custom' && BGS[P.bg] === undefined) P.bg = 'black';
    if (!isHex(P.bgc)) P.bgc = '#3a4a5a';
    if (!ACCENTS[P.accent]) P.accent = 'green';
    if (['s', 'm', 'l'].indexOf(P.size) < 0) P.size = 'm';
    if (['s', 'm', 'l'].indexOf(P.rad) < 0) P.rad = 'm';
    if (P.lang !== 'en') P.lang = 'ar';
  }
  function bgHex() {
    var c = P.bg === 'custom' ? P.bgc : BGS[P.bg];
    return isHex(c) ? c : BGS.black;
  }

  function applyPrefs() {
    var d = document.documentElement;
    var bg = bgHex();
    var L = lum(bg);
    var light = isFinite(L) ? L > 0.55 : false;
    var a = (ACCENTS[P.accent] || ACCENTS.green)[0];
    d.setAttribute('data-theme', light ? 'light' : 'dark');
    d.setAttribute('data-fs', P.size || 'm');
    d.setAttribute('data-rad', P.rad || 'm');
    d.setAttribute('dir', P.lang === 'en' ? 'ltr' : 'rtl');
    d.setAttribute('lang', P.lang === 'en' ? 'en' : 'ar');
    var v = d.style;
    v.setProperty('--bg', bg);
    v.setProperty('--panel', light ? mix(bg, '#000000', 0.03) : mix(bg, '#000000', 0.25));
    v.setProperty('--card', light ? '#FFFFFF' : mix(bg, '#FFFFFF', 0.035));
    v.setProperty('--card-2', light ? mix(bg, '#000000', 0.045) : mix(bg, '#FFFFFF', 0.06));
    v.setProperty('--line', light ? mix(bg, '#000000', 0.13) : mix(bg, '#FFFFFF', 0.10));
    v.setProperty('--line-soft', light ? mix(bg, '#000000', 0.07) : mix(bg, '#FFFFFF', 0.06));
    var bgRgb = hx(bg);
    var cardRgb = light ? [255, 255, 255] : mixRgb(bg, '#FFFFFF', 0.035);
    var inkHex = light ? '#14170F' : '#F2F5F3';
    var inkRgb = hx(inkHex);
    var worstBg = crRgb(inkRgb, bgRgb) < crRgb(inkRgb, cardRgb) ? bgRgb : cardRgb;
    var mutedA = Math.max(light ? 0.62 : 0.60, alphaFor(inkHex, worstBg, 4.6));
    var faintA = Math.max(light ? 0.45 : 0.42, alphaFor(inkHex, worstBg, 4.5));
    v.setProperty('--text', inkHex);
    v.setProperty('--muted', 'rgba(' + inkRgb[0] + ',' + inkRgb[1] + ',' + inkRgb[2] + ',' + mutedA + ')');
    v.setProperty('--faint', 'rgba(' + inkRgb[0] + ',' + inkRgb[1] + ',' + inkRgb[2] + ',' + faintA + ')');
    v.setProperty('--dot', light ? 'rgba(12,19,16,.10)' : 'rgba(255,255,255,.10)');
    v.setProperty('--topbar', light ? 'rgba(244,239,230,.88)' : 'rgba(15,17,19,.86)');
    v.setProperty('--green', a);
    v.setProperty('--green-ink', inkFor(worstBg, a, light ? '#000000' : '#FFFFFF', 4.6));
    v.setProperty('--green-dim', hexA(a, light ? 0.14 : 0.12));
    v.setProperty('--green-20', hexA(a, 0.2));
    v.setProperty('--green-30', hexA(a, 0.3));
    var aRgb = hx(a);
    var onW = crRgb([255, 255, 255], aRgb), onD = crRgb(hx('#08130E'), aRgb);
    v.setProperty('--on-accent', onW >= onD ? '#FFFFFF' : '#08130E');
    v.setProperty('--bg-glow', 'radial-gradient(90% 55% at 100% 0%, ' + hexA(a, light ? 0.10 : 0.09) + ', rgba(0,0,0,0) 62%)');
    if (document.body) document.body.setAttribute('data-bg', 'plain');
  }

  var I = {
    owner: '<path d="M4 8.5l4 3 4-6 4 6 4-3-2 10H6z"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.4 9.2a2.7 2.7 0 1 1 3.8 2.5c-.9.4-1.2 1-1.2 1.9v.3"/><circle cx="12" cy="17" r=".9" fill="currentColor" stroke="none"/>',
    chat: '<path d="M20 15.2a2.6 2.6 0 0 1-2.6 2.6H8.4L4 21V6.6A2.6 2.6 0 0 1 6.6 4h10.8A2.6 2.6 0 0 1 20 6.6z"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.5 2.5 2.5 15 0 18M12 3c-2.5 2.5-2.5 15 0 18"/>',
    home: '<path d="M4 10.5 12 4l8 6.5"/><path d="M6.5 9.5V19h11V9.5"/>',
    user: '<circle cx="12" cy="8.5" r="3.6"/><path d="M5 20a7 7 0 0 1 14 0"/>',
    users: '<circle cx="9" cy="8" r="3"/><path d="M3.5 19c0-2.7 2.4-4.6 5.5-4.6s5.5 1.9 5.5 4.6"/><path d="M16 5.4a3 3 0 0 1 0 5.4"/><path d="M17.6 14.6c1.8.7 2.9 2.2 2.9 4.4"/>',
    bolt: '<path d="M13 3 5.5 13.5H11l-1 7.5 7.5-10.5H12z"/>',
    clock: '<circle cx="12" cy="12" r="8.2"/><path d="M12 7.6V12l3 1.9"/>',
    gear: '<circle cx="12" cy="12" r="2.8"/><path d="M19.2 15a1.6 1.6 0 0 0 .3 1.8 2 2 0 1 1-2.7 2.7 1.6 1.6 0 0 0-2.7 1.1 2 2 0 1 1-3.9 0 1.6 1.6 0 0 0-2.7-1.1 2 2 0 1 1-2.7-2.7A1.6 1.6 0 0 0 3.6 15a2 2 0 1 1 0-3.9 1.6 1.6 0 0 0 1.1-2.7A2 2 0 1 1 7.4 5.7 1.6 1.6 0 0 0 10 4.6a2 2 0 1 1 3.9 0 1.6 1.6 0 0 0 2.7 1.1 2 2 0 1 1 2.7 2.7A1.6 1.6 0 0 0 20.4 11a2 2 0 1 1 0 3.9z"/>',
    follow: '<circle cx="10" cy="8" r="3"/><path d="M4.2 19c0-2.6 2.6-4.4 5.8-4.4s5.8 1.8 5.8 4.4"/><path d="M18 8.4v4.8M15.6 10.8h4.8"/>',
    heart: '<path d="M12 19.4S5.6 15.3 5.6 10.9A3.6 3.6 0 0 1 12 8.6a3.6 3.6 0 0 1 6.4 2.3c0 4.4-6.4 8.5-6.4 8.5z"/>',
    plus: '<path d="M12 5.5v13M5.5 12h13"/>',
    wallet: '<rect x="3.2" y="6.2" width="17.6" height="12.6" rx="3"/><path d="M3.2 10.2h17.6"/>',
    key: '<circle cx="8" cy="12" r="3.2"/><path d="M11.2 12H20m-3 0v3m-3-3v2.4"/>',
    check: '<path d="M4.5 12.5 9 17l10-10.5"/>',
    info: '<circle cx="12" cy="12" r="8.2"/><path d="M12 11v5.2M12 8.2v.2"/>',
    refresh: '<path d="M19 12a7 7 0 1 1-2.2-5.1"/><path d="M19.4 4.6v4h-4"/>'
  };

  var NAV_MAIN = [
    { k: 'home', t: 'الرئيسية', i: 'home' },
    { k: 'accounts', t: 'الحسابات', i: 'users' },
    { k: 'live', t: 'التنفيذ', i: 'bolt' },
    { k: 'history', t: 'السجل', i: 'clock' },
    { k: 'browser', t: 'المتصفح', i: 'globe' }
  ];
  var NAV = [
    { k: 'owner', t: 'لوحة المالك', i: 'owner' },
    { k: 'ownerusers', t: 'المستخدمين', i: 'users', sub: 1 },
    { k: 'owneraccs', t: 'حسابات اللوحة', i: 'user', sub: 1 },
    { k: 'ownertickets', t: 'التذاكر', i: 'chat', sub: 1 },
    { k: 'ownerwarn', t: 'التحذيرات', i: 'bolt', sub: 1 },
    { k: 'settings', t: 'الإعدادات', i: 'gear' },
    { k: 'faq', t: 'أسئلة شائعة', i: 'help' },
    { k: 'support', t: 'الدعم', i: 'chat' }
  ];

  var GLOBE_SVG = '<svg viewBox="0 0 120 120" style="width:74px;height:74px;display:block"><defs><radialGradient id="gSph" cx="36%" cy="30%" r="72%"><stop offset="0%" stop-color="#9FE9FF"/><stop offset="34%" stop-color="#35B6F5"/><stop offset="68%" stop-color="#1470D6"/><stop offset="100%" stop-color="#0A2C7A"/></radialGradient><linearGradient id="gRing" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FFFFFF" stop-opacity=".95"/><stop offset="45%" stop-color="#CFEFFF" stop-opacity=".85"/><stop offset="100%" stop-color="#8FD4FF" stop-opacity=".45"/></linearGradient><radialGradient id="gGlow" cx="50%" cy="50%" r="50%"><stop offset="55%" stop-color="#2FA8FF" stop-opacity=".55"/><stop offset="100%" stop-color="#2FA8FF" stop-opacity="0"/></radialGradient><filter id="gSoft"><feGaussianBlur stdDeviation="2.2"/></filter></defs><circle cx="60" cy="60" r="52" fill="url(#gGlow)"/><circle cx="60" cy="58" r="34" fill="url(#gSph)"/><g opacity=".92"><path fill="#DFF4FF" d="M34 44c4-3 10-4 13-1 3 3 1 6 4 8 3 2 1 6-3 7-4 1-7-1-9-4-2-4-7-7-5-10z"/><path fill="#DFF4FF" d="M40 62c3-1 6 1 6 5s-2 9-5 12c-2 2-4 0-4-3 0-5 0-13 3-14z"/><path fill="#EAF7FF" d="M64 32c5-2 12-1 15 3 2 3-2 5-5 5-4 0-9-1-11-4-1-2 0-3 1-4z"/><path fill="#EAF7FF" d="M66 44c6-1 13 1 15 5 2 4-2 8-7 8-4 0-7-2-9-5-1-3-1-7 1-8z"/><path fill="#DFF4FF" d="M70 62c5-1 9 1 10 5 1 5-2 10-6 11-3 1-6-2-6-6 0-4 0-9 2-10z"/><path fill="#CFEFFF" d="M86 54c3 0 5 2 4 5-1 3-4 4-6 2-2-2-1-7 2-7z"/></g><g stroke="#BFEBFF" stroke-width=".9" fill="none" opacity=".55"><ellipse cx="60" cy="58" rx="34" ry="34"/><ellipse cx="60" cy="58" rx="12" ry="34"/><ellipse cx="60" cy="58" rx="24" ry="34"/><path d="M26 58h68M31 44h58M31 72h58"/></g><ellipse cx="60" cy="60" rx="50" ry="22" fill="none" stroke="url(#gRing)" stroke-width="7" transform="rotate(-18 60 60)"/><ellipse cx="60" cy="60" rx="50" ry="22" fill="none" stroke="#FFFFFF" stroke-opacity=".5" stroke-width="1.4" transform="rotate(-18 60 60)"/><ellipse cx="40" cy="26" rx="13" ry="7" fill="#FFFFFF" opacity=".55" filter="url(#gSoft)" transform="rotate(-25 40 26)"/><ellipse cx="46" cy="22" rx="6" ry="3" fill="#FFFFFF" opacity=".85" transform="rotate(-25 46 22)"/><ellipse cx="60" cy="104" rx="26" ry="6" fill="#3FB4FF" opacity=".35" filter="url(#gSoft)"/></svg>';

  var TITLES = {
    home: ['الرئيسية', ''],
    accounts: ['الحسابات', ''],
    live: ['التنفيذ', ''],
    history: ['السجل والأرباح', ''],
    owner: ['لوحة المالك', ''],
    ownerusers: ['المستخدمين', ''],
    owneraccs: ['حسابات اللوحة', ''],
    ownertickets: ['تذاكر المستخدمين', ''],
    ownerwarn: ['التحذيرات', ''],
    settings: ['الإعدادات', ''],
    faq: ['أسئلة شائعة', ''],
    support: ['الدعم', ''],
    start: ['البداية', '']
  };

  // ---------- bridge ----------
  function call(method, args) {
    if (!IS_APP) return webReply(method, args);
    return new Promise(function (resolve) {
      var id = 'c' + (++S.seq);
      S.pending[id] = resolve;
      try {
        window.Android.call(id, method, JSON.stringify(args || {}));
      } catch (e) {
        delete S.pending[id];
        resolve({ ok: false });
      }
    });
  }

  window.PRW = {
    resolve: function (id, data) {
      var fn = S.pending[id];
      if (fn) { delete S.pending[id]; fn(data); }
    },
    refresh: function () { load(true); }
  };

  // ---------- browser store: everything below works for real in the browser ----------
  var WKEY = 'prw.store.v1';
  function wget() { try { return JSON.parse(localStorage.getItem(WKEY) || '{}') || {}; } catch (e) { return {}; } }
  function wset(o) { try { localStorage.setItem(WKEY, JSON.stringify(o)); } catch (e) {} }
  function wdef() {
    var d = wget();
    if (!d.settings) d.settings = {};
    if (!d.settings.speed) d.settings.speed = 'normal';
    if (!d.settings.dailyCap) d.settings.dailyCap = 60;
    if (!d.settings.hourlyCap) d.settings.hourlyCap = 6;
    if (!d.settings.workMins) d.settings.workMins = 10;
    if (!d.settings.restMins) d.settings.restMins = 20;
    if (d.settings.accepted === undefined) d.settings.accepted = false;
    if (d.settings.autoRotate === undefined) d.settings.autoRotate = false;
    if (d.settings.concurrency === undefined) d.settings.concurrency = 1;
    if (!Array.isArray(d.settings.selected)) d.settings.selected = [];
    if (d.settings.testMode === undefined) d.settings.testMode = true;
    if (d.settings.notifications === undefined) d.settings.notifications = true;
    if (!d.history) d.history = [];
    if (!d.accounts) d.accounts = [];
    if (!d.run) d.run = { running: false, paused: false, since: 0 };
    if (typeof d.key !== 'string') d.key = '';
    return d;
  }
  function dayStart(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function wtotals(d) {
    var names = ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'], bars = [];
    for (var i = 0; i < 7; i++) bars.push({ v: 0, d: names[i] });
    var t0 = dayStart(Date.now()), week = t0 - 6 * 86400000;
    var tt = { todayCount: 0, weekCount: 0, totalCount: 0, todayEarn: 0, weekEarn: 0, totalEarn: 0, pending: 0, bars: bars };
    (d.history || []).forEach(function (h) {
      var t = Number(h.t) || 0, r = Number(h.reward) || 0;
      tt.totalCount++; tt.totalEarn += r;
      if (h.st === 'on_check') tt.pending++;
      if (t >= week) {
        tt.weekCount++; tt.weekEarn += r;
        var idx = 6 - Math.round((t0 - dayStart(t)) / 86400000);
        if (idx >= 0 && idx < 7) bars[idx].v += r;
      }
      if (t >= t0) { tt.todayCount++; tt.todayEarn += r; }
    });
    return tt;
  }
  function wstate() {
    var d = wdef();
    return {
      ok: true, preview: false, hasKey: !!(d.key && d.key.length > 8), key: d.key,
      settings: d.settings, accounts: d.accounts, totals: wtotals(d),
      worker: {
        running: !!d.run.running, paused: !!d.run.paused, note: '',
        available: null, lastApi: d.run.lastApi || '', current: {}, queue: [],
        slots: (d.run.slots || []).map(function (x) { return { username: x.username, until: x.until }; })
      },
      history: (d.history || []).slice(0, 60), today: '', now: Date.now()
    };
  }
  var W_TIMER = null;
  function actsSince(ms) {
    var t = Date.now(), n = 0;
    (st().history || []).forEach(function (x) { if (x.t >= t - ms) n++; });
    return n;
  }

  var REASONS = {
    banned: ['إنستجرام وقفت الحساب', 'الحساب مقفول من إنستجرام. امسحه من هنا وراجعه من إنستجرام.'],
    unlinked: ['الحساب مش مربوط بالخدمة', 'أضفه تاني من pr.social وبعدها اضغط «زامن».'],
    check_failed: ['الحساب فشل في فحص الخدمة', 'ظبط البروفايل (صورة، منشورات، متابعين حقيقيين) وبعدها أضفه تاني.'],
    check_pending: ['الحساب مستني فحص من الخدمة', 'استنى شوية لحد ما الفحص يخلص.'],
    not_confirmed: ['الحساب محتاج تأكيد', 'اعمل أول لايك للحساب من إنستجرام نفسه وبعدها شغّله.'],
    limit_hour: ['خلص حد الساعة اللي انت حددته', 'استنى بداية الساعة الجديدة أو ارفع الحد من الإعدادات.'],
    limit_day: ['خلص حد اليوم اللي انت حددته', 'استنى بكرة أو ارفع الحد من الإعدادات.'],
    account_paused: ['إنستجرام وقّفت الحساب مؤقتًا', 'سيبه يرتاح كام ساعة وبعدها شغّله تاني.'],
    account_limit: ['إنستجرام حطت حد على الحساب دلوقتي', 'استنى المدة اللي إنستجرام طلبتها وبعدها شغّله.'],
    session: ['الجلسة انتهت', 'اضغط «تسجيل الدخول من جديد» من قائمة الحساب.'],
    offline: ['الإنترنت فصل أو الخدمة مش راضية', 'اتأكد من النت واضغط «زامن» تاني.'],
    user: ['انت وقّفت الحساب', 'اضغط «شغّل الحساب» من قائمته لما تحب.'],
    unknown: ['وقف بسبب غير معروف', 'جرّب «شغّل الحساب»، ولو وقف تاني امسحه وأضفه من جديد.']
  };

  function stopInfo(a) {
    var k = a.stopReason || 'unknown';
    if (!REASONS[k]) k = 'unknown';
    return REASONS[k];
  }

  function clockStr(ts) {
    var d = new Date(ts), h = d.getHours(), m = d.getMinutes();
    var ap = h < 12 ? 'ص' : 'م', hh = h % 12; if (hh === 0) hh = 12;
    return hh + ':' + (m < 10 ? '0' + m : m) + ' ' + ap;
  }

  function activeAccounts(s) {
    var now = Date.now();
    var pool = (s.accounts || []).filter(function (a) {
      if (a.status === 'stopped') return false;
      if (s.settings.selected && s.settings.selected.length) return s.settings.selected.indexOf(a.username) >= 0;
      return true;
    });
    if (!s.run.slots) s.run.slots = [];
    var want = Math.max(1, Math.min(s.settings.concurrency || 1, pool.length || 1));
    var keep = [];
    s.run.slots.forEach(function (sl) {
      var acc = null;
      pool.forEach(function (a) { if (a.username === sl.username) acc = a; });
      if (!acc) return;
      if (now < sl.until) { keep.push(sl); return; }
      var rm = acc.restMins || s.settings.restMins || 20;
      if (s.settings.autoRotate) rm = 5 + Math.floor(Math.random() * 11);
      acc.restUntil = now + rm * 60000;
    });
    s.run.slots = keep;
    var used = keep.map(function (x) { return x.username; });
    var cands = pool.filter(function (a) {
      return used.indexOf(a.username) < 0 && (!a.restUntil || a.restUntil <= now);
    });
    var rot = s.run.rot || 0;
    for (var i = 0; i < cands.length && s.run.slots.length < want; i++) {
      var a2 = cands[(rot + i) % cands.length];
      if (!a2) continue;
      if (used.indexOf(a2.username) >= 0) continue;
      var wm = a2.workMins || s.settings.workMins || 10;
      if (s.settings.autoRotate) wm = 3 + Math.floor(Math.random() * 6);
      s.run.slots.push({ username: a2.username, until: now + wm * 60000 });
      used.push(a2.username);
    }
    s.run.rot = pool.length ? (rot + 1) % pool.length : 0;
    return pool.filter(function (a) {
      return s.run.slots.some(function (x) { return x.username === a.username; });
    });
  }

  function slotOf(s, username) {
    var r = null;
    if (!s || !s.run || !s.run.slots) return r;
    s.run.slots.forEach(function (x) { if (x.username === username) r = x; });
    return r;
  }

  function wloop() {
    if (W_TIMER) { clearInterval(W_TIMER); W_TIMER = null; }
    var d = wdef();
    if (!d.run.running) return;
    W_TIMER = setInterval(function () {
      var s = wdef();
      if (!s.run.running) { clearInterval(W_TIMER); W_TIMER = null; return; }
      if (s.run.paused || !s.settings.testMode) return;
      var hCap = s.settings.hourlyCap || 6, dCap = s.settings.dailyCap || 60;
      if (actsSince(3600000) >= hCap || actsSince(86400000) >= dCap) {
        s.run.paused = true;
        var why = actsSince(86400000) >= dCap ? 'limit_day' : 'limit_hour';
        (s.run.slots || []).forEach(function (sl) { (s.accounts || []).forEach(function (x) { if (x.username === sl.username) x.stopReason = why; }); });
        wset(s);
        S.state = wstate();
        if (S.route === 'home' || S.route === 'live' || S.route === 'history' || S.route === 'settings') render();
        toast('وصلت للحد اللي انت حددته — وقفت. ارفع الحد أو ابدأ من جديد');
        return;
      }
      (s.accounts || []).forEach(function (a) { a.over = accOver(s, a) || ''; });
      var whos = activeAccounts(s).filter(function (a) { return !accOver(s, a); });
      var who = whos.length ? whos[0] : null;
      if (!who) {
        s.run.waiting = true;
        wset(s); S.state = wstate();
        if (S.route === 'home' || S.route === 'accounts' || S.route === 'live') render();
        return;
      }
      s.run.waiting = false;
      var acts = ['follow', 'like'];
      whos.forEach(function (w2) {
        var a = acts[Math.floor(Math.random() * acts.length)];
        s.history.unshift({
          act: a, acc: w2.username, target: a === 'like' ? '@demo_post' : '@demo_account',
          st: 'test', reward: 0, t: Date.now()
        });
      });
      s.history = s.history.slice(0, 200);
      s.run.lastApi = Date.now();
      wset(s);
      S.state = wstate();
      if (S.route === 'home' || S.route === 'live' || S.route === 'history') render();
    }, 12000);
  }
  var PROXY = 'https://prsocial-proxy.elshaer-horse-12-2026.workers.dev';
  function wapi(path, key) {
    var url = PROXY + '/api/v1' + path + (key ? (path.indexOf('?') >= 0 ? '&' : '?') + 'api_token=' + encodeURIComponent(key) : '');
    return fetch(url, { mode: 'cors', headers: { Accept: 'application/json' } })
      .then(function (r) {
        return r.text().then(function (t) {
          var b = null;
          try { b = JSON.parse(t); } catch (e) {}
          if (b === null) return { ok: false, blocked: true };
          return { ok: true, body: b };
        });
      })
      .catch(function () { return { ok: false, blocked: true }; });
  }
  var BLOCKED = 'مش قادر أوصل للسيرفر الوسيط دلوقتي. ';
  function webReply(method, args) {
    args = args || {};
    var d;
    if (method === 'state') return Promise.resolve(wstate());
    if (method === 'worker') return Promise.resolve(wstate().worker);
    if (method === 'start') {
      d = wdef();
      if (!d.settings.testMode) {
        return wapi('/services', d.key).then(function (r) {
          if (r.ok && r.body && r.body.error === 'api_token_invalid') {
            return { ok: false, message: 'المفتاح مش صح. حط مفتاح pr.social الصحيح الأول.' };
          }
          return { ok: false, message: 'التنفيذ الحقيقي محتاج جلسة إنستجرام، ودي بتتعمل جوه تطبيق الموبايل. في المتصفح فعّل «وضع التجربة» عشان تشوف الشاشات والسجل شغالين.' };
        });
      }
      d.run.running = true; d.run.paused = false; d.run.since = Date.now();
      wset(d); wloop();
      return Promise.resolve(wstate());
    }
    if (method === 'stop') { d = wdef(); d.run.running = false; d.run.paused = false; d.assignment = null; d.queue = []; wset(d); wloop(); return Promise.resolve(wstate()); }
    if (method === 'pause') { d = wdef(); d.run.paused = !!args.paused; wset(d); return Promise.resolve(wstate()); }
    if (method === 'setSetting') { d = wdef(); d.settings[args.key] = args.value; wset(d); wloop(); return Promise.resolve(wstate()); }
    if (method === 'setLimit') {
      d = wdef();
      var v = Math.max(1, Math.round(Number(args.value) || 1));
      if (args.key === 'hourly') d.settings.hourlyCap = Math.min(120, v);
      else if (args.key === 'work') d.settings.workMins = Math.min(240, v);
      else if (args.key === 'rest') d.settings.restMins = Math.min(720, v);
      else if (args.key === 'conc') d.settings.concurrency = Math.min(20, v);
      else d.settings.dailyCap = Math.min(2000, v);
      wset(d); return Promise.resolve(wstate());
    }
    if (method === 'setCap') {
      d = wdef();
      (d.accounts || []).forEach(function (a) { if (a.username === args.username) a.cap = args.value; });
      d.settings.dailyCap = args.value; wset(d); return Promise.resolve(wstate());
    }
    if (method === 'clearHistory') { d = wdef(); d.history = []; wset(d); return Promise.resolve(wstate()); }
    if (method === 'paste') {
      if (navigator.clipboard && navigator.clipboard.readText) {
        return navigator.clipboard.readText().then(function (t) { return { ok: !!t, text: t || '' }; }).catch(function () { return { ok: false }; });
      }
      return Promise.resolve({ ok: false });
    }
    if (method === 'verifyKey') {
      var k = String(args.key || '').trim();
      d = wdef();
      if (!k) return Promise.resolve({ ok: false, message: 'حط المفتاح الأول' });
      return wapi('/services', k).then(function (r) {
        var d2 = wdef();
        if (r.blocked) {
          d2.key = k; wset(d2);
          return { ok: false, saved: true, state: wstate(), message: 'المفتاح اتحفظ على الجهاز. ' + BLOCKED + 'التحقق الحقيقي محتاج سيرفر صغير.' };
        }
        if (r.body && r.body.error) return { ok: false, message: 'المفتاح مش راضي يشتغل: ' + r.body.error };
        if (!r.body || !(r.body.services || r.body.ok || Array.isArray(r.body))) return { ok: false, message: 'رد غير متوقع من pr.social' };
        d2.key = k; wset(d2);
        return { ok: true, state: wstate() };
      });
    }
    if (method === 'syncAccounts') {
      d = wdef();
      if (!d.key) return Promise.resolve({ ok: false, message: 'حط مفتاح pr.social الأول.' });
      return wapi('/accounts', d.key).then(function (r) {
        if (!r.ok) return { ok: false, message: BLOCKED + 'جرب تاني بعد شوية.' };
        if (r.body && r.body.error) return { ok: false, message: 'مش قادر أزامن: ' + r.body.error };
        var list = (r.body && (r.body.accounts || r.body.data)) || [];
        if (!Array.isArray(list)) return { ok: false, message: 'رد غير متوقع من pr.social' };
        var d2 = wdef();
        d2.accounts = list.map(function (a) {
          var u = typeof a === 'string' ? a : (a.username || a.account || a.name || '');
          var acc = { username: String(u).replace(/^@/, ''), status: 'connected', cap: (a && a.cap) || d2.settings.dailyCap || 80 };
          if (a && typeof a === 'object') {
            acc.pStatus = a.status || '';
            acc.checkStatus = a.check_status || '';
            if (a.status === 'banned') { acc.status = 'stopped'; acc.stopReason = 'banned'; }
            else if (a.status === 'unlinked') { acc.status = 'stopped'; acc.stopReason = 'unlinked'; }
            else if (a.check_status === 'failed') { acc.status = 'stopped'; acc.stopReason = 'check_failed'; }
            else if (a.check_status === 'pending') { acc.status = 'stopped'; acc.stopReason = 'check_pending'; }
          }
          return acc;
        }).filter(function (a) { return !!a.username; });
        wset(d2);
        return wstate();
      });
    }
    if (method === 'addAccount' || method === 'relogin') {
      return Promise.resolve({ ok: false, message: 'تسجيل دخول إنستجرام مش ممكن من المتصفح: إنستجرام مش بيسمح لموقع تاني يقرا الجلسة. ده بيتم جوه التطبيق على الموبايل.' });
    }
    if (method === 'setPhoto') {
      d = wdef();
      (d.accounts || []).forEach(function (a) { if (a.username === args.username) a.photo = args.photo || ''; });
      wset(d); return Promise.resolve(wstate());
    }
    if (method === 'removeAccount') {
      d = wdef(); d.accounts = (d.accounts || []).filter(function (a) { return a.username !== args.username; });
      wset(d); return Promise.resolve(wstate());
    }
    if (method === 'setAccountStatus') {
      d = wdef();
      (d.accounts || []).forEach(function (a) {
        if (a.username !== args.username) return;
        a.status = args.status;
        if (args.status === 'stopped') a.stopReason = a.stopReason || 'user';
        else a.stopReason = '';
      });
      wset(d); return Promise.resolve(wstate());
    }
    return Promise.resolve({ ok: false, message: 'مش متاح في المتصفح' });
  }

  var EN = {"الرئيسية": "Home", "الحسابات": "Accounts", "التنفيذ": "Running", "السجل والأرباح": "History & earnings", "السجل": "History", "الإعدادات": "Settings", "معاينة الشكل": "Design preview", "دي معاينة للشكل.": "This is a design preview.", "دي معاينة للشكل": "This is a design preview", "الشاشات فاضية عن قصد، والتنفيذ والأرباح بيشتغلوا جوه التطبيق.": "Screens are empty on purpose. Running and earnings happen inside the app.", "نزّل التطبيق": "Download app", "إغلاق": "Close", "الرصيد": "Balance", "لسه مفيش أرباح": "No earnings yet", "ابدأ التنفيذ": "Start running", "وقّف التنفيذ": "Stop", "حسابات شغالة": "Active accounts", "فعل النهاردة": "Actions today", "مهمة متاحة": "Tasks available", "آخر نشاط": "Recent activity", "مفيش نشاط لسه": "No activity yet", "أول فعل ينفّذه التطبيق هيظهر هنا بوقته وحسابه.": "The first action the app runs shows here with its time and account.", "مفيش حسابات لسه": "No accounts yet", "مفيش حسابات متضافة": "No accounts added", "ضيف حساب إنستجرام، سجّل الدخول مرة واحدة، وبعدها التطبيق يشتغل عليه لوحده.": "Add an Instagram account, sign in once, and the app runs on it by itself.", "ضيف حساب إنستجرام": "Add Instagram account", "كل حساب محتاج تسجيل دخول مرة واحدة بس. لو إنستجرام فصل الجلسة، الحساب يظهر «محتاج دخول» ويقف لحد ما تدخل تاني.": "Each account needs one sign-in. If Instagram ends the session, the account shows \"needs sign-in\" and waits until you sign in again.", "التنفيذ واقف": "Not running", "مش شغال دلوقتي": "Not running right now", "الطابور فاضي": "Queue is empty", "الطابور": "Queue", "الأفعال اللي بتتنفذ بتظهر هنا بالترتيب.": "Actions appear here in order as they run.", "أول ما تبدأ، التطبيق يسحب المهام وينفذها على حساباتك.": "Once you start, the app pulls tasks and runs them on your accounts.", "أرباح الأسبوع": "This week", "مفيش بيانات لسه. أول ما الحساب يشتغل، أرباح الأسبوع هتظهر هنا.": "No data yet. Once an account runs, weekly earnings show here.", "الأفعال": "Actions", "الكل": "All", "متابعة": "Follow", "لايك": "Like", "مفيش أفعال النهاردة": "No actions today", "كل فعل يتنفذ بيتسجل هنا بالمبلغ والحساب والوقت.": "Every action is logged here with its amount, account and time.", "كل فعل اتنفذ وكل مليم دخل": "Every action and every cent earned", "السرعة والحدود والمفتاح": "Speed, limits and key", "سرعة التنفيذ": "Speed", "فاصل 15 ثانية بين كل فعل عشان الحساب ميتقفلش": "15s gap between actions so the account stays safe", "فاصل 30 ثانية بين كل فعل عشان الحساب ميتقفلش": "30s gap between actions so the account stays safe", "فاصل 60 ثانية بين كل فعل عشان الحساب ميتقفلش": "60s gap between actions so the account stays safe", "هادية": "Slow", "عادية": "Normal", "سريعة": "Fast", "الحد اليومي لكل حساب": "Daily limit per account", "مفيش حسابات": "No accounts", "ضيف حساب الأول عشان تحدد حده اليومي.": "Add an account first to set its daily limit.", "عام": "General", "وضع التجربة": "Test mode", "يجرب المهام من غير أفعال حقيقية": "Runs tasks without real actions", "التنبيهات": "Alerts", "قولي لو حساب وقف أو الجلسة خلصت": "Tell me if an account stops or a session ends", "مفتاح pr.social": "pr.social key", "مش متسجل": "Not saved", "متسجل على الجهاز": "Saved on this device", "تغيير": "Change", "زامن الحسابات": "Sync accounts", "يقرأ الحسابات والحدود من pr.social": "Reads accounts and limits from pr.social", "الآن": "Now", "مسح السجل": "Clear history", "يمسح الأفعال المسجلة على الجهاز": "Deletes actions saved on this device", "مسح": "Clear", "واقف": "Stopped", "شغال": "Running", "متوقف مؤقتاً": "Paused", "المظهر": "Appearance", "الوضع": "Theme", "فاتح أو غامق": "Light or dark", "غامق": "Dark", "فاتح": "Light", "لون التطبيق": "Accent color", "اختار اللون اللي يريحك": "Pick the color you like", "الخلفية": "Background", "شكل خلفية الشاشات": "Screen background", "اللغة": "Language", "لغة واجهة التطبيق": "App language", "العربية": "Arabic", "تدرّج": "Gradient", "بسيط": "Plain", "نقاط": "Dots", "شبكة": "Grid", "محتاج دخول": "Needs sign-in", "متصل": "Connected", "مباشر": "Live", "متوقف": "Stopped", "بينفذ دلوقتي": "Running now", "جاهز يبدأ": "Ready", "مستني مهام": "Waiting for tasks", "الحساب شغال": "Account running", "الحساب موقوف": "Account stopped", "التطبيق شغال بس مفيش مهام متاحة دلوقتي.": "The app is running but no tasks are available right now.", "ملخص شغلك النهاردة": "Your day at a glance", "شغال على حساب واحد دلوقتي": "Working on one account right now", "سجّل الدخول من جديد": "Sign in again", "وقّف الحساب": "Stop account", "شغّل الحساب": "Start account", "امسح الحساب من الجهاز": "Remove account from device", "تسجيل الدخول من جديد": "Sign in again", "الجلسة خلصت": "Session ended", "الجلسة خلصت، سجّل الدخول تاني": "Session ended, sign in again", "المفتاح شغال": "Key works", "المفتاح مش راضي يشتغل": "Key is not working", "حط المفتاح الأول": "Add the key first", "بنتأكد من المفتاح…": "Checking the key…", "بزامن الحسابات…": "Syncing accounts…", "مش قادر أزامن": "Could not sync", "اتزامنت": "Synced", "بدأ التنفيذ": "Running started", "السجل اتمسح": "History cleared", "المفتاح اتلصق": "Key pasted", "مفيش حاجة في الكليبورد": "Nothing in the clipboard", "سجّل الدخول في إنستجرام": "Sign in to Instagram", "لصق": "Paste", "تحقق وابدأ": "Verify and start", "البداية": "Start", "الصق مفتاح pr.social، والتطبيق يجيب مهامك ويشتغل عليها بحساباتك.": "Paste your pr.social key and the app fetches your tasks and runs them on your accounts.", "المفتاح بيتوصل التطبيق بـ pr.social": "The key connects the app to pr.social", "المفتاح بيتحفظ على جهازك ومش بيتبعت لحد": "The key stays on your device and is never sent anywhere", "ابدأ من مفتاحك": "Start with your key", "باقي": "left", "ساعة": "h", "دقيقة": "min", "ثانية": "s", "فشل": "Failed", "جاري": "Loading", "قبل": "ago", "مفيش حساب متوصل": "No account connected", "إصدار الصفحة": "Page build", "المفتاح بيوصل التطبيق بـ pr.social": "The key connects the app to pr.social", "المظهر والألوان": "Appearance", "الوضع واللون والخلفية واللغة": "Theme, color, background and language", "لون الأزرار": "Button color", "حجم الخط": "Text size", "زوايا الكروت": "Card corners", "صغير": "Small", "متوسط": "Medium", "كبير": "Large", "حادة": "Sharp", "متوسطة": "Medium", "دائرية": "Round", "أسود": "Black", "رمادي غامق": "Dark gray", "كحلي": "Navy", "أخضر غامق": "Dark green", "بيج": "Beige", "أبيض": "White", "طحيني": "Wheat", "لون تاني": "Custom", "أخضر": "Green", "أزرق": "Blue", "بنفسجي": "Purple", "برتقالي": "Orange", "أحمر": "Red"};
  var ENK = Object.keys(EN).sort(function (a, b) { return b.length - a.length; });
  function tr(s) {
    if (P.lang !== 'en' || !s) return s;
    for (var i = 0; i < ENK.length; i++) { if (s.indexOf(ENK[i]) >= 0) s = s.split(ENK[i]).join(EN[ENK[i]]); }
    return s;
  }
  function translateDom() {
    if (P.lang !== 'en') return;
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null), nodes = [], n;
    while ((n = w.nextNode())) nodes.push(n);
    nodes.forEach(function (node) {
      var v = node.nodeValue;
      if (v && /[\u0600-\u06FF]/.test(v)) node.nodeValue = tr(v);
    });
    Array.prototype.forEach.call(document.querySelectorAll('[aria-label],[title],[placeholder]'), function (el) {
      ['aria-label', 'title', 'placeholder'].forEach(function (a) {
        var v = el.getAttribute(a);
        if (v && /[\u0600-\u06FF]/.test(v)) el.setAttribute(a, tr(v));
      });
    });
  }

  // ---------- helpers ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function ic(name) {
    return '<svg class="icon" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor"' +
      ' stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"' +
      ' xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' + (I[name] || '') + '</svg>';
  }
  function money(v) { return '$' + (Math.round((Number(v) || 0) * 100) / 100).toFixed(2); }
  function hasMoney(v) { return Number(v) > 0; }
  function ago(ts) {
    if (!ts) return '';
    var d = Date.now() - ts;
    if (d < 60000) return 'قبل ' + Math.max(1, Math.round(d / 1000)) + ' ثانية';
    if (d < 3600000) return 'قبل ' + Math.round(d / 60000) + ' دقيقة';
    if (d < 86400000) return 'قبل ' + Math.round(d / 3600000) + ' ساعة';
    return 'قبل ' + Math.round(d / 86400000) + ' يوم';
  }
  function hhmm(ts) {
    try { return new Date(ts).toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return ''; }
  }
  function actLabel(a) { return a === 'like' ? 'لايك' : 'متابعة'; }
  function openBrowser() {
    var url = 'https://www.instagram.com/';
    if (IS_APP) {
      try {
        if (window.Android && typeof window.Android.openBrowser === 'function') { window.Android.openBrowser(url); return; }
      } catch (e) {}
    }
    var w = null;
    try { w = window.open(url, '_blank', 'noopener'); } catch (e) {}
    if (!w) toast('المتصفح منع فتح النافذة — دوس على «المتصفح» تاني');
    else toast('فتحت إنستجرام في تاب جديد');
  }

  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.classList.remove('on'); }, 2600);
  }
  function st() { return S.state || wstate(); }
  function accounts() { return (IS_APP ? (st().accounts || []) : (wdef().accounts || [])); }
  function totals() { return st().totals || {}; }
  function worker() { return st().worker || {}; }
  function settings() { return st().settings || {}; }
  function stats() {
    var accs = accounts(), T = tickets(), W = warns();
    var names = {};
    accs.forEach(function (a) { names[a.username] = 1; });
    return {
      users: accs.length,
      live: accs.filter(function (a) { return a.status !== 'stopped'; }).length,
      tickets: T.length,
      openTickets: T.filter(function (t) { return t.status === 'open'; }).length,
      warns: W.length,
      warnsMine: W.filter(function (w) { return w.user === '*' || names[w.user]; }).length,
      warnsUnreadMine: W.filter(function (w) { return !w.read && (w.user === '*' || names[w.user]); }).length
    };
  }
  function connected() { return accounts().filter(function (a) { return a.status === 'connected'; }).length; }

  function empty(iconName, title, desc, action) {
    return '<div class="empty"><div class="ic">' + ic(iconName) + '</div>' +
      '<div class="t">' + esc(title) + '</div>' +
      '<div class="d">' + esc(desc) + '</div>' +
      (action ? action : '') + '</div>';
  }

  function previewNote() { return ''; }


  var PAGE_BUILD = '202701021050';
  var AVIEW = 'main';
  var ATRIG = null;
  var ANAME = { bg: 'الخلفية', accent: 'لون الأزرار', size: 'حجم الخط', rad: 'زوايا الكروت', lang: 'اللغة', speed: 'سرعة التنفيذ', cap: 'الحد اليومي' };
  function aval(k) {
    if (k === 'bg') return BGNAME[P.bg] || '';
    if (k === 'accent') return (ACCENTS[P.accent] || ACCENTS.green)[1];
    if (k === 'size') return SIZENAME[P.size] || '';
    if (k === 'rad') return RADNAME[P.rad] || '';
    return P.lang === 'ar' ? 'العربية' : 'English';
  }
  function arowHTML(k) {
    return '<button class="arw" data-act="amenu:open:' + k + '">' +
      '<span class="arw-t">' + ANAME[k] + '</span>' +
      '<span class="arw-v">' + aval(k) + '</span>' +
      '<svg class="arw-c" viewBox="0 0 24 24"><path d="M6.5 9.5 12 15l5.5-5.5"/></svg>' +
    '</button>';
  }
  function aoptHTML(k, val, label, extra, on) {
    return '<button class="aopt' + (on ? ' on' : '') + '" data-act="' + k + ':' + val + '">' +
      (extra || '') + '<span class="aopt-t">' + label + '</span>' +
      '<svg class="aopt-k" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg>' +
    '</button>';
  }
  function appearanceHTML() {
    var head = '<div class="ahead">' +
      (AVIEW === 'main'
        ? '<div class="atitle">الإعدادات</div>'
        : '<button class="ax" data-act="amenu:back" aria-label="رجوع"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>' +
          '<div class="atitle">' + ANAME[AVIEW] + '</div>') +
      '<button class="ax" data-act="menu:close" aria-label="إغلاق"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
    '</div>';
    if (AVIEW === 'main') {
      return head + '<div class="arows">' + arowHTML('bg') + arowHTML('accent') + arowHTML('size') + arowHTML('rad') + arowHTML('lang') + '</div>';
    }
    var body = '';
    if (AVIEW === 'bg') {
      body = Object.keys(BGS).map(function (k) {
        var dot = k === 'custom'
          ? '<label class="adot-wrap"><input type="color" id="bgCustom" value="' + (P.bgc || '#3a4a5a') + '"><i class="adot" style="background:' + (P.bgc || '#3a4a5a') + '"></i></label>'
          : '<i class="adot" style="background:' + BGS[k] + '"></i>';
        return aoptHTML('bg', k, BGNAME[k], dot, P.bg === k);
      }).join('');
    } else if (AVIEW === 'accent') {
      body = Object.keys(ACCENTS).map(function (k) {
        return aoptHTML('accent', k, ACCENTS[k][1], '<i class="adot" style="background:' + ACCENTS[k][0] + '"></i>', P.accent === k);
      }).join('');
    } else if (AVIEW === 'size') {
      body = ['s', 'm', 'l'].map(function (k) { return aoptHTML('size', k, SIZENAME[k], null, P.size === k); }).join('');
    } else if (AVIEW === 'rad') {
      body = ['s', 'm', 'l'].map(function (k) { return aoptHTML('rad', k, RADNAME[k], null, P.rad === k); }).join('');
    } else if (AVIEW === 'speed') {
      var sp = settings().speed || 'normal';
      body = [['calm', 'هادية'], ['normal', 'عادية'], ['fast', 'سريعة']].map(function (x) {
        return aoptHTML('speed', x[0], x[1], null, sp === x[0]);
      }).join('');
    } else if (AVIEW === 'cap') {
      var lst = accounts();
      body = lst.length ? lst.map(function (a) {
        var c = a.cap || settings().dailyCap || 80;
        return '<div class="aopt"><span class="aopt-t">@' + esc(a.username) + '</span>' +
          '<span class="stepper"><button data-act="cap:-" data-user="' + esc(a.username) + '">−</button>' +
          '<b>' + c + '</b><button data-act="cap:+" data-user="' + esc(a.username) + '">+</button></span></div>';
      }).join('') : '<div class="aopt"><span class="aopt-t">مفيش حسابات</span></div>';
    } else {
      body = aoptHTML('lang', 'ar', 'العربية', null, P.lang === 'ar') + aoptHTML('lang', 'en', 'English', null, P.lang === 'en');
    }
    return head + '<div class="aopts">' + body + '</div>';
  }

  function menuEl() { return document.getElementById('appearanceMenu'); }
  function menuOpen() { var m = menuEl(); return !!m && m.classList.contains('on'); }

  function positionMenu(trigger) {
    var m = menuEl(), b = trigger;
    if (b && !b.getBoundingClientRect().width) b = null;
    var w = Math.min(300, window.innerWidth - 24);
    var r = b ? b.getBoundingClientRect() : { top: 56, right: window.innerWidth - 12, bottom: 96, width: 0 };
    var h = m.offsetHeight || 330;
    var top = r.bottom + 6;
    var left = r.right - w;
    if (left < 12) left = 12;
    if (left + w > window.innerWidth - 12) left = window.innerWidth - w - 12;
    if (top + h > window.innerHeight - 12) top = Math.max(12, r.top - h - 6);
    m.style.width = w + 'px';
    m.style.top = top + 'px';
    m.style.left = left + 'px';
  }

  function renderAppearance() {
    var m = menuEl();
    if (!m) return;
    m.innerHTML = appearanceHTML();
    translateDom();
  }

  function setAppearance(open, trigger) {
    var m = menuEl();
    if (!m) return;
    if (open) {
      AVIEW = 'main';
      ATRIG = trigger || null;
      renderAppearance();
      m.classList.add('on');
      positionMenu(trigger);
    } else {
      m.classList.remove('on');
    }
  }

  function afterPref() {
    applyPrefs();
    render();
    if (menuOpen()) { renderAppearance(); positionMenu(ATRIG); }
  }

  // ---------- screens ----------
  function screenHome() {
    var t = totals(), w = worker(), list = accounts(), recent = (st().history || []).slice(0, 3);
    var running = !!w.running;
    warnSync();
    var html = warnBanner();

    if (!st().key) {
      html += '<div class="card" style="margin-bottom:14px">' +
        '<div class="lab" style="color:var(--muted);font-size:12.5px">مفتاح pr.social</div>' +
        '<div class="sub" style="margin-top:6px">المفتاح مش متسجل على الجهاز ده. حطه مرة واحدة عشان التطبيق يجيب حساباتك ويشتغل عليها.</div>' +
        '<button class="btn" data-act="go:start" style="margin-top:12px">ابدأ من مفتاحك</button>' +
      '</div>';
    }

    html += '<div class="card hero balance">' +
      '<div class="lab">الرصيد</div>' +
      '<div class="amount num">' + (hasMoney(t.totalEarn) ? money(t.totalEarn) : '<span class="dash">—</span>') + '</div>' +
      '<div class="sub" style="font-size:12.5px">' +
        (hasMoney(t.todayEarn) ? 'النهاردة ' + money(t.todayEarn) : 'لسه مفيش أرباح') +
      '</div>' +
      '<div class="foot">' +
        (running
          ? (worker().paused
            ? '<button class="btn" data-act="resume">' + ic('bolt') + ' كمّل التنفيذ</button>'
            : '<button class="btn ghost" data-act="stop">' + ic('bolt') + ' وقّف التنفيذ</button>')
          : '<button class="btn" data-act="start">' + ic('bolt') + ' ابدأ التنفيذ</button>') +
        '<button class="btn ghost" data-act="go:history">السجل</button>' +
      '</div>' +
    '</div>';

    var hC = settings().hourlyCap || 6, dC = settings().dailyCap || 60;
    html += '<div class="card" style="margin-top:14px;display:flex;align-items:center;justify-content:space-between;gap:10px">' +
      '<div><div class="lab" style="font-size:12px;color:var(--muted)">حدودك</div>' +
      '<div class="sub" style="margin-top:4px">' + hC + ' في الساعة · ' + dC + ' في اليوم · النهاردة ' + actsSince(86400000) + '</div>' +
      (worker().running && (worker().slots || []).length ? '<div class="sub" style="margin-top:4px;color:var(--green-ink);font-weight:700">شغال على ' + esc(worker().slots.map(function (x) { return '@' + x.username; }).join(' و ')) + ' لحد ' + clockStr(worker().slots[0].until) + '</div>' : '') +
      '</div>' +
      '<button class="btn quiet sm" data-act="go:settings">تعديل</button>' +
    '</div>';

    if (!connected()) {
      html += '<div class="card" style="margin-top:14px">' +
        '<div class="lab" style="font-size:12px;color:var(--muted)">دخول الحساب</div>' +
        '<div class="sub" style="margin-top:6px">سجّل دخول إنستجرام مرة واحدة، وإحنا بنحفظ الجلسة بس — مش بنشوف ولا بنخزن الباسورد.</div>' +
        '<button class="btn" data-act="go:login" style="margin-top:12px">دخول الحساب</button>' +
      '</div>';
    }

    html += '<div class="stats">' +
      '<div class="stat"><div class="v num">' + connected() + '/' + list.length + '</div><div class="k">حسابات شغالة</div></div>' +
      '<div class="stat"><div class="v num">' + (t.todayCount || 0) + '</div><div class="k">فعل النهاردة</div></div>' +
      '<div class="stat"><div class="v num">' + (w.available == null ? '—' : w.available) + '</div><div class="k">مهمة متاحة</div></div>' +
    '</div>';

    html += '<div class="section"><div class="h2">آخر نشاط</div>' +
      (recent.length ? '<button class="btn quiet sm" data-act="go:history">الكل</button>' : '') + '</div>';

    if (!recent.length) {
      html += '<div class="rows">' + empty('clock', 'مفيش نشاط لسه', 'أول فعل ينفّذه التطبيق هيظهر هنا بوقته وحسابه.') + '</div>';
    } else {
      html += '<div class="rows">' + recent.map(rowHtml).join('') + '</div>';
    }
    return html;
  }

  function rowHtml(h) {
    var like = h.act === 'like';
    var ok = h.st === 'ok' || h.st === 'on_check';
    var meta = '@' + esc(h.acc || '') + ' · <span class="ltr">' + hhmm(h.t) + '</span>';
    if (h.st === 'on_check') meta += ' · لسه بتتأكد';
    if (h.st === 'test') meta += ' · تجربة';
    if (h.st === 'err') meta += ' · ' + esc(h.err || 'فشل');
    return '<div class="row">' +
      '<div class="ico">' + ic(like ? 'heart' : 'follow') + '</div>' +
      '<div class="body"><div class="t1">' + actLabel(h.act) + ' <span class="ltr">' + esc(h.target || '') + '</span></div>' +
      '<div class="t2">' + meta + '</div></div>' +
      '<div class="amt ' + (ok ? '' : 'off') + '">' + (h.st === 'test' ? 'تجربة' : (ok ? '+' + money(h.reward) : '—')) + '</div>' +
    '</div>';
  }

  function screenAccounts() {
    var list = accounts();
    var html = '';

    if (!list.length) {
      html += '<div class="card">' + empty('users', 'مفيش حسابات لسه',
        'ضيف حساب إنستجرام، سجّل الدخول مرة واحدة، وبعدها التطبيق يشتغل عليه لوحده.',
        '<button class="btn" data-act="add">' + ic('plus') + ' ضيف حساب إنستجرام</button>' +
        '<button class="btn quiet" data-act="sync" style="margin-top:10px">زامن الحسابات من pr.social</button>') + '</div>';
      html += '<div class="card plain" style="margin-top:14px">' +
        '<div class="sub">كل حساب محتاج تسجيل دخول مرة واحدة بس. لو إنستجرام فصل الجلسة، الحساب يظهر «محتاج دخول» ويقف لحد ما تدخل تاني.</div></div>';
      return html;
    }

    html += '<div class="section"><div class="h2">' + list.length + ' حسابات · ' + (worker().running ? (worker().slots || []).length : 0) + ' شغالين</div>' +
      '<span style="display:flex;gap:8px"><button class="btn quiet sm" data-act="sync">زامن</button>' +
      '<button class="btn quiet sm" data-act="add">' + ic('plus') + ' ضيف</button></span></div>';

    list.forEach(function (a) {
      var cap = a.cap || settings().dailyCap || 80;
      var used = a.todayCount || 0;
      var pct = Math.min(100, Math.round(used * 100 / Math.max(1, cap)));
      var tag = a.status === 'connected' ? '<span class="tag ok">متصل</span>'
        : (a.status === 'needs_login' ? '<span class="tag warn">محتاج دخول</span>' : '<span class="tag warn">الحساب متوقف</span>');
      var meta = a.status === 'needs_login' ? 'الجلسة خلصت، سجّل الدخول تاني'
        : (a.status === 'stopped' ? (a.lastError || 'متوقف — مش هيشتغل لحد ما تشغله')
          : (a.lastActionAt ? 'آخر فعل ' + ago(a.lastActionAt) : 'جاهز يبدأ'));
      var actv = slotOf(worker(), a.username), nowT = Date.now(), turn = '';
      var stopTxt = '';
      if (a.status === 'stopped') {
        var si = stopInfo(a);
        stopTxt = '<div style="margin-top:8px"><div style="font-size:13px;font-weight:800;color:var(--warn,#e0a800)">' + esc(si[0]) + '</div>' +
          '<div class="sub" style="font-size:12px;margin-top:2px">' + esc(si[1]) + '</div></div>';
      }
      if (a.status === 'stopped') {
        turn = '';
      } else if (worker().running) {
        if (actv && actv.username === a.username && nowT < actv.until) turn = 'شغال دلوقتي — لحد ' + clockStr(actv.until);
        else if (a.restUntil && a.restUntil > nowT) turn = 'مستريح لحد ' + clockStr(a.restUntil);
        else turn = 'مستني دوره';
      }

      html += '<div class="card acc" data-act="menu" data-user="' + esc(a.username) + '">' +
        '<div class="top">' +
          '<div class="avatar">' + (a.photo ? '<img src="' + esc(a.photo) + '" alt="">' : '<span>' + esc((a.username || '?').charAt(0).toUpperCase()) + '</span>') + '</div>' +
          '<div class="who"><div class="name">@' + esc(a.username) + '</div><div class="meta">' + esc(meta) + '</div>' +
            (turn ? '<div class="meta" style="color:var(--green-ink);font-weight:700">' + esc(turn) + '</div>' : '') + '</div>' +
          tag +
        '</div>' +
        stopTxt +
        '<div class="progress"><span class="n">' + used + ' / ' + cap + '</span><div class="bar"><i style="width:' + pct + '%"></i></div></div>' +
      '</div>';
    });
    return html;
  }

  function screenLive() {
    var w = worker(), cur = w.current || {}, q = w.queue || [], running = !!w.running;
    var html = '';

    html += '<div class="card hero">';
    if (running && cur.account) {
      html += '<div class="top" style="display:flex;align-items:center;gap:12px">' +
        '<div class="avatar"><span>' + esc((cur.account || '?').charAt(0).toUpperCase()) + '</span></div>' +
        '<div style="flex:1"><div class="name">@' + esc(cur.account) + '</div><div class="meta">بينفذ دلوقتي</div></div>' +
        '<span class="tag ok">مباشر</span></div>' +
        '<div style="margin:18px 0 10px;font-size:15px;font-weight:800">' + actLabel(cur.action) + ' <span class="ltr">' + esc(cur.target || '') + '</span></div>' +
        '<div class="progress" style="margin-top:0"><span class="n">' + (cur.progress || 0) + '%</span><div class="bar"><i style="width:' + (cur.progress || 0) + '%"></i></div></div>' +
        '<div class="tiny" style="margin-top:10px">باقي ' + (cur.nextIn || 0) + ' ثانية للفعل اللي بعده</div>';
    } else {
      html += empty('bolt', running ? (w.paused ? 'التنفيذ متوقف مؤقتاً' : 'مستني مهام') : 'التنفيذ واقف',
        running ? (w.paused ? 'التطبيق وقف نفسه — كمّله أو ارفع الحد.' : 'التطبيق شغال بس مفيش مهام متاحة دلوقتي.') : 'أول ما تبدأ، التطبيق يسحب المهام وينفذها على حساباتك.',
        running ? (w.paused ? '<button class="btn" data-act="resume">' + ic('bolt') + ' كمّل التنفيذ</button>' : '') : '<button class="btn" data-act="start">' + ic('bolt') + ' ابدأ التنفيذ</button>');
    }
    html += '</div>';

    html += '<div class="section"><div class="h2">الطابور</div></div>';
    if (!q.length) {
      html += '<div class="rows">' + empty('clock', 'الطابور فاضي', 'الأفعال اللي بتتنفذ بتظهر هنا بالترتيب.') + '</div>';
    } else {
      html += '<div class="rows">' + q.map(function (item) {
        var tag = item.state === 'تم' ? 'ok' : (item.state === 'جاري' ? 'warn' : '');
        return '<div class="row"><div class="ico">' + ic(item.action === 'like' ? 'heart' : 'follow') + '</div>' +
          '<div class="body"><div class="t1">' + actLabel(item.action) + ' <span class="ltr">' + esc(item.target || '') + '</span></div>' +
          '<div class="t2">@' + esc(item.account || '') + '</div></div>' +
          '<span class="tag ' + tag + '">' + esc(item.state) + '</span></div>';
      }).join('') + '</div>';
    }
    return html;
  }

  function screenHistory() {
    var t = totals(), bars = t.bars || [];
    var items = (st().history || []).filter(function (h) { return S.filter === 'all' || h.act === S.filter; });
    var max = 0.0001;
    bars.forEach(function (b) { if (b.v > max) max = b.v; });
    var best = -1;
    bars.forEach(function (b, i) { if (b.v > 0 && (best < 0 || b.v > bars[best].v)) best = i; });

    var html = '';

    html += '<div class="card hero">' +
      '<div class="lab" style="font-size:12.5px;color:var(--muted)">أرباح الأسبوع</div>' +
      '<div class="amount num" style="font-size:38px;font-weight:900;letter-spacing:-1.2px;margin-top:6px">' +
        (hasMoney(t.weekEarn) ? money(t.weekEarn) : '<span class="dash">—</span>') + '</div>' +
      (hasMoney(t.weekEarn)
        ? '<div class="chart">' + bars.map(function (b, i) {
            var h = Math.max(4, Math.round((b.v / max) * 80));
            return '<div class="b ' + (i === best ? 'on' : '') + '"><i style="height:' + h + 'px"></i><span>' + esc(b.d) + '</span></div>';
          }).join('') + '</div>'
        : '<div class="sub" style="margin-top:12px;font-size:12.5px">مفيش بيانات لسه. أول ما الحساب يشتغل، أرباح الأسبوع هتظهر هنا.</div>') +
    '</div>';

    html += '<div class="section"><div class="h2">الأفعال</div>' +
      '<div class="filters">' +
        '<button data-act="filter:all" class="' + (S.filter === 'all' ? 'on' : '') + '">الكل</button>' +
        '<button data-act="filter:follow" class="' + (S.filter === 'follow' ? 'on' : '') + '">متابعة</button>' +
        '<button data-act="filter:like" class="' + (S.filter === 'like' ? 'on' : '') + '">لايك</button>' +
      '</div></div>';

    if (!items.length) {
      html += '<div class="rows">' + empty('clock', 'مفيش أفعال النهاردة', 'كل فعل يتنفذ بيتسجل هنا بالمبلغ والحساب والوقت.') + '</div>';
    } else {
      html += '<div class="rows">' + items.map(rowHtml).join('') + '</div>';
    }
    return html;
  }

  function screenSettings() {
    var s = settings(), list = accounts();
    var speed = s.speed || 'normal';
    var speedName = { calm: 'هادية', normal: 'عادية', fast: 'سريعة' }[speed] || 'عادية';
    var cap = list.length ? (list[0].cap || s.dailyCap || 80) : (s.dailyCap || 80);
    var chev = '<svg class="arw-c" viewBox="0 0 24 24"><path d="M6.5 9.5 12 15l5.5-5.5"/></svg>';
    var html = '';

    html += '<div class="card group"><div class="gtitle">المظهر</div><div class="arows">' +
      arowHTML('bg') + arowHTML('accent') + arowHTML('size') + arowHTML('rad') + arowHTML('lang') +
      '</div></div>';

    var hCap = s.hourlyCap || 6, dCap = s.dailyCap || 60;
    html += '<div class="card group"><div class="gtitle">حدود الشغل (انت اللي تحددها)</div><div class="arows">' +
      '<div class="arw"><span class="arw-t">مهام في الساعة</span><span class="stepper">' +
        '<button data-act="lim:hourly:-">−</button><b>' + hCap + '</b><button data-act="lim:hourly:+">+</button></span></div>' +
      '<div class="arw"><span class="arw-t">مهام في اليوم</span><span class="stepper">' +
        '<button data-act="lim:daily:-">−</button><b>' + dCap + '</b><button data-act="lim:daily:+">+</button></span></div>' +
      '<div class="arw"><span class="arw-t">عدد الحسابات في نفس الوقت</span><span class="stepper">' +
        '<button data-act="lim:conc:-">−</button><b>' + (s.concurrency || 1) + '</b><button data-act="lim:conc:+">+</button></span></div>' +
      '<button class="arw" data-act="toggle:autoRotate"><span class="arw-t">توزيع تلقائي</span>' +
        '<span class="arw-v">' + (s.autoRotate ? 'شغال — بيغيّر بين الحسابات لوحده' : 'مقفول — انت اللي تحدد') + '</span>' + chev + '</button>' +
      '<div class="arw"><span class="arw-t">مدة شغل الحساب (دقيقة)</span><span class="stepper">' +
        '<button data-act="lim:work:-">−</button><b>' + (s.workMins || 10) + '</b><button data-act="lim:work:+">+</button></span></div>' +
      '<div class="arw"><span class="arw-t">مدة الراحة (دقيقة)</span><span class="stepper">' +
        '<button data-act="lim:rest:-">−</button><b>' + (s.restMins || 20) + '</b><button data-act="lim:rest:+">+</button></span></div>' +
      '<div class="sub" style="font-size:12px;padding:12px 6px 4px">' + ((s.concurrency||1) > 1 ? ((s.concurrency||1) + ' حسابات بيشتغلوا في نفس الوقت، وكل واحد فيهم ليه دوره وراحته.') : 'حساب واحد بيشتغل في نفس الوقت، وبعدها يرتاح ويدخل اللي بعده.') + '<br>آخر ساعة: ' + actsSince(3600000) + ' مهمة · النهاردة: ' + actsSince(86400000) + ' مهمة</div>' +
      '</div></div>';

    if (list.length) {
      var sel = s.selected || [];
      html += '<div class="card group"><div class="gtitle">الحسابات اللي تشتغل</div><div class="arows">' +
        list.map(function (a) {
          var on = !sel.length || sel.indexOf(a.username) >= 0;
          return '<button class="arw" data-act="sel:' + esc(a.username) + '"><span class="arw-t">@' + esc(a.username) + '</span>' +
            '<span class="arw-v" style="color:' + (on ? 'var(--green-ink)' : 'var(--muted)') + '">' + (on ? 'شغال' : 'مستبعد') + '</span>' + chev + '</button>';
        }).join('') +
        '<div class="sub" style="font-size:12px;padding:10px 6px 2px">' + (sel.length ? 'شغالين: ' + sel.length + ' حساب' : 'كل الحسابات داخلة') + '</div>' +
        '</div></div>';
    }

    html += '<div class="card group"><div class="gtitle">التنفيذ</div><div class="arows">' +
      '<button class="arw" data-act="amenu:open:speed"><span class="arw-t">سرعة التنفيذ</span>' +
        '<span class="arw-v">' + speedName + '</span>' + chev + '</button>' +
      (list.length ? '<button class="arw" data-act="amenu:open:cap"><span class="arw-t">الحد اليومي</span>' +
        '<span class="arw-v">' + cap + '</span>' + chev + '</button>' : '') +
      '<button class="arw" data-act="changeKey"><span class="arw-t">مفتاح pr.social</span>' +
        '<span class="arw-v">' + (st().hasKey ? 'متسجل' : 'مش متسجل') + '</span>' + chev + '</button>' +
      '</div></div>';

    html += '<div class="card acts">' +
      '<div class="actsrow">' +
        '<button class="pill2" data-act="sync">زامن الحسابات</button>' +
        '<button class="pill2" data-act="clearHistory">مسح السجل</button>' +
      '</div>' +
      '<div class="build">إصدار الصفحة ' + PAGE_BUILD + '</div>' +
    '</div>';
    return html;
  }

  function screenLogin() {
    var row = function (k, v) {
      return '<div style="display:flex;justify-content:space-between;gap:12px;padding:10px 2px;border-bottom:1px solid rgba(255,255,255,.06)">' +
        '<b style="font-size:13px">' + k + '</b><span style="font-size:13px;color:var(--muted)">' + v + '</span></div>';
    };
    return '<div class="keywrap">' +
      '<div class="mark"><img src="icon-192.png" alt="" width="62" height="62"></div>' +
      '<h2>دخول الحساب</h2>' +
      '<p class="sub">التسجيل بيتم في صفحة إنستجرام نفسها، مش عندنا.</p>' +
      '<div class="card" style="text-align:start">' +
        row('الباسورد', 'مش بنشوفه ومش بنخزنه') +
        row('اللي بنحفظه', 'الجلسة على الجهاز بس') +
        row('أول مرة', 'ممكن إنستجرام يطلب كود تأكيد') +
      '</div>' +
      '<button class="btn block" data-act="igopen" style="margin-top:14px">افتح إنستجرام وسجّل الدخول</button>' +
      '<button class="btn ghost block" data-act="igdoney" style="margin-top:10px">تمام، دخلت</button>' +
      '<div class="sub" style="font-size:12px;margin-top:12px">في تطبيق الموبايل الشاشة دي بتفتح إنستجرام جوّه التطبيق والجلسة تفضل محفوظة. في المتصفح بنفتحه في تاب جديد.</div>' +
    '</div>';
  }

  function screenStart() {
    return '<div class="keywrap">' +
      '<div class="mark"><img src="icon-192.png" alt="" width="62" height="62"></div>' +
      '<h2>ابدأ من مفتاحك</h2>' +
      '<p class="sub">الصق مفتاح pr.social، والتطبيق يجيب مهامك ويشتغل عليها بحساباتك.</p>' +
      '<div class="card">' +
        '<div class="lab" style="font-size:12.5px;color:var(--muted);margin-bottom:9px">مفتاح pr.social</div>' +
        '<div class="field">' +
          '<input id="keyInput" type="text" dir="ltr" placeholder="prsa_..." autocomplete="off" spellcheck="false" value="' + esc(st().key || '') + '">' +
          '<button class="paste" data-act="paste">لصق</button>' +
        '</div>' +
        '<div class="assure"><svg viewBox="0 0 24 24"><path d="M4.5 12.5 9 17l10-10.5"/></svg> المفتاح بيتحفظ على جهازك ومش بيتبعت لحد</div>' +
      '</div>' +
      '<button class="btn block" data-act="verify" style="margin-top:14px">تحقق وابدأ</button>' +
    '</div>';
  }

  function delayHint(speed) {
    var base = 15;
    if (speed === 'calm') base = 30;
    if (speed === 'fast') base = 9;
    return base + ' ثانية';
  }

  // ---------- shell ----------
  function renderBottomNav() {
    var el = document.getElementById('bnav');
    if (!el) return;
    el.innerHTML = NAV_MAIN.map(function (n) {
      if (n.k === 'browser') {
        return '<a href="https://www.instagram.com/" target="_blank" rel="noopener" data-browser="1" class="bn-globe">' +
          '<span class="bn-gi">' + GLOBE_SVG.replace('width:74px;height:74px', 'width:24px;height:24px') + '</span>' +
          '<span>' + n.t + '</span></a>';
      }
      return '<a href="#" data-act="go:' + n.k + '" class="' + (S.route === n.k ? 'on' : '') + '">' +
        ic(n.i) + '<span>' + n.t + '</span></a>';
    }).join('');
  }

  function renderNav() {
    var html = NAV_MAIN.map(function (n) {
      if (n.k === 'browser') {
        return '<a href="https://www.instagram.com/" target="_blank" rel="noopener" data-browser="1" class="navmain" style="overflow:visible">' +
          '<span style="display:block;filter:drop-shadow(0 8px 16px rgba(0,0,0,.55))">' + GLOBE_SVG.replace('width:74px;height:74px','width:30px;height:30px') + '</span>' +
          '<span style="color:#5FC8FF">' + n.t + '</span></a>';
      }
      return '<a href="#" data-act="go:' + n.k + '" class="navmain' + (S.route === n.k ? ' on' : '') + '">' +
        ic(n.i) + '<span>' + n.t + '</span></a>';
    }).join('');
    html += NAV.map(function (n) {
      return '<a href="#" data-act="go:' + n.k + '" class="' + (S.route === n.k ? 'on' : '') + (n.sub ? ' navsub' : '') + '">' +
        ic(n.i) + '<span>' + n.t + '</span></a>';
    }).join('');
    document.getElementById('nav').innerHTML = html;
  }

  function renderHead() {
    var w = worker();
    var title = (TITLES[S.route] || TITLES.home)[0];
    var sub = '';
    var pill = null;

    if (S.route === 'home') {
      sub = IS_APP ? 'ملخص شغلك النهاردة' : '';
      pill = w.running ? { cls: 'ok', text: w.paused ? 'متوقف مؤقتاً' : 'شغال' } : { cls: '', text: 'واقف' };
    } else if (S.route === 'accounts') {
      sub = accounts().length ? accounts().length + ' حسابات · ' + (w.running ? (w.slots || []).length : 0) + ' شغالين' : 'مفيش حسابات متضافة';
      if (accounts().length) pill = { cls: 'ok', text: connected() + ' شغال' };
    } else if (S.route === 'live') {
      var nSlots = (w.slots || []).length;
      sub = w.running ? (nSlots > 1 ? 'شغال على ' + nSlots + ' حسابات دلوقتي' : 'شغال على حساب واحد دلوقتي') : 'مش شغال دلوقتي';
      pill = w.running ? { cls: 'ok', text: w.paused ? 'متوقف مؤقتاً' : 'شغال' } : { cls: '', text: 'واقف' };
    } else if (S.route === 'history') {
      sub = 'كل فعل اتنفذ وكل مليم دخل';
    } else if (S.route === 'settings') {
      var al = accounts();
      sub = al.length ? '@' + al[0].username : 'مفيش حساب متوصل';
    } else if (S.route === 'start') {
      sub = 'المفتاح بيوصل التطبيق بـ pr.social';
    }

    document.getElementById('pageTitle').textContent = title;
    document.getElementById('pageSub').textContent = sub;
    var p = document.getElementById('pagePill');
    if (pill) {
      p.className = 'pill show ' + (pill.cls || '');
      p.innerHTML = '<span class="dot"></span>' + esc(pill.text);
    } else {
      p.className = 'pill';
      p.innerHTML = '';
    }
  }

  function screenFaq() {
    var faq = [
      ['إزاي التطبيق بيشتغل؟', 'بيسحب مهام من pr.social وينفّذها على حساباتك بالترتيب والحدود اللي انت ظبطتها.'],
      ['إزاي أضيف مفتاح pr.social وإيه اللي يحصل لو المفتاح مش شغال؟', 'من الإعدادات → المفتاح، الزق المفتاح واضغط «تحقق». لو المفتاح غلط أو اتجدد، التطبيق بيقولك إن المفتاح مش شغال ومش هيسحب أي مهام لحد ما تحط مفتاح صح. المفتاح القديم بيتلغي أول ما تعمل واحد جديد من عند pr.social.'],
      ['إيه الفرق بين «التنفيذ» و«السجل»؟', '«التنفيذ» بيوريك اللي بيحصل دلوقتي: مين شغال، بيعمل إيه، والطابور. «السجل» بيوريك الأفعال اللي خلصت بالفعل ووقتها وحالتها.'],
      ['التطبيق بيكمّل شغل والتليفون مقفول؟', 'لأ. التنفيذ جوه الصفحة نفسها، فلو قفلت التليفون أو قفلت الصفحة التنفيذ بيقف، وبيكمّل لما ترجع تفتحها وتضغط «كمّل التنفيذ».'],
      ['إيه معنى «الحساب محتاج دخول» وإزاي أحلها؟', 'يعني جلسة إنستجرام خلصت. افتح الحساب من شاشة الحسابات واضغط «تسجيل الدخول من جديد»، وبعد ما تدخل الحساب يرجع يشتغل لوحده.'],
      ['إزاي أوقف كل حاجة بسرعة؟', 'زرار «وقّف التنفيذ» في الرئيسية أو في شاشة التنفيذ بيوقف كل الحسابات فورًا ويفضي الطابور. لو عايز توقف حساب واحد بس، افتح الحساب واضغط «وقّف الحساب».'],
      ['ممكن إنستجرام توقف حسابي؟ وإيه اللي التطبيق بيعمله عشان يقلل ده؟', 'أيوه، إنستجرام بتمنع الأتمتة وممكن توقف الحساب، وده مكتوب في شاشة التحذير قبل ما تبدأ. التطبيق بيقلل الخطر بحدود مهام الساعة واليوم، وفترات شغل وراحة، وسرعة بطيئة، وإنه يقف لوحده لو الحساب رجّع اعتراض.'],
      ['إزاي أشوف نتيجة المهمة اللي اتنفذت؟', 'من «السجل»: كل فعل مكتوب بحالته ووقته والحساب اللي عمله. الأفعال اللي اترفضت بتظهر بحالتها كمان.'],
      ['إزاي أفتح تذكرة للدعم وإيه اللي أحطه فيها؟', 'من «الدعم» → «تذكرة جديدة»، اختار نوع المشكلة، اكتب عنوان قصير وتفاصيل اللي حصل، ولو تقدر ضيف صورة للخطأ. التذكرة بتتحفظ على جهازك وتقدر تتابعها من نفس الصفحة.'],
      ['إزاي أمسح حسابي أو بياناتي؟', 'بيانات التطبيق كلها على جهازك. امسح الحساب من قائمته في شاشة الحسابات، ولو عايز تمسح كل حاجة امسح بيانات الموقع من المتصفح — مش بنبعت بياناتك لأي مكان تاني.'],
      ['إيه اللي بيحصل لو خلص حد المهام؟', 'الحساب بيقف لوحده والسبب بيظهر عليه «وصل لحد الساعة» أو «وصل لحد اليوم». بيرجع بعد ما المدة تعدي، أو فورًا لو رفعت الحد من لوحة المالك أو الإعدادات.'],
      ['ليه الحساب بياخد وقت قبل ما يبدأ ينفذ؟', 'لأن التطبيق بيدور على حسابات بالترتيب وبيحط كل حساب في دوره، وبياخد راحة بين الأفعال عشان الشكل يبقى طبيعي.'],
      ['إزاي أغيّر شكل التطبيق (لون أو خط أو وضع ليلي)؟', 'من زرار المظهر في الشريط الجانبي: لون التمييز، الخلفية، حجم الخط، استدارة الحواف، والوضع الفاتح أو الغامق. الاختيار بيتحفظ ويتطبق على طول.'],
      ['الأرباح بتتحسب إمتى؟', 'بعد ما التنفيذ يتأكد من pr.social — مش بمجرد الضغط على الزر.'],
      ['إزاي أضيف حساب؟', 'من شاشة الحسابات اضغط «ضيف». تسجيل الدخول بيتم مرة واحدة جوه التطبيق على الموبايل، وبعدها الحساب يشتغل لوحده.']
    ];
    var html = '<div class="card group"><div class="gtitle">أسئلة شائعة</div><div class="arows">' +
      faq.map(function (q, i) {
        return '<button class="arw faq-q" data-act="faq:' + i + '" aria-expanded="false">' +
            '<span class="arw-t">' + esc(q[0]) + '</span>' +
            '<span class="faq-ch">‹</span>' +
          '</button>' +
          '<div class="faq-a" id="faqA' + i + '"><div class="sub" style="font-size:12.5px;line-height:1.8">' + esc(q[1]) + '</div></div>';
      }).join('') + '</div></div>';
    return html;
  }

  // ---------- support tickets (stored on this device) ----------
  var TKEY = 'prw.tickets.v1';
  var TTOPICS = [
    { id: 'tasks', t: 'المهام مش بتتنفذ', s: 'التنفيذ بيقف، أو المهمة بترجع غلط', g1: '#6FB6FF', g2: '#123F8F', i: 'bolt' },
    { id: 'account', t: 'حساب إنستجرام', s: 'دخول، تحذير، أو حساب متوقف', g1: '#C0A2FF', g2: '#4B2A9E', i: 'user' },
    { id: 'key', t: 'مشكلة في المفتاح', s: 'المفتاح مش شغال أو محتاج تجديد', g1: '#4FE3D0', g2: '#0B5F58', i: 'key' },
    { id: 'other', t: 'حاجة تانية', s: 'أي حاجة مش موجودة فوق', g1: '#B7C4CE', g2: '#3A4750', i: 'dots' }
  ];
  var GS = {
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z"/>',
    bolt: '<path d="M13 2 4.5 13.5H11l-1 8.5 8.5-11.5H12z"/>',
    user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
    key: '<circle cx="8" cy="12" r="4"/><path d="M12 12h9M17 12v4M20 12v3"/>',
    dots: '<circle cx="6" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18" cy="12" r="1.4"/>',
    check: '<path d="M4 12.5 9 17.5 20 6.5"/>',
    img: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M4 17l5-5 4 4 3-3 4 4"/>',
    send: '<path d="M4 12 20 4l-8 16-2-6-6-2z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    owner: '<path d="M4 8.5l4 3 4-6 4 6 4-3-2 10H6z"/>'
  };
  function gsvg(name) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (GS[name] || GS.chat) + '</svg>';
  }
  function gl(name, size, g1, g2) {
    return '<span class="gl s' + size + '" style="--g1:' + g1 + ';--g2:' + g2 + '">' + gsvg(name) + '</span>';
  }
  var TMON = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  function tickets() { try { return JSON.parse(localStorage.getItem(TKEY) || '[]') || []; } catch (e) { return []; } }
  function saveTickets(a) { try { localStorage.setItem(TKEY, JSON.stringify(a)); return true; } catch (e) { toast('مساحة الجهاز اتملّت — شيل صورة من تذكرة قديمة'); return false; } }
  function tDay(ms) { var d = new Date(ms); return d.getDate() + ' ' + TMON[d.getMonth()] + ' ' + d.getFullYear(); }
  function tClock(ms) { var d = new Date(ms); var h = d.getHours(); var m = ('0' + d.getMinutes()).slice(-2); return (h < 10 ? '0' + h : h) + ':' + m; }
  function tTopic(id) { for (var i = 0; i < TTOPICS.length; i++) if (TTOPICS[i].id === id) return TTOPICS[i]; return TTOPICS[3]; }
  function tLast(tk) { var m = tk.msgs && tk.msgs.length ? tk.msgs[tk.msgs.length - 1] : null; return m ? (m.who === 'me' ? 'أنت: ' : 'الفريق: ') + m.text : ''; }

  function screenSupport() {
    var T = tickets();
    if (S.supOpen) {
      for (var i = 0; i < T.length; i++) if (T[i].id === S.supOpen) return supDetail(T[i]);
      S.supOpen = null;
    }
    var per = 8, page = S.supPage || 1;
    var pages = Math.max(1, Math.ceil(T.length / per));
    if (page > pages) page = pages;
    var slice = T.slice((page - 1) * per, page * per);

    var html = '<div class="card sup-hero">' + gl('chat', 46, '#4FE3A0', '#0B6B43') +
      '<div><div class="tt">الدعم</div><div class="ss">تذاكرك مع الدعم</div></div>' +
      '<button class="sup-new" data-act="sup:new">' + gsvg('plus') + ' تذكرة جديدة</button></div>';

    html += '<div class="sup-sec"><span class="tt">تذاكرك</span><span class="n">' + T.length + '</span>' +
      '<span class="sp">' + (T.length ? 'آخر ' + Math.min(T.length, 8) + ' تذاكر' : '') + '</span></div>';

    if (!T.length) {
      html += '<div class="card"><div class="sup-empty">مفيش تذاكر لسه.<br>دوس «تذكرة جديدة» واكتب اللي حصل.</div></div>';
    } else {
      html += '<div class="card" style="padding:4px 0 6px">' + slice.map(supRow).join('');
      if (T.length > per) {
        html += '<div class="sup-page"><span>' + ((page - 1) * per + 1) + '–' + Math.min(page * per, T.length) + ' من ' + T.length + '</span><span class="pg">' +
          '<button data-act="sup:page:' + (page - 1) + '"' + (page === 1 ? ' disabled' : '') + '>السابق</button>' +
          '<button data-act="sup:page:' + (page + 1) + '"' + (page === pages ? ' disabled' : '') + '>التالي</button></span></div>';
      }
      html += '</div>';
    }

    html += '<div class="card group"><div class="gtitle">قبل ما تكتب للدعم</div>' +
      '<div class="sub" style="font-size:13px;line-height:1.85;padding:0 18px 10px">جهّز التلاتة دول وهنساعدك أسرع:<br>• اسم الحساب اللي فيه المشكلة<br>• رقم إصدار الصفحة من آخر الإعدادات<br>• المشكلة بتحصل امتى وإيه اللي مكتوب في الشاشة</div>' +
      '<div class="sub" style="font-size:12px;padding:0 18px 12px;color:var(--muted)">إصدار الصفحة ' + PAGE_BUILD + '</div></div>';
    html += '<div class="card group"><div class="gtitle">تحذير مهم</div>' +
      '<div class="sub" style="font-size:13px;line-height:1.85;padding:0 18px 14px">إنستجرام بتمنع الأتمتة في شروط استخدامها، وممكن توقف الحساب أو تقفله. التطبيق مش مسؤول عن أي حساب بيتوقف، والاستخدام على مسؤولية صاحب الحساب. ابدأ بحدود صغيرة.</div></div>';
    return html;
  }

  function supRow(tk) {
    var tp = tTopic(tk.topic);
    return '<button class="tkt" data-act="sup:open:' + tk.id + '">' + gl(tp.i, 38, tp.g1, tp.g2) +
      '<div class="tm"><div class="tn">' + esc(tk.subject) + '</div><div class="tp">' + esc(tLast(tk)) + '</div></div>' +
      '<div class="tl"><span class="chip' + (tk.status === 'open' ? ' open' : '') + '">' + (tk.status === 'open' ? 'مفتوحة' : 'مقفولة') + '</span><span class="td">' + tDay(tk.at) + '</span></div></button>';
  }

  function supDetail(tk) {
    var html = '<div class="pv-dh"><button class="pv-back" data-act="sup:back">›</button><div class="tt">' + esc(tk.subject) + '</div>' +
      '<span class="chip' + (tk.status === 'open' ? ' open' : '') + '">' + (tk.status === 'open' ? 'مفتوحة' : 'مقفولة') + '</span></div>';
    html += '<div class="card" style="padding:14px">';
    (tk.msgs || []).forEach(function (m) {
      html += '<div class="pv-msg ' + (m.who === 'me' ? 'me' : 'supp') + '"><div class="who">' + (m.who === 'me' ? 'أنت' : 'الفريق') + '</div>' + esc(m.text) +
        (m.pic ? '<div style="margin-top:8px"><img src="' + m.pic + '" style="max-width:100%;border-radius:10px;display:block"></div>' : '') +
        '<div class="at">' + tDay(m.at) + '، ' + tClock(m.at) + '</div></div>';
    });
    if (tk.status === 'open') {
      html += '<div class="pv-lab" style="margin-top:6px">زوّد على التذكرة</div>' +
        '<textarea class="pv-ta" id="supNote" style="min-height:80px" placeholder="اكتب أي تفاصيل جديدة"></textarea>' +
        '<button class="pv-send" data-act="sup:note:' + tk.id + '" style="margin-top:10px;padding:12px;font-size:14px">' + gsvg('send') + ' ضيف</button>' +
        '<button class="pv-alt" data-act="sup:close:' + tk.id + '">اقفل التذكرة</button>';
    } else {
      html += '<div class="pv-note">التذكرة دي مقفولة، مفيش كتابة فيها. لو المشكلة لسه موجودة اعمل تذكرة جديدة.</div>';
    }
    html += '<div class="pv-note">التذكرة محفوظة على جهازك، ومفيش وسيلة تواصل محددة مع الفريق لسه.</div>';
    html += '</div>';
    html += '<div class="card" style="padding:0"><button class="tkt" data-act="sup:new">' + gl('plus', 38, '#4FE3A0', '#0B6B43') +
      '<div class="tm"><div class="tn">تذكرة جديدة</div><div class="tp">لو دي مش نفس المشكلة</div></div><div class="ch" style="color:var(--faint)">‹</div></button></div>';
    return html;
  }

  function supSheet(inner) {
    document.getElementById('sheetBody').innerHTML = inner;
    var sc = document.getElementById('sheetClose');
    if (sc) sc.style.display = 'none';
    document.getElementById('sheet').classList.add('on');
    var x = document.querySelectorAll('#sheetBody [data-supclose]');
    for (var i = 0; i < x.length; i++) x[i].addEventListener('click', function () { document.getElementById('sheet').classList.remove('on'); });
  }

  function supNew() {
    var opts = TTOPICS.map(function (t) {
      return '<button class="pv-opt" data-sup="topic" data-v="' + t.id + '">' + gl(t.i, 38, t.g1, t.g2) +
        '<div><div class="tt">' + t.t + '</div><div class="ss">' + t.s + '</div></div><div class="ch">‹</div></button>';
    }).join('');
    supSheet('<div class="pv-sh">' + gl('chat', 40, '#4FE3A0', '#0B6B43') +
      '<div><div class="tt">تذكرة جديدة</div><div class="ss">إيه اللي حصل؟</div></div><button class="pv-x" data-supclose="1">✕</button></div>' + opts);
    var b = document.querySelectorAll('#sheetBody [data-sup="topic"]');
    for (var i = 0; i < b.length; i++) b[i].addEventListener('click', function () { supForm(this.getAttribute('data-v')); });
  }

  function supForm(topic) {
    var tp = tTopic(topic);
    S.supPic = null;
    supSheet('<div class="pv-sh">' + gl(tp.i, 40, tp.g1, tp.g2) +
      '<div><div class="tt">' + tp.t + '</div><div class="ss">تذكرة جديدة</div></div><button class="pv-x" data-supclose="1">✕</button></div>' +
      '<div class="pv-hint">' + gsvg('check') + ' قول عملت إيه وإيه اللي حصل.</div>' +
      '<div class="pv-hint">' + gsvg('check') + ' صورة للخطأ بتساعد أكتر.</div>' +
      '<div class="pv-lab">العنوان</div><input class="pv-in" id="supSubject"><div class="pv-help">كلمتين كفاية.</div>' +
      '<div class="pv-lab">التفاصيل</div><textarea class="pv-ta" id="supBody"></textarea>' +
      '<div class="pv-lab">صورة <span style="color:var(--muted);font-weight:600">لو حبيت</span></div>' +
      '<input type="file" id="supFile" accept="image/*" style="display:none">' +
      '<button class="pv-pic" id="supPick">' + gl('img', 26, '#B7C4CE', '#3A4750') + ' ضيف صورة</button>' +
      '<div class="pv-help" id="supPicHelp">JPG أو PNG أو GIF أو WebP، لحد 5 ميجا</div>' +
      '<button class="pv-send" id="supSend">' + gsvg('send') + ' ابعت التذكرة</button>' +
      '<button class="pv-alt" id="supAnother">سؤال تاني</button>');
    var pick = document.getElementById('supPick'), file = document.getElementById('supFile');
    pick.addEventListener('click', function () { file.click(); });
    file.addEventListener('change', function () {
      var f = file.files && file.files[0]; if (!f) return;
      if (f.size > 5 * 1024 * 1024) { toast('الصورة أكبر من 5 ميجا'); return; }
      var r = new FileReader();
      r.onload = function () {
        var url = String(r.result || '');
        if (url.length > 900000) { toast('الصورة كبيرة على مساحة الجهاز، جرّب أصغر'); return; }
        S.supPic = url;
        var h = document.getElementById('supPicHelp');
        if (h) h.textContent = 'الصورة اتضافت: ' + (f.name || 'صورة');
      };
      r.readAsDataURL(f);
    });
    document.getElementById('supSend').addEventListener('click', function () { supSend(topic); });
    document.getElementById('supAnother').addEventListener('click', function () { supNew(); });
  }

  function supSend(topic) {
    var sub = (document.getElementById('supSubject').value || '').trim();
    var bod = (document.getElementById('supBody').value || '').trim();
    if (!sub) { toast('اكتب عنوان للتذكرة'); return; }
    if (!bod) { toast('اكتب التفاصيل'); return; }
    var now = Date.now();
    var tk = { id: 't' + now, topic: topic || 'other', subject: sub, status: 'open', at: now, msgs: [{ who: 'me', text: bod, at: now, pic: S.supPic || null }] };
    var T = tickets(); T.unshift(tk);
    if (!saveTickets(T)) return;
    S.supPic = null;
    document.getElementById('sheet').classList.remove('on');
    S.supPage = 1; S.supOpen = tk.id;
    render();
    toast('التذكرة اتسجلت على جهازك');
  }

  function supNote(id) {
    var el = document.getElementById('supNote');
    var txt = (el && el.value || '').trim();
    if (!txt) { toast('اكتب حاجة الأول'); return; }
    var T = tickets();
    for (var i = 0; i < T.length; i++) if (T[i].id === id) T[i].msgs.push({ who: 'me', text: txt, at: Date.now() });
    if (!saveTickets(T)) return;
    render(); toast('اتضافت');
  }

  function supportAct(act) {
    var p = act.split(':');
    if (p[1] === 'new') { supNew(); return; }
    if (p[1] === 'back') { S.supOpen = null; render(); return; }
    if (p[1] === 'page') { S.supPage = parseInt(p[2], 10) || 1; render(); return; }
    if (p[1] === 'open') { S.supOpen = p.slice(2).join(':'); render(); return; }
    if (p[1] === 'note') { supNote(p.slice(2).join(':')); return; }
    if (p[1] === 'close') {
      var id = p.slice(2).join(':'), T = tickets();
      T.forEach(function (t) { if (t.id === id) { t.status = 'closed'; t.closedAt = Date.now(); } });
      if (!saveTickets(T)) return;
      render(); toast('التذكرة اتقفلت');
      return;
    }
  }

  // ---------- owner panel ----------
  function accActs(user, ms) {
    var t = Date.now(), n = 0;
    (st().history || []).forEach(function (x) { if (x.acc === user && x.t >= t - ms) n++; });
    return n;
  }
  function accOver(s, a) {
    var hc = Number(a.hcap || 0) || 0, dc = Number(a.cap || 0) || 0;
    if (hc && accActs(a.username, 3600000) >= hc) return 'وصل لحد الساعة';
    if (dc && accActs(a.username, 86400000) >= dc) return 'وصل لحد اليوم';
    return '';
  }

  function ownKpi(n, t, g1, g2, i) {
    return '<div class="own-kpi">' + gl(i || 'bolt', 34, g1, g2) + '<div><div class="kv">' + n + '</div><div class="kt">' + t + '</div></div></div>';
  }

  // ---------- warnings (owner -> account) ----------
  var WARNKEY = 'prw.warns.v1';
  function warns() {
    try { return JSON.parse(localStorage.getItem(WARNKEY) || '[]'); } catch (e) { return []; }
  }
  function warnSave(list) { try { localStorage.setItem(WARNKEY, JSON.stringify(list.slice(0, 200))); } catch (e) {} }
  var WARNLOCK = 0;
  function warnGet() {
    return fetch(PROXY + '/warns', { headers: authHead({ Accept: 'application/json' }), cache: 'no-store' })
      .then(function (r) { return r.json(); }).catch(function () { return null; });
  }
  function warnSync(cb) {
    if (WARNLOCK) return;
    WARNLOCK = 1;
    warnGet().then(function (res) {
      WARNLOCK = 0;
      if (!res || !res.warns) { if (cb) cb(false); return; }
      var before = JSON.stringify(warns());
      warnSave(res.warns);
      if (before !== JSON.stringify(warns())) render();
      if (cb) cb(true);
    });
  }
  function warnAdd(user, text) {
    var list = warns();
    var tmp = { id: 'w' + Date.now(), user: user || '*', text: text, at: Date.now(), by: 'المالك', read: false, pending: true };
    list.unshift(tmp);
    warnSave(list);
    fetch(PROXY + '/warn', {
      method: 'POST', headers: authHead({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ user: user || '*', text: text, by: 'المالك' })
    }).then(function (r) { return r.json(); }).then(function (w) {
      if (!w || !w.id) return;
      var l = warns().filter(function (x) { return x.id !== tmp.id; });
      l.unshift(w);
      warnSave(l);
      render();
    }).catch(function () {});
  }
  function warnMark(id) {
    var list = warns().map(function (w) { if (w.id === id) { w.read = true; w.readAt = Date.now(); } return w; });
    warnSave(list);
    fetch(PROXY + '/warnread', {
      method: 'POST', headers: authHead({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ id: id })
    }).catch(function () {});
  }
  function warnsFor(user) { return warns().filter(function (w) { return w.user === user || w.user === '*'; }); }
  function warnUnread(user) { return warnsFor(user).filter(function (w) { return !w.read; }).length; }

  var OWNTOK_KEY = 'prw.owner.tok';
  function ownTok() { try { return localStorage.getItem(OWNTOK_KEY) || ''; } catch (e) { return ''; } }
  function ownTokSet(t) { try { if (t) localStorage.setItem(OWNTOK_KEY, t); else localStorage.removeItem(OWNTOK_KEY); } catch (e) {} }
  function authHead(extra) {
    var h = extra || {};
    var t = ownTok();
    if (t) h.Authorization = 'Bearer ' + t;
    return h;
  }
  function ownDrop() { ownTokSet(''); S.ownState = null; }
  function ownFetchState() {
    return fetch(PROXY + '/owner/state', { headers: { Accept: 'application/json' }, cache: 'no-store' })
      .then(function (r) { return r.json(); }).then(function (j) { S.ownState = j || {}; return S.ownState; })
      .catch(function () { S.ownState = { exists: true, offline: true }; return S.ownState; });
  }
  function ownLogin(kind, passcode) {
    return fetch(PROXY + (kind === 'setup' ? '/owner/init' : '/owner/login'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: passcode })
    }).then(function (r) { return r.json(); }).catch(function () { return { error: 'offline' }; });
  }
  function screenOwnerGate() {
    if (!S.ownState) { ownFetchState().then(function () { if (S.route && S.route.indexOf('owner') === 0 && !ownTok()) render(); }); }
    var st = S.ownState || {};
    var setup = st.exists === false;
    var html = '<div class="keywrap">' +
      '<div class="mark">' + gl('owner', 62, '#FFD27A', '#9A6B12') + '</div>' +
      '<h2>' + (setup ? 'اعمل كلمة سر للمالك' : 'دخول المالك') + '</h2>' +
      '<p class="sub">' + (setup
        ? 'لوحة المالك فيها بيانات كل المستخدمين. حدد كلمة سر مرة واحدة، وهتتحفظ مشفّرة على السيرفر.'
        : 'لوحة المالك محتاجة كلمة السر اللي عملتها. من غيرها مفيش أي بيانات بتظهر.') + '</p>' +
      '<div class="card">' +
        '<div class="lab" style="font-size:12.5px;color:var(--muted);margin-bottom:9px">كلمة السر</div>' +
        '<div class="field"><input id="ownerPass" type="password" dir="ltr" placeholder="••••" autocomplete="current-password" inputmode="numeric"></div>' +
        '<div class="assure" style="margin-top:10px">كلمة السر بتتحقق على السيرفر، والجلسة بتفضل ٣٠ يوم على الجهاز ده.</div>' +
      '</div>' +
      '<button class="btn block" data-act="own:' + (setup ? 'setup' : 'login') + '" style="margin-top:14px">' + (setup ? 'احفظ وادخل' : 'دخول') + '</button>' +
      '<button class="btn ghost block" data-act="go:home" style="margin-top:10px">رجوع للرئيسية</button>' +
      (st.offline ? '<div class="sub" style="margin-top:12px;color:var(--muted)">مش قادر أوصل للسيرفر دلوقتي — جرّب تاني بعد شوية.</div>' : '') +
      '</div>';
    return html;
  }

  function ownHero(title, sub, icon) {
    return '<div class="card sup-hero">' + gl(icon || 'owner', 46, '#FFD27A', '#9A6B12') +
      '<div><div class="tt">' + esc(title) + '</div><div class="ss">' + esc(sub) + '</div></div></div>';
  }
  var OWN_TABS = [
    { k: 'users', t: 'المستخدمين', i: 'users' },
    { k: 'accs', t: 'الحسابات', i: 'user' },
    { k: 'tickets', t: 'التذاكر', i: 'chat' },
    { k: 'warn', t: 'التحذيرات', i: 'bolt' },
    { k: 'run', t: 'التنفيذ', i: 'bolt' }
  ];
  function ownTab(k, t, icon, on) {
    return '<button class="own-tab' + (on ? ' on' : '') + '" data-act="own:tab:' + k + '"' +
      (on ? ' aria-current="page"' : '') + '><span class="ic">' + ic(icon) + '</span><span class="tt">' + esc(t) + '</span></button>';
  }
  function ownBody() {
    var ot = S.ownTab || 'users';
    var f = { users: screenOwnerUsers, accs: screenOwnerAccs, tickets: screenOwnerTickets, warn: screenOwnerWarn, run: screenOwnerRun }[ot] || screenOwnerUsers;
    return f(true);
  }
  function ownLink(k, t, n, icon) {
    return '<button class="own-btn go" data-act="go:' + k + '" style="margin-bottom:9px;width:100%">' +
      gsvg(icon || 'dots') + ' ' + esc(t) + (typeof n === 'number' ? ' <span style="opacity:.7">(' + n + ')</span>' : '') + '</button>';
  }
  function warnBanner() {
    var names = {};
    accounts().forEach(function (a) { names[a.username] = 1; });
    var list = warns().filter(function (w) { return !w.read && (w.user === '*' || names[w.user]); });
    if (!list.length) return '';
    var w = list[0];
    return '<div class="card" style="border-color:#8A4A12;background:linear-gradient(160deg,rgba(255,178,122,.14),rgba(138,74,18,.10))">' +
      '<div style="display:flex;align-items:center;gap:10px">' + gl('bolt', 34, '#FFB27A', '#8A4A12') +
      '<div style="flex:1"><div style="font-size:13.5px;font-weight:800">تحذير على @' + esc(w.user === '*' ? 'كل الحسابات' : w.user) + '</div>' +
      '<div class="sub" style="font-size:12px;margin-top:3px;line-height:1.7">' + esc(w.text) + '</div></div></div>' +
      '<button class="btn quiet sm" style="margin-top:10px" data-act="own:warnread:' + esc(w.id) + '">تم، شفته</button></div>';
  }

  function screenOwner() {
    var K = stats();
    var html = ownHero('لوحة المالك', 'كل حاجة في صفحة لوحدها', 'owner');
    var ot = S.ownTab || 'users';
    html += '<div class="own-strip">' + OWN_TABS.map(function (t) { return ownTab(t.k, t.t, t.i, t.k === ot); }).join('') + '</div>';
    html += '<div class="own-panel">' + ownBody() + '</div>';
    html += '<div class="sup-sec"><span class="tt">الأرقام</span></div>';
    html += '<div class="own-grid">' +
      ownKpi(K.users, 'مستخدمين', '#6FB6FF', '#123F8F', 'user') +
      ownKpi(K.live, 'شغالين', '#4FE3A0', '#0B6B43', 'bolt') +
      ownKpi(K.openTickets, 'تذاكر مفتوحة', '#FFB27A', '#8A4A12', 'chat') +
      ownKpi(K.warns, 'تحذيرات في السجل', '#C0A2FF', '#4B2A9E', 'bolt') +
      '</div>';
    return html;
  }

  function screenOwnerUsers(flat) {
    var s = st(), accs = accounts();
    var html = flat ? '' : ownHero('المستخدمين', accs.length + ' مستخدم', 'user');
    if (!accs.length) return html + '<div class="card"><div class="sup-empty">مفيش مستخدمين لسه.</div></div>';
    html += '<div class="card" style="padding:6px 0">' + accs.map(function (a) {
      var stopped = a.status === 'stopped';
      var last = a.lastActionAt ? ago(a.lastActionAt) : 'لسه مبدأش';
      return '<div class="own-row"><div class="own-top">' + gl('user', 38, stopped ? '#B7C4CE' : '#6FB6FF', stopped ? '#3A4750' : '#123F8F') +
        '<div class="own-m"><div class="own-n">@' + esc(a.username) + '</div>' +
        '<div class="own-s"><span class="chip' + (stopped ? '' : ' open') + '">' + (stopped ? 'متوقف' : 'شغال') + '</span>' +
        '<span class="chip">' + esc(last) + '</span>' +
        (warnUnread(a.username) ? '<span class="chip warn2">' + warnUnread(a.username) + ' تحذير</span>' : '') + '</div></div>' +
        '<button class="own-tog' + (stopped ? ' on' : '') + '" data-act="own:tog:' + esc(a.username) + '">' + (stopped ? 'شغّل' : 'وقّف') + '</button></div>' +
        '<div class="own-lim"><label>مهام/ساعة<input type="number" min="1" max="120" value="' + (a.hcap || '') + '" placeholder="' + (s.settings.hourlyCap || 6) + '" data-ownlim="' + esc(a.username) + '|hour"></label>' +
        '<label>مهام/يوم<input type="number" min="1" max="2000" value="' + (a.cap || '') + '" placeholder="' + (s.settings.dailyCap || 60) + '" data-ownlim="' + esc(a.username) + '|day"></label></div></div>';
    }).join('') + '</div>';
    return html;
  }

  function screenOwnerAccs(flat) {
    var s = st(), accs = accounts();
    var html = flat ? '' : ownHero('حسابات اللوحة', 'الحالة والسبب وأزرار كل حساب', 'user');
    if (!accs.length) return html + '<div class="card"><div class="sup-empty">مفيش حسابات.</div></div>';
    html += '<div class="card" style="padding:6px 0">' + accs.map(function (a) {
      var stopped = a.status === 'stopped';
      var over = accOver(s, a);
      var why = stopped ? (stopInfo(a)[0] || 'متوقف') : (a.status === 'needs_login' ? 'الجلسة خلصت' : 'شغال');
      return '<div class="own-row"><div class="own-top">' + gl('user', 38, stopped ? '#B7C4CE' : '#6FB6FF', stopped ? '#3A4750' : '#123F8F') +
        '<div class="own-m"><div class="own-n">@' + esc(a.username) + '</div>' +
        '<div class="own-s"><span class="chip' + (stopped ? '' : ' open') + '">' + esc(why) + '</span>' +
        (over ? '<span class="chip warn2">' + esc(over) + '</span>' : '') + '</div></div>' +
        '<button class="own-tog' + (stopped ? ' on' : '') + '" data-act="own:tog:' + esc(a.username) + '">' + (stopped ? 'شغّل' : 'وقّف') + '</button></div>' +
        '<div class="own-lim" style="margin-top:8px"><button class="own-tog" data-act="own:warnpick:' + esc(a.username) + '" style="width:100%">حذّر الحساب</button></div></div>';
    }).join('') + '</div>';
    return html;
  }

  function screenOwnerTickets(flat) {
    var T = tickets();
    var html = flat ? '' : ownHero('تذاكر المستخدمين', T.length + ' تذكرة', 'chat');
    if (!T.length) return html + '<div class="card"><div class="sup-empty">مفيش تذاكر لسه.</div></div>';
    html += '<div class="card" style="padding:4px 0 6px">' + T.map(supRow).join('') + '</div>';
    html += '<div style="margin-top:10px">' + ownLink('support', 'افتح صفحة الدعم', null, 'chat') + '</div>';
    return html;
  }

  var RUNLOCK = 0;
  function runGet() {
    return fetch(PROXY + '/run', { headers: authHead({ Accept: 'application/json' }), cache: 'no-store' })
      .then(function (r) { if (r && r.status === 401) { ownDrop(); } return r.json(); })
      .then(function (j) { if (j && j.error === 'unauthorized') { ownDrop(); return null; } return j; })
      .catch(function () { return null; });
  }
  function runSet(action, by) {
    return fetch(PROXY + '/run', {
      method: 'POST', headers: authHead({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ action: action, by: by || '' })
    }).then(function (r) { return r.json(); }).catch(function () { return null; });
  }
  function pullRun() {
    if (RUNLOCK) return;
    RUNLOCK = 1;
    runGet().then(function (st) {
      RUNLOCK = 0;
      if (!st) return;
      var before = JSON.stringify(S.remoteRun || null);
      S.remoteRun = st;
      if (S.route === 'owner' && (S.ownTab || 'users') === 'run' && before !== JSON.stringify(st)) render();
    });
  }
  function clockOf(ts) {
    var d = new Date(ts);
    return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }

  function screenOwnerRun(flat) {
    var s = st();
    var localOn = !!((s.worker && s.worker.running));
    var rem = S.remoteRun;
    if (!rem) pullRun();
    var html = flat ? '' : ownHero('التنفيذ', 'ابدأ أو وقّف — الحالة محفوظة على السيرفر', 'bolt');
    var stateTxt = rem ? (rem.running ? (rem.paused ? 'متوقف مؤقتًا' : 'شغال') : 'واقف') : 'بقرأ الحالة من السيرفر…';
    var sub = '';
    if (rem) {
      if (rem.running && rem.since) sub = 'من ' + clockOf(rem.since);
      else if (rem.stoppedAt) sub = 'آخر وقوف ' + ago(rem.stoppedAt);
      else sub = 'لسه مبدأش';
      if (rem.by) sub += ' · ' + rem.by;
    }
    html += '<div class="card run-card">' +
      '<div class="run-top"><span class="run-dot' + (rem && rem.running && !rem.paused ? ' on' : '') + '"></span>' +
      '<div><div class="run-tt">' + esc(stateTxt) + '</div><div class="run-ss">' + esc(sub) + '</div></div></div>' +
      '<div class="run-dev">على الجهاز ده: ' + (localOn ? 'بيشتغل' : 'مش بيشتغل') + '</div>';
    var btns = '';
    if (rem && rem.running) {
      if (rem.paused) btns += '<button class="own-btn go" data-act="own:runresume">' + gsvg('bolt') + ' كمّل التنفيذ</button>';
      btns += '<button class="own-btn stop" data-act="own:runstop">' + gsvg('dots') + ' وقّف التنفيذ</button>';
    } else if (rem && rem.stoppedAt) {
      btns = '<button class="own-btn go" data-act="own:runresume">' + gsvg('bolt') + ' كمّل التنفيذ</button>';
    } else {
      btns = '<button class="own-btn go" data-act="own:runstart">' + gsvg('bolt') + ' ابدأ التنفيذ</button>';
    }
    html += '<div class="run-acts">' + btns + '</div>';
    html += '<button class="own-tog" data-act="own:runrefresh" style="width:100%;margin-top:9px">حدّث الحالة من السيرفر</button>';
    html += '<div class="run-note">الحالة بتتسجل على السيرفر، فأي جهاز يفتح اللوحة بيشوف نفس الحالة. ' +
      'الوقوف بيلغي الدورة الجارية والطابور. في المتصفح التنفيذ بيشتغل في وضع التجربة؛ التنفيذ الحقيقي على إنستجرام محتاج جلسة جوه تطبيق الموبايل.</div>';
    html += '</div>';
    return html;
  }

  function screenOwnerWarn(flat) {
    var accs = (st().accounts || []);
    var sel = S.warnTo || (accs[0] ? accs[0].username : '');
    var html = flat ? '' : ownHero('التحذيرات', 'ابعت تحذير لأي حساب واتسجل في السجل', 'bolt');
    html += '<div class="card"><div class="gtitle">حذّر حساب</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 10px">' +
      accs.map(function (a) {
        return '<button class="own-tog' + (sel === a.username ? ' on' : '') + '" data-act="own:warnpick:' + esc(a.username) + '">@' + esc(a.username) + '</button>';
      }).join('') + '<button class="own-tog' + (sel === '*' ? ' on' : '') + '" data-act="own:warnpick:*">كل الحسابات</button></div>' +
      '<textarea class="pv-ta" id="warnText" placeholder="نص التحذير… مثال: الحساب وصل حد المهام أكتر من مرة، اقفل التنفيذ عليه شوية."></textarea>' +
      '<button class="pv-send" id="warnSend" data-act="own:warnsend">' + gsvg('send') + ' ابعت التحذير</button></div>';
    var W = warns();
    warnSync();
    html += '<div class="sup-sec"><span class="tt">سجل التحذيرات</span><span class="n">' + W.length + '</span></div>';
    html += '<button class="own-tog" data-act="own:warnrefresh" style="width:100%;margin:0 0 10px">حدّث السجل من السيرفر</button>';
    if (!W.length) { html += '<div class="card"><div class="sup-empty">مفيش تحذيرات لسه.</div></div>'; return html; }
    html += '<div class="card" style="padding:6px 0">' + W.map(function (w) {
      return '<div class="own-row"><div class="own-m"><div class="own-n">@' + esc(w.user === '*' ? 'كل الحسابات' : w.user) + '</div>' +
        '<div class="sub" style="font-size:12px;margin-top:3px;line-height:1.7">' + esc(w.text) + '</div>' +
        '<div class="own-s" style="margin-top:6px"><span class="chip">' + esc(ago(w.at)) + '</span>' +
        '<span class="chip">' + esc(w.by) + '</span>' +
        '<span class="chip' + (w.read ? '' : ' open') + '">' + (w.read ? 'اتقرأ' : 'لسه متقرأ') + '</span></div></div></div>';
    }).join('') + '</div>';
    return html;
  }

  function ownerAct(act) {
    var p = act.split(':');
    var u = p.slice(2).join(':');
    if (p[1] === 'login' || p[1] === 'setup') {
      var inp = document.getElementById('ownerPass');
      var pass = inp ? inp.value.trim() : '';
      if (pass.length < 4) { toast('كلمة السر ٤ أرقام على الأقل'); return; }
      toast('بتحقق…');
      ownLogin(p[1] === 'setup' ? 'setup' : 'login', pass).then(function (r) {
        if (r && r.token) { ownTokSet(r.token); S.ownState = { exists: true }; toast('دخلت لوحة المالك'); render(); return; }
        if (r && r.error === 'locked') toast('محاولات كتير غلط — استنى ' + Math.ceil((r.retryAfter || 900) / 60) + ' دقيقة وجرّب تاني');
        else if (r && r.error === 'bad_passcode') toast('كلمة السر غلط' + (typeof r.triesLeft === 'number' && r.triesLeft > 0 ? ' — باقي ' + r.triesLeft + ' محاولات' : ''));
        else if (r && r.error === 'already_set') { S.ownState = { exists: true }; toast('فيه كلمة سر متسجلة بالفعل — ادخل بيها'); render(); }
        else toast('مش قادر أدخل — جرّب تاني');
      });
      return;
    }
    if (p[1] === 'logout') {
      var t = ownTok();
      if (t) fetch(PROXY + '/owner/logout', { method: 'POST', headers: authHead({ 'Content-Type': 'application/json' }), body: '{}' }).catch(function () {});
      ownDrop(); toast('خرجت من لوحة المالك'); S.route = 'home'; render(); return;
    }
    if (p[1] === 'runstart' || p[1] === 'runresume') {
      var which = p[1] === 'runstart' ? 'start' : 'resume';
      toast('ببعت للسيرفر…');
      runSet(which, 'المالك').then(function (st) {
        if (st) S.remoteRun = st;
        call('start').then(function (r) {
          if (r && r.ok === false) toast(r.message || 'مش قادر يبدأ');
          else toast(which === 'start' ? 'بدأ التنفيذ' : 'كمّل التنفيذ');
          load(true);
        });
      });
      return;
    }
    if (p[1] === 'runstop') {
      runSet('stop', 'المالك').then(function (st) {
        if (st) S.remoteRun = st;
        call('stop').then(function () { toast('وقفت — الدورة والطابور اتلغوا'); load(true); });
      });
      return;
    }
    if (p[1] === 'runrefresh') { S.remoteRun = null; render(); return; }
    if (p[1] === 'tab') {
      S.ownTab = u; render();
      var strip = document.querySelector('.own-strip');
      if (strip && strip.getBoundingClientRect().top < 0) strip.scrollIntoView({ block: 'start', behavior: 'smooth' });
      return;
    }
    if (p[1] === 'sup') { S.route = 'support'; render(); return; }
    if (p[1] === 'warnpick') { S.warnTo = u; render(); return; }
    if (p[1] === 'warnsend') {
      var box = document.getElementById('warnText');
      var txt = box ? box.value.trim() : '';
      if (!txt) { toast('اكتب نص التحذير الأول'); return; }
      warnAdd(S.warnTo || '*', txt);
      toast('التحذير اتسجل');
      render();
      return;
    }
    if (p[1] === 'warnread') { warnMark(u); render(); toast('اتعلم إنه اتقرأ'); return; }
    if (p[1] === 'warnrefresh') { toast('بجيب من السيرفر…'); warnSync(function (ok) { toast(ok ? 'اتحدّث من السيرفر' : 'مش قادر أجيب من السيرفر'); render(); }); return; }
    if (p[1] === 'tog') {
      var s = st(), cur = 'running';
      (s.accounts || []).forEach(function (a) { if (a.username === u) cur = a.status === 'stopped' ? 'stopped' : 'running'; });
      call('setAccountStatus', { username: u, status: cur === 'stopped' ? 'running' : 'stopped' }).then(function (res) {
        if (res && res.ok === false) { toast(res.message || 'مش قادر'); return; }
        S.state = res; render();
        toast(cur === 'stopped' ? 'شغّلت @' + u : 'وقفت @' + u);
      });
      return;
    }
  }

  function render() {
    var tEl = document.getElementById('toast');
    if (tEl) { clearTimeout(tEl._h); tEl.classList.remove('on'); }
    if (!S.route) S.route = IS_APP ? 'home' : 'home';
    if (S.route && S.route.indexOf('owner') === 0 && !ownTok()) {
      document.getElementById('view').innerHTML = screenOwnerGate();
      renderNav(); renderBottomNav();
      var tb = document.getElementById('pageTitle');
      if (tb) tb.textContent = 'دخول المالك';
      return;
    }
    var fn = { home: screenHome, accounts: screenAccounts, live: screenLive, history: screenHistory, settings: screenSettings, faq: screenFaq, support: screenSupport, owner: screenOwner, ownerusers: screenOwnerUsers, owneraccs: screenOwnerAccs, ownertickets: screenOwnerTickets, ownerwarn: screenOwnerWarn, start: screenStart, login: screenLogin }[S.route] || screenHome;
    document.getElementById('view').innerHTML = fn();
    renderNav();
    renderBottomNav();
    renderHead();
    translateDom();
  }

  function openDrawer(open) {
    document.getElementById('sidebar').classList.toggle('open', open);
    document.getElementById('scrim').classList.toggle('on', open);
  }

  // per-account limits typed in the owner panel
  document.addEventListener('change', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-ownlim]') : null;
    if (!el) return;
    var parts = String(el.getAttribute('data-ownlim')).split('|');
    var user = parts[0], which = parts[1];
    var raw = String(el.value || '').trim();
    var v = raw ? Math.max(1, Math.min(which === 'hour' ? 120 : 2000, parseInt(raw, 10) || 0)) : 0;
    var d = wdef();
    (d.accounts || []).forEach(function (a) {
      if (a.username !== user) return;
      if (which === 'hour') a.hcap = v; else a.cap = v;
    });
    wset(d);
    S.state = wstate();
    render();
    toast(v ? (which === 'hour' ? 'حد الساعة لـ @' + user + ': ' + v : 'حد اليوم لـ @' + user + ': ' + v) : 'شلت الحد الخاص بـ @' + user);
  });

  // ---------- data ----------
  function load(keepRoute) {
    return call('state').then(function (res) {
      if (!res || res.ok === false) return;
      S.state = res;
      if (!res.hasKey && !S.route) S.route = 'start';
      else if (!S.route) S.route = 'home';
      if (keepRoute === undefined) keepRoute = true;
      render();
    });
  }

  function patch() {
    if (!S.state) return;
    call('worker').then(function (w) {
      if (!w || w.ok === false) return;
      S.state.worker = w;
      if (S.route === 'home' || S.route === 'live') { render(); }
    });
  }

  // ---------- events ----------
  document.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el) return;
    if (el.tagName === 'A') e.preventDefault();
    var act = el.getAttribute('data-act');
    var user = el.getAttribute('data-user');

    if (act.indexOf('sup:') === 0) { supportAct(act); return; }
    if (act.indexOf('own:') === 0) { ownerAct(act); return; }

    if (act.indexOf('go:') === 0) {
      S.route = act.slice(3);
      try { localStorage.setItem('prw.route', S.route); } catch (err) {}
      openDrawer(false);
      setAppearance(false);
      render();
      if (S.route === 'history') load(true);
      return;
    }
    if (act === 'menu:open') {
      var inDrawer = !!el.closest('.sidebar');
      if (inDrawer) openDrawer(false);
      setAppearance(!menuOpen(), inDrawer ? null : el);
      return;
    }
    if (act === 'menu:close') { setAppearance(false); return; }
    if (act.indexOf('amenu:open:') === 0) { AVIEW = act.slice(11); if (!el.closest('#appearanceMenu')) ATRIG = el; renderAppearance(); menuEl().classList.add('on'); positionMenu(ATRIG || el); return; }
    if (act.indexOf('amenu:view:') === 0) { AVIEW = act.slice(11); renderAppearance(); positionMenu(ATRIG); return; }
    if (act === 'amenu:back') { AVIEW = 'main'; renderAppearance(); positionMenu(ATRIG); return; }
    if (act.indexOf('accent:') === 0) { P.accent = act.slice(7); AVIEW = 'main'; savePrefs(); afterPref(); return; }
    if (act.indexOf('bg:') === 0) { P.bg = act.slice(3); AVIEW = 'main'; savePrefs(); afterPref(); return; }
    if (act.indexOf('size:') === 0) { P.size = act.slice(5); AVIEW = 'main'; savePrefs(); afterPref(); return; }
    if (act.indexOf('rad:') === 0) { P.rad = act.slice(4); AVIEW = 'main'; savePrefs(); afterPref(); return; }
    if (act.indexOf('lang:') === 0) { P.lang = act.slice(5); AVIEW = 'main'; savePrefs(); afterPref(); return; }
    if (act === 'start') {
      if (!settings().accepted) { showWarn(); return; }
      call('start').then(function (r) { if (r && r.ok === false) { toast(r.message || 'مش قادر يبدأ'); return; } toast('بدأ التنفيذ'); load(true); });
      return;
    }
    if (act === 'stop') { call('stop').then(function (r) { if (r && r.ok === false) { toast(r.message || 'مش قادر يوقف'); return; } toast('وقّف التنفيذ'); load(true); }); return; }
    if (act.indexOf('faq:') === 0) {
      var k = act.slice(4), ans = document.getElementById('faqA' + k);
      if (ans) {
        var open = ans.classList.toggle('on');
        el.setAttribute('aria-expanded', open ? 'true' : 'false');
        el.classList.toggle('open', open);
      }
      return;
    }
    if (act === 'pause') { call('pause', { paused: !worker().paused }).then(function () { load(true); }); return; }
    if (act === 'resume') { call('pause', { paused: false }).then(function () { toast('كمّل التنفيذ'); load(true); }); return; }
    if (act === 'add') { call('addAccount').then(function (r) { if (r && r.ok === false) { toast(r.message); return; } toast('سجّل الدخول في إنستجرام'); }); return; }
    if (act === 'login') { call('relogin', { username: user }).then(function (r) { if (r && r.ok === false) { toast(r.message); return; } toast('سجّل الدخول من جديد'); }); return; }
    if (act === 'paste') {
      call('paste').then(function (r) {
        if (r && r.ok && r.text) { var i = document.getElementById('keyInput'); if (i) i.value = r.text; toast('المفتاح اتلصق'); }
        else toast('مفيش حاجة في الكليبورد');
      });
      return;
    }
    if (act === 'verify') {
      var inp = document.getElementById('keyInput');
      var key = inp ? inp.value.trim() : '';
      if (!key) { toast('حط المفتاح الأول'); return; }
      toast('بنتأكد من المفتاح…');
      call('verifyKey', { key: key }).then(function (r) {
        if (r && r.ok) {
          S.state = r.state; render();
          toast('المفتاح شغال — بجيب حساباتك…');
          call('syncAccounts').then(function (res) {
            if (res && res.ok === false) { toast(res.message || 'مش قادر أزامن'); S.route = accounts().length ? 'home' : 'accounts'; render(); return; }
            if (res && res.accounts) {
              S.state = res;
              S.route = res.accounts.length ? 'home' : 'accounts'; render();
              toast(res.accounts.length ? 'المفتاح شغال — ' + res.accounts.length + ' حساب متزامن' : 'المفتاح شغال — مفيش حسابات مربوطة');
              return;
            }
            S.route = accounts().length ? 'home' : 'accounts'; render();
          });
          return;
        }
        if (r && r.saved && r.state) { S.state = r.state; render(); }
        toast((r && r.message) || 'المفتاح مش راضي يشتغل');
      });
      return;
    }
    if (act === 'igopen') { window.open('https://www.instagram.com/accounts/login/', '_blank', 'noopener'); toast('سجّل الدخول في إنستجرام'); return; }
    if (act === 'igdoney') { toast('تمام — الجلسة بتتحفظ على الجهاز'); S.route = 'home'; render(); return; }
    if (act === 'changeKey') { S.route = 'start'; openDrawer(false); render(); return; }
    if (act === 'sync') {
      toast('بزامن الحسابات…');
      call('syncAccounts').then(function (res) { if (res && res.ok === false) { toast(res.message || 'مش قادر أزامن'); return; } if (res && res.accounts) { S.state = res; render(); toast('اتزامنت'); } else toast('مش قادر أزامن'); });
      return;
    }
    if (act.indexOf('sel:') === 0) {
      var uname = act.slice(4);
      var curSel = (settings().selected || []).slice();
      var allNames = accounts().map(function (a) { return a.username; });
      if (!curSel.length) curSel = allNames.slice();
      var ix = curSel.indexOf(uname);
      if (ix >= 0) curSel.splice(ix, 1); else curSel.push(uname);
      if (curSel.length === allNames.length) curSel = [];
      call('setSetting', { key: 'selected', value: curSel }).then(function () { load(true); });
      return;
    }
    if (act.indexOf('lim:') === 0) {
      var lp = act.split(':'), lk = lp[1], dir = lp[2];
      var cur = lk === 'conc' ? (settings().concurrency || 1)
        : lk === 'hourly' ? (settings().hourlyCap || 6)
        : lk === 'work' ? (settings().workMins || 10)
        : lk === 'rest' ? (settings().restMins || 20)
        : (settings().dailyCap || 60);
      var stepN = lk === 'daily' ? 5 : (lk === 'hourly' || lk === 'conc' ? 1 : 5);
      var nv = dir === '+' ? cur + stepN : Math.max(1, cur - stepN);
      call('setLimit', { key: lk, value: nv }).then(function () { load(true); });
      return;
    }
    if (act === 'clearHistory') { call('clearHistory').then(function () { load(true); toast('السجل اتمسح'); }); return; }
    if (act.indexOf('speed:') === 0) { call('setSetting', { key: 'speed', value: act.slice(6) }).then(function () { load(true); }); return; }
    if (act.indexOf('toggle:') === 0) {
      var k = act.slice(7);
      call('setSetting', { key: k, value: !(settings()[k] !== false) }).then(function () { load(true); });
      return;
    }
    if (act.indexOf('filter:') === 0) { S.filter = act.slice(7); render(); return; }
    if (act.indexOf('cap:') === 0) {
      var acc = accounts().filter(function (a) { return a.username === user; })[0];
      if (!acc) return;
      var cap = acc.cap || settings().dailyCap || 80;
      cap = act.slice(4) === '+' ? Math.min(500, cap + 10) : Math.max(10, cap - 10);
      call('setCap', { username: user, cap: cap }).then(function (res) { if (res && res.accounts) { S.state = res; render(); } });
      return;
    }
    if (act === 'menu') { openMenu(user); return; }
  });

  document.getElementById('drawerOpen').addEventListener('click', function () { openDrawer(true); });
  document.getElementById('drawerClose').addEventListener('click', function () { openDrawer(false); });
  document.getElementById('scrim').addEventListener('click', function () { openDrawer(false); });
  var bnLastY = 0, bnT = null;
  window.addEventListener('scroll', function () {
    var b = document.getElementById('bnav');
    if (!b) return;
    var y = window.pageYOffset || document.documentElement.scrollTop || 0;
    if (y > bnLastY + 8 && y > 80) b.classList.add('hide');
    else if (y < bnLastY - 8) b.classList.remove('hide');
    bnLastY = y;
    clearTimeout(bnT);
    bnT = setTimeout(function () { b.classList.remove('hide'); }, 320);
  }, { passive: true });

  document.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'bgCustom') {
      P.bg = 'custom'; P.bgc = e.target.value; savePrefs();
      applyPrefs();
      var dot = e.target.parentNode && e.target.parentNode.querySelector('.adot');
      if (dot) dot.style.background = e.target.value;
      render();
    }
  });

  document.getElementById('sheetClose').addEventListener('click', function () {
    document.getElementById('sheet').classList.remove('on');
  });
  document.getElementById('sheet').addEventListener('click', function (e) {
    if (e.target.id === 'sheet') e.currentTarget.classList.remove('on');
  });

  function pickPhoto(username) {
    var inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.style.display = 'none';
    document.body.appendChild(inp);
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0];
      if (!f) { inp.remove(); return; }
      var rd = new FileReader();
      rd.onload = function () {
        var img = new Image();
        img.onload = function () {
          var c = document.createElement('canvas');
          c.width = 160; c.height = 160;
          var g = c.getContext('2d');
          var s = Math.min(img.width, img.height);
          g.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 160, 160);
          var url = c.toDataURL('image/jpeg', 0.82);
          call('setPhoto', { username: username, photo: url }).then(function (res) {
            if (res && res.accounts) { S.state = res; render(); toast('صورة الحساب اتغيرت'); }
          });
        };
        img.src = rd.result;
      };
      rd.readAsDataURL(f);
      inp.remove();
    });
    inp.click();
  }

  function showWarn() {
    var sc0 = document.getElementById('sheetClose'); if (sc0) sc0.style.display = '';
    var body = document.getElementById('sheetBody');
    body.innerHTML = '<h3>قبل ما تبدأ</h3>' +
      '<div class="sub" style="font-size:13px;line-height:1.75;margin:10px 0 16px">إنستجرام بتمنع الأتمتة في شروط استخدامها، وممكن توقف الحساب أو تقفله. التطبيق مش مسؤول عن أي حساب بيتوقف، والاستخدام على مسؤولية صاحب الحساب. ابدأ بحدود صغيرة.</div>' +
      '<button class="btn block" data-sheet="accept">أوافق، ابدأ</button>' +
      '<button class="btn quiet block" data-sheet="cancel" style="margin-top:8px">إلغاء</button>';
    document.getElementById('sheet').classList.add('on');
    body.querySelectorAll('[data-sheet]').forEach(function (b) {
      b.addEventListener('click', function () {
        var a = b.getAttribute('data-sheet');
        document.getElementById('sheet').classList.remove('on');
        if (a !== 'accept') return;
        call('setSetting', { key: 'accepted', value: true }).then(function () {
          call('start').then(function (r) {
            if (r && r.ok === false) { toast(r.message || 'مش قادر يبدأ'); load(true); return; }
            toast('بدأ التنفيذ'); load(true);
          });
        });
      });
    });
  }

  function openMenu(username) {
    var acc = accounts().filter(function (a) { return a.username === username; })[0];
    if (!acc) return;
    var stopped = acc.status === 'stopped';
    var sc1 = document.getElementById('sheetClose'); if (sc1) sc1.style.display = '';
    var body = document.getElementById('sheetBody');
    body.innerHTML = '<h3>@' + esc(username) + '</h3>' +
      '<p class="sub" style="font-size:12.5px">' + esc(acc.status === 'needs_login' ? 'الجلسة خلصت' : (stopped ? 'الحساب موقوف' : 'الحساب شغال')) + '</p>' +
      '<button class="btn ghost block" data-sheet="photo">صورة الحساب في التطبيق</button>' +
      '<div class="sub" style="font-size:12px;margin:8px 2px 12px">pr.social مش بيرجّع صورة البروفايل، فاختار صورة للحساب من جهازك وتظهر هنا بشكل دائري.</div>' +
      '<a class="btn ghost block" href="https://www.instagram.com/' + encodeURIComponent(username) + '/" target="_blank" rel="noopener">افتح الحساب على إنستجرام</a>' +
      '<button class="btn ghost block" data-sheet="login">تسجيل الدخول من جديد</button>' +
      '<button class="btn ghost block" data-sheet="toggle">' + (stopped ? 'شغّل الحساب' : 'وقّف الحساب') + '</button>' +
      '<button class="btn quiet block" data-sheet="del">امسح الحساب من الجهاز</button>';
    document.getElementById('sheet').classList.add('on');
    body.querySelectorAll('[data-sheet]').forEach(function (b) {
      b.addEventListener('click', function () {
        var a = b.getAttribute('data-sheet');
        document.getElementById('sheet').classList.remove('on');
        if (a === 'photo') { pickPhoto(username); return; }
        if (a === 'login') { call('relogin', { username: username }).then(function (r) { if (r && r.ok === false) { toast(r.message); return; } toast('سجّل الدخول من جديد'); }); return; }
        if (a === 'toggle') {
          call('setAccountStatus', { username: username, status: stopped ? 'connected' : 'stopped' })
            .then(function (res) { if (res && res.accounts) { S.state = res; render(); } });
          return;
        }
        call('removeAccount', { username: username })
          .then(function (res) { if (res && res.accounts) { S.state = res; render(); } });
      });
    });
  }

  document.addEventListener('click', function (e) {
    var bl = e.target && e.target.closest ? e.target.closest('a[data-browser]') : null;
    if (bl && IS_APP) {
      e.preventDefault();
      try { if (window.Android && typeof window.Android.openBrowser === 'function') window.Android.openBrowser('https://www.instagram.com/'); } catch (err) {}
      return;
    }
    var m = menuEl();
    if (!m || !m.classList.contains('on')) return;
    if (m.contains(e.target)) return;
    if (e.target.closest && e.target.closest('[data-act="menu:open"]')) return;
    setAppearance(false);
  }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setAppearance(false); });
  window.addEventListener('resize', function () { if (menuOpen()) positionMenu(null); });

  // ---------- splash ----------
  var SP_MIN = 750;
  var spT0 = (window.performance && performance.now) ? performance.now() : Date.now();
  function hideSplash() {
    var el = document.getElementById('splash');
    if (!el || el.getAttribute('data-off')) return;
    el.setAttribute('data-off', '1');
    var now = (window.performance && performance.now) ? performance.now() : Date.now();
    var wait = Math.max(0, SP_MIN - (now - spT0));
    setTimeout(function () {
      el.classList.add('off');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 420);
    }, wait);
  }

  // ---------- boot ----------
  window.addEventListener('load', function () { setTimeout(hideSplash, 0); });
  setTimeout(hideSplash, 5000);

  try { S.route = localStorage.getItem('prw.route') || null; } catch (e) { S.route = null; }
  var qs = (location.search.match(/[?&]route=([a-z]+)/) || [])[1];
  if (qs) S.route = qs;

  loadPrefs();
  applyPrefs();

  load(false).then(function () {
    render();
    hideSplash();
    if (worker().running) wloop();
    if (/[?&]menu=1/.test(location.search)) setAppearance(true);
    setInterval(function () {
      if (S.route === 'home' || S.route === 'live') patch();
    }, 2500);
  });
})();
