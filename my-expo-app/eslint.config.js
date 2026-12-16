const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', '.expo/*'],
  },
  {
    rules: {
      'react/display-name': 'off',
    },
  },
  {
    // The package barrel bundles every icon; import from the per-file barrel instead.
    files: ['src/**', 'app/**'],
    ignores: ['src/components/icons.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'lucide-react-native',
              message: "Import icons from '@/components/icons' (add the icon there if missing).",
            },
          ],
        },
      ],
    },
  },
]);
