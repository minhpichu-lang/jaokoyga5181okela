// Tìm kiếm theo cú pháp của Hitomi: các từ cách nhau bằng dấu cách, kết quả phải khớp tất cả.
//   naruto                 từ có trong tên gallery
//   female:big_breasts     tag (female:, male:, tag:, artist:, group:, series:, character:, type:), "_" thay dấu cách
//   language:vietnamese    ngôn ngữ, viết tắt lang:vi (xem LANGUAGES)
//   -tag:...               loại trừ
// Từ trong tên tra bằng cây B-tree galleriesindex/galleries.<version>.index (khóa = 4 byte đầu SHA-256 của từ),
// ra vị trí dãy id trong galleries.<version>.data.
load("site.js");

var CACHE_KEY = "search_last"; // các dãy id của lần tìm gần nhất, để lật trang không phải dò lại B-tree
var TIME_LIMIT = 25000;
var LANGUAGES = { vi: "vietnamese", en: "english", ja: "japanese", zh: "chinese", ko: "korean" };

// page: rỗng = trang đầu; tìm một dãy: số trang; tìm nhiều dãy: "c<vị trí đã duyệt trong dãy ngắn nhất>".
function execute(key, page) {
  var query = ("" + key).toLowerCase().trim().replace(/\s+/g, " ");
  if (!query) return Response.success([], null);
  if (/(^| )((male|tag):)?(yaoi|males_only)( |$)/.test(query)) return Response.success([], null); // cards() cũng sẽ lọc hết

  var plan = page ? JSON.parse(localStorage.getItem(CACHE_KEY) || "null") : null;
  if (plan == null || plan.query != query) {
    plan = makePlan(query);
    if (plan == null) return Response.error("Không kết nối được tới Hitomi");
    localStorage.setItem(CACHE_KEY, JSON.stringify(plan));
  }
  if (plan.include.length == 0) return Response.success([], null);
  if (plan.include.length == 1 && plan.exclude.length == 0) {
    var s = plan.include[0];
    return idsPage(s.path, parseInt(page, 10) || 1, s.start, s.count);
  }
  return intersectPage(plan, page ? parseInt(("" + page).substring(1), 10) || 0 : 0);
}

// Đổi từ khóa thành { query, include: [dãy id phải có], exclude: [dãy id loại trừ] }, dãy ngắn đứng trước.
// include rỗng = không có kết quả; null nếu lỗi mạng.
function makePlan(query) {
  var words = query.split(" ");
  var language = "all";
  var positive = [];
  var negative = [];
  for (var i = 0; i < words.length; i++) {
    var word = words[i].replace(/_/g, " ").replace(/^(-?)lang(?:uage)?:(.*)$/, function (m, minus, name) {
      return minus + "language:" + (LANGUAGES[name] || name);
    });
    if (word.indexOf("language:") == 0) language = word.substring(9);
    else if (word.charAt(0) == "-" && word.length > 1) negative.push(word.substring(1));
    else positive.push(word);
  }

  // Tag ghép sẵn ngôn ngữ trong tên file nozomi; từ trong tên thì phải giao với danh sách của ngôn ngữ đó.
  var hasTag = false;
  var include = [];
  for (var j = 0; j < positive.length; j++) {
    if (positive[j].indexOf(":") > 0) hasTag = true;
    include.push(findSource(positive[j], language));
  }
  if (positive.length == 0 || (language != "all" && !hasTag)) {
    include.push(nozomiSource("/index-" + encodeURIComponent(language) + ".nozomi"));
  }
  for (var k = 0; k < include.length; k++) {
    if (include[k] == null) return null;
    if (include[k].count == 0) return { query: query, include: [], exclude: [] };
  }
  include.sort(function (a, b) { return a.count - b.count; });

  var exclude = [];
  for (var n = 0; n < negative.length; n++) {
    var s = findSource(negative[n], "all");
    if (s == null) return null;
    if (s.count > 0) exclude.push(s);
  }
  return { query: query, include: include, exclude: exclude };
}

// Duyệt dãy ngắn nhất từ vị trí `cursor`, giữ id có trong mọi dãy include và không có trong exclude, đủ một trang thì dừng.
// Tra id bằng indexOf trên chuỗi byte (native, ~10 ms/MB); giải mã cả dãy bằng JS chậm hơn hàng trăm lần.
function intersectPage(plan, cursor) {
  var include = [], exclude = [];
  for (var i = 0; i < plan.include.length; i++) include.push(sourceBytes(plan.include[i]));
  for (var j = 0; j < plan.exclude.length; j++) exclude.push(sourceBytes(plan.exclude[j]));
  if (include.indexOf(null) >= 0 || exclude.indexOf(null) >= 0) return Response.error("Không tải được dữ liệu tìm kiếm của Hitomi, hãy tìm lại");

  var base = include[0];
  var total = Math.floor(base.length / 4);
  var deadline = new Date().getTime() + TIME_LIMIT;
  var ids = [];
  while (cursor < total && ids.length < PER_PAGE) {
    if (new Date().getTime() > deadline) {
      if (ids.length == 0) return Response.error("Từ khóa quá rộng mà gần như không có kết quả chung, hãy đổi từ khóa");
      break;
    }
    var id = base.substr(cursor * 4, 4);
    cursor++;
    var ok = true;
    for (var a = 1; ok && a < include.length; a++) ok = hasId(include[a], id);
    for (var b = 0; ok && b < exclude.length; b++) ok = !hasId(exclude[b], id);
    if (ok) ids.push(int32(id, 0));
  }
  return cards(ids, cursor < total ? "c" + cursor : null, function () {
    return intersectPage(plan, cursor);
  });
}

function hasId(bytes, id) {
  var at = bytes.indexOf(id);
  while (at >= 0 && at % 4 != 0) at = bytes.indexOf(id, at + 1);
  return at >= 0;
}

function sourceBytes(s) {
  var r = readBytes(s.path, s.start, s.start + s.count * 4 - 1);
  return r == null || !r.data ? null : r.data;
}

// Nguồn id của một từ: { path, start, count } = dãy `count` id từ byte `start` của file; null nếu lỗi mạng.
function findSource(term, language) {
  var colon = term.indexOf(":");
  if (colon > 0) {
    var area = term.substring(0, colon);
    var tag = term.substring(colon + 1);
    if (area == "language") return nozomiSource("/index-" + encodeURIComponent(tag) + ".nozomi");
    if (area == "female" || area == "male") {
      area = "tag";
      tag = term;
    }
    return nozomiSource("/" + encodeURIComponent(area) + "/" + encodeURIComponent(tag) + "-" + encodeURIComponent(language) + ".nozomi");
  }
  return titleSource(term);
}

function nozomiSource(path) {
  var r = readBytes(path, 0, 3);
  return r == null ? null : { path: path, start: 0, count: r.total / 4 };
}

function titleSource(word) {
  var v = ltnFetch("/galleriesindex/version");
  if (v == null || !v.ok) return null;
  var file = "/galleriesindex/galleries." + ("" + v.text()).trim();
  var key = sha256Prefix(word);
  var address = 0;
  for (var depth = 0; depth < 20; depth++) {
    var node = readBytes(file + ".index", address, address + 463);
    if (node == null || node.data.length < 4) return null;
    var d = node.data;

    // Nút: số khóa, [độ dài, khóa]..., số data, [offset 8 byte, độ dài 4 byte]..., 17 địa chỉ nút con 8 byte.
    var keys = int32(d, 0);
    var pos = 4;
    var where = keys;
    var exact = false;
    for (var i = 0; i < keys; i++) {
      var size = int32(d, pos);
      var k = d.substr(pos + 4, size);
      pos += 4 + size;
      if (where == keys && key <= k) {
        where = i;
        exact = key == k;
      }
    }
    var datas = int32(d, pos);
    pos += 4;
    if (exact) {
      var at = pos + where * 12;
      // Dữ liệu: số id (4 byte) rồi tới các id.
      return { path: file + ".data", start: uint64(d, at) + 4, count: int32(d, at + 8) / 4 - 1 };
    }
    address = uint64(d, pos + datas * 12 + where * 8);
    if (address == 0) return { path: "", start: 0, count: 0 };
  }
  return null;
}

function uint64(s, pos) {
  return int32(s, pos) * 4294967296 + int32(s, pos + 4);
}

// 4 byte đầu của SHA-256(word dạng UTF-8), dạng chuỗi byte.
function sha256Prefix(word) {
  var msg = unescape(encodeURIComponent(word));
  var K = [], H = [];
  for (var c = 2; K.length < 64; c++) {
    var prime = true;
    for (var f = 2; f * f <= c; f++) if (c % f == 0) { prime = false; break; }
    if (!prime) continue;
    if (H.length < 8) H.push(frac(Math.sqrt(c)));
    K.push(frac(Math.pow(c, 1 / 3)));
  }
  var bits = msg.length * 8;
  msg += "\x80";
  while (msg.length % 64 != 56) msg += "\x00";
  msg += "\x00\x00\x00\x00" + String.fromCharCode((bits >>> 24) & 255, (bits >>> 16) & 255, (bits >>> 8) & 255, bits & 255);

  for (var off = 0; off < msg.length; off += 64) {
    var w = [];
    var s = H.slice(0);
    for (var i = 0; i < 64; i++) {
      if (i < 16) {
        w[i] = int32(msg, off + i * 4) | 0;
      } else {
        var x = w[i - 15], y = w[i - 2];
        w[i] = (w[i - 16] + (rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3)) + w[i - 7] + (rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10))) | 0;
      }
      var t1 = (s[7] + (rotr(s[4], 6) ^ rotr(s[4], 11) ^ rotr(s[4], 25)) + ((s[4] & s[5]) ^ (~s[4] & s[6])) + K[i] + w[i]) | 0;
      var t2 = ((rotr(s[0], 2) ^ rotr(s[0], 13) ^ rotr(s[0], 22)) + ((s[0] & s[1]) ^ (s[0] & s[2]) ^ (s[1] & s[2]))) | 0;
      s = [(t1 + t2) | 0, s[0], s[1], s[2], (s[3] + t1) | 0, s[4], s[5], s[6]];
    }
    for (var h = 0; h < 8; h++) H[h] = (H[h] + s[h]) | 0;
  }
  return String.fromCharCode((H[0] >>> 24) & 255, (H[0] >>> 16) & 255, (H[0] >>> 8) & 255, H[0] & 255);
}

function frac(x) {
  return ((x - Math.floor(x)) * 4294967296) | 0;
}

function rotr(x, n) {
  return (x >>> n) | (x << (32 - n));
}
