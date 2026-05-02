'use strict';
const path = require('path');
const { spawnSync } = require('child_process');

const electronBin = require('electron');
const env = Object.assign({}, process.env);
delete env.ELECTRON_RUN_AS_NODE;

const result = spawnSync(
  electronBin,
  [path.join(__dirname, '..')],
  { stdio: 'inherit', env, windowsHide: false }
);

process.exit(result.status || 0);
