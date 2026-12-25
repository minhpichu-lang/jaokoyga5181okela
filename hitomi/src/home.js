// Các tab ở mục Khám phá. input là đường dẫn file .nozomi trên CDN, list.js tự phân trang.
function execute() {
  return Response.success([
    { title: "Mới nhất", input: "/index-all.nozomi", script: "list.js" },
    { title: "Tiếng Việt", input: "/index-vietnamese.nozomi", script: "list.js" },
    { title: "Tiếng Việt phổ biến", input: "/popular/year-vietnamese.nozomi", script: "list.js" },
    { title: "Top hôm nay", input: "/popular/today-all.nozomi", script: "list.js" },
    { title: "Top tuần", input: "/popular/week-all.nozomi", script: "list.js" },
    { title: "Top tháng", input: "/popular/month-all.nozomi", script: "list.js" },
    { title: "Top năm", input: "/popular/year-all.nozomi", script: "list.js" },
  ]);
}
