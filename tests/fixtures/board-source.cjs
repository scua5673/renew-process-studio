// Older source-level regressions exercise several connected board scripts. Read the
// actual synchronous script tags in document order. A missing tag or a new async
// boundary must still fail the corresponding tests.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname,'../../studio',name),'utf8');
module.exports = read('board.html').replace(
  /<script src="(board-(?:pages|patternbook|keynote|start-formation|spectrum)\.js)"><\/script>/g,
  (_, name) => '<script>\n' + read(name) + '</script>'
);
