const Minio = require("minio");

const BUCKET = process.env.MINIO_BUCKET || "kamus-jerman";

const minioClient = new Minio.Client({
  endPoint: process.env.MINIO_ENDPOINT || "localhost",
  port: parseInt(process.env.MINIO_PORT || "9000", 10),
  useSSL: process.env.MINIO_USE_SSL === "true",
  accessKey: process.env.MINIO_ACCESS_KEY || "minioadmin",
  secretKey: process.env.MINIO_SECRET_KEY || "minioadmin123",
});

// Pastikan bucket ada & bisa dibaca publik (untuk menampilkan gambar di FE)
async function ensureBucket() {
  try {
    const exists = await minioClient.bucketExists(BUCKET);
    if (!exists) {
      await minioClient.makeBucket(BUCKET);
      console.log(`Bucket MinIO '${BUCKET}' dibuat`);
    }
    const policy = {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Principal: { AWS: ["*"] },
          Action: ["s3:GetObject"],
          Resource: [`arn:aws:s3:::${BUCKET}/*`],
        },
      ],
    };
    await minioClient.setBucketPolicy(BUCKET, JSON.stringify(policy));
    console.log(`MinIO siap (bucket: ${BUCKET})`);
  } catch (err) {
    console.warn(`Peringatan: MinIO belum siap - ${err.message}`);
    console.warn("Upload gambar tidak akan berfungsi sampai MinIO berjalan.");
  }
}

// URL publik objek untuk disimpan di database / ditampilkan FE
function publicUrl(objectName) {
  const base = process.env.MINIO_PUBLIC_URL || "http://localhost:9000";
  return `${base}/${BUCKET}/${objectName}`;
}

module.exports = { minioClient, ensureBucket, publicUrl, BUCKET };
