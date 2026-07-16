// Mengisi gambar untuk SEMUA entri kamus.
// Fase 1: thumbnail Wikipedia Jerman (batch 50 judul/request) -> simpan URL di field `gambar`
// Fase 2: thumbnail Wikipedia Indonesia untuk yang belum dapat
// Sisanya: dibiarkan null -> digenerate AI on-demand saat dibuka di web
// Jalankan: npm run gambar
require("dotenv").config();
const mongoose = require("mongoose");
const Terjemahan = require("../models/terjemahan.model");

const UA = { "User-Agent": "KamusJerman/1.0 (tugas praktikum)" };
const jeda = (ms) => new Promise((r) => setTimeout(r, ms));

// Ambil thumbnail untuk hingga 50 judul sekaligus dari Wikipedia
async function thumbnailBatch(judulList, bahasa) {
  const hasil = new Map(); // judul asli (lowercase) -> URL thumbnail
  const url =
    `https://${bahasa}.wikipedia.org/w/api.php?action=query&format=json&redirects=1` +
    `&prop=pageimages&pithumbsize=256&titles=${encodeURIComponent(judulList.join("|"))}`;
  try {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30000) });
    if (!r.ok) return hasil;
    const data = await r.json();

    // Petakan judul hasil (setelah normalisasi/redirect) kembali ke judul asli
    const asalDari = new Map();
    for (const n of data?.query?.normalized || []) asalDari.set(n.to, n.from);
    for (const rd of data?.query?.redirects || []) {
      const asal = asalDari.get(rd.from) || rd.from;
      asalDari.set(rd.to, asal);
    }

    for (const p of Object.values(data?.query?.pages || {})) {
      const src = p?.thumbnail?.source;
      if (!src) continue;
      const asal = asalDari.get(p.title) || p.title;
      hasil.set(asal.toLowerCase(), src);
    }
  } catch (e) {
    console.warn(`  Batch gagal (${bahasa}): ${e.message}`);
  }
  return hasil;
}

// Proses satu fase: field = "jerman" | "indonesia", bahasa wiki = "de" | "id"
async function fase(field, bahasa) {
  const entri = await Terjemahan.find({ gambar: null }).select(field).lean();
  const unik = [...new Set(entri.map((e) => e[field]).filter((k) => k && !k.includes("|")))];
  console.log(`\nFase Wikipedia-${bahasa} (${field}): ${unik.length} kata unik`);

  let dapat = 0;
  for (let i = 0; i < unik.length; i += 50) {
    const batch = unik.slice(i, i + 50);
    const peta = await thumbnailBatch(batch, bahasa);

    if (peta.size > 0) {
      const ops = [...peta.entries()].map(([kata, url]) => ({
        updateMany: {
          filter: { [field]: new RegExp(`^${kata.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"), gambar: null },
          update: { $set: { gambar: url } },
        },
      }));
      const hasil = await Terjemahan.bulkWrite(ops, { ordered: false });
      dapat += hasil.modifiedCount;
    }

    process.stdout.write(
      `\r  ${Math.min(i + 50, unik.length)}/${unik.length} kata diproses, ${dapat} entri dapat gambar`
    );
    await jeda(150); // sopan ke API Wikipedia
  }
  console.log();
  return dapat;
}

(async () => {
  const uri = process.env.MONGO_URI || "mongodb://localhost:27017/kamus_jerman";
  await mongoose.connect(uri);
  console.log(`MongoDB terhubung: ${uri}`);

  const total = await Terjemahan.countDocuments();
  const sudah = await Terjemahan.countDocuments({ gambar: { $ne: null } });
  console.log(`Total entri: ${total}, sudah bergambar: ${sudah}`);

  const dariDe = await fase("jerman", "de");
  const dariId = await fase("indonesia", "id");

  const sisa = await Terjemahan.countDocuments({ gambar: null });
  console.log("\n=== SELESAI ===");
  console.log(`Dapat dari Wikipedia Jerman   : ${dariDe} entri`);
  console.log(`Dapat dari Wikipedia Indonesia: ${dariId} entri`);
  console.log(`Sisa tanpa gambar Wikipedia   : ${sisa} entri (akan digenerate AI saat dibuka di web)`);

  await mongoose.disconnect();
})();
