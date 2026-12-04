"use strict";

const fs = require("fs");
const path = require("path");

module.exports = async function afterPack(context) {
  if (context.electronPlatformName !== "win32") return;

  const exeName = `${context.packager.appInfo.productFilename}.exe`;
  const exePath = path.join(context.appOutDir, exeName);
  const icoPath = path.resolve(__dirname, "..", "assets", "icon.ico");

  if (!fs.existsSync(exePath)) {
    throw new Error(`No se encontró el ejecutable empaquetado: ${exePath}`);
  }
  if (!fs.existsSync(icoPath)) {
    throw new Error(`No se encontró el icono: ${icoPath}`);
  }

  const rceditMod = require("rcedit");
  const rcedit =
    typeof rceditMod === "function"
      ? rceditMod
      : rceditMod.rcedit || rceditMod.default;

  if (typeof rcedit !== "function") {
    throw new Error("No se pudo cargar la función rcedit.");
  }

  await rcedit(exePath, {
    icon: icoPath,
    "version-string": {
      ProductName: "Organizador de Estudio",
      FileDescription: "Organizador personal minimalista de estudio y tareas diarias",
      OriginalFilename: exeName
    }
  });
};
