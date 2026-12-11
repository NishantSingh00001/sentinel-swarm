'use strict';
// Subset of Warden's walk.js (MIT, same author): only the path classifier the checks need.
function isBackendPath(relPath) {
  return /(^|\/)(api|server|functions|netlify[\\/]functions|backend|src[\\/]server|pages[\\/]api|app[\\/]api)(\/|$)/i.test(relPath);
}

module.exports = { isBackendPath };
