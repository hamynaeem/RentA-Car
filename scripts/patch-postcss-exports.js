const fs = require('fs');
const path = require('path');

const packageFile = path.join(__dirname, '..', 'node_modules', 'postcss', 'package.json');

if (!fs.existsSync(packageFile)) {
  process.exit(0);
}

const postcssPackage = JSON.parse(fs.readFileSync(packageFile, 'utf8'));
const exportsField = postcssPackage.exports;

if (!exportsField || typeof exportsField !== 'object' || exportsField['./package.json']) {
  process.exit(0);
}

exportsField['./package.json'] = './package.json';
fs.writeFileSync(packageFile, `${JSON.stringify(postcssPackage, null, 2)}\n`);
console.log('Patched PostCSS package.json export for the Angular 11 toolchain.');
