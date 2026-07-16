export const metadata = {
  title: "KamusJerman — Kamus Indonesia ⇄ Jerman",
  description:
    "Kamus dwibahasa Indonesia–Jerman dengan 10 ribu+ pasangan terjemahan, jenis kata, gender, dan pelafalan IPA",
};

import "./globals.css";

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <body>
        <nav className="navbar">
          <div className="navbar-isi">
            <a href="/" className="logo">
              <span className="logo-ikon">KJ</span>
              Kamus<span className="logo-tipis">Jerman</span>
            </a>
            <div className="nav-tautan" style={{ display: "flex", gap: 8 }}>
              <a href="http://localhost:5000/api-docs" target="_blank" rel="noreferrer">
                Dokumentasi API
              </a>
            </div>
          </div>
        </nav>
        {children}
        <footer className="footer">
          <p>KamusJerman — Kamus Indonesia ⇄ Jerman</p>
          <p className="footer-samar">
            Tugas Praktikum · MongoDB · Express.js · Next.js · MinIO · Docker · Data FreeDict/Wiktionary
          </p>
        </footer>
      </body>
    </html>
  );
}
