'use strict';

const path = require('node:path');

require('dotenv').config();

function getRequiredEnv(name) {
  const value = process.env[name];

  if (!value) {
    throw new Error(
      `Variável de ambiente obrigatória não definida: ${name}`
    );
  }

  return value;
}

function getBooleanEnv(name, defaultValue = false) {
  const value = process.env[name];

  if (value === undefined || value === '') {
    return defaultValue;
  }

  return value.toLowerCase() === 'true';
}

function getNumberEnv(name, defaultValue) {
  const value = process.env[name];

  if (value === undefined || value === '') {
    return defaultValue;
  }

  const number = Number(value);

  if (!Number.isFinite(number)) {
    throw new Error(
      `Variável de ambiente inválida: ${name}`
    );
  }

  return number;
}

const config = {
  app: {
    name: getRequiredEnv('APP_NAME'),
    nodeEnv: getRequiredEnv('NODE_ENV'),
  },

  log: {
    level: getRequiredEnv('LOG_LEVEL'),
  },

  whatsapp: {
    enabled: getBooleanEnv(
      'WHATSAPP_ENABLED',
      false
    ),

    apiUrl: getRequiredEnv(
      'WHATSAPP_API_URL'
    ),

    apiToken:
      process.env.WHATSAPP_API_TOKEN || '',

    groupId:
      process.env.WHATSAPP_GROUP_ID || '',

    sessionAlertGroupId:
      process.env.WHATSAPP_SESSION_ALERT_GROUP_ID ||
      '120363395504054515@g.us',

    messageType: getNumberEnv(
      'WHATSAPP_MESSAGE_TYPE',
      2
    ),

    apiTimeout: getNumberEnv(
      'WHATSAPP_API_TIMEOUT',
      10000
    ),
  },

  checkpoint: {
    enabled: getBooleanEnv(
      'CHECKPOINT_ENABLED',
      true
    ),

    interval: getNumberEnv(
      'CHECKPOINT_INTERVAL',
      3600000
    ),

    gmailUrl: getRequiredEnv(
      'CHECKPOINT_GMAIL_URL'
    ),

    grafanaUrl:
      process.env.CHECKPOINT_GRAFANA_URL || '',

    browserHeadless: getBooleanEnv(
      'CHECKPOINT_BROWSER_HEADLESS',
      true
    ),

    browserCdpEnabled: getBooleanEnv(
      'CHECKPOINT_BROWSER_CDP_ENABLED',
      false
    ),

    browserCdpEndpoint:
      process.env.CHECKPOINT_BROWSER_CDP_ENDPOINT ||
      'http://127.0.0.1:9222',

    browserExecutable:
      process.env.CHECKPOINT_CHROME_EXECUTABLE ||
      'google-chrome-stable',

    browserDataDir: path.resolve(
      getRequiredEnv(
        'CHECKPOINT_BROWSER_DATA_DIR'
      )
    ),

    screenshotDir: path.resolve(
      getRequiredEnv(
        'CHECKPOINT_SCREENSHOT_DIR'
      )
    ),

    sessionAlertStateFile: path.resolve(
      process.env.CHECKPOINT_SESSION_ALERT_STATE_FILE ||
      './data/session-alerts.json'
    ),
  },
};

module.exports = config;
