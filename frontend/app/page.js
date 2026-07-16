"use client";
import { useEffect, useState, useCallback } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

const ARTIKEL = { masc: "der", fem: "die", neut: "das" };
const JENIS = { n: "nomina", v: "verba", adj: "adjektiva", adv: "adverbia", pn: "pronomina", suffix: "sufiks" };

// ==== Text-to-Speech (Web Speech API bawaan browser, gratis) ====
function ucapkan(teks, lang, saatSelesai) {
  if (typeof window === "undefined" || !window.speechSynthesis) return false;
  window.speechSynthesis.cancel(); // hentikan ucapan sebelumnya
  const u = new SpeechSynthesisUtterance(teks);
  u.lang = lang;
  u.rate = 0.9; // sedikit lebih lambat agar jelas untuk belajar
  const suara = window.speechSynthesis
    .getVoices()
    .find((v) => v.lang.replace("_", "-").toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
  if (suara) u.voice = suara;
  u.onend = () => saatSelesai && saatSelesai();
  u.onerror = () => saatSelesai && saatSelesai();
  window.speechSynthesis.speak(u);
  return true;
}

// Tombol pengucap: 🔊 untuk mulai, ⏹ untuk berhenti
function TombolSuara({ teks, lang, kecil, judul }) {
  const [bicara, setBicara] = useState(false);

  useEffect(() => {
    // muat daftar suara lebih awal (di beberapa browser async)
    if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.getVoices();
    return () => window.speechSynthesis?.cancel();
  }, []);

  function klik(e) {
    e.stopPropagation(); // jangan buka modal detail
    if (bicara) {
      window.speechSynthesis?.cancel();
      setBicara(false);
      return;
    }
    if (ucapkan(teks, lang, () => setBicara(false))) setBicara(true);
  }

  return (
    <button
      type="button"
      className={`tombol-suara ${kecil ? "tombol-suara-kecil" : ""} ${bicara ? "berbicara" : ""}`}
      onClick={klik}
      title={judul || "Dengarkan pengucapan"}
      aria-label={judul || "Dengarkan pengucapan"}
    >
      {bicara ? "⏹" : "🔊"}
    </button>
  );
}

// Gambar ilustrasi AI per kata, disajikan & dicache oleh backend
// (backend generate via Pollinations.ai lalu simpan di disk).
function GambarKata({ t, besar }) {
  const [gagal, setGagal] = useState(false);
  const [siap, setSiap] = useState(false);
  const [versi, setVersi] = useState(0); // untuk retry

  function saatError() {
    if (versi < 5) {
      // ilustrasi mungkin masih disiapkan backend (antre AI): coba lagi berkala
      setTimeout(() => setVersi((v) => v + 1), 7000 * (versi + 1));
    } else {
      setGagal(true);
    }
  }

  const kelas = besar ? "gambar-kata gambar-kata-besar" : "gambar-kata";
  if (gagal) return <span className={`${kelas} gambar-kata-fallback`}>🖼️</span>;
  return (
    <span className={`${kelas} ${siap ? "" : "gambar-kata-memuat"}`}>
      <img
        key={versi}
        src={`${API}/api/jerman/${t._id}/ilustrasi?v=2${versi ? `&coba=${versi}` : ""}`}
        alt={`Ilustrasi ${t.indonesia}`}
        title={`Ilustrasi (Wikipedia/AI): ${t.indonesia} / ${t.jerman}`}
        loading="lazy"
        onLoad={() => setSiap(true)}
        onError={saatError}
      />
    </span>
  );
}

// Contoh kalimat AI (Jerman + Indonesia), digenerate saat detail dibuka
function ContohKalimat({ id }) {
  const [contoh, setContoh] = useState(null);
  const [galat, setGalat] = useState(false);

  useEffect(() => {
    let batal = false;
    setContoh(null);
    setGalat(false);
    fetch(`${API}/api/jerman/${id}/contoh`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => !batal && setContoh(d))
      .catch(() => !batal && setGalat(true));
    return () => {
      batal = true;
    };
  }, [id]);

  if (galat) return <p className="contoh-galat">Gagal membuat contoh kalimat. Coba buka lagi.</p>;
  if (!contoh) return <p className="contoh-memuat">✨ AI sedang membuat contoh kalimat...</p>;
  return (
    <blockquote className="contoh-kalimat">
      <p className="contoh-de">
        🇩🇪 {contoh.de}
        <TombolSuara teks={contoh.de} lang="de-DE" kecil judul="Dengarkan kalimat Jerman" />
      </p>
      <p className="contoh-id">
        🇮🇩 {contoh.id}
        <TombolSuara teks={contoh.id} lang="id-ID" kecil judul="Dengarkan kalimat Indonesia" />
      </p>
    </blockquote>
  );
}

// Modal detail kata: makna bernomor, contoh kalimat, kata terkait, sinonim
function DetailKata({ id, tutup, pilihKata }) {
  const [detail, setDetail] = useState(null);
  const [galat, setGalat] = useState(null);

  useEffect(() => {
    let batal = false;
    setDetail(null);
    setGalat(null);
    fetch(`${API}/api/jerman/${id}/detail`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Gagal memuat detail"))))
      .then((d) => !batal && setDetail(d))
      .catch((e) => !batal && setGalat(e.message));
    return () => {
      batal = true;
    };
  }, [id]);

  useEffect(() => {
    const handler = (e) => e.key === "Escape" && tutup();
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [tutup]);

  const e = detail?.entri;

  return (
    <div className="detail-latar" onClick={tutup} role="dialog" aria-modal="true">
      <div className="detail-kartu" onClick={(ev) => ev.stopPropagation()}>
        <button className="detail-tutup" onClick={tutup} aria-label="Tutup">
          ✕
        </button>

        {galat && <p className="error">{galat}</p>}
        {!detail && !galat && <div className="skeleton" style={{ height: 180 }} />}

        {e && (
          <>
            <div className="detail-kepala">
              <GambarKata t={e} besar />
              <div>
                <h2 className="detail-kata">
                  {e.jenisKata === "n" && ARTIKEL[e.gender] ? (
                    <span className="artikel-jerman">{ARTIKEL[e.gender]} </span>
                  ) : null}
                  {e.jerman}
                  <TombolSuara
                    teks={e.jenisKata === "n" && ARTIKEL[e.gender] ? `${ARTIKEL[e.gender]} ${e.jerman}` : e.jerman}
                    lang="de-DE"
                    judul="Dengarkan kata Jerman"
                  />
                </h2>
                <div className="detail-chips">
                  {e.jenisKata && <span className="chip-info">{JENIS[e.jenisKata] || e.jenisKata}</span>}
                  {e.pelafalan && <span className="chip-info chip-ipa">[{e.pelafalan}]</span>}
                </div>
              </div>
            </div>

            <h3 className="detail-judul">Makna</h3>
            <ol className="detail-makna">
              {detail.makna.map((m) => (
                <li key={m._id}>{m.indonesia}</li>
              ))}
            </ol>

            <h3 className="detail-judul">Contoh kalimat ✨</h3>
            <ContohKalimat id={e._id} />

            {detail.terkait.length > 0 && (
              <>
                <h3 className="detail-judul">Kata terkait</h3>
                <div className="detail-daftar-chip">
                  {detail.terkait.map((k) => (
                    <button key={k._id} className="chip-kata" onClick={() => pilihKata(k._id)} title={k.indonesia}>
                      {k.jerman}
                    </button>
                  ))}
                </div>
              </>
            )}

            {detail.sinonim.length > 0 && (
              <>
                <h3 className="detail-judul">Kata Jerman lain untuk “{e.indonesia}”</h3>
                <div className="detail-daftar-chip">
                  {detail.sinonim.map((k) => (
                    <button key={k._id} className="chip-kata" onClick={() => pilihKata(k._id)}>
                      {k.jerman}
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function IkonCari() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

export default function KamusJerman() {
  const [arah, setArah] = useState("id-de");
  const [cari, setCari] = useState("");
  const [halaman, setHalaman] = useState(1);
  const [hasil, setHasil] = useState(null);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState(null);
  const [idDetail, setIdDetail] = useState(null);

  const muatData = useCallback(async (teksCari, arahSekarang, hal) => {
    setMemuat(true);
    setGalat(null);
    try {
      const params = new URLSearchParams({ arah: arahSekarang, halaman: hal, limit: 20 });
      if (teksCari) params.set("cari", teksCari);
      const res = await fetch(`${API}/api/jerman?${params}`);
      if (!res.ok) throw new Error(`API error ${res.status}`);
      setHasil(await res.json());
    } catch (e) {
      setGalat(`Gagal memuat data: ${e.message}. Pastikan API berjalan di ${API}`);
    } finally {
      setMemuat(false);
    }
  }, []);

  useEffect(() => {
    muatData(cari, arah, halaman);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arah, halaman]);

  function submitCari(e) {
    e.preventDefault();
    setHalaman(1);
    muatData(cari, arah, 1);
  }

  function gantiArah(arahBaru) {
    if (arahBaru === arah) return;
    setArah(arahBaru);
    setCari("");
    setHalaman(1);
  }

  const dariIndonesia = arah === "id-de";

  function kataJerman(t) {
    const artikel = t.jenisKata === "n" && ARTIKEL[t.gender] ? `${ARTIKEL[t.gender]} ` : "";
    return (
      <>
        {artikel && <span className="artikel-jerman">{artikel}</span>}
        {t.jerman}
        <TombolSuara teks={`${artikel}${t.jerman}`} lang="de-DE" kecil judul="Dengarkan kata Jerman" />
      </>
    );
  }

  return (
    <>
      <section className="hero">
        <span className="hero-label">🇮🇩 ⇄ 🇩🇪 Kamus Dwibahasa</span>
        <h1>Kamus Indonesia — Jerman</h1>
        <p>
          {hasil ? `${hasil.total.toLocaleString("id-ID")} pasangan terjemahan` : "Memuat..."} dari
          Wiktionary/FreeDict — lengkap dengan jenis kata, gender, dan pelafalan.
        </p>

        <div className="toggle-arah" role="tablist" aria-label="Arah terjemahan">
          <button
            type="button"
            className={dariIndonesia ? "aktif" : ""}
            onClick={() => gantiArah("id-de")}
          >
            🇮🇩 Indonesia → Jerman 🇩🇪
          </button>
          <button
            type="button"
            className={!dariIndonesia ? "aktif" : ""}
            onClick={() => gantiArah("de-id")}
          >
            🇩🇪 Jerman → Indonesia 🇮🇩
          </button>
        </div>

        <form className="cari-pill" onSubmit={submitCari}>
          <IkonCari />
          <input
            className="cari-input"
            placeholder={dariIndonesia ? "Cari kata Indonesia... (contoh: rumah)" : "Deutsches Wort suchen... (contoh: Haus)"}
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            aria-label="Cari terjemahan"
          />
          <button className="tombol" type="submit" disabled={memuat}>
            Cari
          </button>
        </form>
      </section>

      <main className="konten">
        <div className="baris-info">
          <p className="info">
            {memuat ? (
              "Mencari terjemahan..."
            ) : hasil ? (
              <>
                Menampilkan <b>{hasil.data.length}</b> dari{" "}
                <b>{hasil.total.toLocaleString("id-ID")}</b> terjemahan
              </>
            ) : (
              ""
            )}
          </p>
        </div>

        {galat && <p className="error">{galat}</p>}

        {memuat ? (
          <ul className="daftar-terjemahan">
            {Array.from({ length: 8 }).map((_, i) => (
              <li key={i} className="skeleton" style={{ height: 64 }} />
            ))}
          </ul>
        ) : (
          hasil && (
            <>
              {hasil.data.length === 0 ? (
                <div className="kosong">
                  Tidak ada terjemahan yang cocok untuk kata tersebut. Coba kata lain.
                </div>
              ) : (
                <ul className="daftar-terjemahan">
                  {hasil.data.map((t) => (
                    <li
                      key={t._id}
                      className="baris-terjemahan baris-klik"
                      onClick={() => setIdDetail(t._id)}
                      title="Klik untuk detail kata"
                    >
                      <GambarKata t={t} />
                      <span className="bendera">{dariIndonesia ? "🇮🇩" : "🇩🇪"}</span>
                      <span className="kata-sumber">
                        {dariIndonesia ? t.indonesia : kataJerman(t)}
                      </span>
                      <span className="arah-panah">→</span>
                      <span className="bendera">{dariIndonesia ? "🇩🇪" : "🇮🇩"}</span>
                      <span className="kata-target">
                        {dariIndonesia ? kataJerman(t) : t.indonesia}
                      </span>
                      <span className="chips-kanan">
                        {t.jenisKata && <span className="chip-info">{JENIS[t.jenisKata] || t.jenisKata}</span>}
                        {t.pelafalan && <span className="chip-info chip-ipa">[{t.pelafalan}]</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="paginasi">
                <button
                  className="tombol tombol-putih"
                  disabled={halaman <= 1 || memuat}
                  onClick={() => setHalaman((h) => h - 1)}
                >
                  ← Sebelumnya
                </button>
                <span>
                  {hasil.halaman} / {Math.max(hasil.totalHalaman, 1).toLocaleString("id-ID")}
                </span>
                <button
                  className="tombol tombol-putih"
                  disabled={halaman >= hasil.totalHalaman || memuat}
                  onClick={() => setHalaman((h) => h + 1)}
                >
                  Berikutnya →
                </button>
              </div>
            </>
          )
        )}
      </main>

      {idDetail && <DetailKata id={idDetail} tutup={() => setIdDetail(null)} pilihKata={(id) => setIdDetail(id)} />}
    </>
  );
}
