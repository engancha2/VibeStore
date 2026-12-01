// Postgres embebido para desarrollo local (no hace falta Docker ni instalar Postgres).
// Uso: npm run db:local  (déjalo abierto en una terminal)
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
import path from "node:path";

const dataDir = path.resolve(".pgdata");
const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "vibestore",
  password: "vibestore",
  port: 5433,
  persistent: true,
  // UTF-8 siempre (en Windows por defecto saldría WIN1252 y fallarían los emojis)
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
});

if (!existsSync(path.join(dataDir, "PG_VERSION"))) {
  console.log("Inicializando Postgres en .pgdata ...");
  await pg.initialise();
}
await pg.start();
try {
  await pg.createDatabase("vibestore");
} catch {
  // ya existe
}
console.log("Postgres listo: postgresql://vibestore:vibestore@localhost:5433/vibestore");

const stop = async () => {
  await pg.stop();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
setInterval(() => {}, 1 << 30);
