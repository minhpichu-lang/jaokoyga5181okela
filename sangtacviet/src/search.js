// Tìm kiếm theo tên truyện / tên hán việt / tác giả (tham số findinname của API danh sách).
// Dán link truyện (https://sangtacviet.com/truyen/<nguồn>/1/<id>/...) thì trả về đúng truyện đó.
load("site.js");

function execute(key, page) {
  key = ("" + key).trim();
  var info = /^https?:\/\//i.test(key) ? parseBookUrl(key) : null;
  if (info != null) return searchByUrl(info);

  var query = "/io/searchtp/searchBooks?find=&findinname=" + encodeURIComponent(key) + "&minc=0&sort=viewweek&tag=";
  return fetchList(query, page);
}

function searchByUrl(info) {
  var link = bookUrl(info.host, info.bookid);
  var response = siteFetch(link);
  if (response == null) return Response.error("Không kết nối được tới trang");
  if (!response.ok) return Response.error("Không tải được truyện (HTTP " + response.status + ")");

  var html = "" + response.text();
  var h1 = first(Html.parse(html), "h1#book_name2");
  var name = h1 != null ? ("" + h1.text()).trim() : "";
  if (!name) return Response.success([]);

  var cover = "";
  var thumb = html.match(/"thumb":"((?:[^"\\]|\\.)*)"/);
  if (thumb) cover = thumb[1].replace(/\\\//g, "/");

  return Response.success([{ name: name, link: link, cover: cover, description: "Nguồn: " + info.host }]);
}
