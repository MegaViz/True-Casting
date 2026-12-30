const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Shared, import-free source outside the app (tsconfig paths resolve the alias).
config.watchFolders = [
  ...(config.watchFolders ?? []),
  path.resolve(__dirname, '../packages/validation'),
  path.resolve(__dirname, '../packages/shared'),
];
// Babel helpers injected into that source must come from the app's node_modules.
config.resolver.nodeModulesPaths = [path.resolve(__dirname, 'node_modules')];
config.transformer = {
  ...config.transformer,
  getTransformOptions: async () => ({
    transform: {
      experimentalImportSupport: false,
      inlineRequires: true,
    },
  }),
};

module.exports = config;
