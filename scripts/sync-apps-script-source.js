/**
 * Đồng bộ apps-script/Code.gs → apps-script-source.js (mở file:// vẫn sao chép được mã).
 * Chạy: node scripts/sync-apps-script-source.js
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const gsPath = path.join(root, 'apps-script', 'Code.gs');
const outPath = path.join(root, 'apps-script-source.js');

const code = fs.readFileSync(gsPath, 'utf8');
const out = `/* Tự sinh từ apps-script/Code.gs — không sửa tay; chạy node scripts/sync-apps-script-source.js */\nwindow.APPS_SCRIPT_SOURCE = ${JSON.stringify(code)};\n`;
fs.writeFileSync(outPath, out, 'utf8');
console.log('Wrote', outPath);