// A self-contained shell needs neither a Next server nor its dev HMR socket.
import { build } from "esbuild";
import { writeFile } from "node:fs/promises";
const { outputFiles } = await build({
  stdin: {
    contents: `import "./src/app/globals.css";
 import {createRoot} from "react-dom/client";
 import Home from "./src/app/home";
 createRoot(document.getElementById("root")).render(<Home/>);`,
    resolveDir: process.cwd(),
    loader: "tsx",
  },
  conditions: ["style"],
  outfile: "shell.js",
  bundle: true,
  minify: true,
  write: false,
  jsx: "automatic",
  define: Object.fromEntries(
    ["NEXT_PUBLIC_API_URL", "NEXT_PUBLIC_WS_URL"].map((key) => [
      "process.env." + key,
      JSON.stringify(process.env[key] || ""),
    ]),
  ),
});
const get = (ext) => outputFiles.find((file) => file.path.endsWith(ext)).text;
await writeFile(
  "public/board-offline.html",
  `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>SyncCanvas · 오프라인</title><style>${get(".css")}</style><div id="root"></div><script>${get(".js")}</script></html>`,
);
