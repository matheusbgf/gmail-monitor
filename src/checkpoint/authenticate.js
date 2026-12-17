'use strict';

const fs = require('node:fs/promises');
const { chromium } = require('playwright');
const config = require('../config');
const { ensurePrivateBrowserProfile } = require('./profile');
const { assertSessionActive, captureAll } = require('./capture');
const { formatCheckpointMessage } = require('./formatter');
const WhatsAppClient = require('../whatsapp/client');
const { updateAuthFailure } = require('./auth-alert');

const LOGIN_TIMEOUT_MS = 20 * 60 * 1000;

async function waitForAuthenticatedSession(page, service, url) {
  await page.goto(url, {
    waitUntil: 'domcontentloaded',
    timeout: 60000,
  });

  console.log(`Finalize o login de ${service} na janela do navegador...`);
  const deadline = Date.now() + LOGIN_TIMEOUT_MS;

  while (Date.now() < deadline) {
    await page.waitForTimeout(2000);
    try {
      await assertSessionActive(page, service, url);
      await page.waitForTimeout(1500);
      await assertSessionActive(page, service, url);
      console.log(`Sessão de ${service} confirmada.`);
      return;
    } catch (error) {
      if (error.code !== 'SESSION_EXPIRED') throw error;
    }
  }

  throw new Error(`Tempo esgotado aguardando o login de ${service}.`);
}

async function main() {
  if (!config.checkpoint.grafanaUrl) {
    throw new Error('Configure CHECKPOINT_GRAFANA_URL antes de usar este fluxo.');
  }

  ensurePrivateBrowserProfile(config.checkpoint.browserDataDir);
  const context = await chromium.launchPersistentContext(
    config.checkpoint.browserDataDir,
    {
      headless: false,
      viewport: { width: 1920, height: 1080 },
    }
  );

  try {
    const page = context.pages()[0] || await context.newPage();
    await waitForAuthenticatedSession(
      page,
      'Gmail',
      config.checkpoint.gmailUrl
    );
    await waitForAuthenticatedSession(
      page,
      'Grafana',
      config.checkpoint.grafanaUrl
    );
  } finally {
    await context.close();
  }

  // Capture from the saved profile after releasing the interactive browser lock.
  config.checkpoint.browserCdpEnabled = false;
  const results = await captureAll();
  const whatsapp = new WhatsAppClient();
  let sentCount = 0;

  for (const [service, imagePath] of [
    ['gmail', results.gmail],
    ['grafana', results.grafana],
  ]) {
    if (!imagePath) continue;
    try {
      const result = await whatsapp.sendCheckpoint(
        formatCheckpointMessage(service),
        imagePath
      );
      if (result?.skipped) {
        throw new Error('Envio desativado: habilite WHATSAPP_ENABLED no .env.');
      }
      await updateAuthFailure({ service: service === 'gmail' ? 'Gmail' : 'Grafana', failed: false });
      sentCount += 1;
      console.log(`Checkpoint de confirmação de ${service} enviado.`);
    } finally {
      await fs.unlink(imagePath).catch(() => {});
    }
  }

  if (sentCount === 0) {
    const authError = Object.values(results.errors || {})
      .find(error => error?.code === 'SESSION_EXPIRED');
    throw authError || new Error('Nenhum checkpoint foi capturado após o login.');
  }

}

main().catch(error => {
  console.error('Falha no fluxo de login e checkpoint:', error.message);
  process.exitCode = 1;
});
