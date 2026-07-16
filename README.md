# KamusJerman — Kamus Indonesia ⇄ Jerman

Aplikasi kamus dwibahasa Indonesia–Jerman: **MongoDB · Express.js (Swagger) · Next.js · MinIO · Docker**

## Arsitektur

```
Browser ──> Next.js (:3000) ──> Express API (:5000) ──> MongoDB (:27017)
                                       └──> MinIO (:9000) [gambar ilustrasi]
```

| Komponen | Teknologi | Port |
|---|---|---|
| Database | MongoDB — db `kamus_jerman`, collection `terjemahan_jerman` (10.432 pasangan) | 27017 |
| RESTful API | Express.js + Swagger UI (`/api-docs`) | 5000 |
| Web FE | Next.js (App Router) | 3000 |
| Object Storage | MinIO — bucket `kamus-jerman` (gambar ilustrasi kata) | 9000 (API), 9001 (console) |

## Cara Menjalankan (Docker — direkomendasikan)

```bash
docker compose up --build
```

Seed 10.432 pasangan terjemahan berjalan otomatis saat container backend pertama kali start.

Setelah semua container berjalan:

- Web: http://localhost:3000
- Swagger UI: http://localhost:5000/api-docs
- MinIO Console: http://localhost:9001 (login: `minioadmin` / `minioadmin123`)

## Cara Menjalankan (tanpa Docker)

Prasyarat: MongoDB & MinIO berjalan lokal, Node.js 20+.

```bash
# Backend
cd backend
npm install
npm run seed     # import pasangan terjemahan (sekali saja)
npm run dev      # http://localhost:5000

# Frontend (terminal lain)
cd frontend
npm install
npm run dev      # http://localhost:3000
```

Konfigurasi ada di `backend/.env` dan `frontend/.env.local`.

## Endpoint API

| Method | Endpoint | Keterangan |
|---|---|---|
| GET | `/api/jerman?cari=&arah=de-id\|id-de&halaman=&limit=` | Cari terjemahan dua arah + paginasi |
| POST | `/api/jerman/{id}/gambar` | Upload gambar ilustrasi kata ke MinIO (multipart, field `gambar`) |

Dokumentasi interaktif lengkap: **http://localhost:5000/api-docs** (Swagger).

## Fitur Web

- Pencarian dua arah: 🇮🇩 Indonesia → Jerman dan 🇩🇪 Jerman → Indonesia
- Artikel **der/die/das** otomatis untuk nomina Jerman
- Jenis kata (nomina/verba/adjektiva) & pelafalan IPA
- Paginasi + skeleton loading

## Struktur Proyek

```
├── backend/            # Express.js API + Swagger + MinIO client
│   ├── src/
│   │   ├── config/     # koneksi DB, MinIO, Swagger
│   │   ├── controllers/
│   │   ├── models/     # skema Mongoose
│   │   ├── routes/     # route + anotasi OpenAPI
│   │   └── seed/       # seed-jerman.js (parser TEI)
│   ├── seed/deu-ind.tei
│   └── Dockerfile
├── frontend/           # Next.js web app
│   ├── app/            # halaman (App Router)
│   └── Dockerfile
└── docker-compose.yml  # MongoDB + MinIO + API + Web
```

## Sumber Data

Kamus [FreeDict deu-ind](https://freedict.org/) v2025.11.23 — dibuat oleh WikDict dari data
[Wiktionary](https://www.wiktionary.org/), lisensi **CC BY-SA 3.0**.
