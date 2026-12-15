import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '.next/**',
      'node_modules/**',
      'out/**',
      'build/**',
      'coverage/**',
      'public/sw.js',
      'next-env.d.ts',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // Legacy pre-SaaS CBT helpers preserved unmodified for backward compatibility
    files: ['src/**/*.{ts,tsx}', 'verify_engine.mjs'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      'no-empty': 'off',
      'no-useless-escape': 'off',
      'no-useless-assignment': 'off',
      'prefer-const': 'warn',
    },
  },
  {
    // Strict lint enforcement on all SaaS, Design System, Proctor, Assets, Offline PWA, and Test modules
    files: [
      'src/proxy.ts',
      'src/app/manifest.ts',
      'src/lib/supabase/**/*.{ts,tsx}',
      'src/lib/platform/**/*.{ts,tsx}',
      'src/lib/proctor/**/*.{ts,tsx}',
      'src/lib/assets/**/*.{ts,tsx}',
      'src/lib/offline/**/*.{ts,tsx}',
      'src/lib/server/**/*.{ts,tsx}',
      'src/components/ui/**/*.{ts,tsx}',
      'src/components/auth/**/*.{ts,tsx}',
      'src/components/platform/**/*.{ts,tsx}',
      'src/components/proctor/**/*.{ts,tsx}',
      'src/components/teacher/**/*.{ts,tsx}',
      'src/components/PwaRegistrar.tsx',
      'src/components/QuestionAssetRenderer.tsx',
      'src/components/QuestionImageManager.tsx',
      'src/app/platform/**/*.{ts,tsx}',
      'src/app/proctor/**/*.{ts,tsx}',
      'src/app/school/**/*.{ts,tsx}',
      'src/app/offline/**/*.{ts,tsx}',
      'src/app/forgot-password/**/*.{ts,tsx}',
      'src/app/login/**/*.{ts,tsx}',
      'src/app/student/**/*.{ts,tsx}',
      'src/app/exam/**/*.{ts,tsx}',
      'src/app/report/**/*.{ts,tsx}',
      'src/app/teacher/**/*.{ts,tsx}',
      'src/app/api/offline/**/*.{ts,tsx}',
      'src/app/api/proctor/**/*.{ts,tsx}',
      'src/app/api/questions/**/*.{ts,tsx}',
      'src/app/api/exams/**/*.{ts,tsx}',
      'src/app/api/submit/**/*.{ts,tsx}',
      'tests/**/*.{ts,mts,mjs}',
    ],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-useless-assignment': 'error',
      'prefer-const': 'error',
    },
  }
);
