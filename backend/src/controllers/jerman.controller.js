const path = require("path");
const fs = require("fs");
const fsp = require("fs/promises");
const Terjemahan = require("../models/terjemahan.model");
const { minioClient, publicUrl, BUCKET } = require("../config/minio");

function amanRegex(teks) {
  return String(teks).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// GET /api/jerman?cari=&arah=&halaman=&limit=
exports.cariTerjemahan = async (req, res, next) => {
  try {
    const halaman = Math.max(parseInt(req.query.halaman) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 20, 1), 100);
    const arah = req.query.arah === "id-de" ? "id-de" : "de-id";
    const filter = {};

    if (req.query.cari) {
      const pola = { $regex: `^${amanRegex(req.query.cari.toLowerCase())}`, $options: "i" };
      if (arah === "de-id") filter.jerman = pola;
      else filter.indonesia = pola;
    }

    const total = await Terjemahan.countDocuments(filter);
    const data = await Terjemahan.find(filter)
      .sort(arah === "de-id" ? { jerman: 1 } : { indonesia: 1 })
      .skip((halaman - 1) * limit)
      .limit(limit);

    res.json({ arah, total, halaman, totalHalaman: Math.ceil(total / limit), data });
  } catch (err) {
    next(err);
  }
};

// POST /api/jerman/:id/gambar  (multipart/form-data, field: gambar)
exports.uploadGambar = async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ message: "File 'gambar' wajib diupload" });

    const entri = await Terjemahan.findById(req.params.id);
    if (!entri) return res.status(404).json({ message: "Entri tidak ditemukan" });

    const ext = path.extname(req.file.originalname).toLowerCase() || ".jpg";
    const objectName = `${entri.jerman.replace(/[^a-z0-9]/gi, "-").toLowerCase()}-${Date.now()}${ext}`;

    await minioClient.putObject(BUCKET, objectName, req.file.buffer, req.file.size, {
      "Content-Type": req.file.mimetype,
    });

    entri.gambar = publicUrl(objectName);
    await entri.save();

    res.json(entri);
  } catch (err) {
    next(err);
  }
};

// ==== Ilustrasi kata: Wikipedia dulu, fallback AI (Pollinations), cache disk ====
const DIR_CACHE = path.join(__dirname, "..", "..", "cache-ilustrasi");
const UA = { "User-Agent": "KamusJerman/1.0 (tugas praktikum)" };

// Ambil URL thumbnail artikel Wikipedia (pageimages) untuk sebuah judul
async function ambilGambarWikipedia(judul, bahasa) {
  try {
    const url =
      `https://${bahasa}.wikipedia.org/w/api.php?action=query&format=json&redirects=1` +
      `&prop=pageimages&pithumbsize=256&titles=${encodeURIComponent(judul)}`;
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(15000) });
    if (!r.ok) return null;
    const data = await r.json();
    const pages = data?.query?.pages || {};
    for (const k of Object.keys(pages)) {
      const src = pages[k]?.thumbnail?.source;
      if (src) return src;
    }
    return null;
  } catch {
    return null;
  }
}

// Antrean serial khusus fallback AI: layanan gratis Pollinations hanya
// mengizinkan ~1 request per 15 detik per IP, jadi generate satu per satu.
let antreanGenerate = Promise.resolve();
function antre(fn) {
  const hasil = antreanGenerate.then(fn, fn);
  // jeda 15 detik setelah tiap generate agar tidak kena penalti rate-limit
  antreanGenerate = hasil.catch(() => {}).then(() => jeda(15000));
  return hasil;
}

const jeda = (ms) => new Promise((r) => setTimeout(r, ms));

async function unduhIlustrasi(url, fileTujuan) {
  for (let percobaan = 1; percobaan <= 4; percobaan++) {
    const r = await fetch(url, { signal: AbortSignal.timeout(90000) });
    if (r.ok) {
      const buf = Buffer.from(await r.arrayBuffer());
      await fsp.writeFile(fileTujuan, buf);
      return;
    }
    if (r.status === 429 && percobaan < 4) {
      await jeda(6000 * percobaan); // kena rate-limit: tunggu lalu coba lagi
      continue;
    }
    const e = new Error(`Gagal generate ilustrasi (${r.status})`);
    e.status = 502;
    throw e;
  }
}
// Hindari generate ganda untuk entri yang sama
const sedangDibuat = new Map();

// Siapkan file gambar: Wikipedia Jerman -> Wikipedia Indonesia -> AI
async function siapkanIlustrasi(entri, fileCache) {
  const urlWiki =
    (await ambilGambarWikipedia(entri.jerman, "de")) ||
    (await ambilGambarWikipedia(entri.indonesia, "id"));

  if (urlWiki) {
    const r = await fetch(urlWiki, { headers: UA, signal: AbortSignal.timeout(30000) });
    if (r.ok) {
      await fsp.writeFile(fileCache, Buffer.from(await r.arrayBuffer()));
      return;
    }
  }

  // Tidak ada di Wikipedia: fallback generate AI (antre agar tak kena rate-limit)
  const prompt = `simple colorful flat illustration of "${entri.indonesia}" (${entri.jerman}), white background, no text`;
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=256&height=256&nologo=true&seed=7&model=turbo`;
  await antre(() => unduhIlustrasi(url, fileCache));
}

// GET /api/jerman/:id/ilustrasi
exports.ilustrasiAI = async (req, res, next) => {
  try {
    const entri = await Terjemahan.findById(req.params.id);
    if (!entri) return res.status(404).json({ message: "Entri tidak ditemukan" });

    // Kalau sudah ada gambar upload (MinIO), pakai itu
    if (entri.gambar) return res.redirect(entri.gambar);

    await fsp.mkdir(DIR_CACHE, { recursive: true });
    const fileCache = path.join(DIR_CACHE, `${entri._id}.jpg`);

    if (!fs.existsSync(fileCache)) {
      const id = String(entri._id);
      let janji = sedangDibuat.get(id);
      if (!janji) {
        janji = siapkanIlustrasi(entri, fileCache).finally(() => sedangDibuat.delete(id));
        sedangDibuat.set(id, janji);
      }
      // Tunggu maksimal 5 detik; kalau belum siap (mis. antre generate AI),
      // balas 503 agar koneksi browser tidak tertahan dan klien mencoba lagi.
      const hasil = await Promise.race([
        janji.then(() => "siap").catch(() => "gagal"),
        jeda(5000).then(() => "belum"),
      ]);
      if (hasil === "belum") {
        res.set("Retry-After", "10");
        return res.status(503).json({ message: "Ilustrasi sedang disiapkan, coba lagi sebentar lagi" });
      }
      if (hasil === "gagal") {
        return res.status(502).json({ message: "Gagal menyiapkan ilustrasi" });
      }
    }

    res.set("Cache-Control", "public, max-age=604800, immutable");
    res.sendFile(fileCache);
  } catch (err) {
    next(err);
  }
};

// ==== Detail kata (makna bernomor, kata terkait, sinonim) ====
// GET /api/jerman/:id/detail
exports.detailKata = async (req, res, next) => {
  try {
    const entri = await Terjemahan.findById(req.params.id);
    if (!entri) return res.status(404).json({ message: "Entri tidak ditemukan" });

    const escaped = amanRegex(entri.jerman);

    // Semua makna (sense) untuk kata Jerman yang sama
    const makna = await Terjemahan.find({ jerman: { $regex: `^${escaped}$`, $options: "i" } }).sort({ indonesia: 1 });

    // Kata terkait: kata majemuk/turunan yang diawali kata ini (mis. Haus -> Hausarbeit)
    const terkait = await Terjemahan.aggregate([
      { $match: { jerman: { $regex: `^${escaped}.`, $options: "i" } } },
      { $group: { _id: "$jerman", id: { $first: "$_id" }, indonesia: { $first: "$indonesia" } } },
      { $sort: { _id: 1 } },
      { $limit: 10 },
    ]);

    // Sinonim: kata Jerman lain dengan arti Indonesia yang sama
    const sinonim = await Terjemahan.find({
      indonesia: entri.indonesia,
      jerman: { $not: { $regex: `^${escaped}$`, $options: "i" } },
    }).limit(10);

    res.json({
      entri,
      makna,
      terkait: terkait.map((k) => ({ _id: k.id, jerman: k._id, indonesia: k.indonesia })),
      sinonim,
    });
  } catch (err) {
    next(err);
  }
};

// ==== Contoh kalimat AI (Pollinations text API) dengan cache di database ====
// GET /api/jerman/:id/contoh
exports.contohKalimat = async (req, res, next) => {
  try {
    const entri = await Terjemahan.findById(req.params.id);
    if (!entri) return res.status(404).json({ message: "Entri tidak ditemukan" });

    if (entri.contohJerman && entri.contohIndonesia) {
      return res.json({ de: entri.contohJerman, id: entri.contohIndonesia, sumber: "cache" });
    }

    const prompt =
      `Write one short simple German sentence using the word "${entri.jerman}" ` +
      `(meaning: ${entri.indonesia}), then its Indonesian translation. ` +
      `Reply ONLY with JSON: {"de":"...","id":"..."}`;
    let r;
    for (let percobaan = 1; percobaan <= 3; percobaan++) {
      r = await fetch(`https://text.pollinations.ai/${encodeURIComponent(prompt)}`, {
        signal: AbortSignal.timeout(60000),
      });
      if (r.ok) break;
      if (r.status === 429 && percobaan < 3) {
        await jeda(5000 * percobaan); // kena rate-limit: tunggu lalu coba lagi
        continue;
      }
    }
    if (!r.ok) {
      const e = new Error(`Gagal membuat contoh kalimat (${r.status})`);
      e.status = 502;
      throw e;
    }
    const teks = await r.text();
    const m = teks.match(/\{[\s\S]*?\}/);
    if (!m) {
      const e = new Error("Format respons AI tidak dikenali");
      e.status = 502;
      throw e;
    }
    const json = JSON.parse(m[0]);
    if (!json.de || !json.id) {
      const e = new Error("Respons AI tidak lengkap");
      e.status = 502;
      throw e;
    }

    entri.contohJerman = json.de;
    entri.contohIndonesia = json.id;
    await entri.save();

    res.json({ de: json.de, id: json.id, sumber: "ai" });
  } catch (err) {
    next(err);
  }
};
