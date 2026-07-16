// Seed kamus Jerman <-> Indonesia dari file TEI FreeDict (deu-ind)
// Sumber: FreeDict/WikDict (CC BY-SA 3.0), data dari Wiktionary
// Jalankan: npm run seed:jerman
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const Terjemahan = require("../models/terjemahan.model");

const TEI_PATH = path.join(__dirname, "..", "..", "seed", "deu-ind.tei");

function ambilTag(blok, tag) {
  const m = blok.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
  return m ? m[1].trim() : null;
}

function bersihkanXML(teks) {
  return teks
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .trim();
}

(async () => {
  const uri = process.env.MONGO_URI || "mongodb://localhost:27017/kamus_jerman";
  await mongoose.connect(uri);
  console.log(`MongoDB terhubung: ${uri}`);

  const jumlahSekarang = await Terjemahan.estimatedDocumentCount();
  if (jumlahSekarang > 0 && !process.argv.includes("--paksa")) {
    console.log(`Collection sudah berisi ${jumlahSekarang} terjemahan, seed dilewati. (gunakan --paksa untuk import ulang)`);
    await mongoose.disconnect();
    return;
  }

  const xml = fs.readFileSync(TEI_PATH, "utf8");

  // Pecah per <entry>...</entry>
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  console.log(`Total entry TEI: ${entries.length}`);

  const pasangan = [];
  for (const entry of entries) {
    const jerman = ambilTag(entry, "orth");
    if (!jerman) continue;

    const pelafalan = ambilTag(entry, "pron");
    const jenisKata = ambilTag(entry, "pos");
    const gender = ambilTag(entry, "gen");

    // Semua terjemahan Indonesia dalam entry ini
    const quotes = [...entry.matchAll(/<cit type="trans"[^>]*>[\s\S]*?<quote>([\s\S]*?)<\/quote>/g)];
    for (const q of quotes) {
      const indonesia = bersihkanXML(q[1]);
      if (!indonesia) continue;
      pasangan.push({
        jerman: bersihkanXML(jerman),
        indonesia,
        jenisKata,
        gender,
        pelafalan,
      });
    }
  }

  console.log(`Total pasangan terjemahan: ${pasangan.length}`);

  // Kosongkan collection lalu import ulang
  await Terjemahan.deleteMany({});

  const BATCH = 2000;
  let total = 0;
  for (let i = 0; i < pasangan.length; i += BATCH) {
    const batch = pasangan.slice(i, i + BATCH);
    await Terjemahan.insertMany(batch, { ordered: false }).catch((e) => {
      if (e.code !== 11000) throw e; // abaikan duplikat persis
    });
    total += batch.length;
    console.log(`Terimport: ${Math.min(total, pasangan.length)}/${pasangan.length}`);
  }

  const jumlah = await Terjemahan.countDocuments();
  console.log("=== SELESAI ===");
  console.log(`Collection: terjemahan_jerman — ${jumlah} dokumen`);
  console.log("Contoh Jerman -> Indonesia ('Haus'):");
  console.log(await Terjemahan.find({ jerman: /^haus$/i }).lean());
  console.log("Contoh Indonesia -> Jerman ('rumah'):");
  console.log(await Terjemahan.find({ indonesia: /^rumah$/i }).limit(5).lean());

  await mongoose.disconnect();
})();
