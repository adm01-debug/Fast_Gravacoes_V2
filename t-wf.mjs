import { readFileSync } from 'node:fs';
const text = readFileSync('.github/workflows/automation-local.yml', 'utf8');
const commandText = 'node scripts/automation.mjs test';
const lines = text.split('\n');
let indent = -1;
let found = false;
for (const line of lines) {
  if (/^\s*#/.test(line)) continue;
  const run = /^(\s*)(?:-\s*)?run:\s*(.*)$/.exec(line);
  if (run) {
    indent = run[1].length;
    const value = run[2].trim().replace(/^(['"])(.*)\1$/, '$2');
    if ((value === commandText || value.startsWith(commandText + ' ')) && !value.includes('|| true')) found = true;
    continue;
  }
  if (indent >= 0 && line.trim()) {
    if (line.search(/\S/) <= indent) indent = -1;
    else if (line.trim() === commandText || line.trim().startsWith(commandText + ' ')) found = true;
  }
}
console.log('found:', found);
// dump run lines
for (const [i, l] of lines.entries()) {
  if (/run:/.test(l)) console.log(i + 1, JSON.stringify(l), 'indent:', /^\s*/.exec(l)[0].length);
}
