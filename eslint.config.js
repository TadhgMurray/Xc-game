// Lint rules aimed at the habits of generated / AI-authored code: long tangled functions,
// deep nesting, nested ternaries, dead code, loose equality, `any`, redundant unions,
// duplicate imports, and switches that miss a case of a discriminated union.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const BROWSER_GLOBALS = {
  window: 'readonly', document: 'readonly', localStorage: 'readonly', performance: 'readonly',
  requestAnimationFrame: 'readonly', cancelAnimationFrame: 'readonly', console: 'readonly',
  setTimeout: 'readonly', clearTimeout: 'readonly', setInterval: 'readonly', clearInterval: 'readonly',
  navigator: 'readonly', location: 'readonly', fetch: 'readonly', URL: 'readonly', Path2D: 'readonly',
  Image: 'readonly', OffscreenCanvas: 'readonly', AudioContext: 'readonly', structuredClone: 'readonly',
  crypto: 'readonly', HTMLElement: 'readonly', HTMLCanvasElement: 'readonly', CanvasRenderingContext2D: 'readonly',
  ImageData: 'readonly', Event: 'readonly', CustomEvent: 'readonly', WebSocket: 'readonly',
  queueMicrotask: 'readonly', getComputedStyle: 'readonly', matchMedia: 'readonly', screen: 'readonly',
  history: 'readonly', addEventListener: 'readonly', removeEventListener: 'readonly', devicePixelRatio: 'readonly',
  innerWidth: 'readonly', innerHeight: 'readonly', process: 'readonly', globalThis: 'readonly',
  btoa: 'readonly', atob: 'readonly', TextEncoder: 'readonly', TextDecoder: 'readonly',
};

const NODE_GLOBALS = {
  console: 'readonly', process: 'readonly', Buffer: 'readonly', URL: 'readonly',
  setTimeout: 'readonly', clearTimeout: 'readonly', setInterval: 'readonly', clearInterval: 'readonly',
  TextEncoder: 'readonly', TextDecoder: 'readonly', globalThis: 'readonly',
};

const CORE_AI_RULES = {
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
  'no-duplicate-imports': 'error',
  'default-case-last': 'error',
  'object-shorthand': 'error',
  'prefer-const': 'error',
  'no-var': 'error',
  eqeqeq: ['error', 'always', { null: 'ignore' }],
  'no-unused-vars': ['error', { args: 'after-used', argsIgnorePattern: '^_' }],
};

export default [
  { ignores: ['node_modules/**', 'tests/**', 'dist/**'] },
  js.configs.recommended,
  {
    files: ['js/**/*.js'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
      globals: BROWSER_GLOBALS,
    },
    plugins: { '@typescript-eslint': tseslint.plugin },
    rules: {
      ...CORE_AI_RULES,
      'no-console': ['error', { allow: ['warn', 'error'] }],
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unnecessary-condition': 'warn',
      '@typescript-eslint/no-redundant-type-constituents': 'error',
      '@typescript-eslint/prefer-nullish-coalescing': 'error',
      '@typescript-eslint/prefer-optional-chain': 'error',
    },
  },
  // Strict AI-guardrail tier for refactored core networking, simulation, and rendering modules
  {
    files: [
      'js/net/protocol.js', 'js/net/lockstep.js', 'js/net/session.js',
      'js/ui/multiNet.js', 'js/sim/mudLines.js', 'js/render/pixelGround.js',
    ],
    rules: {
      complexity: ['error', 15],
      'max-depth': ['error', 3],
      'max-params': ['error', 5],
      'max-lines-per-function': ['error', { max: 60, skipBlankLines: true, skipComments: true }],
      '@typescript-eslint/no-unnecessary-condition': 'error',
    },
  },
  {
    files: ['server/**/*.mjs'],
    languageOptions: { globals: NODE_GLOBALS },
    rules: {
      ...CORE_AI_RULES,
      'max-depth': ['error', 3],
      'max-lines-per-function': ['error', { max: 65, skipBlankLines: true, skipComments: true }],
    },
  },
];
