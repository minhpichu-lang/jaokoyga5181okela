// Thể loại = loại gallery + ngôn ngữ của Hitomi.
function execute() {
  var items = [
    ["Doujinshi", "/type/doujinshi-all"], ["Manga", "/type/manga-all"], ["Artist CG", "/type/artistcg-all"],
    ["Game CG", "/type/gamecg-all"], ["Image Set", "/type/imageset-all"],
    ["Doujinshi tiếng Việt", "/type/doujinshi-vietnamese"], ["Manga tiếng Việt", "/type/manga-vietnamese"],
    ["Tiếng Anh", "/index-english"], ["Tiếng Nhật", "/index-japanese"], ["Tiếng Trung", "/index-chinese"],
    ["Tiếng Hàn", "/index-korean"],
  ];
  var result = [];
  for (var i = 0; i < items.length; i++) result.push({ title: items[i][0], input: items[i][1] + ".nozomi", script: "list.js" });
  return Response.success(result);
}
