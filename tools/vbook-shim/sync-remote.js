// Đồng bộ version của các mục trong index plugin.json trỏ tới extension ở repo khác (path không thuộc repo này,
// vd Google TTS của Darkrai9x): đọc metadata.version trong plugin.json cạnh plugin.zip của mục đó. vbook chỉ thấy
// bản mới khi version trong index tăng. GitHub Actions chạy script này theo lịch và mỗi lần push.
//   node sync-remote.js
const fs = require("fs");
const path = require("path");

const OWN_REPO = "/minhpichu-lang/jaokoyga5181okela/";
const indexFile = path.resolve(__dirname, "../../plugin.json");

(async () => {
  const index = JSON.parse(fs.readFileSync(indexFile, "utf8"));
  let changed = false;
  for (const item of index.data) {
    if (item.path.indexOf(OWN_REPO) >= 0 || !/\/plugin\.zip$/.test(item.path)) continue;
    const url = item.path.replace(/plugin\.zip$/, "plugin.json");
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error("HTTP " + res.status);
      const version = (await res.json()).metadata.version;
      if (typeof version === "number" && version !== item.version) {
        console.log(`index: ${item.name} ${item.version} -> ${version}`);
        item.version = version;
        changed = true;
      }
    } catch (e) {
      console.log(`index: không đọc được ${url}: ${e.message}`);
    }
  }
  if (changed) fs.writeFileSync(indexFile, JSON.stringify(index, null, 2) + "\n");
})();
