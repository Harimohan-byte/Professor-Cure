import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const root = path.join(process.cwd(), ".next", "static");
const forbidden = ["SUPABASE_SECRET_KEY", "DATABASE_URL", "RAZORPAY_KEY_SECRET", "SMTP_PASSWORD", ".supabase.co"];

async function files(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map((entry) => {
    const item = path.join(directory, entry.name);
    return entry.isDirectory() ? files(item) : [item];
  }));
  return nested.flat();
}

const matches = [];
for (const file of await files(root)) {
  const body = await readFile(file, "utf8");
  for (const value of forbidden) {
    if (body.includes(value)) matches.push(`${path.relative(process.cwd(), file)}: ${value}`);
  }
}

if (matches.length) {
  throw new Error(`Sensitive server configuration found in a browser bundle:\n${matches.join("\n")}`);
}
