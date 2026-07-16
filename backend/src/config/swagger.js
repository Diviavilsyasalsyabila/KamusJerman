const swaggerJsdoc = require("swagger-jsdoc");

const options = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "API KamusJerman — Kamus Indonesia ⇄ Jerman",
      version: "1.0.0",
      description:
        "RESTful API kamus dwibahasa Indonesia–Jerman (10 ribu+ pasangan dari FreeDict/Wiktionary). Gambar ilustrasi kata disimpan di MinIO.",
    },
    servers: [{ url: "/", description: "Server saat ini" }],
    components: {
      schemas: {
        Terjemahan: {
          type: "object",
          properties: {
            _id: { type: "string", example: "6a55319c45dfd58672096c9b" },
            jerman: { type: "string", example: "Haus" },
            indonesia: { type: "string", example: "rumah" },
            jenisKata: { type: "string", nullable: true, example: "n" },
            gender: { type: "string", nullable: true, example: "neut" },
            pelafalan: { type: "string", nullable: true, example: "haʊ̯s" },
            gambar: {
              type: "string",
              nullable: true,
              example: "http://localhost:9000/kamus-jerman/haus-1720900000000.jpg",
            },
            dibuatPada: { type: "string", format: "date-time" },
          },
        },
        Error: {
          type: "object",
          properties: { message: { type: "string" } },
        },
      },
    },
  },
  apis: ["./src/routes/*.js"],
};

module.exports = swaggerJsdoc(options);
