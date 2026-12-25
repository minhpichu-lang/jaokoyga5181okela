// Danh sách gallery. url: đường dẫn file .nozomi, hoặc "ids:1,2,3" (gallery liên quan). page: số trang, rỗng = 1.
load("site.js");

function execute(url, page) {
  var p = parseInt(page, 10) || 1;
  var input = "" + url;
  if (input.indexOf("ids:") == 0) return arrayPage(input.substring(4).split(","), p);
  return idsPage(input, p, 0, null);
}
