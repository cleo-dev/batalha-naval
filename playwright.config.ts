import { defineConfig, devices } from '@playwright/test';

const PORTA = 4317;
const PORTA_PEER = 9317;

export default defineConfig({
  testDir: 'testes/navegador',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  timeout: process.env.CI ? 90_000 : 45_000, // o GitHub desenha no processador
  expect: { timeout: 15_000 },
  use: {
    baseURL: `http://127.0.0.1:${PORTA}/batalha-naval/`,
    ...devices['Desktop Chrome'],
    // Nesta máquina usa o Edge do Windows; no GitHub Actions, o Chromium do Playwright.
    channel: process.env.CI ? undefined : 'msedge',
    trace: 'retain-on-failure',
    // SEM_GPU=1 imita um computador sem placa de vídeo, como o do GitHub.
    launchOptions: process.env.SEM_GPU ? { args: ['--disable-gpu', '--disable-software-rasterizer'] } : {},
  },
  webServer: [
    { command: `npx peerjs --host 127.0.0.1 --port ${PORTA_PEER}`, port: PORTA_PEER },
    {
      command: 'node testes/navegador/servidor.mjs',
      port: PORTA,
      env: { PORTA: String(PORTA), VITE_PEER_HOST: '127.0.0.1', VITE_PEER_PORT: String(PORTA_PEER) },
    },
  ],
});
