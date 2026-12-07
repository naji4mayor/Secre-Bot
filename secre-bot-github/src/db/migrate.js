import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "./client.js";

const here = path.dirname(fileURLToPath(import.meta.url));

export async function migrate() {
  const sql = await fs.readFile(path.join(here, "schema.sql"), "utf8");
  await pool.query(sql);
  console.log("Database migration complete.");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  migrate()
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
