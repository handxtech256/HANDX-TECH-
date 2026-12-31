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
    const text = m.message.conversation || m.message.extendedTextMessage?.text || '';
    if (m.key.id) store.set(m.key.id, m);

    if (jid === 'status@broadcast') {
      if (settings.autostatusView) await sock.readMessages([m.key]);
      return;
    }
    if (settings.autorecording && !m.key.fromMe) await sock.sendPresenceUpdate('recording', jid);
    if (settings.autotyping && !m.key.fromMe) await sock.sendPresenceUpdate('composing', jid);
    if (settings.antilink && jid.endsWith('@g.us') && /(chat\.whatsapp\.com|https?:\/\/)/i.test(text) && !m.key.fromMe) {
      await sock.sendMessage(jid, { delete: m.key }); return;
    }
    if (!text.startsWith(settings.prefix)) return;
    const [cmd, arg] = text.slice(1).trim().split(/\s+/);
    const reply = (t) => sock.sendMessage(jid, { text: t }, { quoted: m });
    const onOff = (v) => v ? '✅' : '❌';

    if (cmd === 'ping') return reply('🏓 HANDX TECH is alive');
    if (cmd === 'menu') return reply(`╭━━━『 🤖 HANDX TECH 』━━━⬣\n┃ Prefix: .\n┃ Mode: ${settings.mode}\n╰━━━━━━━━━━━━━━━━━━⬣\n\n.commands: .ping .settings .menu\n\n> POWERED BY HANDX TECH`);
    if (cmd === 'settings') return reply(
`╭━━━『 ⚙️ BOT SETTINGS 』━━━⬣
┃ 🤖 Bot: HANDX TECH
┃ 🎚️ Mode: *${settings.mode}*
┃ ⚙️ Prefix: *.*
╰━━━━━━━━━━━━━━━━━━⬣

╭━━━『 🔘 FEATURES 』━━━⬣
┃ ${onOff(settings.autotyping)} *autotyping*
┃ ${onOff(settings.autorecording)} *autorecording*
┃ ${onOff(settings.autoreact)} *autoreact*
┃ ${onOff(settings.autostatusView)} *autostatus view*
┃ ${onOff(settings.autostatusReact)} *autostatus react*
┃ ${onOff(settings.anticall)} *anticall*
┃ ${onOff(settings.antidelete)} *antidelete*
┃ ${onOff(settings.pmpermit)} *pmpermit*
┃ ${onOff(settings.chatbot)} *chatbot*
╰━━━━━━━━━━━━━━━━━━⬣

╭━━━『 🛡️ GROUP DEFAULTS 』━━━⬣
┃ ${onOff(settings.antilink)} *antilink*
┃ ${onOff(settings.antibot)} *antibot*
┃ ${onOff(settings.antigroupmention)} *antigroupmention*
┃ ${onOff(settings.antibadword)} *antibadword*
┃ ${onOff(settings.antispam)} *antispam*
╰━━━━━━━━━━━━━━━━━━⬣

💡 e.g. .autotyping on, .mode private`);

    const map = { autotyping:'autotyping', autorecording:'autorecording', autoreact:'autoreact', autostatusview:'autostatusView', anticall:'anticall', antidelete:'antidelete', pmpermit:'pmpermit', chatbot:'chatbot', antilink:'antilink', antibot:'antibot', antispam:'antispam' };
    if (map[cmd] && (arg === 'on' || arg === 'off')) {
      settings[map[cmd]] = arg === 'on';
      return reply(`${cmd} is now ${arg.toUpperCase()}`);
    }
    if (cmd === 'mode' && (arg === 'public' || arg === 'private')) {
      settings.mode = arg; return reply(`Mode: ${arg}`);
    }
  });

  sock.ev.on('messages.update', async (updates) => {
    if (!settings.antidelete) return;
    for (const u of updates) {
      if (u.update?.message === null) {
        const old = store.get(u.key.id);
        const t = old?.message?.conversation || old?.message?.extendedTextMessage?.text;
        if (t) await sock.sendMessage(u.key.remoteJid, { text: `🗑️ *Antidelete*\n${t}` });
      }
    }
  });
}

app.get('/', (req, res) => res.send(`
<h1>HANDX TECH BOT</h1><p>Tap screen to play track</p>
<input id="n" placeholder="2567XXXXXXXX"><button onclick="pair()">Get Pairing Code</button>
<h2 id="c"></h2><audio id="a" src="/pices.mp3" loop></audio>
<script>
document.addEventListener('click',()=>document.getElementById('a').play().catch(()=>{}),{once:true});
async function pair(){let n=document.getElementById('n').value;
document.getElementById('c').innerText='Wait...';
let r=await fetch('/pair?number='+n);document.getElementById('c').innerText=await r.text();}
</script>`));

app.get('/pair', async (req, res) => {
  pairingCode = '';
  await startBot(req.query.number);
  setTimeout(() => res.send(pairingCode || 'Try again in 10 seconds'), 6000);
});

app.listen(PORT, () => console.log('HANDX TECH on port ' + PORT));
startBot();
