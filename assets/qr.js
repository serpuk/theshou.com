/* A small QR code maker for Shou's printable cards (tips-venue-dashboard, 31 Dec 2026): the code is drawn in the page, no outside
   service sees the address. ShouQR.svg(text) → an <svg> string (black modules on white, 4 modules of quiet zone). ISO/IEC 18004: byte
   mode, error correction level M (15 % may be damaged), versions 1–20 (≤ 666 bytes), best of the 8 masks. Checked 31 Dec 2026 with the
   jsQR reader over every version; the render check "tip cards" pins one code's exact modules. */
(function (root) {
  'use strict';
  var ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26];   // error-correction bytes per block, level M
  var BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16];              // number of blocks, level M
  var EXP = [], LOG = [];
  (function () { var x = 1; for (var i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; } })();
  function mul(a, b) { return a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0; }

  function rawModules(v) {   // data + error-correction bits a version holds
    var n = (16 * v + 128) * v + 64;
    if (v >= 2) { var a = Math.floor(v / 7) + 2; n -= (25 * a - 10) * a - 55; if (v >= 7) n -= 36; }
    return n;
  }
  function dataBytes(v) { return Math.floor(rawModules(v) / 8) - ECC[v] * BLOCKS[v]; }
  function alignment(v) {
    if (v === 1) return [];
    var n = Math.floor(v / 7) + 2, step = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2, out = [6];
    for (var pos = v * 4 + 10; out.length < n; pos -= step) out.splice(1, 0, pos);
    return out;
  }
  function divisor(deg) {
    var r = []; for (var i = 0; i < deg; i++) r.push(i === deg - 1 ? 1 : 0);
    var x = 1;
    for (i = 0; i < deg; i++) { for (var j = 0; j < deg; j++) { r[j] = mul(r[j], x); if (j + 1 < deg) r[j] ^= r[j + 1]; } x = mul(x, 2); }
    return r;
  }
  function remainder(data, div) {
    var r = div.map(function () { return 0; });
    data.forEach(function (b) { var f = b ^ r.shift(); r.push(0); div.forEach(function (c, i) { r[i] ^= mul(c, f); }); });
    return r;
  }

  function encode(text) {
    var bytes = Array.prototype.slice.call(new TextEncoder().encode(String(text))), v = 1, head;
    for (; v <= 20; v++) { head = v < 10 ? 8 : 16; if (4 + head + bytes.length * 8 <= dataBytes(v) * 8) break; }
    if (v > 20) throw new Error('too long for a QR code');
    var bits = [], put = function (val, n) { for (var i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(4, 4); put(bytes.length, head); bytes.forEach(function (b) { put(b, 8); });
    var cap = dataBytes(v) * 8;
    put(0, Math.min(4, cap - bits.length)); put(0, (8 - bits.length % 8) % 8);
    for (var pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) put(pad, 8);
    var data = []; for (var i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    // blocks, their error correction, interleaved
    var nb = BLOCKS[v], ec = ECC[v], raw = Math.floor(rawModules(v) / 8), nShort = nb - raw % nb, lenShort = Math.floor(raw / nb), div = divisor(ec), blocks = [], k = 0;
    for (i = 0; i < nb; i++) { var dat = data.slice(k, k + lenShort - ec + (i < nShort ? 0 : 1)); k += dat.length; blocks.push({ d: dat, e: remainder(dat, div) }); }
    var all = [];
    for (i = 0; i <= lenShort - ec; i++) blocks.forEach(function (b) { if (i < b.d.length) all.push(b.d[i]); });
    for (i = 0; i < ec; i++) blocks.forEach(function (b) { all.push(b.e[i]); });
    return { v: v, words: all };
  }

  function matrix(text) {
    var q = encode(text), v = q.v, n = v * 4 + 17, m = [], fn = [], x, y, i, j;
    for (y = 0; y < n; y++) { m.push(new Array(n).fill(false)); fn.push(new Array(n).fill(false)); }
    var set = function (x, y, dark) { m[y][x] = !!dark; fn[y][x] = true; };
    for (i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    var finder = function (cx, cy) { for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) { var d = Math.max(Math.abs(dx), Math.abs(dy)), px = cx + dx, py = cy + dy; if (px >= 0 && px < n && py >= 0 && py < n) set(px, py, d !== 2 && d !== 4); } };
    finder(3, 3); finder(n - 4, 3); finder(3, n - 4);
    var al = alignment(v), last = al.length - 1;
    al.forEach(function (ax, a) { al.forEach(function (ay, b) {
      if ((a === 0 && b === 0) || (a === 0 && b === last) || (a === last && b === 0)) return;
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }); });
    var format = function (mask) {   // level M = 00
      var d = mask, r = d; for (var i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      var b = ((d << 10) | r) ^ 0x5412, bit = function (i) { return (b >>> i) & 1; };
      for (i = 0; i <= 5; i++) set(8, i, bit(i));
      set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
      for (i = 9; i < 15; i++) set(14 - i, 8, bit(i));
      for (i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
      for (i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
      set(8, n - 8, true);
    };
    format(0);
    if (v >= 7) {
      var r = v; for (i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
      var vb = (v << 12) | r;
      for (i = 0; i < 18; i++) { var on = (vb >>> i) & 1, a = n - 11 + i % 3, b = Math.floor(i / 3); set(a, b, on); set(b, a, on); }
    }
    var p = 0;
    for (var right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < n; vert++) for (j = 0; j < 2; j++) {
        x = right - j; y = ((right + 1) & 2) === 0 ? n - 1 - vert : vert;
        if (!fn[y][x] && p < q.words.length * 8) { m[y][x] = !!((q.words[p >>> 3] >>> (7 - (p & 7))) & 1); p++; }
      }
    }
    var MASK = [function (x, y) { return (x + y) % 2; }, function (x, y) { return y % 2; }, function (x) { return x % 3; }, function (x, y) { return (x + y) % 3; },
      function (x, y) { return (Math.floor(x / 3) + Math.floor(y / 2)) % 2; }, function (x, y) { return x * y % 2 + x * y % 3; },
      function (x, y) { return (x * y % 2 + x * y % 3) % 2; }, function (x, y) { return ((x + y) % 2 + x * y % 3) % 2; }];
    var apply = function (k) { for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (!fn[y][x] && MASK[k](x, y) === 0) m[y][x] = !m[y][x]; };
    var best = 0, low = Infinity;
    for (i = 0; i < 8; i++) { apply(i); format(i); var s = penalty(m, n); if (s < low) { low = s; best = i; } apply(i); }
    apply(best); format(best);
    return m;
  }
  // The standard's four penalty rules: long runs, 2×2 blocks, finder look-alikes, an uneven share of dark modules.
  function penalty(m, n) {
    var s = 0, dark = 0, x, y;
    var line = function (get) {
      var run = 0, prev = null, str = '';
      for (var i = 0; i < n; i++) { var c = get(i); str += c ? '1' : '0'; if (c === prev) { run++; if (run === 5) s += 3; else if (run > 5) s++; } else { run = 1; prev = c; } }
      str = '0000' + str + '0000';
      for (i = str.indexOf('1011101'); i >= 0; i = str.indexOf('1011101', i + 1)) { if (str.slice(i - 4, i) === '0000') s += 40; if (str.slice(i + 7, i + 11) === '0000') s += 40; }
    };
    for (y = 0; y < n; y++) { line(function (i) { return m[y][i]; }); line(function (i) { return m[i][y]; }); }
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) { if (m[y][x]) dark++; if (x < n - 1 && y < n - 1 && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) s += 3; }
    return s + Math.max(0, Math.ceil(Math.abs(dark * 20 - n * n * 10) / (n * n)) - 1) * 10;
  }
  function svg(text, label) {
    var m = matrix(text), n = m.length + 8, d = '';
    m.forEach(function (row, y) { row.forEach(function (on, x) { if (on) d += 'M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z'; }); });
    var t = String(label || 'QR code').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + n + ' ' + n + '" shape-rendering="crispEdges" role="img" aria-label="' + t + '"><path fill="#fff" d="M0 0h' + n + 'v' + n + 'H0z"/><path fill="#000" d="' + d + '"/></svg>';
  }
  var api = { matrix: matrix, svg: svg };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ShouQR = api;
})(typeof window !== 'undefined' ? window : this);
