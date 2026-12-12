import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  {
    // React Router owns these route exports; keep Fast Refresh strict elsewhere.
    files: ['src/pages/Auth.jsx', 'src/pages/PostList.jsx', 'src/pages/SettingsRoot.jsx'],
    rules: {
      'react-refresh/only-export-components': ['error', {
        allowConstantExport: true,
        allowExportNames: ['action', 'loader'],
      }],
    },
  },
  {
    // react-markdown supplies node; renderers intentionally omit it from DOM props.
    files: ['src/components/Post/PostMarkdownPreview.jsx'],
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^node$' }],
    },
  },
])
