const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');
const fs = require('node:fs');
const path = require('node:path');

const config = getDefaultConfig(__dirname);
const nodeModulesRoot = fs.realpathSync(path.join(__dirname, 'node_modules'));

// Keep package resolution working when node_modules is stored outside the project
// (for example, on Windows machines that need a shorter native build path).
config.watchFolders = [...new Set([...config.watchFolders, nodeModulesRoot])];
config.resolver.nodeModulesPaths = [...new Set([
  ...config.resolver.nodeModulesPaths,
  path.join(__dirname, 'node_modules'),
  nodeModulesRoot,
])];

module.exports = withNativeWind(config, { input: './global.css' });
