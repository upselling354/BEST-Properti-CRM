import { createRequire } from "node:module";

// Official Vercel ESM wrapper loading the CJS-bundled Express handler built into api/_bundle.cjs.
// Keeping this file as api/index.js ensures Vercel CLI recognizes the function pre-build under "type": "module".
const require = createRequire(import.meta.url);
const bundled = require("./_bundle.cjs");

export const config = (bundled && bundled.config) || {
  api: {
    bodyParser: false,
    externalResolver: true,
  },
};

export default (bundled && bundled.default) || bundled;
