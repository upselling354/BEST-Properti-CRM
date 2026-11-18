"use strict";

// Permanent CommonJS Serverless Entry Point for Vercel.
// Points to api/_bundle.cjs generated during `npm run build` (ignored as a public route by Vercel's `_` prefix rule).
const bundled = require("./_bundle.cjs");
const handler = bundled && bundled.default ? bundled.default : bundled;

module.exports = handler;
module.exports.default = handler;
module.exports.config = (bundled && bundled.config) || {
  api: {
    bodyParser: false,
    externalResolver: true,
  },
};
