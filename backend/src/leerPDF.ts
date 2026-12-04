
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { PDFParse } from "pdf-parse";

const carpetaBase = path.join(
  process.cwd(),
  "datos",
  "documentos",
);

// Recorremos las carpetas de las licitaciones
const carpetas = await readdir(carpetaBase, {
  withFileTypes: true,
});

for (const carpeta of carpetas) {
  if (!carpeta.isDirectory()) continue;

  const rutaCarpeta = path.join(carpetaBase, carpeta.name);
  const archivos = await readdir(rutaCarpeta);

  // Procesamos únicamente los archivos PDF
  for (const archivo of archivos) {
    if (!archivo.toLowerCase().endsWith(".pdf")) continue;

    const rutaPDF = path.join(rutaCarpeta, archivo);

    try {
      const contenido = await readFile(rutaPDF);

      const parser = new PDFParse({
        data: contenido,
      });

      const resultado = await parser.getText();

      // Generamos un TXT con el mismo nombre que el PDF
      const nombreTXT = `${path.parse(archivo).name}.txt`;
      const rutaTXT = path.join(rutaCarpeta, nombreTXT);

      await writeFile(rutaTXT, resultado.text, "utf-8");

      console.log(
        `Leído: ${carpeta.name}/${archivo} (${resultado.text.length} caracteres)`,
      );

      await parser.destroy();
    } catch (error) {
      console.error(`Error al leer ${archivo}:`, error);
    }
  }
}

console.log("Lectura de todos los documentos terminada");
