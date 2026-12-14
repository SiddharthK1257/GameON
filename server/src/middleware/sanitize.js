// Strips MongoDB operator injection ($-prefixed and dotted keys) from
// body / query / params. Written in-house to stay compatible with Express 5.
function clean(obj, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 6) return obj;
  for (const key of Object.keys(obj)) {
    if (key.startsWith('$') || key.includes('.')) {
      delete obj[key];
      continue;
    }
    clean(obj[key], depth + 1);
  }
  return obj;
}

export function sanitize(req, _res, next) {
  if (req.body && typeof req.body === 'object') clean(req.body);
  if (req.query && typeof req.query === 'object') {
    // req.query is a getter in Express 5; sanitize a copy then reassign
    try { Object.defineProperty(req, 'query', { value: clean({ ...req.query }), writable: true }); }
    catch { clean(req.query); }
  }
  if (req.params && typeof req.params === 'object') clean(req.params);
  next();
}
