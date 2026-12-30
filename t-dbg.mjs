import { readFileSync } from 'node:fs';
const text = readFileSync('.github/workflows/automation-local.yml', 'utf8');
const commandText = 'node scripts/automation.mjs test';
const lines = text.split('\n');
console.log('linhas total:', lines.length);
let indent = -1;
let found = false;
for (const [i, line] of lines.entries()) {
  if (/^\s*#/.test(line)) continue;
  const run = /^(\s*)(?:-\s*)?run:\s*(.*)$/.exec(line);
  if (run) {
    indent = run[1].length;
    const value = run[2].trim().replace(/^(['"])(.*)\1$/, '$2');
    const eq = value === commandText;
    const sw = value.startsWith(commandText + ' ');
    console.log(i + 1, 'RUN', JSON.stringify(value), 'eq=' + eq, 'sw=' + sw);
    if ((eq || sw) && !value.includes('|| true')) { found = true; }
    continue;
  }
  if (indent >= 0 && line.trim()) {
    if (line.search(/\S/) <= indent) indent = -1;
    else if (line.trim() === commandText || line.trim().startsWith(commandText + ' ')) { found = true; }
  }
}
console.log('FOUND:', found);
// hex da linha 41
const l41 = lines[40];
console.log('l41 charCodeAt fim:', [...l41].slice(-12).map(c => c.charCodeAt(0)));
