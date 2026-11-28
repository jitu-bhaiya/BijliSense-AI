import securityRules from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**', 'node_modules/**', 'src/**', 'server/**', 'server.ts', '*.ts', '*.tsx', '*.js'],
  },
  {
    files: ['**/*.rules'],
    ...securityRules.configs['flat/recommended'],
  },
];
