
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

// Obtenemos las licitaciones que ya devuelve nuestro backend
const respuesta = await fetch("http://localhost:3000/api/licitaciones");

if (!respuesta.ok) {
    throw new Error("No se han podido obtener las licitaciones");
}

const datos = await respuesta.json();

// Obtenemos también las candidatas de plataformas agregadas
const respuestaAgregadas = await fetch(
    "http://localhost:3000/api/historico/plataformas-agregadas",
);

if (!respuestaAgregadas.ok) {
    throw new Error(
        "No se han podido obtener las candidatas agregadas",
    );
}

const datosAgregados = await respuestaAgregadas.json();

// Unimos las licitaciones de ambas fuentes
const licitaciones = [
    ...datos.licitaciones,
    ...datosAgregados.candidatas,
];


// Carpeta donde guardaremos los pliegos
const carpetaBase = path.join(
    process.cwd(),
    "datos",
    "documentos",
);

// Descargamos los PCAP y PPT de cada licitación
for (const licitacion of licitaciones) {
    const expediente = licitacion.expediente.replaceAll("/", "_");

    const carpetaLicitacion = path.join(carpetaBase, expediente);

    await mkdir(carpetaLicitacion, { recursive: true });

    const documentos = [
        ...(licitacion.pcap ?? []),
        ...(licitacion.ppt ?? []),
        ...(licitacion.adicionales ?? []),
    ];

    for (const documento of documentos) {
        try {
            const archivo = await fetch(documento.url);

            if (!archivo.ok) {
                console.log(`Error al descargar: ${documento.nombre}`);
                continue;
            }

            const contenido = Buffer.from(await archivo.arrayBuffer());

            const nombreArchivo = documento.nombre.replace(
                /[<>:"/\\|?*]/g,
                "_",
            );

            const rutaArchivo = path.join(
                carpetaLicitacion,
                nombreArchivo,
            );

            await writeFile(rutaArchivo, contenido);

            console.log(`Descargado: ${expediente}/${nombreArchivo}`);
        } catch (error) {
            console.log(`Error con ${documento.nombre}:`, error);
        }
    }
}

console.log("Proceso de descarga terminado");
