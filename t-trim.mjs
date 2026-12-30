const v = 'node scripts/automation.mjs test\r';
console.log('trim:', JSON.stringify(v.trim()));
console.log('trim endsWith?', v.trim() === 'node scripts/automation.mjs test');
