'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { chromium } = require('playwright');

const config = require('../config');
const logger = require('../logger');
const {
  ensurePrivateBrowserProfile,
} = require('./profile');

const checkpointLogger =
  logger.child('CHECKPOINT_CAPTURE');

let browserContext = null;
let browserConnection = null;

class SessionExpiredError extends Error {
  constructor(service) {
    super(`A sessão de ${service} expirou ou não está autenticada.`);
    this.name = 'SessionExpiredError';
    this.code = 'SESSION_EXPIRED';
    this.service = service;
  }
}

async function selectorVisible(page, selector) {
  try {
    return await page.locator(selector).first().isVisible();
  } catch {
    return false;
  }
}

async function assertSessionActive(page, service, targetUrl) {
  const current = new URL(page.url());
  const target = new URL(targetUrl);
  const loginPath = /\/(?:login|signin|sign-in|auth|authenticate|servicelogin)(?:\/|$)/i.test(current.pathname);
  const loginHost = /(?:^|\.)(?:accounts\.google\.com|login|auth|sso)(?:\.|$)/i.test(current.hostname);
  const passwordForm = await selectorVisible(page, 'input[type="password"]');
  const googleLoginForm = await selectorVisible(page, '#identifierId');

  if (
    current.origin !== target.origin ||
    loginPath ||
    loginHost ||
    passwordForm ||
    googleLoginForm
  ) {
    throw new SessionExpiredError(service);
  }
}

function getScreenshotDir() {
  return path.resolve(
    config.checkpoint.screenshotDir
  );
}

function ensureDirectories() {
  fs.mkdirSync(
    getScreenshotDir(),
    {
      recursive: true,
    }
  );
}

async function getBrowserContext() {
  if (browserContext) {
    return browserContext;
  }

  ensureDirectories();
  ensurePrivateBrowserProfile(
    config.checkpoint.browserDataDir
  );

  checkpointLogger.info(
    'Iniciando o navegador de captura.',
    {
      mode: config.checkpoint.browserCdpEnabled
        ? 'chrome-cdp'
        : 'persistent-playwright',
      headless: config.checkpoint.browserCdpEnabled
        ? false
        : config.checkpoint.browserHeadless,
      dataDir: config.checkpoint.browserDataDir,
    }
  );

  if (config.checkpoint.browserCdpEnabled) {
    browserConnection =
      await chromium.connectOverCDP(
        config.checkpoint.browserCdpEndpoint,
        {
          timeout: 30000,
          isLocal: true,
        }
      );

    browserContext =
      browserConnection.contexts()[0] || null;

    if (!browserContext) {
      await browserConnection.close();
      browserConnection = null;
      throw new Error(
        'Chrome conectou pela porta de depuração, mas não disponibilizou o perfil padrão.'
      );
    }

    checkpointLogger.info(
      'Conectado ao Chrome iniciado pelo npm start.',
      {
        endpoint: config.checkpoint.browserCdpEndpoint,
      }
    );
  } else {
    browserContext =
      await chromium.launchPersistentContext(
        config.checkpoint.browserDataDir,
        {
          headless: config.checkpoint.browserHeadless,
          viewport: {
            width: 1920,
            height: 1080,
          },
        }
      );
  }

  checkpointLogger.info(
    'Contexto do navegador pronto.'
  );

  return browserContext;
}

async function capturePage(
  page,
  url,
  filename
) {
  if (!url) {
    throw new Error(
      `URL não configurada para captura: ${filename}`
    );
  }

  checkpointLogger.info(
    'Abrindo página para captura.',
    {
      url,
    }
  );

  await page.goto(
    url,
    {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    }
  );

  await page.waitForTimeout(3000);
  await assertSessionActive(page, filename === 'grafana.png' ? 'Grafana' : 'Gmail', url);

  const screenshotPath =
    path.join(
      getScreenshotDir(),
      filename
    );

  await page.screenshot({
    path: screenshotPath,
    fullPage: true,
    timeout: 60000,
    animations: 'disabled',
    style: '* { font-family: Arial, sans-serif !important; }',
  });

  checkpointLogger.info(
    'Screenshot capturada.',
    {
      url,
      screenshotPath,
    }
  );

  return screenshotPath;
}

async function captureGmail() {
  const context =
    await getBrowserContext();

  const pages = context.pages();
  const page = pages.find(
      currentPage =>
        currentPage
          .url()
          .includes(
            'mail.google.com/mail/'
          )
    ) || pages[0] || await context.newPage();

  checkpointLogger.info(
    'Abrindo Gmail com o perfil persistente.',
    {
      url: config.checkpoint.gmailUrl,
    }
  );

  await page.goto(
    config.checkpoint.gmailUrl,
    {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    }
  );

  checkpointLogger.info(
    'Página do Gmail carregada.'
  );

  await page.waitForTimeout(3000);
  await assertSessionActive(page, 'Gmail', config.checkpoint.gmailUrl);

  const screenshotPath =
    path.join(
      getScreenshotDir(),
      'gmail.png'
    );

  await page.screenshot({
    path: screenshotPath,
    fullPage: true,
    timeout: 60000,
    animations: 'disabled',
    style: '* { font-family: Arial, sans-serif !important; }',
  });

  checkpointLogger.info(
    'Screenshot do Gmail capturada.',
    {
      screenshotPath,
    }
  );

  return screenshotPath;
}

async function captureGrafana() {
  const context =
    await getBrowserContext();

  const page =
    await context.newPage();

  try {
    return await capturePage(
      page,
      config.checkpoint.grafanaUrl,
      'grafana.png'
    );
  } finally {
    await page.close();
  }
}

async function captureAll() {
  checkpointLogger.info(
    'Iniciando captura do checkpoint.'
  );

  const results = {
    gmail: null,
    grafana: null,
    errors: {},
  };

  try {
    results.gmail =
      await captureGmail();
  } catch (error) {
    results.errors.gmail = error;
    checkpointLogger.error(
      'Falha ao capturar Gmail.',
      error
    );
  }

  try {
    results.grafana =
      await captureGrafana();
  } catch (error) {
    results.errors.grafana = error;
    checkpointLogger.error(
      'Falha ao capturar Grafana.',
      error
    );
  }

  if (!results.gmail && !results.grafana) {
    checkpointLogger.warn(
      'Nenhuma captura foi concluída; erros individuais serão processados para alertas de sessão.'
    );
  }

  checkpointLogger.info(
    'Captura do checkpoint concluída.',
    {
      gmail: results.gmail,
      grafana: results.grafana,
    }
  );

  return results;
}

async function closeBrowser() {
  const context = browserContext;
  const connection = browserConnection;
  browserContext = null;
  browserConnection = null;

  if (connection) {
    await connection.close();
  } else if (context) {
    await context.close();
  }

  checkpointLogger.info(
    connection
      ? 'Conexão com o Chrome encerrada.'
      : 'Perfil persistente do navegador encerrado.'
  );
}

module.exports = {
  captureGmail,
  captureGrafana,
  captureAll,
  closeBrowser,
  SessionExpiredError,
};
