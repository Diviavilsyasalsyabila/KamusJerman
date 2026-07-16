const mongoose = require("mongoose");

const terjemahanSchema = new mongoose.Schema(
  {
    jerman: { type: String, required: true, index: true, trim: true },
    indonesia: { type: String, required: true, index: true, trim: true },
    jenisKata: { type: String, default: null },
    gender: { type: String, default: null },
    pelafalan: { type: String, default: null },
    gambar: { type: String, default: null }, // URL gambar ilustrasi di MinIO
    contohJerman: { type: String, default: null }, // contoh kalimat (digenerate AI, dicache)
    contohIndonesia: { type: String, default: null }, // terjemahan contoh kalimat
    dibuatPada: { type: Date, default: Date.now },
  },
  { collection: "terjemahan_jerman", versionKey: false }
);
terjemahanSchema.index({ jerman: 1, indonesia: 1 }, { unique: true });

module.exports = mongoose.model("TerjemahanJerman", terjemahanSchema);
