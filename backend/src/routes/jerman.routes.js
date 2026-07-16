const router = require("express").Router();
const multer = require("multer");
const ctrl = require("../controllers/jerman.controller");

// Simpan upload di memori, langsung diteruskan ke MinIO (maks 5 MB)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (/^image\/(png|jpe?g|gif|webp)$/.test(file.mimetype)) cb(null, true);
    else cb(new Error("Hanya file gambar (png/jpg/gif/webp) yang diizinkan"));
  },
});

/**
 * @openapi
 * /api/jerman:
 *   get:
 *     summary: Kamus Jerman ⇄ Indonesia (dua arah)
 *     description: Cari terjemahan kata. Gunakan `arah=de-id` untuk Jerman→Indonesia atau `arah=id-de` untuk Indonesia→Jerman.
 *     tags: [Kamus Jerman]
 *     parameters:
 *       - in: query
 *         name: cari
 *         schema: { type: string }
 *         description: Kata yang dicari (awalan, tidak peka kapital)
 *         example: haus
 *       - in: query
 *         name: arah
 *         schema: { type: string, enum: [de-id, id-de], default: de-id }
 *         description: Arah terjemahan
 *       - in: query
 *         name: halaman
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 20, maximum: 100 }
 *     responses:
 *       200:
 *         description: Hasil pencarian terjemahan
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 arah: { type: string, example: de-id }
 *                 total: { type: integer }
 *                 halaman: { type: integer }
 *                 totalHalaman: { type: integer }
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       _id: { type: string }
 *                       jerman: { type: string, example: Haus }
 *                       indonesia: { type: string, example: rumah }
 *                       jenisKata: { type: string, nullable: true, example: n }
 *                       gender: { type: string, nullable: true, example: neut }
 *                       pelafalan: { type: string, nullable: true, example: "haʊ̯s" }
 */
router.get("/", ctrl.cariTerjemahan);

/**
 * @openapi
 * /api/jerman/{id}/gambar:
 *   post:
 *     summary: Upload gambar ilustrasi kata ke MinIO
 *     tags: [Kamus Jerman]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *         description: ID entri terjemahan
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               gambar:
 *                 type: string
 *                 format: binary
 *     responses:
 *       200:
 *         description: Gambar terupload, URL disimpan di entri
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Terjemahan' }
 *       404:
 *         description: Entri tidak ditemukan
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.post("/:id/gambar", upload.single("gambar"), ctrl.uploadGambar);

/**
 * @openapi
 * /api/jerman/{id}/ilustrasi:
 *   get:
 *     summary: Ilustrasi kata (foto Wikipedia, fallback AI; dicache di server)
 *     description: Mengembalikan gambar untuk entri. Prioritas - foto artikel Wikipedia (Jerman lalu Indonesia), fallback gambar AI (Pollinations). Jika entri punya gambar upload (MinIO), akan di-redirect ke sana.
 *     tags: [Kamus Jerman]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *         description: ID entri terjemahan
 *     responses:
 *       200:
 *         description: Gambar ilustrasi (JPEG)
 *         content:
 *           image/jpeg:
 *             schema: { type: string, format: binary }
 *       404:
 *         description: Entri tidak ditemukan
 *       502:
 *         description: Gagal generate ilustrasi dari layanan AI
 */
router.get("/:id/ilustrasi", ctrl.ilustrasiAI);

/**
 * @openapi
 * /api/jerman/{id}/detail:
 *   get:
 *     summary: Detail kata (semua makna, kata terkait, sinonim)
 *     tags: [Kamus Jerman]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Detail lengkap entri
 *       404:
 *         description: Entri tidak ditemukan
 */
router.get("/:id/detail", ctrl.detailKata);

/**
 * @openapi
 * /api/jerman/{id}/contoh:
 *   get:
 *     summary: Contoh kalimat AI (Jerman + terjemahan Indonesia, dicache di database)
 *     tags: [Kamus Jerman]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Contoh kalimat
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 de: { type: string, example: "Das Haus ist groß." }
 *                 id: { type: string, example: "Rumah itu besar." }
 *                 sumber: { type: string, enum: [ai, cache] }
 *       404:
 *         description: Entri tidak ditemukan
 *       502:
 *         description: Gagal generate dari layanan AI
 */
router.get("/:id/contoh", ctrl.contohKalimat);

module.exports = router;
