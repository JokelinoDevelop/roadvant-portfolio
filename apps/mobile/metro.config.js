// oxlint-disable unicorn/prefer-module
const { getDefaultConfig } = require("expo/metro-config");
const { withNativewind } = require("nativewind/metro");

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

config.transformer.babelTransformerPath =
  require.resolve("react-native-svg-transformer");

config.resolver.assetExts = config.resolver.assetExts.filter(
  (ext) => ext !== "svg"
);

// `.sql` holds Drizzle migrations, bundled as inline strings (see babel.config.js).
config.resolver.sourceExts.push("svg", "sql");

module.exports = withNativewind(config);
