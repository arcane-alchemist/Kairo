const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

config.resolver.resolveRequest = (context, moduleName, platform) => {
  // Only adapt the Connect SDK import. The adapter imports the original client.
  if (
    moduleName === '@metamask/mobile-wallet-protocol-dapp-client' &&
    context.originModulePath.includes('/@metamask/connect-multichain/')
  ) {
    return { filePath: path.resolve(__dirname, 'src/lib/wallet-relay.ts'), type: 'sourceFile' };
  }
  if (moduleName === 'ws' || moduleName === 'isomorphic-ws') {
    return {
      filePath: path.resolve(__dirname, 'src/lib/ws-shim.js'),
      type: 'sourceFile',
    };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
