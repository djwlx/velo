import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const version = process.argv[2];
if (!version) {
  console.error('usage: bun scripts/set-version.mjs <version>');
  process.exit(1);
}

function setVersion(file, next) {
  let content = readFileSync(file, 'utf8');
  const versionField = /^(\s*"version"\s*:\s*)".*?"/m;

  if (versionField.test(content)) {
    content = content.replace(versionField, `$1"${next}"`);
  } else {
    content = content.replace(
      /^(\s*)"name"\s*:\s*".*?",?\n/m,
      (line, indent) => `${line}${indent}"version": "${next}",\n`,
    );
  }

  writeFileSync(file, content);
  console.log(`${file.slice(root.length + 1)} -> ${next}`);
}

setVersion(resolve(root, 'package.json'), version);
