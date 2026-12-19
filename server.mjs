import http from "node:http";
import { readFile } from "node:fs/promises";
import { createRooms } from "./rooms.mjs";
const { api, tick, watch, notify } = createRooms();
setInterval(tick, 200);
const aliases = {
  "utils/SkeletonUtils.js": "three/examples/jsm/utils/SkeletonUtils.js",
  "three.js": "three/build/three.module.js",
  "three.core.js": "three/build/three.core.js",
  "loader.js": "three/examples/jsm/loaders/GLTFLoader.js",
  "utils/BufferGeometryUtils.js":
    "three/examples/jsm/utils/BufferGeometryUtils.js",
};
http
  .createServer(async (req, res) => {
    try {
      if (req.url === "/api" && req.method === "POST") {
        if (req.headers["content-type"] !== "application/json") throw Error();
        let data = "";
        for await (let chunk of req) {
          data += chunk;
          if (data.length > 2048) throw Error();
        }
        res.setHeader("Content-Type", "application/json");
        try {
          const request = JSON.parse(data);
          const result = api(request);
          if (request.op === "poll" && request.wait === true) {
            const cancel = watch(request, result, () => {
              if (res.destroyed) return;
              try {
                res.end(JSON.stringify(api(request)));
              } catch (error) {
                res.end(JSON.stringify({ error: error.message }));
              }
            });
            if (cancel) {
              res.once("close", cancel);
              return;
            }
          }
          res.end(JSON.stringify(result));
          if (request.op !== "poll") notify(result.code ?? request.code);
        } catch (e) {
          res.end(JSON.stringify({ error: e.message }));
        }
        return;
      }
      let file =
        new URL(req.url, "http://localhost").pathname.slice(1) || "index.html";
      let path = Object.hasOwn(aliases, file)
        ? "node_modules/" + aliases[file]
        : /^baloo-2-[a-z-]+-800-normal.woff2$/.test(file)
          ? "node_modules/@fontsource/baloo-2/files/" + file
          : "public/" + file;
      if (!/^[\w./-]+$/.test(file) || file.includes("..")) throw Error();
      let buf = await readFile(path);
      res.setHeader(
        "Content-Type",
        {
          js: "text/javascript",
          mjs: "text/javascript",
          css: "text/css",
          html: "text/html",
          mp3: "audio/mpeg",
          png: "image/png",
          glb: "model/gltf-binary",
          woff2: "font/woff2",
        }[file.split(".").pop()] || "application/octet-stream",
      );
      res.end(buf);
    } catch {
      res.writeHead(404).end();
    }
  })
  .listen(
    process.env.PORT || 3457,
    process.env.HOST || (process.env.RENDER ? "0.0.0.0" : "127.0.0.1"),
  );
