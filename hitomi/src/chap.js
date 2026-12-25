// Ảnh của gallery, tính URL từ hash như common.js của site: https://w<1+m(n)>.<CDN>/<b><n>/<hash>.webp
// với n = số hex từ 3 ký tự cuối của hash (ký tự cuối đứng đầu); m() và b lấy từ gg.js.
// b đổi định kỳ và URL cũ trả 404 -> luôn tải gg.js mới. CDN ảnh cần Referer hitomi.la (app tự gửi URL chương).
load("site.js");

function execute(url) {
  var g = fetchGallery(url);
  if (g.error) return Response.error(g.error);
  if (g.videofilename) return Response.error("Gallery này là video, vbook không xem được");

  var r = ltnFetch("/gg.js");
  if (r == null || !r.ok) return Response.error("Không tải được gg.js của Hitomi");
  var gg = parseGg("" + r.text());
  if (gg == null) return Response.error("Hitomi đã đổi cách tính URL ảnh (gg.js)");

  var images = [];
  for (var i = 0; i < g.files.length; i++) {
    var hash = g.files[i].hash;
    var n = parseInt(hash.slice(-1) + hash.slice(-3, -1), 16);
    var m = gg.cases[n] != null ? gg.cases[n] : gg.def;
    images.push("https://w" + (1 + m) + "." + CDN + "/" + gg.b + n + "/" + hash + ".webp");
  }
  return Response.success(images);
}

// gg.js: "var o = 1; switch (g) { case 1653: case 1892: ... o = 0; break; }" và "b: '1798218001/'".
function parseGg(js) {
  var def = js.match(/var o = (\d+)/);
  var b = js.match(/b: '([^']+)'/);
  if (!def || !b) return null;
  var cases = {};
  var pending = [];
  var re = /case (\d+):|o = (\d+); break/g;
  var t;
  while ((t = re.exec(js)) != null) {
    if (t[1]) {
      pending.push(t[1]);
    } else {
      for (var i = 0; i < pending.length; i++) cases[pending[i]] = parseInt(t[2], 10);
      pending = [];
    }
  }
  return { def: parseInt(def[1], 10), b: b[1], cases: cases };
}
