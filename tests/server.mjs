import http from "node:http";
import fs from "node:fs";
import path from "node:path";
export function serve(port = 4178, dir = "dist") {
  const root = path.resolve(dir);
  const headers = Object.fromEntries(
    fs
      .readFileSync("public/_headers", "utf8")
      .split("/_astro/")[0]
      .trim()
      .split(/\r?\n/)
      .slice(1)
      .map((l) => [l.split(":")[0].trim(), l.slice(l.indexOf(":") + 1).trim()]),
  );
  return http
    .createServer((req, res) => {
      let file = path.join(root, new URL(req.url, "http://localhost").pathname);
      if (file.endsWith(path.sep)) file += "index.html";
      if (
        !file.startsWith(root + path.sep) ||
        !fs.statSync(file, { throwIfNoEntry: false })?.isFile()
      ) {
        res.statusCode = 404;
        file = path.join(root, "404.html");
      }
      res.writeHead(res.statusCode, {
        ...headers,
        "Content-Type":
          {
            ".js": "text/javascript",
            ".css": "text/css",
            ".html": "text/html",
            ".woff2": "font/woff2",
            ".svg": "image/svg+xml",
            ".webp": "image/webp",
            ".jpg": "image/jpeg",
            ".xml": "application/xml",
          }[path.extname(file)] || "text/plain",
      });
      fs.createReadStream(file).pipe(res);
    })
    .listen(port, "127.0.0.1");
}
