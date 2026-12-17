'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const config = require('../config');
const logger = require('../logger');

async function readState() {
  try {
    return JSON.parse(
      await fs.readFile(config.checkpoint.sessionAlertStateFile, 'utf8')
    );
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

async function writeState(state) {
  const file = config.checkpoint.sessionAlertStateFile;
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const temporary = `${file}.tmp`;
  await fs.writeFile(temporary, JSON.stringify(state, null, 2), { mode: 0o600 });
  await fs.rename(temporary, file);
}

async function updateAuthFailure({ service, failed, notify }) {
  try {
    const state = await readState();
    state.authFailures ||= {};

    if (!failed) {
      if (state.authFailures[service]) {
        delete state.authFailures[service];
        await writeState(state);
      }
      return;
    }

    if (state.authFailures[service]) return;

    const result = await notify();
    if (result?.skipped) return;
    state.authFailures[service] = true;
    await writeState(state);
  } catch (error) {
    logger.error(
      'Falha ao enviar ou registrar alerta de autenticação.',
      { service, error: error.message }
    );
  }
}

module.exports = { updateAuthFailure };
