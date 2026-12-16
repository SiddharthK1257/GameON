// Minimal Turso (SQLite/libSQL)-backed model layer.
//
// Every model is declared with a field map (docField -> column + type) and
// gets the same async surface the old Mongoose models exposed
// (find/findOne/findById/create/updateOne/... with sort/limit/skip/select/
// populate/lean chaining), implemented with parameterized SQL generated
// here — route code never writes SQL strings. The shapes returned to routes
// (`_id`, camelCase fields, populated objects, virtuals) are unchanged, so
// the HTTP API is byte-compatible with the previous MongoDB build.
import { getPool } from '../config/db.js';

const registry = new Map(); // model name -> Model class
const DOC = Symbol('roeDoc');

const ID_SUBFIELDS = new Set([
  'game', 'user', 'order', 'post', 'author', 'sender', 'conversation',
  'discussion', 'announcement', 'category', 'parent', 'owner', 'group',
]);

function clone(v) {
  if (v === null || v === undefined) return v;
  if (v instanceof Date) return new Date(v.getTime());
  if (Array.isArray(v)) return v.map(clone);
  if (typeof v === 'object') {
    const out = {};
    for (const [k, val] of Object.entries(v)) out[k] = clone(val);
    return out;
  }
  return v;
}

function defaultOf(def) {
  if (def.default === undefined) return undefined;
  return typeof def.default === 'function' ? def.default() : clone(def.default);
}

// Deep-normalize a value destined for a JSON column: model documents become
// their _id, Dates become ISO strings, undefined becomes null in objects.
function jsonReady(v) {
  if (v === undefined) return null;
  if (v instanceof Date) return v.toISOString();
  if (Array.isArray(v)) return v.map(jsonReady);
  if (v && typeof v === 'object') {
    if (v[DOC]) return String(v._id);
    const out = {};
    for (const [k, val] of Object.entries(v)) out[k] = jsonReady(val);
    return out;
  }
  return v;
}

function isIdLike(v) {
  return typeof v === 'number' || (typeof v === 'string' && /^-?\d+$/.test(v));
}

function toParam(def, value) {
  if (value === undefined) value = null;
  if (value === null) return null;
  if (value && typeof value === 'object' && value[DOC]) value = value._id; // populated doc -> id
  switch (def?.type) {
    case 'bool': return value ? 1 : 0;
    case 'int': return Math.trunc(Number(value) || 0);
    case 'float': return Number(value);
    case 'json': return JSON.stringify(jsonReady(value));
    case 'id': return String(value);
    case 'date': return value instanceof Date ? value : new Date(value);
    default: {
      let s = String(value);
      if (def?.transform === 'lower') s = s.toLowerCase();
      if (def?.transform === 'upper') s = s.toUpperCase();
      if (def?.trim) s = s.trim();
      return s;
    }
  }
}

function fromRowValue(def, v) {
  if (v === null || v === undefined) {
    const d = defaultOf(def || {});
    return d === undefined ? null : clone(d);
  }
  switch (def?.type) {
    case 'bool': return !!v;
    case 'int': return Number(v);
    case 'float': return Number(v);
    case 'json': {
      const parsed = typeof v === 'string' ? JSON.parse(v) : v;
      return parsed === undefined ? clone(defaultOf(def) ?? null) : parsed;
    }
    case 'id': return String(v);
    case 'date': return v instanceof Date ? v : new Date(v);
    default: return v; // string (libSQL TEXT timestamps are converted at materialize)
  }
}

// ---------- filter compilation ----------
function likeParamFromRegExp(rx) {
  const term = rx.source.replace(/\\(.)/g, '$1').replace(/[%_\\]/g, '\\$&');
  return `%${term}%`;
}

function fieldDef(config, field) {
  return config.fields[field];
}

function colOf(config, field) {
  if (field === '_id' || field === 'id') return '`id`';
  const def = fieldDef(config, field);
  return def ? `\`${def.col}\`` : null;
}

// WHERE fragment for one `field: condition` pair. Returns {sql, params}.
function conditionSql(config, field, value, params) {
  // Dotted path into a JSON array field, e.g. 'entries.game'
  if (field.includes('.')) {
    const [root, sub] = field.split('.');
    const def = fieldDef(config, root);
    if (!def || def.type !== 'json') return { sql: '1=0', params };
    const p = ID_SUBFIELDS.has(sub) || def.subIdFields?.includes(sub) ? String(value?._id ?? value) : value;
    params.push(p);
    return { sql: `EXISTS (SELECT 1 FROM json_each(\`${def.col}\`) je WHERE CAST(json_extract(je.value, '$.${sub}') AS TEXT) = CAST(? AS TEXT))`, params };
  }

  // Primary key (not a declared field — maps to the `id` column).
  if (field === '_id' || field === 'id') {
    if (value && typeof value === 'object' && !(value instanceof Date) && !Array.isArray(value)) {
      return opsSql({ col: '`id`', def: { type: 'id' } }, value, params, config);
    }
    if (Array.isArray(value)) {
      if (!value.length) return { sql: '1=0', params };
      params.push(...value.map((v) => String(v?._id ?? v)));
      return { sql: `\`id\` IN (${value.map(() => '?').join(',')})`, params };
    }
    if (value === null) return { sql: '`id` IS NULL', params };
    params.push(String(value?._id ?? value));
    return { sql: '`id` = ?', params };
  }

  // Pseudo-field: computed final price (Game virtual kept SQL-side).
  if (field === 'finalPrice' || field === 'finalPriceSort') {
    return conditionSql(config, '_finalPriceExpr', value, params);
  }
  if (field === '_finalPriceExpr') {
    const expr = `(CASE WHEN \`is_free\` = 1 THEN 0 ELSE ROUND(\`price\` * (1 - \`discount_percent\` / 100)) END)`;
    return opsSql({ expr }, value, params, config);
  }

  const def = fieldDef(config, field);
  if (!def) return { sql: '1=0', params }; // unknown field matches nothing (strict schema)

  if (value instanceof RegExp) {
    if (def.type === 'json' && def.jsonArray) {
      params.push(likeParamFromRegExp(value));
      return { sql: `EXISTS (SELECT 1 FROM json_each(\`${def.col}\`) je WHERE CAST(je.value AS TEXT) LIKE ? ESCAPE '\\')`, params };
    }
    params.push(likeParamFromRegExp(value));
    return { sql: `${colOf(config, field)} LIKE ? ESCAPE '\\'`, params };
  }
  if (value === null) return { sql: `${colOf(config, field)} IS NULL`, params };
  if (Array.isArray(value)) {
    // equality against an array column matches "contains any"
    if (def.type === 'json' && def.jsonArray) {
      params.push(...value.map(String));
      return { sql: `EXISTS (SELECT 1 FROM json_each(\`${def.col}\`) je WHERE CAST(je.value AS TEXT) IN (${value.map(() => 'CAST(? AS TEXT)').join(',')}))`, params };
    }
    if (!value.length) return { sql: '1=0', params };
    params.push(...value.map((v) => toParam(def, v)));
    return { sql: `${colOf(config, field)} IN (${value.map(() => '?').join(',')})`, params };
  }
  if (typeof value === 'object' && !(value instanceof Date)) {
    return opsSql({ col: colOf(config, field), def }, value, params, config);
  }
  if (def.type === 'json' && def.jsonArray) {
    params.push(String(value));
    return { sql: `EXISTS (SELECT 1 FROM json_each(\`${def.col}\`) je WHERE CAST(je.value AS TEXT) = CAST(? AS TEXT))`, params };
  }
  params.push(toParam(def, value));
  return { sql: `${colOf(config, field)} = ?`, params };
}

function opsSql(target, value, params, config) {
  const col = target.col || target.expr;
  const def = target.def;
  const parts = [];
  for (const [op, v] of Object.entries(value)) {
    if (op === '$options') continue;
    if (op === '$in' || op === '$nin') {
      const list = Array.isArray(v) ? v : [v];
      if (def?.type === 'json' && def.jsonArray) {
        if (!list.length) { parts.push(op === '$in' ? '1=0' : '1=1'); continue; }
        params.push(...list.map(String));
        parts.push(op === '$in'
          ? `EXISTS (SELECT 1 FROM json_each(${col}) je WHERE CAST(je.value AS TEXT) IN (${list.map(() => 'CAST(? AS TEXT)').join(',')}))`
          : `${col} IS NOT NULL AND NOT EXISTS (SELECT 1 FROM json_each(${col}) je WHERE CAST(je.value AS TEXT) IN (${list.map(() => 'CAST(? AS TEXT)').join(',')}))`);
        continue;
      }
      if (!list.length) { parts.push(op === '$in' ? '1=0' : '1=1'); continue; }
      params.push(...list.map((x) => toParam(def, x)));
      parts.push(`${col} ${op === '$in' ? 'IN' : 'NOT IN'} (${list.map(() => '?').join(',')})`);
      continue;
    }
    if (op === '$all') {
      const list = Array.isArray(v) ? v : [v];
      for (const item of list) {
        if (item && typeof item === 'object' && item.$elemMatch) {
          const spec = item.$elemMatch;
          const conds = [];
          for (const [k, val] of Object.entries(spec)) {
            params.push(ID_SUBFIELDS.has(k) ? String(val?._id ?? val) : val);
            conds.push(`CAST(json_extract(je.value, '$.${k}') AS TEXT) = CAST(? AS TEXT)`);
          }
          parts.push(`EXISTS (SELECT 1 FROM json_each(${col}) je WHERE ${conds.join(' AND ')})`);
        } else {
          params.push(String(item));
          parts.push(`EXISTS (SELECT 1 FROM json_each(${col}) je WHERE CAST(je.value AS TEXT) = CAST(? AS TEXT))`);
        }
      }
      continue;
    }
    if (op === '$elemMatch') {
      const conds = [];
      for (const [k, val] of Object.entries(v)) {
        params.push(ID_SUBFIELDS.has(k) ? String(val?._id ?? val) : val);
        conds.push(`CAST(json_extract(je.value, '$.${k}') AS TEXT) = CAST(? AS TEXT)`);
      }
      parts.push(`EXISTS (SELECT 1 FROM json_each(${col}) je WHERE ${conds.join(' AND ')})`);
      continue;
    }
    if (op === '$size') { parts.push(`json_array_length(${col}) = ?`); params.push(Number(v)); continue; }
    if (op === '$exists') { parts.push(v ? `${col} IS NOT NULL` : `${col} IS NULL`); continue; }
    if (op === '$ne') {
      if (v === null) { parts.push(`${col} IS NOT NULL`); continue; }
      params.push(toParam(def, v)); parts.push(`${col} <> ?`); continue;
    }
    if (op === '$regex') {
      const src = v instanceof RegExp ? v.source : String(v);
      const term = src.replace(/\\(.)/g, '$1').replace(/[%_\\]/g, '\\$&');
      params.push(`%${term}%`); parts.push(`${col} LIKE ? ESCAPE '\\'`); continue;
    }
    const sqlOp = { $gt: '>', $gte: '>=', $lt: '<', $lte: '<=' }[op];
    if (sqlOp) { params.push(toParam(def, v)); parts.push(`${col} ${sqlOp} ?`); continue; }
    if (op === '$expr') throw new Error('Unsupported $expr in query filter — convert to a computed-field condition');
    throw new Error(`Unsupported query operator: ${op}`);
  }
  return { sql: parts.length ? parts.join(' AND ') : '1=1', params };
}

function buildClauses(config, filter, params) {
  if (!filter || !Object.keys(filter).length) return [];
  const parts = [];
  for (const [key, value] of Object.entries(filter)) {
    if (key === '$or' || key === '$and') {
      const subs = (value || []).map((f) => buildClauses(config, f, params)).filter((s) => s.length);
      if (!subs.length) { parts.push(key === '$or' ? '1=0' : '1=1'); continue; }
      parts.push(`(${subs.map((s) => s.join(key === '$or' ? ' OR ' : ' AND ')).join(key === '$or' ? ' OR ' : ' AND ')})`);
      continue;
    }
    if (key === '$expr') throw new Error('Unsupported $expr in query filter');
    const cloned = [];
    const r = conditionSql(config, key, value, cloned);
    params.push(...cloned);
    if (r.sql !== '1=1') parts.push(`(${r.sql})`);
  }
  return parts;
}

function buildWhere(config, filter, params) {
  const parts = buildClauses(config, filter, params);
  return parts.length ? `WHERE ${parts.join(' AND ')}` : '';
}

function orderSql(config, sortSpec) {
  if (!sortSpec) return '';
  const parts = [];
  for (const [field, dir] of Object.entries(sortSpec)) {
    const d = dir === -1 || dir === 'desc' || dir === '-1' ? 'DESC' : 'ASC';
    if (field === 'finalPrice' || field === 'finalPriceSort') {
      parts.push(`(CASE WHEN \`is_free\` = 1 THEN 0 ELSE ROUND(\`price\` * (1 - \`discount_percent\` / 100)) END) ${d}`);
      continue;
    }
    if (field === '_id' || field === 'id') { parts.push(`\`id\` ${d}`); continue; }
    if (field === 'createdAt') { parts.push(`\`created_at\` ${d}`); continue; }
    if (field === 'updatedAt') { parts.push(`\`updated_at\` ${d}`); continue; }
    const def = fieldDef(config, field);
    if (!def) continue;
    if (def.type === 'json' && def.jsonArray) parts.push(`COALESCE(json_array_length(\`${def.col}\`), 0) ${d}`);
    else parts.push(`\`${def.col}\` ${d}`);
  }
  return parts.length ? `ORDER BY ${parts.join(', ')}` : '';
}

// ---------- materialization ----------
function snapshotOf(doc) {
  const snap = {};
  for (const k of Object.keys(doc)) snap[k] = clone(doc[k]);
  return snap;
}

function decorate(config, doc) {
  Object.defineProperty(doc, DOC, { value: true, enumerable: false });
  Object.defineProperty(doc, '_orig', { value: snapshotOf(doc), enumerable: false, configurable: true, writable: true });
  Object.defineProperty(doc, 'id', { enumerable: true, configurable: true, get() { return this._id; } });
  if (config.virtuals) {
    for (const [name, fn] of Object.entries(config.virtuals)) {
      Object.defineProperty(doc, name, { enumerable: true, configurable: true, get() { return fn(this); } });
    }
  }
  if (config.methods) {
    for (const [name, fn] of Object.entries(config.methods)) {
      Object.defineProperty(doc, name, { enumerable: false, configurable: true, value: (...a) => fn(doc, ...a) });
    }
  }
  Object.defineProperty(doc, 'save', {
    enumerable: false, configurable: true,
    value: async (opts) => saveDoc(config, doc, { isNew: !doc._id }, opts),
  });
  Object.defineProperty(doc, 'deleteOne', {
    enumerable: false, configurable: true,
    value: async () => { await getPool().query(`DELETE FROM \`${config.table}\` WHERE \`id\` = ?`, [doc._id]); return { deletedCount: 1 }; },
  });
  Object.defineProperty(doc, 'toObject', {
    enumerable: false, configurable: true,
    value: () => serializeDoc(doc),
  });
  Object.defineProperty(doc, 'toJSON', {
    enumerable: false, configurable: true,
    value: () => serializeDoc(doc),
  });
  return doc;
}

function serializeDoc(doc) {
  const out = {};
  for (const k of Object.keys(doc)) {
    const v = doc[k];
    out[k] = v && typeof v === 'object' && v[DOC] ? serializeDoc(v) : clone(v);
  }
  return out;
}

function materialize(config, row, { hidden = new Set() } = {}) {
  const doc = {};
  doc._id = String(row.id);
  for (const [field, def] of Object.entries(config.fields)) {
    if (def.hidden && !hidden.has(field)) continue;
    doc[field] = fromRowValue(def, row[def.col]);
  }
  const asDate = (v) => (v === null || v === undefined ? null : v instanceof Date ? v : new Date(v));
  if (config.timestamps !== false) {
    doc.createdAt = asDate(row.created_at);
    doc.updatedAt = asDate(row.updated_at);
  } else if (config.createdAtOnly) {
    doc.createdAt = asDate(row.created_at);
  }
  return decorate(config, doc);
}

function parseSelect(str) {
  const positives = [], plus = [], minus = [];
  for (const tok of String(str || '').split(/\s+/).filter(Boolean)) {
    if (tok.startsWith('+')) plus.push(tok.slice(1));
    else if (tok.startsWith('-')) minus.push(tok.slice(1));
    else positives.push(tok);
  }
  return { positives, plus, minus };
}

function applyProjection(config, doc, selectStr) {
  if (!selectStr) return doc;
  const { positives, plus, minus } = parseSelect(selectStr);
  const hiddenWanted = new Set([...plus]);
  // Re-materialize from the doc itself so hidden fields (+field) can appear
  // and positive lists restrict the field set, like Mongoose select().
  const keep = new Set();
  if (positives.length) {
    keep.add('_id');
    for (const p of positives) {
      keep.add(p.split('.')[0]);
      if (p === '_id') keep.add('_id');
    }
  } else {
    for (const k of Object.keys(doc)) keep.add(k);
  }
  for (const m of minus) keep.delete(m.split('.')[0]);
  for (const p of plus) keep.add(p.split('.')[0]);
  const out = {};
  out._id = doc._id;
  for (const k of keep) {
    if (k === '_id') continue;
    if (k in doc) out[k] = doc[k];
  }
  // timestamps survive a positive select only if requested (Mongoose-like),
  // except createdAt/updatedAt are harmless extras most routes tolerate —
  // but select('_id') style lookups must stay minimal, so honor the list.
  if (!positives.length || positives.includes('createdAt')) { if ('createdAt' in doc) out.createdAt = doc.createdAt; }
  if (!positives.length || positives.includes('updatedAt')) { if ('updatedAt' in doc) out.updatedAt = doc.updatedAt; }
  void hiddenWanted;
  return decorate(config, out);
}

// ---------- persistence ----------
async function saveDoc(config, doc, { isNew }, _opts) {
  if (config.hooks?.beforeSave) await config.hooks.beforeSave(doc, { isNew, original: doc._orig || {} });
  const cols = [], params = [];
  for (const [field, def] of Object.entries(config.fields)) {
    if (!(field in doc)) continue;
    cols.push(`\`${def.col}\` = ?`);
    params.push(toParam(def, doc[field]));
  }
  if (isNew) {
    const colNames = Object.keys(config.fields).filter((f) => f in doc).map((f) => `\`${config.fields[f].col}\``);
    const insertParams = Object.keys(config.fields).filter((f) => f in doc).map((f) => toParam(config.fields[f], doc[f]));
    // Preserve explicit timestamps (used by the Mongo->MySQL migration);
    // otherwise the column defaults apply.
    if ((config.timestamps !== false || config.createdAtOnly) && doc.createdAt instanceof Date) {
      colNames.push('`created_at`'); insertParams.push(doc.createdAt);
      if (config.timestamps !== false && doc.updatedAt instanceof Date) { colNames.push('`updated_at`'); insertParams.push(doc.updatedAt); }
    }
    const placeholders = colNames.map(() => '?').join(', ');
    const [res] = await getPool().query(
      `INSERT INTO \`${config.table}\` (${colNames.join(', ')}) VALUES (${placeholders})`, insertParams);
    doc._id = String(res.insertId);
    if (config.timestamps !== false || config.createdAtOnly) {
      const tsCols = config.timestamps !== false ? 'created_at, updated_at' : 'created_at';
      const [rows] = await getPool().query(`SELECT ${tsCols} FROM \`${config.table}\` WHERE id = ?`, [doc._id]);
      if (rows[0]) { const asDate = (v) => (v === null || v === undefined ? null : v instanceof Date ? v : new Date(v)); doc.createdAt = asDate(rows[0].created_at); if ('updated_at' in rows[0]) doc.updatedAt = asDate(rows[0].updated_at); }
    }
  } else {
    if (config.timestamps !== false) { doc.updatedAt = new Date(); cols.push('`updated_at` = ?'); params.push(doc.updatedAt); }
    await getPool().query(`UPDATE \`${config.table}\` SET ${cols.join(', ')} WHERE \`id\` = ?`, [...params, doc._id]);
  }
  Object.defineProperty(doc, '_orig', { value: snapshotOf(doc), enumerable: false, configurable: true, writable: true });
  if (config.afterSave) await config.afterSave(doc, { isNew });
  return doc;
}

function transformValue(def, v) {
  if (typeof v !== 'string') return v;
  let s = def.trim ? v.trim() : v;
  if (def.transform === 'lower') s = s.toLowerCase();
  if (def.transform === 'upper') s = s.toUpperCase();
  return s;
}

function buildDoc(config, data = {}) {
  const doc = {};
  for (const [field, def] of Object.entries(config.fields)) {
    if (data[field] !== undefined) doc[field] = transformValue(def, clone(data[field]));
    else {
      const d = defaultOf(def);
      if (d !== undefined) doc[field] = d;
    }
  }
  if (data._id !== undefined) doc._id = String(data._id);
  if (config.timestamps !== false) {
    doc.createdAt = data.createdAt ? new Date(data.createdAt) : new Date();
    doc.updatedAt = data.updatedAt ? new Date(data.updatedAt) : new Date();
  } else if (config.createdAtOnly) doc.createdAt = data.createdAt ? new Date(data.createdAt) : new Date();
  return decorate(config, doc);
}

// ---------- update operators (applied to a loaded doc) ----------
function applyUpdate(config, doc, update, { isInsert = false, filter = {} } = {}) {
  const hasOps = Object.keys(update || {}).some((k) => k.startsWith('$'));
  const ops = hasOps ? update : { $set: update || {} };
  const setValue = (key, value) => {
    if (key.includes('.$.')) {
      const [arrField, , sub] = key.split('.');
      const matchKey = Object.keys(filter).find((k) => k.startsWith(`${arrField}.`) && !k.includes('.$'));
      const arr = doc[arrField] || [];
      const wanted = matchKey ? String(filter[matchKey]?._id ?? filter[matchKey]) : null;
      const subField = matchKey ? matchKey.split('.')[1] : null;
      const el = arr.find((e) => String(e?.[subField]) === wanted) || arr[0];
      if (el) el[sub] = value;
      return;
    }
    if (key.includes('.')) {
      const parts = key.split('.');
      let target = doc;
      for (let i = 0; i < parts.length - 1; i++) {
        target[parts[i]] = target[parts[i]] && typeof target[parts[i]] === 'object' ? target[parts[i]] : {};
        target = target[parts[i]];
      }
      target[parts[parts.length - 1]] = value;
      return;
    }
    doc[key] = value;
  };
  for (const [op, fields] of Object.entries(ops)) {
    if (!fields || typeof fields !== 'object') continue;
    if (op === '$set' || op === '$setOnInsert') {
      if (op === '$setOnInsert' && !isInsert) continue;
      for (const [k, v] of Object.entries(fields)) setValue(k, clone(v));
    } else if (op === '$inc') {
      for (const [k, v] of Object.entries(fields)) doc[k] = (Number(doc[k]) || 0) + Number(v);
    } else if (op === '$push') {
      for (const [k, v] of Object.entries(fields)) {
        doc[k] = Array.isArray(doc[k]) ? doc[k] : [];
        if (v && typeof v === 'object' && Array.isArray(v.$each)) doc[k].push(...clone(v.$each));
        else doc[k].push(clone(v));
      }
    } else if (op === '$addToSet') {
      for (const [k, v] of Object.entries(fields)) {
        doc[k] = Array.isArray(doc[k]) ? doc[k] : [];
        if (!doc[k].some((x) => String(x?._id ?? x) === String(v?._id ?? v))) doc[k].push(clone(v));
      }
    } else if (op === '$pull') {
      for (const [k, v] of Object.entries(fields)) {
        const arr = Array.isArray(doc[k]) ? doc[k] : [];
        doc[k] = arr.filter((el) => !pullMatches(el, v));
      }
    } else if (op === '$unset') {
      for (const k of Object.keys(fields)) doc[k] = null;
    } else {
      throw new Error(`Unsupported update operator: ${op}`);
    }
  }
  return doc;
}

function pullMatches(el, spec) {
  if (spec && typeof spec === 'object' && !Array.isArray(spec)) {
    return Object.entries(spec).every(([k, v]) => {
      if (v && typeof v === 'object' && Array.isArray(v.$in)) return v.$in.some((x) => String(el?.[k]) === String(x?._id ?? x));
      return String(el?.[k]) === String(v?._id ?? v);
    });
  }
  return String(el?._id ?? el) === String(spec?._id ?? spec);
}

// ---------- populate ----------
async function runPopulates(config, docs, populates, lean) {
  for (const { path, fields } of populates) {
    const targetName = config.refs?.[path];
    if (!targetName) throw new Error(`${config.name}: no ref configured for populate('${path}')`);
    const target = registry.get(targetName);
    if (!target) throw new Error(`Populate target model not loaded: ${targetName}`);
    const tConfig = target._config;
    const dotted = path.includes('.');
    const [root, sub] = dotted ? path.split('.') : [path, null];

    const ids = new Set();
    const collect = (v) => { if (v != null && typeof v !== 'object') ids.add(String(v)); };
    for (const doc of docs) {
      if (dotted) { for (const el of doc[root] || []) collect(el?.[sub]); }
      else if (Array.isArray(doc[root])) doc[root].forEach(collect);
      else collect(doc[root]);
    }
    const byId = new Map();
    if (ids.size) {
      const idList = [...ids];
      const [rows] = await getPool().query(
        `SELECT * FROM \`${tConfig.table}\` WHERE \`id\` IN (${idList.map(() => '?').join(',')})`, idList);
      for (const row of rows) {
        const full = materialize(tConfig, row);
        let value;
        if (lean) {
          value = fields ? applyProjection(tConfig, full, fields) : full;
          value = serializeDoc(value);
        } else {
          value = full; // full doc so .save() on populated refs stays safe
        }
        byId.set(String(row.id), value);
      }
    }
    for (const doc of docs) {
      if (dotted) {
        for (const el of doc[root] || []) {
          if (el && typeof el === 'object' && el[sub] != null && typeof el[sub] !== 'object') el[sub] = byId.get(String(el[sub])) ?? null;
        }
      } else if (Array.isArray(doc[root])) {
        doc[root] = doc[root].map((v) => (v != null && typeof v !== 'object' ? byId.get(String(v)) ?? null : v));
      } else if (doc[root] != null && typeof doc[root] !== 'object') {
        doc[root] = byId.get(String(doc[root])) ?? null;
      }
    }
  }
  return docs;
}

// ---------- Query (thenable, chainable) ----------
class Query {
  constructor(config, executor) {
    this._config = config;
    this._executor = executor; // async (query) => result
    this._sort = null; this._limit = null; this._skip = 0;
    this._select = null; this._populates = []; this._lean = false;
  }
  sort(spec) { this._sort = spec; return this; }
  limit(n) { this._limit = Number(n); return this; }
  skip(n) { this._skip = Number(n) || 0; return this; }
  select(str) { this._select = str; return this; }
  populate(path, fields) { this._populates.push({ path, fields }); return this; }
  lean(_opts) { this._lean = true; return this; }
  clone() {
    const q = new Query(this._config, this._executor);
    q._sort = this._sort; q._limit = this._limit; q._skip = this._skip;
    q._select = this._select; q._populates = [...this._populates]; q._lean = this._lean;
    q._preset = this._preset; q._single = this._single;
    return q;
  }
  exec() { return this._executor(this); }
  then(onFulfilled, onRejected) { return this.exec().then(onFulfilled, onRejected); }
  catch(onRejected) { return this.exec().catch(onRejected); }
  finally(onFinally) { return this.exec().finally(onFinally); }
}

async function runFindQuery(config, filter, q, single) {
  const params = [];
  const where = buildWhere(config, filter || {}, params);
  const order = orderSql(config, q._sort);
  let sql = `SELECT * FROM \`${config.table}\` ${where} ${order}`;
  const paging = [];
  if (q._limit != null && Number.isFinite(q._limit)) paging.push(`LIMIT ${Math.max(0, Math.trunc(q._limit))}`);
  if (q._skip) paging.push(`OFFSET ${Math.max(0, Math.trunc(q._skip))}`);
  if (single && !paging.length) paging.push('LIMIT 1');
  sql += paging.length ? ` ${paging.join(' ')}` : '';
  const [rows] = await getPool().query(sql, params);

  const { plus } = q._select ? parseSelect(q._select) : { plus: [] };
  const hidden = new Set(plus);
  let docs = rows.map((r) => materialize(config, r, { hidden }));
  if (config.afterLoad) docs = await config.afterLoad(docs);
  const populated = await runPopulates(config, docs, q._populates, q._lean);
  let out = populated.map((d) => (q._select ? applyProjection(config, d, q._select) : d));
  if (q._lean) out = out.map((d) => serializeDoc(d));
  else if (q._populates.length) out = out.map((d) => d); // docs keep populated objects
  if (single) return out[0] || null;
  return out;
}

async function findFirstRow(config, filter) {
  const params = [];
  const where = buildWhere(config, filter || {}, params);
  const [rows] = await getPool().query(`SELECT * FROM \`${config.table}\` ${where} LIMIT 1`, params);
  return rows[0] || null;
}

async function insertDoc(config, data) {
  const doc = buildDoc(config, data);
  return saveDoc(config, doc, { isNew: true });
}

function dupError(err) { return err; }

export function defineModel(config) {
  if (registry.has(config.name)) return registry.get(config.name);

  class Model {
    static _config = config;

    static find(filter = {}) {
      return new Query(config, (q) => runFindQuery(config, filter, q, false));
    }
    static findOne(filter = {}) {
      const q = new Query(config, (qq) => runFindQuery(config, filter, qq, true));
      q._single = true;
      return q;
    }
    static findById(id) {
      return this.findOne({ _id: String(id) });
    }
    static async create(data) {
      try {
        if (Array.isArray(data)) {
          const out = [];
          for (const d of data) out.push(await insertDoc(config, d));
          return out;
        }
        return await insertDoc(config, data);
      } catch (err) { throw dupError(err); }
    }
    static async insertMany(docs) {
      const out = [];
      for (const d of docs) out.push(await insertDoc(config, d));
      return out;
    }
    static async countDocuments(filter = {}) {
      const params = [];
      const where = buildWhere(config, filter, params);
      const [rows] = await getPool().query(`SELECT COUNT(*) AS c FROM \`${config.table}\` ${where}`, params);
      return Number(rows[0].c);
    }
    static async estimatedDocumentCount() { return this.countDocuments({}); }

    static async updateOne(filter, update, opts = {}) {
      const row = await findFirstRow(config, filter);
      if (!row) {
        if (!opts.upsert) return { matchedCount: 0, modifiedCount: 0, deletedCount: 0 };
        const doc = buildInsertFromFilter(config, filter);
        applyUpdate(config, doc, update, { isInsert: true, filter });
        await saveDoc(config, decorate(config, doc), { isNew: true });
        return { matchedCount: 0, modifiedCount: 0, upsertedCount: 1 };
      }
      const doc = materialize(config, row, { hidden: hiddenAll(config) });
      applyUpdate(config, doc, update, { isInsert: false, filter });
      await saveDoc(config, doc, { isNew: false });
      return { matchedCount: 1, modifiedCount: 1 };
    }

    static async updateMany(filter, update) {
      const params = [];
      const where = buildWhere(config, filter || {}, params);
      const [rows] = await getPool().query(`SELECT * FROM \`${config.table}\` ${where}`, params);
      for (const row of rows) {
        const doc = materialize(config, row, { hidden: hiddenAll(config) });
        applyUpdate(config, doc, update, { isInsert: false, filter });
        await saveDoc(config, doc, { isNew: false });
      }
      return { matchedCount: rows.length, modifiedCount: rows.length };
    }

    static async deleteOne(filter) {
      const params = [];
      const where = buildWhere(config, filter || {}, params);
      const [res] = await getPool().query(`DELETE FROM \`${config.table}\` WHERE \`id\` IN (SELECT \`id\` FROM \`${config.table}\` ${where} LIMIT 1)`, params);
      return { deletedCount: res.affectedRows };
    }
    static async deleteMany(filter = {}) {
      const params = [];
      const where = buildWhere(config, filter, params);
      const [res] = await getPool().query(`DELETE FROM \`${config.table}\` ${where}`, params);
      return { deletedCount: res.affectedRows };
    }

    static findOneAndUpdate(filter, update, opts = {}) {
      const q = new Query(config, async () => {
        const row = await findFirstRow(config, filter);
        if (!row) {
          if (!opts.upsert) return null;
          const doc = buildInsertFromFilter(config, filter);
          applyUpdate(config, doc, update, { isInsert: true, filter });
          const saved = await saveDoc(config, decorate(config, doc), { isNew: true });
          return opts.new === false ? null : saved;
        }
        const doc = materialize(config, row, { hidden: hiddenAll(config) });
        const before = opts.new === false ? materialize(config, row, { hidden: hiddenAll(config) }) : null;
        applyUpdate(config, doc, update, { isInsert: false, filter });
        await saveDoc(config, doc, { isNew: false });
        return before || doc;
      });
      return q;
    }
    static findByIdAndUpdate(id, update, opts = {}) {
      return this.findOneAndUpdate({ _id: String(id) }, update, opts);
    }
    static async findByIdAndDelete(id) {
      const doc = await this.findById(id);
      if (!doc) return null;
      await getPool().query(`DELETE FROM \`${config.table}\` WHERE \`id\` = ?`, [doc._id]);
      return doc;
    }
    static async findOneAndDelete(filter) {
      const doc = await this.findOne(filter);
      if (!doc) return null;
      await getPool().query(`DELETE FROM \`${config.table}\` WHERE \`id\` = ?`, [doc._id]);
      return doc;
    }
  }

  // Instance construction (new Model({...}) + .save()) compatibility.
  Model.prototype.save = async function () { return saveDoc(config, this, { isNew: !this._id }); };

  if (config.statics) for (const [k, v] of Object.entries(config.statics)) Model[k] = v;
  if (config.extraStatics) for (const [k, v] of Object.entries(config.extraStatics)) Model[k] = v;

  registry.set(config.name, Model);
  return Model;
}

function hiddenAll(config) {
  return new Set(Object.entries(config.fields).filter(([, d]) => d.hidden).map(([f]) => f));
}

function buildInsertFromFilter(config, filter) {
  const data = {};
  for (const [k, v] of Object.entries(filter || {})) {
    if (k.startsWith('$') || k.includes('.')) continue;
    if (v && typeof v === 'object' && !(v instanceof Date)) continue;
    data[k] = v;
  }
  const doc = {};
  for (const [field, def] of Object.entries(config.fields)) {
    if (data[field] !== undefined) doc[field] = clone(data[field]);
    else { const d = defaultOf(def); if (d !== undefined) doc[field] = d; }
  }
  if (config.timestamps !== false) { doc.createdAt = new Date(); doc.updatedAt = new Date(); }
  else if (config.createdAtOnly) doc.createdAt = new Date();
  return doc;
}

export { Query, registry, clone as _clone, serializeDoc, materialize, buildDoc, saveDoc, applyUpdate, isIdLike };
