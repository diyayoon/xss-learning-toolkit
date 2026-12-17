# Reflected XSS Lab (LAB 01)

Dokumen teknis untuk Workstream B. Semua klaim di sini mengacu pada kode di
`app.py`, `templates/labs/reflected_target.html`, dan `tests/test_lab.py`.

## 1. Ringkasan

Reflected XSS terjadi ketika server mengembalikan input dari HTTP request ke
HTTP response tanpa output encoding yang sesuai konteks, sehingga browser
memperlakukan input tersebut sebagai markup, bukan teks.

| Elemen | Nilai pada lab ini |
|---|---|
| Source | Query parameter `q` pada HTTP request |
| Sink | Konteks body HTML di dalam `<div id="result">` |
| Vulnerable | `{{ query \| safe }}` (tanpa encoding) |
| Secure | `{{ query }}` (Jinja autoescape) |

## 2. Alur request dan response

~~~text
Browser (halaman /labs/reflected)
  |  app.js membangun URL:
  |  /lab/reflected/target?mode=<mode>&run=<uuid>&q=<input ter-encode>
  v
iframe sandbox="allow-scripts allow-modals"   (tanpa allow-same-origin)
  |  GET /lab/reflected/target
  v
Flask: reflected_target()
  |  mode divalidasi (selain "vulnerable" -> "secure")
  |  q dipotong maksimal 500 karakter
  v
render_isolated_lab("labs/reflected_target.html", mode=..., query=...)
  |  Template memilih jalur render berdasarkan mode
  |  Response diberi header CSP (sandbox, connect-src 'none', dst.)
  v
Browser mem-parse HTML response di dalam iframe
~~~

Parameter `run` hanya dipakai untuk mencocokkan pesan `postMessage` (status
hasil pengujian) dengan pengujian yang sedang berjalan. Parameter ini tidak
memengaruhi rendering input.

## 3. Vulnerable versus Secure

Kedua mode memakai route dan template yang sama, tetapi menjalankan jalur
render yang berbeda:

~~~jinja
{% if mode == 'vulnerable' %}{{ query | safe }}{% else %}{{ query }}{% endif %}
~~~

| | Vulnerable | Secure |
|---|---|---|
| Ekspresi Jinja | `{{ query \| safe }}` | `{{ query }}` |
| Perilaku | Autoescape dimatikan untuk nilai ini | Autoescape Jinja aktif |
| Input `<img src=x onerror=alert(1)>` | Disisipkan mentah ke HTML | Menjadi `&lt;img src=x onerror=alert(1)&gt;` |
| Hasil di browser | Elemen `<img>` dibuat, event `error` memicu handler | Ditampilkan sebagai teks literal |

Bukti dari `curl` (baris 110 pada response):

~~~text
VULNERABLE:  <img src=x onerror=alert(1)>
SECURE:      &lt;img src=x onerror=alert(1)&gt;
~~~

### Konteks lain pada template

Nilai `query` juga dikirim ke blok `<script>` halaman untuk menghitung status
pengujian. Di sana dipakai `{{ query | tojson }}`, yang meng-escape `<`, `>`,
dan `&` menjadi `\u003c`, `\u003e`, `\u0026`. Akibatnya payload seperti
`</script><script>...` tidak dapat menutup tag script dari dalam string
JavaScript. Ini berlaku di kedua mode dan diverifikasi oleh test.

Prinsipnya: encoding harus sesuai konteks tempat nilai ditulis.

| Konteks | Mitigasi yang tepat |
|---|---|
| Body HTML | HTML escaping (Jinja autoescape) |
| String di dalam `<script>` | `tojson` |
| Nilai atribut HTML | Atribut diberi tanda kutip + HTML escaping |
| URL (href/src) | Validasi skema (allowlist) + URL encoding |

## 4. Mengapa Secure Mode benar-benar aman

- Escaping dilakukan di server sebelum HTML dikirim, sehingga browser tidak
  pernah menerima tag dari input pengguna.
- Perbaikannya adalah **menghapus** `| safe`, bukan menambah filter blacklist
  untuk kata seperti `onerror` atau `script`.
- Verifikasi dilakukan pada isi response, bukan pada warna label di UI.

## 5. Isolasi

Mode vulnerable hanya berjalan di dalam dokumen terisolasi. Rincian lengkap
ada di `docs/ISOLATION.md`. Poin yang relevan untuk lab ini:

- iframe memakai `sandbox="allow-scripts allow-modals"` tanpa
  `allow-same-origin`, sehingga dokumen lab memiliki origin opak dan tidak
  dapat membaca DOM atau storage halaman utama.
- Response target membawa CSP `sandbox allow-scripts allow-modals`,
  `default-src 'none'`, `connect-src 'none'`, `form-action 'none'`, dan
  `base-uri 'none'`. Isolasi tetap berlaku walaupun URL target dibuka
  langsung di tab browser.
- Catatan: CSP lab sengaja memakai `script-src 'unsafe-inline'` supaya
  demonstrasi vulnerable dapat berjalan. Aplikasi nyata sebaiknya tidak
  memakai `unsafe-inline`; CSP yang ketat adalah lapisan pertahanan
  tambahan, bukan pengganti output encoding.

## 6. Pengujian

Test otomatis (`pytest -q`, hasil pada branch `main`: **39 passed**). Test
Reflected XSS berada di `tests/test_lab.py`:

| Test | Yang dibuktikan |
|---|---|
| `test_reflected_secure_mode_escapes_markup` | Secure mengembalikan `&lt;strong&gt;`, bukan `<strong>` |
| `test_reflected_vulnerable_mode_reflects_markup_only_in_lab` | Vulnerable mengembalikan markup mentah, dengan CSP sandbox |
| `test_reflected_same_input_differs_by_mode` | Input yang sama menghasilkan response berbeda pada kedua mode |
| `test_reflected_script_context_is_json_escaped_in_both_modes` | Konteks `<script>` ter-escape `tojson` pada kedua mode |
| `test_reflected_input_is_truncated_to_500_chars` | Input dipotong 500 karakter |
| `test_reflected_isolation_headers_apply_to_both_modes` | Header CSP dan `no-store` ada pada kedua mode |
| `test_invalid_mode_defaults_to_secure` | Mode tidak valid jatuh ke Secure |

Pengujian HTTP manual:

~~~bash
P='<img src=x onerror=alert(1)>'
curl -s --get --data-urlencode "q=$P" \
  "http://127.0.0.1:5000/lab/reflected/target?mode=vulnerable" | grep -n -e '<img' -e '&lt;img'
curl -s --get --data-urlencode "q=$P" \
  "http://127.0.0.1:5000/lab/reflected/target?mode=secure" | grep -n -e '<img' -e '&lt;img'
~~~

Checklist pengujian browser (centang setelah dijalankan):

- [x] Vulnerable + tombol "Masukkan input demo aman": status HTML dan JavaScript menunjukkan eksekusi teramati.
- [x] Secure + input yang sama: payload tampil sebagai teks literal, tidak ada eksekusi.
- [x] DevTools Network: response vulnerable memuat `<img ...>` mentah, response secure memuat `&lt;img ...&gt;`.
- [x] DevTools Elements: `#result` pada vulnerable berisi elemen `<img>`, pada secure hanya text node.
- [x] Burp Repeater: mengubah `mode=vulnerable` ke `mode=secure` dengan `q` tetap menghasilkan response berbeda.
- [x] Console tidak menampilkan error kritis di luar pesan CSP yang diharapkan.

## 7. Keterbatasan

- Status "JavaScript berhasil dijalankan" pada panel hanya mendeteksi payload
  yang memanggil `window.reportLabExecution(event)` (tombol demo). Payload
  lain tetap dieksekusi browser, tetapi panel akan menulis bahwa eksekusi
  tidak teramati.
- Lab ini hanya untuk lingkungan lokal. Jangan di-deploy secara publik atau
  dipakai terhadap situs pihak lain.
