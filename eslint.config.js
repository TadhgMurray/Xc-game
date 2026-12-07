// Lint rules aimed at the habits of generated code: long tangled functions, deep nesting,
// nested ternaries, dead code, loose equality, `any`, and switches that miss a case of a union.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default [
  { ignores: ['node_modules/**', 'tests/**', 'server/**'] },
  js.configs.recommended,
  {
    files: ['js/**/*.js'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
      globals: { window: 'readonly', document: 'readonly', localStorage: 'readonly', performance: 'readonly', requestAnimationFrame: 'readonly', cancelAnimationFrame: 'readonly', console: 'readonly', setTimeout: 'readonly', clearTimeout: 'readonly', setInterval: 'readonly', clearInterval: 'readonly', navigator: 'readonly', location: 'readonly', fetch: 'readonly', URL: 'readonly', Path2D: 'readonly', Image: 'readonly', OffscreenCanvas: 'readonly', AudioContext: 'readonly', structuredClone: 'readonly', crypto: 'readonly', HTMLElement: 'readonly', HTMLCanvasElement: 'readonly', CanvasRenderingContext2D: 'readonly', ImageData: 'readonly', Event: 'readonly', CustomEvent: 'readonly', WebSocket: 'readonly', queueMicrotask: 'readonly', getComputedStyle: 'readonly', matchMedia: 'readonly', screen: 'readonly', history: 'readonly', addEventListener: 'readonly', removeEventListener: 'readonly', devicePixelRatio: 'readonly', innerWidth: 'readonly', innerHeight: 'readonly', process: 'readonly', globalThis: 'readonly', btoa: 'readonly', atob: 'readonly' },
    },
    plugins: { '@typescript-eslint': tseslint.plugin },
    rules: {
      complexity: ['warn', 15],
      'max-depth': ['error', 4],
      'max-params': ['error', 5],
      'max-lines-per-function': ['error', { max: 80, skipBlankLines: true, skipComments: true }],
      'max-lines': ['warn', { max: 600, skipBlankLines: true, skipComments: true }],
      'max-nested-callbacks': ['error', 3],
      'no-nested-ternary': 'error',
      'no-else-return': 'error',
      'no-lonely-if': 'error',
      'no-useless-return': 'error',
      'no-unneeded-ternary': 'error',
      'prefer-const': 'error',
      'no-var': 'error',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-unused-vars': ['error', { args: 'after-used', argsIgnorePattern: '^_' }],
      'no-console': ['error', { allow: ['warn', 'error'] }],
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unnecessary-condition': 'warn',
      '@typescript-eslint/prefer-nullish-coalescing': 'error',
      '@typescript-eslint/prefer-optional-chain': 'error',
    },
  },
];
