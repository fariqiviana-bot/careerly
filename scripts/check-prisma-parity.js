const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const SCALAR_TYPES = new Set([
  "String",
  "Int",
  "BigInt",
  "Float",
  "Decimal",
  "Boolean",
  "DateTime",
  "Json",
  "Bytes",
]);

function normalizeLineEndings(text) {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

function stripDatasourceBlock(schemaText) {
  const normalized = normalizeLineEndings(schemaText);
  const match = normalized.match(/datasource\s+db\s*\{[\s\S]*?\}/);
  if (!match) {
    return { datasource: null, body: normalized };
  }
  const datasource = match[0];
  const body = (normalized.slice(0, match.index) + normalized.slice(match.index + datasource.length))
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .trim();
  return { datasource, body };
}

function parsePrismaSchema(schemaText) {
  const normalized = normalizeLineEndings(schemaText);
  const enumNames = new Set();
  const enumRegex = /^\s*enum\s+([A-Za-z_][A-Za-z0-9_]*)\s*\{/gm;
  let enumMatch;
  while ((enumMatch = enumRegex.exec(normalized)) !== null) {
    enumNames.add(enumMatch[1]);
  }

  const models = [];
  const modelRegex = /model\s+([A-Za-z_][A-Za-z0-9_]*)\s*\{([\s\S]*?)\n\}/g;
  let modelMatch;
  while ((modelMatch = modelRegex.exec(normalized)) !== null) {
    const name = modelMatch[1];
    const block = modelMatch[2];
    const columns = [];
    const uniqueIndexes = [];
    const indexes = [];

    const lines = block.split("\n");
    for (const rawLine of lines) {
      const line = rawLine.replace(/\/\/.*$/, "").trim();
      if (!line) continue;

      if (line.startsWith("@@index(")) {
        const idxMatch = line.match(/@@index\(\[([^\]]+)\]/);
        if (idxMatch) {
          const cols = idxMatch[1].split(",").map((c) => c.trim()).filter(Boolean);
          indexes.push(cols);
        }
        continue;
      }

      if (line.startsWith("@@unique(")) {
        const uniqMatch = line.match(/@@unique\(\[([^\]]+)\]/);
        if (uniqMatch) {
          const cols = uniqMatch[1].split(",").map((c) => c.trim()).filter(Boolean);
          uniqueIndexes.push(cols);
        }
        continue;
      }

      if (line.startsWith("@@")) continue;

      const fieldMatch = line.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+([A-Za-z_][A-Za-z0-9_]*)(\[\])?(\?)?(.*)$/);
      if (!fieldMatch) continue;

      const fieldName = fieldMatch[1];
      const fieldType = fieldMatch[2];
      const isList = Boolean(fieldMatch[3]);
      const rest = fieldMatch[5] || "";

      if (SCALAR_TYPES.has(fieldType) || enumNames.has(fieldType)) {
        if (!isList) {
          columns.push(fieldName);
          if (/@unique\b/.test(rest)) {
            uniqueIndexes.push([fieldName]);
          }
        }
      }
    }

    models.push({ name, columns, uniqueIndexes, indexes });
  }

  return models;
}

function parseMigrations(migrationsDir) {
  const entries = fs
    .readdirSync(migrationsDir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();

  const tables = new Map();
  const uniqueIndexKeys = new Set();
  const indexKeys = new Set();
  const migrationFiles = [];

  for (const dirName of entries) {
    const sqlPath = path.join(migrationsDir, dirName, "migration.sql");
    if (!fs.existsSync(sqlPath)) continue;
    migrationFiles.push(dirName);
    const sql = normalizeLineEndings(fs.readFileSync(sqlPath, "utf8"));

    const createTableRegex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?"([^"]+)"\s*\(([\s\S]*?)\);/gi;
    let tblMatch;
    while ((tblMatch = createTableRegex.exec(sql)) !== null) {
      const tableName = tblMatch[1];
      const body = tblMatch[2];
      if (!tables.has(tableName)) tables.set(tableName, new Set());
      const colSet = tables.get(tableName);
      for (const rawLine of body.split("\n")) {
        const line = rawLine.trim();
        if (!line || line.startsWith("--")) continue;
        if (/^(CONSTRAINT|PRIMARY\s+KEY|UNIQUE|FOREIGN\s+KEY|CHECK)\b/i.test(line)) continue;
        const colMatch = line.match(/^"([^"]+)"\s+/);
        if (colMatch) {
          colSet.add(colMatch[1]);
        }
      }
    }

    const alterRegex = /ALTER\s+TABLE\s+"([^"]+)"([\s\S]*?);/gi;
    let altMatch;
    while ((altMatch = alterRegex.exec(sql)) !== null) {
      const tableName = altMatch[1];
      const clauses = altMatch[2];
      if (!tables.has(tableName)) tables.set(tableName, new Set());
      const colSet = tables.get(tableName);

      const addRegex = /ADD\s+COLUMN\s+(?:IF\s+NOT\s+EXISTS\s+)?"([^"]+)"/gi;
      let m;
      while ((m = addRegex.exec(clauses)) !== null) {
        colSet.add(m[1]);
      }

      const dropRegex = /DROP\s+COLUMN\s+(?:IF\s+EXISTS\s+)?"([^"]+)"/gi;
      while ((m = dropRegex.exec(clauses)) !== null) {
        colSet.delete(m[1]);
      }

      const renameRegex = /RENAME\s+COLUMN\s+"([^"]+)"\s+TO\s+"([^"]+)"/gi;
      while ((m = renameRegex.exec(clauses)) !== null) {
        colSet.delete(m[1]);
        colSet.add(m[2]);
      }
    }

    const idxRegex = /CREATE\s+(UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?"([^"]+)"\s+ON\s+"([^"]+)"\s*\(([^)]+)\);/gi;
    let idxMatch;
    while ((idxMatch = idxRegex.exec(sql)) !== null) {
      const isUnique = Boolean(idxMatch[1]);
      const tableName = idxMatch[3];
      const cols = idxMatch[4]
        .split(",")
        .map((c) => c.replace(/"/g, "").trim())
        .filter(Boolean)
        .join(",");
      const key = `${tableName}(${cols})`;
      if (isUnique) {
        uniqueIndexKeys.add(key);
      } else {
        indexKeys.add(key);
      }
    }
  }

  return { migrationFiles, tables, uniqueIndexKeys, indexKeys };
}

function runParityCheck(rootDir) {
  const errors = [];
  const prismaDir = path.join(rootDir, "prisma");
  const staleDir = path.join(prismaDir, "migrations-postgres");
  const migrationsDir = path.join(prismaDir, "migrations");
  const lockPath = path.join(migrationsDir, "migration_lock.toml");
  const sqliteSchemaPath = path.join(prismaDir, "schema.prisma");
  const pgSchemaPath = path.join(prismaDir, "schema.postgresql.prisma");

  if (fs.existsSync(staleDir)) {
    errors.push("Forbidden stale directory exists: prisma/migrations-postgres");
  }

  if (!fs.existsSync(lockPath)) {
    errors.push("Missing prisma/migrations/migration_lock.toml");
  } else {
    const lockContent = fs.readFileSync(lockPath, "utf8");
    if (!/provider\s*=\s*"postgresql"/.test(lockContent)) {
      errors.push('prisma/migrations/migration_lock.toml does not specify provider = "postgresql"');
    }
  }

  if (!fs.existsSync(sqliteSchemaPath)) {
    errors.push("Missing prisma/schema.prisma");
  }
  if (!fs.existsSync(pgSchemaPath)) {
    errors.push("Missing prisma/schema.postgresql.prisma");
  }

  let pgModels = [];
  if (fs.existsSync(sqliteSchemaPath) && fs.existsSync(pgSchemaPath)) {
    const activeText = fs.readFileSync(sqliteSchemaPath, "utf8");
    const pgText = fs.readFileSync(pgSchemaPath, "utf8");

    const activeParts = stripDatasourceBlock(activeText);
    const pgParts = stripDatasourceBlock(pgText);

    if (!pgParts.datasource || !/provider\s*=\s*"postgresql"/.test(pgParts.datasource)) {
      errors.push('prisma/schema.postgresql.prisma must declare provider = "postgresql"');
    }
    if (!pgParts.datasource || !/directUrl\s*=\s*env\("DIRECT_URL"\)/.test(pgParts.datasource)) {
      errors.push('prisma/schema.postgresql.prisma must declare directUrl = env("DIRECT_URL")');
    }
    if (!activeParts.datasource || !/provider\s*=\s*"(sqlite|postgresql)"/.test(activeParts.datasource)) {
      errors.push('prisma/schema.prisma must declare provider = "sqlite" or "postgresql"');
    }
    if (activeParts.body !== pgParts.body) {
      errors.push("Schema drift detected: prisma/schema.prisma differs from prisma/schema.postgresql.prisma outside datasource db");
    }

    pgModels = parsePrismaSchema(pgText);
    if (pgModels.length === 0) {
      errors.push("No Prisma models parsed from prisma/schema.postgresql.prisma");
    }
  }

  let migrationCount = 0;
  let totalColumns = 0;
  let totalUniqueIndexes = 0;
  let totalIndexes = 0;

  if (!fs.existsSync(migrationsDir)) {
    errors.push("Missing prisma/migrations directory");
  } else if (pgModels.length > 0) {
    const parsed = parseMigrations(migrationsDir);
    migrationCount = parsed.migrationFiles.length;
    if (migrationCount === 0) {
      errors.push("No migration.sql files found under prisma/migrations/");
    }

    for (const model of pgModels) {
      const migratedCols = parsed.tables.get(model.name);
      if (!migratedCols) {
        errors.push(`Missing table in prisma/migrations: "${model.name}"`);
        continue;
      }

      for (const col of model.columns) {
        totalColumns += 1;
        if (!migratedCols.has(col)) {
          errors.push(`Missing column in prisma/migrations: "${model.name}"."${col}"`);
        }
      }

      for (const uniqCols of model.uniqueIndexes) {
        totalUniqueIndexes += 1;
        const key = `${model.name}(${uniqCols.join(",")})`;
        if (!parsed.uniqueIndexKeys.has(key)) {
          errors.push(`Missing UNIQUE index in prisma/migrations: ${key}`);
        }
      }

      for (const idxCols of model.indexes) {
        totalIndexes += 1;
        const key = `${model.name}(${idxCols.join(",")})`;
        if (!parsed.indexKeys.has(key) && !parsed.uniqueIndexKeys.has(key)) {
          errors.push(`Missing INDEX in prisma/migrations: ${key}`);
        }
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    stats: {
      models: pgModels.length,
      columns: totalColumns,
      uniqueIndexes: totalUniqueIndexes,
      indexes: totalIndexes,
      migrations: migrationCount,
    },
  };
}

function runPrismaPostgresValidate(repoRoot) {
  const placeholderPgUrl = "postgresql://validate:validate@localhost:5432/farnavi?schema=public";
  const isPgUrl = (v) => typeof v === "string" && /^postgres(ql)?:\/\//i.test(v.trim());
  const env = Object.assign({}, process.env);
  if (!isPgUrl(env.DATABASE_URL)) {
    env.DATABASE_URL = placeholderPgUrl;
  }
  if (!isPgUrl(env.DIRECT_URL)) {
    env.DIRECT_URL = placeholderPgUrl;
  }

  const prismaEntry = path.join(repoRoot, "node_modules", "prisma", "build", "index.js");
  const res = fs.existsSync(prismaEntry)
    ? spawnSync(process.execPath, [prismaEntry, "validate", "--schema", "prisma/schema.postgresql.prisma"], {
        cwd: repoRoot,
        env,
        stdio: "inherit",
      })
    : spawnSync("npx", ["prisma", "validate", "--schema", "prisma/schema.postgresql.prisma"], {
        cwd: repoRoot,
        env,
        stdio: "inherit",
        shell: process.platform === "win32",
      });

  process.exit(res.status === null ? 1 : res.status);
}

function copyDirSync(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirSync(srcPath, destPath);
    } else if (entry.name !== "dev.db" && !entry.name.startsWith("dev.db-")) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function runSelfTest(repoRoot) {
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), "farnavi-parity-selftest-"));
  let allPassed = true;

  function makeFixture(name) {
    const dir = path.join(tmpBase, name);
    copyDirSync(path.join(repoRoot, "prisma"), path.join(dir, "prisma"));
    return dir;
  }

  function assertSubprocess(label, fixtureDir, expectZero, expectedErrorSubstring) {
    const res = spawnSync(process.execPath, [__filename, "--root", fixtureDir], {
      encoding: "utf8",
    });
    const combined = `${res.stdout || ""}${res.stderr || ""}`;
    const exitOk = expectZero ? res.status === 0 : res.status !== 0;
    const msgOk = !expectedErrorSubstring || combined.includes(expectedErrorSubstring);
    if (exitOk && msgOk) {
      console.log(`[SELF-TEST PASS] ${label} (exit=${res.status})`);
    } else {
      allPassed = false;
      console.error(`[SELF-TEST FAIL] ${label} (exit=${res.status})\n${combined}`);
    }
  }

  try {
    const cleanDir = makeFixture("clean");
    assertSubprocess("Clean baseline passes", cleanDir, true, "PRISMA PARITY OK");

    const staleDir = makeFixture("stale-migrations-postgres");
    fs.mkdirSync(path.join(staleDir, "prisma", "migrations-postgres"), { recursive: true });
    assertSubprocess(
      "Re-introduced prisma/migrations-postgres fails closed",
      staleDir,
      false,
      "prisma/migrations-postgres"
    );

    const missingColDir = makeFixture("missing-column");
    for (const file of ["schema.prisma", "schema.postgresql.prisma"]) {
      const p = path.join(missingColDir, "prisma", file);
      const updated = fs
        .readFileSync(p, "utf8")
        .replace("  createdAt       DateTime           @default(now())", "  ghostDriftCol   String?\n  createdAt       DateTime           @default(now())");
      fs.writeFileSync(p, updated, "utf8");
    }
    assertSubprocess(
      "Missing column in migrations fails closed",
      missingColDir,
      false,
      '"User"."ghostDriftCol"'
    );

    const driftDir = makeFixture("schema-divergence");
    const activePath = path.join(driftDir, "prisma", "schema.prisma");
    fs.writeFileSync(
      activePath,
      fs.readFileSync(activePath, "utf8").replace('  name            String             @default("Farnavi User")', '  name            String             @default("Drifted")'),
      "utf8"
    );
    assertSubprocess(
      "Schema divergence between sqlite and postgresql fails closed",
      driftDir,
      false,
      "Schema drift detected"
    );

    const badLockDir = makeFixture("bad-lock");
    fs.writeFileSync(
      path.join(badLockDir, "prisma", "migrations", "migration_lock.toml"),
      'provider = "sqlite"\n',
      "utf8"
    );
    assertSubprocess(
      "Non-postgresql migration_lock.toml fails closed",
      badLockDir,
      false,
      "migration_lock.toml"
    );
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }

  if (!allPassed) {
    process.exit(1);
  }
  console.log("ALL 5 PARITY SELF-TESTS PASSED.");
}

const args = process.argv.slice(2);
const repoRoot = path.resolve(__dirname, "..");

if (args.includes("--validate-postgres")) {
  runPrismaPostgresValidate(repoRoot);
}

if (args.includes("--self-test")) {
  runSelfTest(repoRoot);
  process.exit(0);
}

let targetRoot = repoRoot;
const rootFlagIdx = args.indexOf("--root");
if (rootFlagIdx !== -1 && args[rootFlagIdx + 1]) {
  targetRoot = path.resolve(args[rootFlagIdx + 1]);
}

const result = runParityCheck(targetRoot);
if (!result.ok) {
  console.error("PRISMA PARITY CHECK FAILED:");
  for (const err of result.errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(
  `PRISMA PARITY OK: ${result.stats.models} models, ${result.stats.columns} columns, ` +
    `${result.stats.uniqueIndexes} unique indexes, ${result.stats.indexes} composite/field indexes ` +
    `verified across ${result.stats.migrations} PostgreSQL migrations.`
);
