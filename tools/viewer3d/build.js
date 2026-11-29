// Bundles the phone's 3D viewer with three.js into one file the control server can serve (its asset folder is
// flat, so three's own module files can't be served as they are).
//   node tools/viewer3d/build.js [path to a node_modules with three and esbuild]
// Default node_modules: E:/Softwares/Claude/inhabit-explainer/node_modules (three 0.187, esbuild).
const path = require("path");
const mods = process.argv[2] || "E:/Softwares/Claude/inhabit-explainer/node_modules";
require(path.join(mods, "esbuild")).buildSync({
  entryPoints: [path.join(__dirname, "model3d.src.js")],
  bundle: true,
  minify: true,
  format: "iife",
  target: "es2020",
  nodePaths: [mods],
  legalComments: "eof", // three.js's MIT notice stays in the file
  outfile: path.join(__dirname, "..", "..", "tablet", "assets", "model3d.js"),
});
console.log("built tablet/assets/model3d.js");
