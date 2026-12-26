import js from '@eslint/js'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import { defineConfig } from 'eslint/config'

const engineOnly = 'Rules of the syntax belong in engine/. src/ only copies texts and builds values.'

export default defineConfig([
  {
    ignores: ['test/**', 'dist/**', '**/node_modules/**', 'docs/**', 'bench/**', '.handoff/**', '.claude/**']
  },
  { files: ['**/*.{js,mjs,cjs,ts,mts,cts}'], plugins: { js }, extends: ['js/recommended'] },
  { files: ['**/*.{js,mjs,cjs,ts,mts,cts}'], languageOptions: { globals: {...globals.browser, ...globals.node} } },
  { files: ['**/*.{js,mjs,cjs,ts,mts,cts}'], 
    rules: {
      indent: ['error', 2],
      semi: ['error', 'never'],
      quotes: ['error', 'single'],
    }
  },
  tseslint.configs.recommended,
  {
    files: ['src/**/*.ts'],
    ignores: ['src/types/**'],
    rules: {
      'no-restricted-syntax': ['error', ...[
        // A regular expression, or a delimiter as a text.
        'Literal[regex]',
        'Literal[value=/^[?&;:#=.,*~%+@(){}\\u005b\\u005d\\u002f]+$/]',
        'TemplateElement[value.raw=/[?&;#=*~%\\u005b\\u005d]/]',
        // Searching, cutting or decoding a text by its content.
        'CallExpression[callee.property.name=/^(indexOf|lastIndexOf|includes|startsWith|endsWith|search|match|matchAll|test|exec|replace|replaceAll|split|trim|trimStart|trimEnd|at|charAt|codePointAt|substring|substr|localeCompare)$/]',
        'CallExpression[callee.name=/^(decodeURI|decodeURIComponent|encodeURI|encodeURIComponent|escape|unescape|parseInt|parseFloat|Number|RegExp)$/]',
        'NewExpression[callee.name=/^(RegExp|URLSearchParams)$/]',
        // The codes and the grammar helpers are public data; src/ does not decide with them.
        'ImportDeclaration[importKind!="type"][source.value=/types\\u002fnode$/]',
      ].map((selector) => ({ selector, message: engineOnly }))],
    }
  },
])
