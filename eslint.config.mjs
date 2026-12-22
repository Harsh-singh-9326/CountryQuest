import next from '@next/eslint-plugin-next';
import ts from 'typescript-eslint';
import hooks from 'eslint-plugin-react-hooks';
export default [
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { parser: ts.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { '@next/next': next, 'react-hooks': hooks, '@typescript-eslint': ts.plugin },
    rules: {
      ...next.configs.recommended.rules,
      '@next/next/no-img-element': 'off',
      'react-hooks/rules-of-hooks': 'error',
      'no-debugger': 'error',
      'no-unreachable': 'error',
      'no-constant-binary-expression': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', ignoreRestSiblings: true },
      ],
    },
  },
];
