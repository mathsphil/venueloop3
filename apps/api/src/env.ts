import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const apiSrcDir = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(apiSrcDir, "..");
const repoRoot = path.resolve(apiSrcDir, "../..");

// Load both so scripts work whether you keep secrets in repo root or apps/api only.
dotenv.config({ path: path.join(repoRoot, ".env") });
dotenv.config({
  path: path.join(apiRoot, ".env"),
  override: true,
});
