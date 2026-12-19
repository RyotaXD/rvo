const fs = require('fs');
const path = require('path');
const pino = require('pino');
const QRCode = require('qrcode');
const readline = require('readline');
const baileys = require('@whiskeysockets/baileys');
const makeWASocket = baileys.default || baileys.makeWASocket || baileys;
const { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, Browsers, downloadMediaMessage, downloadContentFromMessage } = baileys;

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const tanya = (q) => new Promise((res) => rl.question(q, res));
const cacheVo = new Map();
let sock = null;
let jalan = false;

function bukaVo(m) {
	if (!m) return null;
	return m.viewOnceMessage?.message || m.viewOnceMessageV2?.message || m.viewOnceMessageV2Extension?.message || m.ephemeralMessage?.message || m.deviceSentMessage?.message || m;
}
function mediaVo(m) {
	const isi = bukaVo(m);
	if (!isi) return null;
	if (isi.imageMessage) return { jenis: 'image', media: isi.imageMessage, isi };
	if (isi.videoMessage) return { jenis: 'video', media: isi.videoMessage, isi };
	if (isi.audioMessage) return { jenis: 'audio', media: isi.audioMessage, isi };
	return null;
}
async function unduh(pesan) {
	try {
		const buf = await downloadMediaMessage(pesan, 'buffer', {}, { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage });
		if (buf?.length) return buf;
		throw new Error('kosong');
	} catch (_) {
		const vo = mediaVo(pesan.message);
		if (!vo) throw new Error('media tidak ditemukan');
		const stream = await downloadContentFromMessage(vo.media, vo.jenis, {});
		const potongan = [];
		for await (const c of stream) potongan.push(c);
		return Buffer.concat(potongan);
	}
}
async function simpanVo(msg) {
	const vo = mediaVo(msg.message);
	if (!vo || !vo.media.viewOnce) return;
	try {
		const buf = await unduh({ key: msg.key, message: vo.isi });
		if (buf?.length) {
			cacheVo.set(msg.key.id, { jenis: vo.jenis, buf, caption: vo.media.caption || '', chat: msg.key.remoteJid, waktu: Date.now() });
			logProses('RVO', 'Media sekali lihat tersimpan di cache', msg.key.id);
		}
	} catch (e) {
		logProses('RVO', '⚠️ Gagal simpan cache', e.message);
	}
}
async function kirimVo(chat, item, quoted) {
	const caption = item.caption ? `🔓 *View Once Terbuka:*\n${item.caption}` : '🔓 *View Once Terbuka*';
	if (item.jenis === 'image') return sock.sendMessage(chat, { image: item.buf, caption }, { quoted });
	if (item.jenis === 'video') return sock.sendMessage(chat, { video: item.buf, caption }, { quoted });
	return sock.sendMessage(chat, { audio: item.buf, mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted });
}



function jamWib() {
	return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date()).replace(/:/g, '.');
}
function logProses(kategori, tahap, detail = '') {
	console.log(`[${jamWib()} WIB] [${kategori}] ${tahap}${detail ? ' — ' + detail : ''}`);
}
function logMentah(tag, data) {
	console.log(`[${jamWib()} WIB] [${tag}] ${typeof data === 'string' ? data : JSON.stringify(data)}`);
}

const BOT_START_TIME = Date.now();
function salamWib() {
	const jam = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', hour12: false }).format(new Date()));
	if (jam >= 4 && jam < 11) return 'Selamat Pagi';
	if (jam >= 11 && jam < 15) return 'Selamat Siang';
	if (jam >= 15 && jam < 18) return 'Selamat Sore';
	return 'Selamat Malam';
}
function uptimeTeks() {
	const d = Math.floor((Date.now() - BOT_START_TIME) / 1000);
	return `${Math.floor(d / 3600)}j ${Math.floor(d % 3600 / 60)}m ${d % 60}d`;
}
function teksMenu(nama, grup) {
	return `*RVO BOT*\n${salamWib()}, *${nama}*\n\n• Role : Member (${grup ? 'Grup' : 'Private'})\n• Uptime : ${uptimeTeks()}\n• Total Fitur : 1\n\n*[ STALKER & PRIVASI ]*\n  ◦ *.rvo* : Buka media sekali lihat`;
}

async function mulai() {
	if (jalan) return;
	jalan = true;
	const authDir = path.join(__dirname, 'auth_wa');
	const { state, saveCreds } = await useMultiFileAuthState(authDir);
	let version;
	try { ({ version } = await fetchLatestBaileysVersion()); } catch (_) { version = [2, 3000, 1059969958]; }
	let loginMode = '1';
	let pairingPhone = '';
	if (!state.creds.registered) {
		console.log('\n=========================================');
		console.log(' RVO BOT - PILIH METODE LOGIN');
		console.log(' 1. Scan QR Code');
		console.log(' 2. Pairing Code (Rekomendasi Panel)');
		console.log('=========================================');
		loginMode = await tanya('Pilih [1/2]: ');
		if (loginMode === '2') pairingPhone = (await tanya('Masukkan nomor WA Bot (contoh 62895xxx): ')).replace(/\D/g, '');
	}
	const pakaiPairing = loginMode === '2';
	sock = makeWASocket({
		version,
		logger: pino({ level: 'silent' }),
		printQRInTerminal: false,
		auth: state,
		browser: ['Ubuntu', 'Chrome', '20.0.04'],
		keepAliveIntervalMs: 25000,
		connectTimeoutMs: 60000,
		defaultQueryTimeoutMs: 60000,
		syncFullHistory: false,
		markOnlineOnConnect: true
	});
	if (!state.creds.registered && loginMode === '2' && pairingPhone) {
		setTimeout(async () => {
			try {
				let code;
				try { code = await sock.requestPairingCode(pairingPhone, 'RYOTAEXD'); }
				catch (_) { code = await sock.requestPairingCode(pairingPhone); }
				const formatted = code?.match(/.{1,4}/g)?.join('-') || code;
				console.log(`\n\x1b[32m[PAIRING CODE]\x1b[0m Kode tertaut kamu: \x1b[1m\x1b[33m${formatted}\x1b[0m\n`);
			} catch (err) { console.error('[PAIRING ERROR]', err.message); }
		}, 3500);
	}
	sock.ev.on('creds.update', saveCreds);
	sock.ev.on('connection.update', (u) => {
		if (u.qr && !pakaiPairing) QRCode.toString(u.qr, { type: 'terminal', small: true }).then((t) => console.log('\n' + t)).catch(() => console.log('\n[QR LINK] ' + u.qr + '\n'));
		if (u.connection === 'open') {
			jalan = false;
			try { rl.close(); } catch (_) {}
			logProses('BOT', '✅ Online', 'Reply media sekali lihat dengan .rvo');
		} else if (u.connection === 'close') {
			jalan = false;
			const kode = u.lastDisconnect?.error?.output?.statusCode;
			if (kode === DisconnectReason.loggedOut) {
				console.log('❌ Sesi logout. Hapus folder auth_wa lalu jalankan ulang.');
			} else {
				console.log(`⚠️ Koneksi terputus (${kode || 'network'}), nyambung ulang 3 detik...`);
				setTimeout(() => mulai().catch((e) => console.error(e)), 3000);
			}
		}
	});
	sock.ev.on('messages.upsert', async ({ messages, type }) => {
		if (!Array.isArray(messages)) return;
		for (const msg of messages) {
			try {
				if (!msg?.message) continue;
				const chat = msg.key.remoteJid || '';
				if (!chat || chat === 'status@broadcast') continue;
				if (type === 'notify' || type === 'append') simpanVo(msg).catch(() => {});
				if (type !== 'notify') continue;
				const isi = bukaVo(msg.message);
				const teks = (isi?.conversation || isi?.extendedTextMessage?.text || isi?.imageMessage?.caption || isi?.videoMessage?.caption || '').trim();
				if (/^[./!]?(menu|fitur|help|bantuan)$/i.test(teks)) {
					logProses('MENU', '[1/1] Request menu masuk', `Dari: ${(msg.key.participant || chat).split('@')[0]} (${chat.endsWith('@g.us') ? 'Grup' : 'PC'})`);
					await sock.sendMessage(chat, { text: teksMenu(msg.pushName || 'Member', chat.endsWith('@g.us')) }, { quoted: msg }).catch(() => {});
					continue;
				}
				if (!/^[./!]?(rvo|readviewonce|buka)$/i.test(teks)) continue;
				const mulaiRvo = Date.now();
				logProses('RVO', '[1/3] Request .rvo masuk', `Dari: ${(msg.key.participant || chat).split('@')[0]}`);
				const ctx = isi?.extendedTextMessage?.contextInfo || isi?.imageMessage?.contextInfo || isi?.videoMessage?.contextInfo || isi?.audioMessage?.contextInfo || {};
				if (!ctx.quotedMessage) {
					await sock.sendMessage(chat, { text: 'Reply foto atau video sekali lihat (*View Once*) dengan perintah *.rvo*' }, { quoted: msg }).catch(() => {});
					continue;
				}
				const dariCache = cacheVo.get(ctx.stanzaId);
				logMentah('RVO', { stanzaId: ctx.stanzaId || '', foundInCache: Boolean(dariCache) });
				if (dariCache?.buf?.length) {
					logProses('RVO', '[2/3] Media dari cache', `${(dariCache.buf.length / 1024).toFixed(1)} KB`);
					await kirimVo(chat, dariCache, msg);
					logProses('RVO', '[3/3] ✅ Selesai', `dalam ${((Date.now() - mulaiRvo) / 1000).toFixed(2)}d`);
					continue;
				}
				const vo = mediaVo(ctx.quotedMessage);
				if (!vo) {
					await sock.sendMessage(chat, { text: 'Pesan yang di-reply bukan foto atau video.' }, { quoted: msg }).catch(() => {});
					continue;
				}
				try {
					const buf = await unduh({
						key: { remoteJid: chat, id: ctx.stanzaId || msg.key.id, participant: ctx.participant },
						message: vo.isi
					});
					if (!buf?.length) throw new Error('Server WhatsApp mengirim file kosong.');
					logProses('RVO', '[2/3] Media terunduh', `${(buf.length / 1024).toFixed(1)} KB`);
					await kirimVo(chat, { jenis: vo.jenis, buf, caption: vo.media.caption || '' }, msg);
					logProses('RVO', '[3/3] ✅ Selesai', `dalam ${((Date.now() - mulaiRvo) / 1000).toFixed(2)}d`);
				} catch (e) {
					logProses('RVO', '❌ Gagal membuka media', e.message);
					await sock.sendMessage(chat, { text: `❌ Gagal membuka media: ${e.message}` }, { quoted: msg }).catch(() => {});
				}
			} catch (_) {}
		}
	});
}

mulai().catch((e) => { console.error(e); process.exit(1); });
