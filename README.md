# RVO Bot

Bot WhatsApp satu fitur: membuka media sekali lihat (view once) foto, video, dan voice note. Reply media sekali lihat dengan `.rvo`, bot mengirim ulang medianya sebagai media biasa. Ketik `.menu` untuk melihat menu.

## Cara pasang (Termux)

```bash
pkg install nodejs git -y
git clone https://github.com/RyotaXD/rvo
cd rvo
npm install --legacy-peer-deps
node NewRvo.cjs
```

## Login

Pilih metode saat pertama jalan:

- `1` Scan QR Code
- `2` Pairing Code, lalu masukkan nomor WhatsApp format `628xxx`

Sesi tersimpan di folder `auth_wa`. Jangan bagikan folder itu ke siapa pun, isinya kunci login nomor kamu.

## Catatan

- Bot harus online saat media sekali lihat masuk, medianya disimpan di cache saat diterima.
- Media yang masuk sebelum bot online bisa gagal dibuka.
- Jangan jalankan sesi yang sama di dua tempat, koneksinya akan rebutan (kode 440).
- Kalau kena `rate-overlimit`, berhenti mencoba 30-60 menit, lalu coba sekali.
