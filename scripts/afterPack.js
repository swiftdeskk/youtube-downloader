const path = require('path');
const { execFileSync } = require('child_process');
const fs = require('fs');

exports.default = async function (context) {
  if (context.packager.platform.name !== 'windows') return;

  const exePath = path.join(context.appOutDir, `${context.packager.appInfo.productName}.exe`);
  const iconPath = path.join(__dirname, '../assets/icon.ico');
  const rcedit = path.join(__dirname, '../node_modules/electron-winstaller/vendor/rcedit.exe');

  if (!fs.existsSync(rcedit)) { console.warn('[afterPack] rcedit.exe not found, skipping icon embed'); return; }
  if (!fs.existsSync(iconPath)) { console.warn('[afterPack] icon.ico not found, skipping icon embed'); return; }

  execFileSync(rcedit, [exePath, '--set-icon', iconPath]);
  console.log('[afterPack] Icon embedded →', exePath);
};
