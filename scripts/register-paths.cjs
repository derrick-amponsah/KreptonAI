// Preloaded with `node -r` to run compiled apps (apps/<app>/dist). It maps the workspace packages
// (@krepton/*) to their compiled copies in dist, because their package.json "main" points at
// TypeScript source that plain node cannot load. Dependencies of those packages (e.g. @prisma/client)
// are resolved from the original package folder when they are not reachable from dist.
const Module = require("module");
const path = require("path");

const root = path.resolve(__dirname, "..");
const dist = path.resolve(process.env.KREPTON_DIST || "dist");
const map = {
  "@krepton/db": "packages/db/src",
  "@krepton/domain": "packages/domain/src",
  "@krepton/shared": "packages/shared/src",
};

const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, ...rest) {
  if (map[request]) return resolve.call(this, path.join(dist, map[request]), parent, ...rest);
  try {
    return resolve.call(this, request, parent, ...rest);
  } catch (err) {
    const from = parent && parent.filename ? path.relative(dist, parent.filename) : "";
    const pkg = from.match(/^packages[\\/]([^\\/]+)/);
    if (!pkg) throw err;
    return require.resolve(request, { paths: [path.join(root, "packages", pkg[1])] });
  }
};
