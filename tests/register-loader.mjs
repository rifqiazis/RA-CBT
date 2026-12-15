import fs from 'node:fs';
import module from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function resolveWithExtension(basePath) {
  for (const candidate of [
    basePath,
    `${basePath}.ts`,
    `${basePath}.tsx`,
    `${basePath}.js`,
    `${basePath}.mjs`,
    path.join(basePath, 'index.ts'),
    path.join(basePath, 'index.tsx'),
    path.join(basePath, 'index.js'),
  ]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return pathToFileURL(candidate).href;
    }
  }
  return null;
}

module.registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const target = path.join(projectRoot, 'src', specifier.slice(2));
      const resolved = resolveWithExtension(target);
      if (resolved) {
        return { url: resolved, shortCircuit: true };
      }
    }

    if (
      specifier === 'next/server' ||
      specifier === 'next/navigation' ||
      specifier === 'next/headers'
    ) {
      return nextResolve(`${specifier}.js`, context);
    }

    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      context.parentURL?.startsWith('file:')
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      if (parentDir.startsWith(projectRoot) && !parentDir.includes('node_modules')) {
        const resolved = resolveWithExtension(path.resolve(parentDir, specifier));
        if (resolved) {
          return { url: resolved, shortCircuit: true };
        }
      }
    }

    return nextResolve(specifier, context);
  },
});
