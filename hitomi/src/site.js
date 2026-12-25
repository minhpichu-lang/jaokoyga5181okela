// Helper dùng chung cho mọi script (nạp bằng load("site.js")).
// hitomi.la bị một số nhà mạng chặn SNI, nhưng mọi dữ liệu nằm ở CDN nên extension chỉ gọi CDN:
//   <LTN>/*.nozomi               danh sách id gallery (int32 big-endian nối nhau), đọc từng khúc bằng Range
//   <LTN>/galleryblock/<id>.html thẻ gallery trong danh sách (bắt buộc có Referer hitomi.la)
//   <LTN>/galleries/<id>.js      var galleryinfo = {...} (thông tin + hash từng ảnh)
//   <LTN>/gg.js                  bảng tính subdomain và tiền tố đường dẫn ảnh (đổi định kỳ)

var BASE = "https://hitomi.la";
var CDN = "gold-usergeneratedcontent.net";
var LTN = "https://ltn." + CDN;
var PER_PAGE = 12; // mỗi gallery là một request ~0,25 s
var HIDDEN_TAG = /\/tag\/(?:male%3A)?(?:yaoi|males%20only)-/i; // gallery có một trong các tag này không hiện trong mọi danh sách và tìm kiếm
var MAX_SKIPPED_PAGES = 8;
var skippedPages = 0;

function ltnFetch(path, from, to) {
  var headers = {
    "User-Agent": "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
    "Referer": BASE + "/",
  };
  if (to != null) headers["Range"] = "bytes=" + from + "-" + to;
  for (var attempt = 0; attempt < 2; attempt++) {
    try {
      var r = fetch(LTN + path, { headers: headers });
      if (r != null && r.status < 500) return r;
    } catch (e) {}
    if (attempt == 0) sleep(500);
  }
  return null;
}

// Đọc byte của file nhị phân thành chuỗi (mỗi ký tự một byte). Bỏ from/to thì đọc cả file.
// Trả về { data, total } (total = kích thước cả file), null nếu lỗi mạng; file không có/hết file thì data rỗng.
function readBytes(path, from, to) {
  var r = ltnFetch(path, from, to);
  if (r == null) return null;
  if (r.status == 404 || r.status == 416) return { data: "", total: 0 };
  if (!r.ok) return null;
  var data = "" + r.text("ISO-8859-1");
  var m = ("" + r.headers["content-range"]).match(/\/(\d+)$/);
  return { data: data, total: m ? parseInt(m[1], 10) : data.length };
}

function int32(s, pos) {
  return ((s.charCodeAt(pos) << 24) | (s.charCodeAt(pos + 1) << 16) | (s.charCodeAt(pos + 2) << 8) | s.charCodeAt(pos + 3)) >>> 0;
}

function toIds(bytes) {
  var ids = [];
  for (var i = 0; i + 4 <= bytes.length; i += 4) ids.push(int32(bytes, i));
  return ids;
}

// Trang `page` (từ 1) của dãy id nằm ở byte [start, start + count*4) trong file; count null = tới hết file.
function idsPage(path, page, start, count) {
  var skip = (page - 1) * PER_PAGE;
  var n = count == null ? PER_PAGE : Math.min(PER_PAGE, count - skip);
  if (n <= 0) return Response.success([], null);
  var from = start + skip * 4;
  var part = readBytes(path, from, from + n * 4 - 1);
  if (part == null) return Response.error("Không kết nối được tới Hitomi");
  var total = count == null ? part.total / 4 : count;
  return cards(toIds(part.data), skip + n < total ? String(page + 1) : null, function () {
    return idsPage(path, page + 1, start, count);
  });
}

// Trang `page` của một mảng id có sẵn.
function arrayPage(ids, page) {
  var skip = (page - 1) * PER_PAGE;
  return cards(ids.slice(skip, skip + PER_PAGE), skip + PER_PAGE < ids.length ? String(page + 1) : null, function () {
    return arrayPage(ids, page + 1);
  });
}

// Thẻ của các gallery `ids`. Trang bị lọc hết thì gọi loadNext() lấy luôn trang sau (app thấy trang rỗng sẽ ngừng tải tiếp).
function cards(ids, next, loadNext) {
  var result = [];
  var failed = 0;
  for (var i = 0; i < ids.length; i++) {
    var r = ltnFetch("/galleryblock/" + ids[i] + ".html");
    if (r == null) {
      failed++;
      if (failed == 2) break; // mất mạng thì không chờ hết các gallery còn lại
      continue;
    }
    if (!r.ok) continue; // gallery đã bị gỡ
    var html = "" + r.text();
    if (HIDDEN_TAG.test(html)) continue;
    var doc = Html.parse(html);
    var title = first(doc, "h1 a");
    if (title == null) continue;
    var cover = html.match(/data-src="([^"]+)"/);
    var info = [];
    var links = doc.select("table.dj-desc td a[href^=/type/], table.dj-desc td a[href^=/index-], .artist-list a");
    for (var k = 0; k < links.size(); k++) info.push(("" + links.get(k).text()).trim());
    result.push({
      name: ("" + title.text()).trim(),
      link: galleryUrl(ids[i]),
      cover: cover ? "https:" + cover[1].replace("//tn.hitomi.la/", "//tn." + CDN + "/") : "", // thẻ cũ còn host hitomi.la (bị chặn)
      description: info.join(" · "),
    });
  }
  if (result.length == 0 && failed > 0) return Response.error("Không kết nối được tới Hitomi");
  if (result.length == 0 && next && ++skippedPages <= MAX_SKIPPED_PAGES) return loadNext();
  return Response.success(result, next);
}

function galleryUrl(id) {
  return BASE + "/galleries/" + id + ".html";
}

// Tải thông tin gallery từ URL truyện/chương -> object galleryinfo, hoặc { error }.
function fetchGallery(url) {
  var m = ("" + url).replace(/[?#].*$/, "").match(/(\d+)\.html\/?$/);
  if (!m) return { error: "Link gallery không đúng" };
  var r = ltnFetch("/galleries/" + m[1] + ".js");
  if (r == null) return { error: "Không kết nối được tới Hitomi" };
  if (r.status == 404) return { error: "Gallery không còn trên Hitomi" };
  if (!r.ok) return { error: "Không tải được gallery (HTTP " + r.status + ")" };
  var body = "" + r.text();
  return JSON.parse(body.substring(body.indexOf("{"), body.lastIndexOf("}") + 1));
}

// Trên engine của app, Elements.first() KHÔNG trả về null khi rỗng -> luôn dùng hàm này.
function first(el, selector) {
  var els = el.select(selector);
  return els.size() > 0 ? els.get(0) : null;
}
