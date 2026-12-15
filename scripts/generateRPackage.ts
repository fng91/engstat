import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_R_PACKAGE_CONFIG } from '../src/data/defaultRPackageConfig';
import { generateRPackageFiles } from '../src/utils/rCodeGenerator';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const packageRoot = resolve(projectRoot, 'r-package/engstat');

for (const file of generateRPackageFiles(DEFAULT_R_PACKAGE_CONFIG)) {
  const destination = resolve(packageRoot, file.path);
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, file.content, 'utf8');
}

console.log(`Generated R package in ${packageRoot}`);

