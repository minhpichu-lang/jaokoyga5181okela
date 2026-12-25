// Thông tin gallery (galleries/<id>.js). Bìa là ảnh thu nhỏ lớn của trang đầu.
load("site.js");

function execute(url) {
  var g = fetchGallery(url);
  if (g.error) return Response.error(g.error);

  var genres = [];
  var desc = [];
  // [khóa trong galleryinfo, tên trường, nhãn]
  var groups = [["artists", "artist", "Tác giả"], ["groups", "group", "Nhóm"], ["parodys", "parody", "Series"],
    ["characters", "character", "Nhân vật"], ["tags", "tag", "Tag"]];
  var names = {};
  for (var i = 0; i < groups.length; i++) {
    var list = g[groups[i][0]] || [];
    var titles = [];
    for (var k = 0; k < list.length; k++) {
      var title = list[k][groups[i][1]] + (list[k].female == "1" ? " ♀" : list[k].male == "1" ? " ♂" : "");
      titles.push(title);
      genres.push({ title: title, input: toNozomi(list[k].url), script: "list.js" });
    }
    names[groups[i][0]] = titles;
    if (titles.length > 0) desc.push("<b>" + groups[i][2] + "</b>: " + titles.join(", "));
  }

  var lines = [];
  if (g.japanese_title && g.japanese_title != g.title) lines.push(g.japanese_title);
  lines.push("Loại: " + g.type);
  if (g.language_localname) lines.push("Ngôn ngữ: " + g.language_localname);
  lines.push("Số trang: " + g.files.length);
  lines.push("Đăng lúc: " + ("" + g.date).substring(0, 16));

  var suggests = [];
  if (g.related && g.related.length > 0) suggests.push({ title: "Gallery liên quan", input: "ids:" + g.related.join(","), script: "list.js" });

  var hash = g.files.length > 0 ? g.files[0].hash : "";
  return Response.success({
    name: g.title,
    cover: hash ? "https://tn." + CDN + "/webpbigtn/" + hash.slice(-1) + "/" + hash.slice(-3, -1) + "/" + hash + ".webp" : "",
    host: BASE,
    author: (names.artists.length > 0 ? names.artists : names.groups).join(", "),
    description: desc.join("<br>"),
    detail: lines.join("<br>"), // app hiển thị detail dạng HTML, "\n" không xuống dòng
    ongoing: false,
    genres: genres,
    suggests: suggests,
  });
}

// "/tag/female%3Aglasses-all.html" -> "/tag/female%3Aglasses-all.nozomi"
function toNozomi(url) {
  return encodeURI(decodeURIComponent(url)).replace(/\.html$/, ".nozomi");
}
