'use strict';
// Build untuk Vercel: salin web/ ke dist/, terus semua .js halaman di-obfuscate (setelan kuat).
// Kode asli tetap rapi di web/, yang sampai ke browser cuma versi acak di dist/.
const fs = require('fs');
const path = require('path');
const JavaScriptObfuscator = require('javascript-obfuscator');

const SOURCE_FOLDER = path.join(__dirname, 'web');
const OUTPUT_FOLDER = path.join(__dirname, 'dist');
const OBFUSCATOR_OPTIONS = {
  compact: true,
  controlFlowFlattening: true,
  controlFlowFlatteningThreshold: 0.75,
  deadCodeInjection: true,
  deadCodeInjectionThreshold: 0.4,
  debugProtection: false,
  disableConsoleOutput: true,
  identifierNamesGenerator: 'hexadecimal',
  numbersToExpressions: true,
  renameGlobals: false,
  selfDefending: true,
  simplify: true,
  splitStrings: true,
  splitStringsChunkLength: 5,
  stringArray: true,
  stringArrayCallsTransform: true,
  stringArrayEncoding: ['rc4'],
  stringArrayIndexShift: true,
  stringArrayRotate: true,
  stringArrayShuffle: true,
  stringArrayWrappersCount: 3,
  stringArrayWrappersType: 'function',
  stringArrayThreshold: 1,
  transformObjectKeys: true,
  unicodeEscapeSequence: false
};

fs.rmSync(OUTPUT_FOLDER, { recursive: true, force: true });
fs.cpSync(SOURCE_FOLDER, OUTPUT_FOLDER, { recursive: true });

const assetFolder = path.join(OUTPUT_FOLDER, 'assets');
for (const fileName of fs.readdirSync(assetFolder).filter((name) => name.endsWith('.js'))) {
  const filePath = path.join(assetFolder, fileName);
  const sourceCode = fs.readFileSync(filePath, 'utf8');
  const obfuscatedCode = JavaScriptObfuscator.obfuscate(sourceCode, OBFUSCATOR_OPTIONS).getObfuscatedCode();
  fs.writeFileSync(filePath, obfuscatedCode);
  console.log(`obfuscate ${fileName}: ${sourceCode.length} -> ${obfuscatedCode.length} byte`);
}
