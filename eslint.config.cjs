const expo = require('eslint-config-expo/flat');

module.exports = [
  { ignores: ['.expo/**', '.qa/**', '.npm-cache/**', '.pnpm-cache/**', '.pnpm-store/**', 'dist/**'] },
  ...expo,
];
