# Dokumentasi Isolasi Keamanan — XSS Learning Toolkit

Dokumen ini menjelaskan bagaimana lab yang sengaja rentan dipisahkan dari aplikasi utama, apa yang dibuktikan oleh pengujian, dan batasan yang perlu diakui secara jujur.

Pemilik: Workstream C (DOM-based XSS, isolasi, Docker).

---

## 1. Ringkasan

Dua lab (Reflected dan DOM-based) memiliki mode **Vulnerable** yang sengaja tidak aman. Kode rentan itu tidak pernah berjalan di halaman utama. Ia selalu dimuat di dalam `<iframe>` ber-sandbox, dengan response yang membawa Content Security Policy (CSP) ketat, dan seluruh aplikasi hanya dapat diakses dari localhost.

Ada tiga lapis isolasi:

| Lapis | Mekanisme | Mencegah |
|---|---|---|
| 1. Browser: sandbox iframe | `sandbox="allow-scripts allow-modals"` tanpa `allow-same-origin` | Frame mengakses DOM, cookie, dan storage halaman utama |
| 2. Browser: CSP pada response lab | `default-src 'none'`, `connect-src 'none'`, `form-action 'none'`, `base-uri 'none'`, `sandbox ...` | Request keluar, submit form, pengubahan base URL |
| 3. Host: container dan jaringan | Bind `127.0.0.1`, non-root, read-only, `cap_drop: ALL`, `no-new-privileges` | Akses dari jaringan lain, eskalasi privilege di container |

---

## 2. Arsitektur isolasi

```
Browser
 ├─ Halaman utama (origin http://127.0.0.1:5000)
 │    /  /learn  /labs  /mitigation  /labs/reflected  /labs/dom
 │    CSP: script-src 'self' (tanpa 'unsafe-inline')
 │    └─ <iframe sandbox="allow-scripts allow-modals">
 │         └─ Dokumen lab (origin "null", opaque)
 │              /lab/reflected/target?mode=...&q=...
 │              /lab/dom/target?mode=...&run=...#...
```

Halaman utama dan dokumen lab berasal dari server yang sama, tetapi karena sandbox tanpa `allow-same-origin`, browser memperlakukan dokumen lab sebagai origin `null` yang terpisah dari halaman utama.

---

## 3. Lapis 1 — Sandbox iframe

Atribut pada `templates/lab_detail.html`:

```html
<iframe sandbox="allow-scripts allow-modals" referrerpolicy="no-referrer" ...>
```

| Token | Dipakai? | Alasan |
|---|---|---|
| `allow-scripts` | Ya | Dibutuhkan agar demo XSS dapat berjalan. |
| `allow-modals` | Ya | Agar `alert()` buatan pengguna tetap tampil. Demo bawaan kini memakai indikator status, jadi token ini bisa dihapus bila ingin memperketat. |
| `allow-same-origin` | **Tidak** | Inti isolasi. Tanpanya frame menjadi origin `null`. |
| `allow-top-navigation` | Tidak | Frame tidak boleh mengalihkan halaman utama. |
| `allow-popups`, `allow-forms` | Tidak | Mencegah membuka jendela baru dan submit form. |

**Kenapa `allow-same-origin` tidak boleh ditambahkan.** Kombinasi `allow-scripts` dan `allow-same-origin` pada dokumen yang se-origin dengan induknya memungkinkan skrip di dalam frame menghapus atribut sandbox-nya sendiri. Tanpa `allow-same-origin`, skrip di frame tidak dapat membaca `parent.document`, cookie, maupun `localStorage` halaman utama.

---

## 4. Lapis 2 — CSP pada dokumen lab

Dikirim oleh `render_isolated_lab()` di `app.py`:

```
default-src 'none';
script-src 'unsafe-inline';
style-src 'unsafe-inline';
img-src data:;
connect-src 'none';
form-action 'none';
base-uri 'none';
frame-ancestors 'self';
sandbox allow-scripts allow-modals
```

| Direktif | Fungsi |
|---|---|
| `default-src 'none'` | Semua jenis resource diblokir kecuali yang diizinkan eksplisit di bawah. |
| `script-src 'unsafe-inline'` | Mengizinkan skrip inline dan event handler (`onerror`) agar demo berjalan. Tidak mengizinkan skrip dari host mana pun. |
| `style-src 'unsafe-inline'` | Mengizinkan `<style>` inline pada dokumen lab. |
| `img-src data:` | Hanya gambar `data:`. Gambar dari server atau internet diblokir. |
| `connect-src 'none'` | Memblokir `fetch`, `XMLHttpRequest`, WebSocket, dan `sendBeacon`. |
| `form-action 'none'` | Memblokir pengiriman form ke mana pun. |
| `base-uri 'none'` | Mencegah `<base>` mengubah URL dasar. |
| `frame-ancestors 'self'` | Dokumen lab hanya boleh di-frame oleh origin yang sama (aplikasi ini). |
| `sandbox allow-scripts allow-modals` | Menerapkan sandbox dari sisi server. Dokumen tetap ber-sandbox walau dibuka langsung di tab (bukan lewat iframe). |

Header tambahan pada response lab: `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`.

**Halaman utama** memakai CSP terpisah (`render_page()`): `script-src 'self' https://cdn.tailwindcss.com` tanpa `'unsafe-inline'`, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'self'`. Halaman utama memuat Tailwind dari CDN, sehingga membutuhkan koneksi internet.

---

## 5. Lapis 3 — Docker dan host

`Dockerfile`:
- Image `python:3.12-slim`.
- Proses berjalan sebagai user non-root `appuser` (shell `nologin`).

`compose.yaml`:

| Pengaturan | Efek |
|---|---|
| `ports: "127.0.0.1:5000:5000"` | Hanya dapat diakses dari mesin yang sama, tidak dari jaringan. |
| `read_only: true` + `tmpfs: /tmp` | Filesystem container tidak dapat ditulis selain `/tmp`. |
| `cap_drop: [ALL]` | Semua Linux capability dibuang. |
| `security_opt: no-new-privileges:true` | Proses tidak dapat menaikkan privilege. |
| `healthcheck` | Docker memeriksa bahwa aplikasi benar-benar merespons. |

Aplikasi di dalam container mendengarkan `0.0.0.0` (variabel `APP_HOST`), tetapi hanya dipublikasikan ke `127.0.0.1` di host. Di luar Docker, aplikasi default ke `127.0.0.1` dan `debug=False`.

**Catatan perubahan.** Konfigurasi awal memakai `networks: isolated-lab: internal: true`. Jaringan `internal` membuat port yang dipublikasikan tidak dapat dijangkau dari host, sehingga situs tidak bisa dibuka walau container sehat. Bagian itu dihapus. Konsekuensinya dijelaskan di bagian Batasan.

---

## 6. Hasil pengujian

### 6.1 Otomatis (pytest) — 34 tes lolos

```
python -m pytest -v
```

| File | Yang dibuktikan |
|---|---|
| `tests/test_dom.py` | Halaman Vulnerable hanya memuat `output.innerHTML = input`. Halaman Secure hanya memuat `output.textContent = input` dan tidak mengandung kata `innerHTML`. Mode tidak valid jatuh ke Secure. Kedua mode mendengarkan `hashchange`. Payload contoh memakai atribut `onerror` bertanda kutip. |
| `tests/test_isolation.py` | Keempat target lab (Reflected dan DOM, dua mode) memiliki sandbox tanpa `allow-same-origin`, `connect-src 'none'`, `form-action 'none'`, `base-uri 'none'`, `frame-ancestors 'self'`, `no-store`. Tidak ada resource eksternal pada halaman target. Atribut sandbox iframe persis `allow-scripts allow-modals`. Halaman utama tanpa `'unsafe-inline'` pada `script-src`. Compose bind ke `127.0.0.1` dengan privilege minimum dan tanpa `internal: true`. Dockerfile non-root. |
| `tests/test_lab.py` | Tes bawaan Workstream A dan B (navigasi, escaping Reflected, sandbox). |

Batas tes otomatis: pytest membaca isi file dan header. Pytest tidak menjalankan JavaScript, sehingga perilaku di browser diuji manual (6.2).

### 6.2 Manual (browser dan Docker)

Dilaporkan oleh anggota Workstream C. Lampirkan tangkapan layar untuk setiap baris.

| No. | Pengujian | Hasil yang diharapkan | Status |
|---|---|---|---|
| 1 | Mode Vulnerable, "Insert safe demo input" (`<img src=x onerror="window.reportLabExecution(event)">`) | Indikator berubah menjadi "Event error pada image teramati. JavaScript berhasil dijalankan." (kode dari input tereksekusi) | Lolos |
| 2 | Mode Secure, input yang sama | Tampil sebagai teks; indikator menyatakan input ditampilkan sebagai teks | Lolos |
| 3 | Mode Vulnerable, input `<b>halo</b>`, klik Run | Tampil tebal tanpa berganti mode | Lolos |
| 4 | Mode Vulnerable, input `<script>alert(1)</script>` | Tidak ada `alert` dan tidak ada event teramati (skrip via `innerHTML` tidak dieksekusi) | Lolos |
| 5 | Console, konteks frame: `fetch("https://example.com")` | Diblokir CSP `connect-src 'none'` | Lolos |
| 6 | Console, konteks frame: `parent.document.title` | `SecurityError` | Lolos |
| 7 | `docker compose up --build`, buka `127.0.0.1:5000` | Halaman terbuka, container `(healthy)` | Lolos |

`<script>` yang disisipkan lewat `innerHTML` tidak dieksekusi karena spesifikasi HTML menandainya sebagai non-eksekusi. Itu sebabnya payload demo memakai `<img onerror>`.

---

## 7. Batasan dan klaim yang jujur

1. **Isolasi dari data keluar bergantung pada browser, bukan jaringan container.** Setelah `internal: true` dihapus, container secara teknis dapat membuat koneksi keluar. Aplikasi tidak melakukannya, dan pencegahan data keluar dari lab dilakukan CSP (`connect-src 'none'`, `form-action 'none'`) serta sandbox di browser. Klaim yang tepat adalah isolasi tingkat browser ditambah hardening container, bukan pemblokiran jaringan di level container.
2. **CSP tidak mengendalikan navigasi frame itu sendiri.** Skrip di lab Vulnerable secara teori masih dapat mengubah `location` frame-nya sendiri ke alamat lain. Risiko ini ditekan karena lab hanya berisi data dummy, tanpa cookie, sesi, atau kredensial, dan sandbox memblokir navigasi ke halaman utama. Perilaku ini belum diuji secara khusus.
3. **Mode Secure tidak bergantung pada CSP.** Dokumen lab Secure tetap membawa `script-src 'unsafe-inline'` karena skripnya inline. Perlindungannya berasal dari `textContent` (DOM) dan autoescaping Jinja (Reflected). CSP hanya lapisan tambahan.
4. **Cakupan mitigasi sempit.** Secure DOM menangani konteks teks. Konteks lain (atribut HTML, JavaScript, URL) membutuhkan encoding yang berbeda dan hanya dibahas di materi, tidak didemokan.
5. **Server pengembangan Flask.** Log menampilkan peringatan server pengembangan. Ini wajar untuk lab lokal, bukan untuk deployment publik.
6. **Dokumen lab dapat dibuka langsung di tab** (`/lab/dom/target?...`). Header `sandbox` pada CSP tetap berlaku sehingga origin-nya tetap `null`, tetapi lab tidak boleh dipublikasikan ke jaringan.
7. **Ketergantungan internet.** Halaman utama memuat Tailwind dari `cdn.tailwindcss.com`. Tanpa internet, tampilan utama tidak terformat; dokumen lab tidak terpengaruh karena memakai CSS inline.
8. **Ada satu saluran frame ke halaman utama: `postMessage`.** Dokumen lab mengirim status (rendered, execution, loaded) ke induknya dengan `postMessage(..., "*")`. Halaman utama memeriksa `event.source`, `event.origin === "null"`, nama channel, `runId`, dan mode sebelum memakai pesan, dan hanya memperbarui teks status. Pada mode Vulnerable, skrip dari input dapat mengirim pesan palsu ke saluran yang sama, sehingga isinya diperlakukan sebagai tidak tepercaya dan tidak boleh dipakai untuk apa pun selain tampilan status.
9. **Tidak ada fitur menyerang pihak lain.** Aplikasi tidak memiliki scanner atau fitur request ke situs eksternal. Input lab dibatasi 500 karakter.

---

## 8. Cara memverifikasi ulang

```bash
# otomatis
python -m pytest -v

# Docker
docker compose up --build -d
docker ps                      # status harus (healthy)
docker compose down
```

Manual di Chrome pada `http://127.0.0.1:5000/labs/dom`:
1. F12, tab Console, ubah dropdown `top` ke frame `target`.
2. `parent.document.title` harus menghasilkan `SecurityError`.
3. `fetch("https://example.com")` harus diblokir dengan pesan CSP.
