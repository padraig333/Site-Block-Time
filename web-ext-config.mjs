// Configuration for web-ext (npx web-ext lint / build / run).
// Keeps repo-only files out of the packaged extension.
export default {
  ignoreFiles: ["policy/**", "README.md", "web-ext-config.mjs"],
  build: {
    overwriteDest: true,
  },
};
