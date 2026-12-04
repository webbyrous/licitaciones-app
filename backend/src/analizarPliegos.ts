
import {
    readdir,
    readFile,
    writeFile,
} from "node:fs/promises";
import path from "node:path";

const carpetaBase = path.join(
    process.cwd(),
    "datos",
    "documentos",
);

// Palabras y expresiones que identifican cada bloque del enunciado

const patrones = {
    quePiden: [
        /objeto del contrato/gi,
        /objeto de la contratación/gi,
        /objecte del contracte/gi,
        /descripció del contracte/gi,
        /descripció de l'objecte/gi,
        /abast del contracte/gi,
        /abast de la contractació/gi,
        /descripción del contrato/gi,
        /alcance del contrato/gi,
        /prescripciones técnicas/gi,
        /prescripcions tècniques/gi,
        /requisitos técnicos/gi,
        /requeriments tècnics/gi,
        /prestacions del contracte/gi,
        /treballs a realitzar/gi,
        /funcionalitats del sistema/gi,
    ],
    cuantoPagan: [
        /presupuesto base de licitación/gi,
        /pressupost base de licitació/gi,
        /pressupost base/gi,
        /presupuesto sin iva/gi,
        /presupuesto con iva/gi,
        /valor estimado del contrato/gi,
        /valor estimat del contracte/gi,
        /importe total/gi,
        /duración del contrato/gi,
        /durada del contracte/gi,
        /termini de durada/gi,
        /plazo de ejecución/gi,
        /prórrogas?/gi,
        /pròrrogues?/gi,
        /forma de pago/gi,
        /forma de pagament/gi,
        /facturación/gi,
        /facturació/gi,
    ],
    baremo: [
        /criterios de adjudicación/gi,
        /criteris d'adjudicació/gi,
        /criteris de valoració/gi,
        /criterios de valoración/gi,
        /puntuación máxima/gi,
        /puntuació màxima/gi,
        /fórmula de valoración/gi,
        /fórmula de puntuación/gi,
        /fórmula de valoració/gi,
        /oferta económica/gi,
        /oferta econòmica/gi,
        /ofertas anormalmente bajas/gi,
        /ofertes anormalment baixes/gi,
        /baixes presumptament anormals/gi,
        /parámetros de anormalidad/gi,
        /criterios automáticos/gi,
        /criteris automàtics/gi,
        /criterios sujetos a juicio de valor/gi,
        /criteris subjectes a judici de valor/gi,
    ],
    cierre: [
        /plazo de presentación de ofertas/gi,
        /plazo de presentación de proposiciones/gi,
        /termini de presentació d'ofertes/gi,
        /termini de presentació de proposicions/gi,
        /fecha límite de presentación/gi,
        /data límit de presentació/gi,
        /hora límite/gi,
        /presentación electrónica/gi,
        /presentació electrònica/gi,
        /presentació telemàtica d'ofertes/gi,
        /plataforma de contratación/gi,
        /perfil del contractant/gi,
    ],
};

// Extraemos fragmentos alrededor de cada coincidencia
function extraerFragmentos(
    texto: string,
    expresiones: RegExp[],
) {
    const fragmentos: string[] = [];

    for (const expresion of expresiones) {
        expresion.lastIndex = 0;

        let coincidencia;

        while ((coincidencia = expresion.exec(texto)) !== null) {
            const inicio = Math.max(
                0,
                coincidencia.index - 900,
            );

            const fin = Math.min(
                texto.length,
                coincidencia.index + coincidencia[0].length + 2200,
            );
            const fragmento = texto
                .slice(inicio, fin)
                .replace(/\s+/g, " ")
                .trim();

            if (
                fragmento &&
                !fragmentos.some((existente) =>
                    existente.includes(fragmento) ||
                    fragmento.includes(existente),
                )
            ) {
                fragmentos.push(fragmento);
            }
        }
    }

    return fragmentos.slice(0, 20);
}

const carpetas = await readdir(carpetaBase, {
    withFileTypes: true,
});

const resultados: any[] = [];

for (const carpeta of carpetas) {
    if (!carpeta.isDirectory()) continue;

    const rutaCarpeta = path.join(
        carpetaBase,
        carpeta.name,
    );

    const archivos = await readdir(rutaCarpeta);

    const documentos = [];

    for (const archivo of archivos) {
        if (!archivo.toLowerCase().endsWith(".txt")) continue;

        const rutaTXT = path.join(rutaCarpeta, archivo);
        const texto = await readFile(rutaTXT, "utf-8");

        documentos.push({
            archivo,
            caracteres: texto.length,
            fragmentos: {
                quePiden: extraerFragmentos(
                    texto,
                    patrones.quePiden,
                ),
                cuantoPagan: extraerFragmentos(
                    texto,
                    patrones.cuantoPagan,
                ),
                baremo: extraerFragmentos(
                    texto,
                    patrones.baremo,
                ),
                cierre: extraerFragmentos(
                    texto,
                    patrones.cierre,
                ),
            },
        });
    }

    resultados.push({
        expediente: carpeta.name,
        documentos,
    });

    console.log(
        `Analizados: ${carpeta.name} (${documentos.length} documentos)`,
    );
}

// Guardamos todos los fragmentos encontrados
const rutaResultado = path.join(
    process.cwd(),
    "datos",
    "analisis-pliegos-extraido.json",
);

await writeFile(
    rutaResultado,
    JSON.stringify(resultados, null, 2),
    "utf-8",
);

console.log(
    `Análisis terminado. Resultado guardado en: ${rutaResultado}`,
);
