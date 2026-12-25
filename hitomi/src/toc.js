// Gallery là một tập ảnh -> mục lục chỉ có một chương.
load("site.js");

function execute(url) {
  var g = fetchGallery(url);
  if (g.error) return Response.error(g.error);
  if (g.videofilename) return Response.error("Gallery này là video, vbook không xem được");
  return Response.success([{ name: "Toàn bộ (" + g.files.length + " ảnh)", url: BASE + "/reader/" + g.id + ".html" }]);
}
