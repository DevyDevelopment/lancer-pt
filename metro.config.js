const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Web preview only: react-native-maps has no web build, so swap in a blank stub.
const defaultResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && moduleName === 'react-native-maps') {
    return { type: 'sourceFile', filePath: path.join(__dirname, 'web-stubs/react-native-maps.js') };
  }
  return (defaultResolve || context.resolveRequest)(context, moduleName, platform);
};

// The MoveNet pose model (assets/models/movenet-thunder.tflite) is bundled as an asset.
config.resolver.assetExts.push('tflite');

module.exports = config;
