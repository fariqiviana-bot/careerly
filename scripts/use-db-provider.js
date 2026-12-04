const fs = require("fs");
const mode = process.argv[2];
if (!["sqlite", "postgresql"].includes(mode)) {
  console.error("Usage: node scripts/use-db-provider.js <sqlite|postgresql>");
  process.exit(1);
}
if (mode === "postgresql") {
  fs.copyFileSync("prisma/schema.postgresql.prisma", "prisma/schema.prisma");
  console.log("Switched prisma/schema.prisma -> postgresql (with directUrl pooling)");
} else {
  const pg = fs.readFileSync("prisma/schema.postgresql.prisma", "utf8");
  const sqlite = pg
    .replace(/provider\s*=\s*"postgresql"/, 'provider = "sqlite"')
    .replace(/\r?\n\s*directUrl\s*=\s*env\("DIRECT_URL"\)/, "");
  fs.writeFileSync("prisma/schema.prisma", sqlite, "utf8");
  console.log("Switched prisma/schema.prisma -> sqlite");
}
