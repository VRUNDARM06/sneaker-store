import fs from "node:fs/promises";
import path from "node:path";
import readline from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const BUCKET = "sneakers";

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("Missing Supabase credentials in .env.local");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const inputDir = process.argv[2];

if (!inputDir) {
  console.error(
    'Usage: node --env-file=.env.local scripts/replace-supabase-photos.mjs "photo-folder"',
  );
  process.exit(1);
}

const originalDir = path.resolve(inputDir);
const fixedDir = path.join(originalDir, "fixed");

const extensions = /\.(jpg|jpeg|png|webp)$/i;

async function getPhotos(folder) {
  const files = await fs.readdir(folder, {
    withFileTypes: true,
  });

  return files
    .filter((file) => file.isFile() && extensions.test(file.name))
    .map((file) => file.name)
    .sort();
}

async function main() {
  const originals = await getPhotos(originalDir);
  const fixedPhotos = await getPhotos(fixedDir);

  console.log("\nOriginal photos:", originals.length);
  console.log("Fixed photos:", fixedPhotos.length);

  // Check that every original has a matching fixed photo.
  const missing = originals.filter((name) => !fixedPhotos.includes(name));

  const extra = fixedPhotos.filter((name) => !originals.includes(name));

  if (
    originals.length !== 84 ||
    fixedPhotos.length !== 84 ||
    missing.length > 0 ||
    extra.length > 0
  ) {
    console.error("\nPhoto verification failed.");
    console.error("Expected 84 originals and 84 fixed photos.");
    console.error("Missing fixed photos:", missing);
    console.error("Extra fixed photos:", extra);
    console.error("Nothing was uploaded.");
    process.exit(1);
  }

  console.log("\nAll 84 filenames match.");

  console.log("\nWARNING: Existing Supabase images will be overwritten.");
  console.log("Original local photos will remain untouched.");

  const rl = readline.createInterface({
    input: stdin,
    output: stdout,
  });

  const answer = await rl.question("\nType UPLOAD to continue: ");

  rl.close();

  if (answer !== "UPLOAD") {
    console.log("Upload cancelled.");
    return;
  }

  let uploaded = 0;
  let failed = 0;

  for (const name of fixedPhotos) {
    try {
      const filePath = path.join(fixedDir, name);
      const fileBuffer = await fs.readFile(filePath);

      let contentType = "image/jpeg";

      if (name.toLowerCase().endsWith(".png")) {
        contentType = "image/png";
      } else if (name.toLowerCase().endsWith(".webp")) {
        contentType = "image/webp";
      }

      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(name, fileBuffer, {
          contentType,
          upsert: true,
          cacheControl: "0",
        });

      if (error) {
        throw error;
      }

      uploaded++;

      console.log(`SUCCESS: ${name}`);
    } catch (error) {
      failed++;
      console.log(`FAILED: ${name} - ${error.message}`);
    }
  }

  console.log("\n========== UPLOAD SUMMARY ==========");
  console.log("Uploaded:", uploaded);
  console.log("Failed:", failed);
  console.log("Bucket:", BUCKET);

  if (uploaded === 84 && failed === 0) {
    console.log("\nAll 84 images replaced successfully!");
  }
}

main().catch((error) => {
  console.error("Error:", error.message);
  process.exit(1);
});
