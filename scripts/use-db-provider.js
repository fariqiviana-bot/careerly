const fs = require("fs");
const path = require("path");

const mode = process.argv[2];
if (!["sqlite", "postgresql"].includes(mode)) {
  console.error("Usage: node scripts/use-db-provider.js <sqlite|postgresql>");
  process.exit(1);
}

const rootDir = path.resolve(__dirname, "..");
const prismaDir = path.join(rootDir, "prisma");
const pgSchemaPath = path.join(prismaDir, "schema.postgresql.prisma");
const activeSchemaPath = path.join(prismaDir, "schema.prisma");
const staleMigrationsDir = path.join(prismaDir, "migrations-postgres");
const migrationLockPath = path.join(prismaDir, "migrations", "migration_lock.toml");

if (!fs.existsSync(pgSchemaPath)) {
  console.error("Error: Missing authoritative schema at prisma/schema.postgresql.prisma");
  process.exit(1);
}

if (fs.existsSync(staleMigrationsDir)) {
  console.error("Error: Stale prisma/migrations-postgres/ directory detected. Remove it; prisma/migrations/ is authoritative.");
  process.exit(1);
}

if (mode === "postgresql") {
  if (fs.existsSync(migrationLockPath)) {
    const lockText = fs.readFileSync(migrationLockPath, "utf8");
    if (!/provider\s*=\s*"postgresql"/.test(lockText)) {
      console.error('Error: prisma/migrations/migration_lock.toml must specify provider = "postgresql".');
      process.exit(1);
    }
  }
  fs.copyFileSync(pgSchemaPath, activeSchemaPath);
  console.log("Switched prisma/schema.prisma -> postgresql (with directUrl pooling)");
} else {
  const pg = fs.readFileSync(pgSchemaPath, "utf8");
  const sqlite = pg
    .replace(/provider\s*=\s*"postgresql"/, 'provider = "sqlite"')
    .replace(/\r?\n\s*directUrl\s*=\s*env\("DIRECT_URL"\)/, "");
  fs.writeFileSync(activeSchemaPath, sqlite, "utf8");
  console.log("Switched prisma/schema.prisma -> sqlite");
}
