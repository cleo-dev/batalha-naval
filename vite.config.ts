import { defineConfig } from 'vitest/config';

export default defineConfig({
  // No GitHub Pages o site fica em /<repositorio>/.
  base: '/batalha-naval/',
  worker: { format: 'es' },
  test: { include: ['testes/rede/**/*.test.ts', 'testes/regras/**/*.test.ts'] },
});
