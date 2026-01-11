import express from "express";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.get("/env.js", (_req, res) => {
  const payload = { VITE_API_BASE_URL: process.env.VITE_API_BASE_URL || "" };
  res.setHeader("Content-Type", "application/javascript; charset=utf-8");
  res.send(`window.__ORKIO_ENV__ = ${JSON.stringify(payload)};`);
});

const distDir = path.join(__dirname, "dist");
app.use(express.static(distDir));
app.get("*", (_req, res) => res.sendFile(path.join(distDir, "index.html")));

const port = Number(process.env.PORT || 3000);
app.listen(port, "0.0.0.0", () => console.log("Orkio web listening on " + port));
