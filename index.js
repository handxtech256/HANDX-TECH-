const express = require('express');
const pino = require('pino');
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');

const app = express();
const PORT = process.env.PORT || 3000;
let sock, pairingCode = '', pairingNumber = '';

const settings = {
  botName: 'HANDX TECH', prefix: '.', mode: 'public',
  autotyping: false, autorecording: true, autoreact: false,
  stickerReact: false, autostatusView: true, autostatusReact: false,
  anticall: false, antidelete: true, pmpermit: false, chatbot: false,
  antilink: false, antibot: false, antigroupmention: false,
  antibadword: false, antispam: false
};
const store = new Map();

async function startBot(number) {
  const { state, saveCreds } = await useMultiFileAuthState('session');
  const { version } = await fetchLatestBaileysVersion();
  sock = makeWASocket({ version, auth: state, logger: pino({ level: 'silent' }), printQRInTerminal: false });
  sock.ev.on('creds.update', saveCreds);

  if (number && !sock.authState.creds.registered) {
    pairingNumber = number.replace(/\D/g, '');
    setTimeout(async () => {
      try { pairingCode = await sock.requestPairingCode(pairingNumber); console.log('PAIRING CODE:', pairingCode); }
      catch (e) { console.log(e); }
    }, 3000);
  }

  sock.ev.on('connection.update', ({ connection, lastDisconnect }) => {
    if (connection === 'open') console.log('HANDX TECH connected');
    if (connection === 'close' && lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut) startBot();
  });

  sock.ev.on('messages.upsert', async ({ messages }) => {
    const m = messages[0]; if (!m.message) return;
    const jid = m.key.remoteJid;
    const text =
