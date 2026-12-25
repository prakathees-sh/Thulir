import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { get, put } from '@vercel/blob';
import { env } from '../config/env.js';

const outputArg = process.argv.find((arg) => arg.startsWith('--out='));
const outputPath = path.resolve(outputArg?.slice('--out='.length) || 'uploads-blob-map.json');
if (!env.blobReadWriteToken) {
  throw new Error('Set BLOB_READ_WRITE_TOKEN to a private Blob store token before migrating local uploads.');
}

const db = new Database(env.dbPath, { readonly: true, fileMustExist: true });
const refs = new Set();
for (const [table, columns] of [
  ['waste_reports', ['image_path', 'photo_url', 'proof_image_path']],
  ['report_assignments', ['proof_image_path']],
  ['organization_requests', ['completion_proof_path']],
]) {
  const available = new Set(db.pragma(`table_info(${table})`).map((column) => column.name));
  for (const column of columns.filter((name) => available.has(name))) {
    for (const row of db.prepare(`SELECT ${column} AS image_ref FROM ${table} WHERE ${column} IS NOT NULL`).all()) {
      refs.add(row.image_ref);
    }
  }
}
db.close();

const contentTypes = new Map([
  ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'], ['.png', 'image/png'], ['.webp', 'image/webp'],
]);
const map = {};
for (const ref of refs) {
  if (!ref.startsWith('/uploads/')) continue;
  const relative = ref.slice('/uploads/'.length);
  const localPath = path.resolve(env.uploadsDir, relative);
  if (!localPath.startsWith(`${path.resolve(env.uploadsDir)}${path.sep}`)) {
    throw new Error(`Unsafe local upload reference: ${ref}`);
  }
  if (!fs.existsSync(localPath) || !fs.statSync(localPath).isFile()) {
    throw new Error(`Referenced upload is missing; source data was left unchanged: ${ref}`);
  }
  const extension = path.extname(localPath).toLowerCase();
  const contentType = contentTypes.get(extension);
  if (!contentType) throw new Error(`Unsupported existing upload extension: ${ref}`);
  const digest = crypto.createHash('sha256').update(fs.readFileSync(localPath)).digest('hex');
  const pathname = `legacy/${digest}${extension}`;
  let blob = await get(pathname, { access: 'private', token: env.blobReadWriteToken });
  if (!blob) {
    blob = await put(pathname, fs.createReadStream(localPath), {
      access: 'private', contentType, token: env.blobReadWriteToken, addRandomSuffix: false,
    });
  }
  map[ref] = blob.blob?.url || blob.url;
  console.log(`Migrated ${ref}`);
}

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${JSON.stringify({ generatedAt: new Date().toISOString(), mappings: map }, null, 2)}\n`, { flag: 'wx' });
console.log(`Wrote ${Object.keys(map).length} mappings to ${outputPath}. Original SQLite data and uploads were not changed.`);
