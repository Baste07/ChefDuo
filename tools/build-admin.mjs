// Build the exact reviewed static Admin release snapshot.
// No compilation, config rewriting, upload or deployment occurs here.
import {createHash} from 'node:crypto';
import {readFile, readdir, mkdir, copyFile, rm} from 'node:fs/promises';
import {resolve, dirname, relative, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = process.cwd();
const source = resolve(root, 'admin-release');
const output = resolve(root, 'dist-admin');
const manifestPath = resolve(root, 'admin-release-manifest.json');

async function filesBelow(dir, prefix = '') {
  const found = [];
  for (const item of await readdir(dir, {withFileTypes:true})) {
    const rel = prefix ? `${prefix}/${item.name}` : item.name;
    if (item.isSymbolicLink()) throw new Error(`Symlink not allowed in release snapshot: ${rel}`);
    if (item.isDirectory()) found.push(...await filesBelow(resolve(dir, item.name), rel));
    else if (item.isFile()) found.push(rel);
    else throw new Error(`Unsupported entry in release snapshot: ${rel}`);
  }
  return found.sort();
}

export async function buildAdmin() {
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const listed = new Map(manifest.files.map(entry => [entry.path, entry]));
  if (listed.size !== manifest.fileCount || listed.size !== manifest.files.length)
    throw new Error('Release manifest contains duplicate paths or an incorrect file count');
  const actualPaths = await filesBelow(source);
  const expectedPaths = [...listed.keys()].sort();
  if (JSON.stringify(actualPaths) !== JSON.stringify(expectedPaths))
    throw new Error(`Release snapshot paths differ from manifest. Actual=${actualPaths.length}; expected=${expectedPaths.length}`);
  for (const path of actualPaths) {
    if (path.startsWith('/') || path.split('/').includes('..') || path.includes('\\'))
      throw new Error(`Unsafe release path: ${path}`);
    const data = await readFile(resolve(source, path));
    const entry = listed.get(path);
    const digest = createHash('sha256').update(data).digest('hex');
    if (data.length !== entry.bytes || digest !== entry.sha256)
      throw new Error(`Release integrity check failed: ${path}`);
  }
  await rm(output, {recursive:true, force:true});
  await mkdir(output, {recursive:true});
  for (const path of actualPaths) {
    const target = resolve(output, path);
    await mkdir(dirname(target), {recursive:true});
    await copyFile(resolve(source, path), target, 0);
  }
  console.log(`Built dist-admin from verified release snapshot: ${actualPaths.length} files.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (dirname(output) !== root || relative(root, output).split(sep)[0] !== 'dist-admin')
    throw new Error('Unexpected build output path');
  await buildAdmin();
}

