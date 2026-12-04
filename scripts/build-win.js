"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const RELEASE_DIR = path.join(PROJECT_ROOT, "release");
const keepStage = process.argv.includes("--keep-stage");

function runNodeScript(scriptPath) {
  const res = spawnSync(process.execPath, [scriptPath], {
    cwd: PROJECT_ROOT,
    stdio: "inherit"
  });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error(`El script ${scriptPath} falló con código ${res.status}`);
  }
}

function main() {
  // Paso A: generar iconos PNG/ICO
  runNodeScript(path.join(__dirname, "generate-icon.js"));

  // Paso B: carpeta de staging fuera del workspace para evitar bloqueos sobre .asar
  const stageDir = path.join(os.tmpdir(), `organizador-estudio-build-${Date.now()}`);
  fs.mkdirSync(stageDir, { recursive: true });

  let buildSucceeded = false;
  try {
    // Paso C: ejecutar electron-builder apuntando al directorio temporal
    const builderCli = path.join(
      PROJECT_ROOT,
      "node_modules",
      "electron-builder",
      "cli.js"
    );
    const res = spawnSync(
      process.execPath,
      [builderCli, "--win", `--config.directories.output=${stageDir}`],
      {
        cwd: PROJECT_ROOT,
        stdio: "inherit"
      }
    );
    if (res.error) throw res.error;
    if (res.status !== 0) {
      throw new Error(`electron-builder finalizó con código ${res.status}`);
    }

    // Paso D: copiar los .exe finales a release/
    fs.mkdirSync(RELEASE_DIR, { recursive: true });
    const entries = fs.readdirSync(stageDir, { withFileTypes: true });
    const exeFiles = entries
      .filter((e) => e.isFile() && e.name.toLowerCase().endsWith(".exe"))
      .map((e) => e.name);

    if (exeFiles.length === 0) {
      throw new Error(`No se encontraron ejecutables .exe en ${stageDir}`);
    }

    console.log(`STAGE_DIR=${stageDir}`);
    for (const fileName of exeFiles) {
      const src = path.join(stageDir, fileName);
      const dst = path.join(RELEASE_DIR, fileName);
      fs.copyFileSync(src, dst);
      const stat = fs.statSync(dst);
      console.log(`COPIED=${dst} (${stat.size} bytes)`);
    }
    buildSucceeded = true;
  } finally {
    if (!keepStage || !buildSucceeded) {
      try {
        fs.rmSync(stageDir, { recursive: true, force: true });
      } catch {
        // Ignorar si algún archivo temporal sigue en uso
      }
    }
  }
}

try {
  main();
} catch (err) {
  console.error(err && err.stack ? err.stack : err);
  process.exit(1);
}
