// oxlint-disable unicorn/prefer-module
/** Expo's default preset, plus inline `.sql` imports for bundled Drizzle migrations. */
module.exports = function babelConfig(api) {
  api.cache(true);

  return {
    presets: ["babel-preset-expo"],
    plugins: [["inline-import", { extensions: [".sql"] }]],
  };
};
