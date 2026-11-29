// Builds artifact/index.html: the page's head and body content without the
// document skeleton (the host adds its own), pointing at the built bundle.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const html = readFileSync("index.html", "utf8");
const between = (start, end) => {
  const a = html.indexOf(start), b = html.indexOf(end);
  if (a < 0 || b < 0) throw new Error(`markers ${start} / ${end} missing in index.html`);
  return html.slice(a + start.length, b).trim();
};

const head = between("<!-- artifact:start -->", "<!-- artifact:end -->");
const body = between("<!-- artifact:body:start -->", "<!-- artifact:body:end -->");

mkdirSync("artifact", { recursive: true });
writeFileSync("artifact/index.html", `${head}\n${body}\n<script type="module" src="worldsmith.js"></script>\n`);
// Escape non-ASCII (libraries ship literal characters such as U+FFFD, which the
// host rejects). Inside JS strings and regexes \uXXXX means the same thing.
const js = readFileSync("dist/worldsmith.js", "utf8").replace(/[^\x00-\x7f]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
writeFileSync("artifact/worldsmith.js", js);
console.log("Wrote artifact/index.html and artifact/worldsmith.js");
