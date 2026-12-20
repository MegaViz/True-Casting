const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

const lucide = {
  name: 'lucide-react-native',
  message: "Import icons from '@/components/icons' (add the icon there if missing).",
};
const features = [
  'auth',
  'system',
  'listings',
  'applications',
  'chat',
  'talent-profile',
  'onboarding',
  'settings',
  'support',
  'notifications',
  'profiles',
  'company',
];
const tests = ['**/__tests__/**', '**/*.test.{ts,tsx}'];
const restrict = (files, patterns, extraPaths = [], ignores = []) => ({
  files,
  ignores: [...tests, 'src/components/icons.ts', ...ignores],
  rules: {
    'no-restricted-imports': ['error', { paths: [lucide, ...extraPaths], patterns }],
  },
});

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
  // The package barrel bundles every icon; import from the per-file barrel instead.
  // Each boundary block repeats this restriction because flat config replaces the rule per file.
  restrict(
    ['src/app/**'],
    [
      {
        group: ['@/features/*/**'],
        message: 'Import a feature through its index: @/features/<name>.',
      },
    ]
  ),
  ...features.map((f) =>
    restrict(
      [`src/features/${f}/**`],
      [
        {
          group: ['@/features/*', '@/features/*/**', `!@/features/${f}`, `!@/features/${f}/**`],
          message:
            'A feature never imports another feature; move shared code down to components/common, lib or hooks.',
        },
        {
          group: ['@/app/**', '../**/app/**'],
          message: 'Features never import routes.',
        },
      ],
      [
        {
          name: `@/features/${f}`,
          message: 'Do not import your own feature barrel; import the file directly.',
        },
      ]
    )
  ),
  restrict(
    [
      'src/components/**',
      'src/lib/**',
      'src/hooks/**',
      'src/store/**',
      'src/api/**',
      'src/auth/**',
      'src/navigation/**',
      'src/e2ee/**',
      'src/realtime/**',
      'src/upload/**',
      'src/theme/**',
      'src/config/**',
      'src/i18n/**',
    ],
    [
      {
        group: ['@/features/**', '@/app/**'],
        message: 'Shared layers never import features or routes.',
      },
    ]
  ),
  restrict(
    ['src/components/ui/**'],
    [
      {
        group: [
          '@/features/**',
          '@/app/**',
          '@/components/common/**',
          '@/components/layout/**',
          '@/auth/**',
          '@/store/**',
          '@/api/*',
          '!@/api/types',
          // States.tsx maps error codes to display copy via the pure errorMessage helper (i18n only).
          '!@/api/errors',
        ],
        message: 'components/ui is presentational: no data, auth or store.',
      },
    ]
  ),
]);
