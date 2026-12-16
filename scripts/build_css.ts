import { compileString } from "sass";

const stylesheets = [
  ["public/style.scss", "public/style.css"],
  ["public/slither.scss", "public/slither.css"],
  ["public/diepio.scss", "public/diepio.css"],
] as const;

for (const [source, output] of stylesheets) {
  const scss = await Deno.readTextFile(source);
  const { css } = compileString(scss, { style: "expanded" });
  await Deno.writeTextFile(output, css);
  console.log(`Compiled ${source} -> ${output}`);
}
