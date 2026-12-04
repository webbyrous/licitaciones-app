import { XMLParser } from "fast-xml-parser";
import express from "express";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import cors from "cors";

// Normalizamos el texto para facilitar la búsqueda de palabras clave
function normalizarTexto(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

// Clasificamos el tipo de contratación según su objeto
function clasificarContratacion(
  titulo: string,
  descripcion: string,
  cpv: string[],
): string {
  const tituloNormalizado = normalizarTexto(titulo);
  const textoNormalizado = normalizarTexto(`${titulo} ${descripcion}`);

  // Inteligencia artificial
  if (
    textoNormalizado.includes("inteligencia artificial") ||
    textoNormalizado.includes("machine learning") ||
    textoNormalizado.includes("aprendizaje automatico") ||
    textoNormalizado.includes("chatbot")
  ) {
    return "Inteligencia artificial";
  }

  // Desarrollo web
  if (
    textoNormalizado.includes("desarrollo web") ||
    textoNormalizado.includes("pagina web") ||
    textoNormalizado.includes("portal web") ||
    textoNormalizado.includes("sitio web") ||
    textoNormalizado.includes("aplicacion web")
  ) {
    return "Desarrollo y servicios web";
  }

  // Aplicaciones SaaS
  if (
    textoNormalizado.includes("saas") ||
    textoNormalizado.includes("software as a service")
  ) {
    return "Software como servicio (SaaS)";
  }

  // Suministro de licencias de software
  if (
    tituloNormalizado.includes("licencia") ||
    tituloNormalizado.includes("llicencia")
  ) {
    return "Software y licencias";
  }

  // Mantenimiento y soporte
  if (
    (tituloNormalizado.includes("mantenimiento") ||
      tituloNormalizado.includes("soporte tecnico")) &&
    (tituloNormalizado.includes("software") ||
      tituloNormalizado.includes("aplicacion") ||
      tituloNormalizado.includes("sistema informatico") ||
      tituloNormalizado.includes("sistema de control") ||
      tituloNormalizado.includes("sistema de presencia"))
  ) {
    return "Mantenimiento de software";
  }

  // Desarrollo y programación
  if (
    cpv.some((codigo) => codigo.startsWith("72200000")) ||
    textoNormalizado.includes("desarrollo de software") ||
    textoNormalizado.includes("desarrollo de aplicaciones") ||
    textoNormalizado.includes("programacion")
  ) {
    return "Servicios de programación y software";
  }

  // Software y licencias
  if (
    textoNormalizado.includes("software") ||
    cpv.some((codigo) => codigo.startsWith("48000000"))
  ) {
    return "Software y licencias";
  }

  // Servicios relacionados con datos
  if (
    cpv.some((codigo) => codigo.startsWith("72300000")) ||
    textoNormalizado.includes("base de datos")
  ) {
    return "Servicios relacionados con datos";
  }

  return "Otros";
}

const app = express();
// Permitimos las peticiones desde el frontend
app.use(
  cors({
    origin: [
      "http://localhost:5173",
      "https://licitaciones-web-8od3.onrender.com",
    ],
  }),
);

// Permitimos que el servidor reciba y procese datos JSON
app.use(express.json());

// Ruta inicial para comprobar que el servidor funciona
app.get("/", (req, res) => {
  res.json({
    mensaje: "API de licitaciones funcionando correctamente",
  });
});

app.get("/api/placsp", async (req, res) => {
  try {
    const url =
      "https://contrataciondelestado.es/sindicacion/sindicacion_643/licitacionesPerfilesContratanteCompleto3.atom";

    // Descargamos el XML de PLACSP
    const respuesta = await fetch(url);

    if (!respuesta.ok) {
      throw new Error(`Error al consultar PLACSP: ${respuesta.status}`);
    }

    const xml = await respuesta.text();

    // Convertimos el XML en un objeto JavaScript
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_",
    });

    const datos = parser.parse(xml);

    // Recuperamos las entradas del feed
    const entradas = datos.feed?.entry ?? [];

    const listaEntradas = Array.isArray(entradas) ? entradas : [entradas];

    // Transformamos cada entrada en un objeto más sencillo
    const licitaciones = listaEntradas.map((entrada: any) => {
      const carpeta = entrada["cac-place-ext:ContractFolderStatus"];

      const proyecto = carpeta?.["cac:ProcurementProject"];

      const organo =
        carpeta?.["cac-place-ext:LocatedContractingParty"]?.["cac:Party"]?.[
        "cac:PartyName"
        ]?.["cbc:Name"];

      const presupuesto = proyecto?.["cac:BudgetAmount"];

      // Puede haber varios anuncios asociados a una licitación
      const avisos = carpeta?.["cac-place-ext:ValidNoticeInfo"] ?? [];

      const listaAvisos = Array.isArray(avisos) ? avisos : [avisos];

      return {
        expediente: carpeta?.["cbc:ContractFolderID"] ?? null,

        organoContratacion: organo ?? null,

        titulo: proyecto?.["cbc:Name"] ?? entrada.title ?? null,
        descripcion: proyecto?.["cbc:Description"] ?? null,

        presupuestoSinIVA:
          presupuesto?.["cbc:TaxExclusiveAmount"]?.["#text"] ?? null,

        presupuestoConIVA: presupuesto?.["cbc:TotalAmount"]?.["#text"] ?? null,

        cpv:
          proyecto?.["cac:RequiredCommodityClassification"]?.[
          "cbc:ItemClassificationCode"
          ]?.["#text"] ?? null,

        publicaciones: listaAvisos.map((aviso: any) => ({
          tipoAnuncio:
            aviso?.["cbc-place-ext:NoticeTypeCode"]?.["#text"] ?? null,

          fechaPublicacion:
            aviso?.["cac-place-ext:AdditionalPublicationStatus"]?.[
            "cac-place-ext:AdditionalPublicationDocumentReference"
            ]?.["cbc:IssueDate"] ?? null,
        })),

        enlace: entrada.link?.["@_href"] ?? null,

        fechaActualizacion: entrada.updated ?? null,
      };
    });

    res.json({
      totalEntradas: licitaciones.length,
      licitaciones: licitaciones.slice(0, 5),
    });
  } catch (error) {
    console.error("Error al obtener licitaciones:", error);

    res.status(500).json({
      error: "No se pudieron obtener las licitaciones de PLACSP",
    });
  }
});

app.get("/api/historico/noviembre", async (req, res) => {
  try {
    // Localizamos la carpeta con los archivos Atom
    const carpeta = path.resolve("datos/noviembre-2026");

    // Obtenemos los nombres de los archivos
    const archivos = await readdir(carpeta);

    // Nos quedamos únicamente con los archivos Atom
    const archivosAtom = archivos.filter((archivo) =>
      archivo.toLowerCase().endsWith(".atom"),
    );

    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_",
    });

    let totalEntradas = 0;
    let entradasSinFecha = 0;
    const ejemplos: any[] = [];
    const tiposAnuncios: Record<string, number> = {};
    const ejemplosDia24: any[] = [];

    // Guardamos los expedientes únicos con convocatoria el día 24
    const expedientesDOC_CN = new Set<string>();

    // Relacionamos cada número de expediente con sus órganos de contratación
    const expedientesPorOrgano = new Map<string, Set<string>>();

    // Guardamos algunos ejemplos de esos expedientes
    const ejemplosDOC_CN: any[] = [];

    const palabrasClave = [
      // Desarrollo de software y programación
      "desarrollo de software",
      "desarrollo de aplicaciones",
      "desarrollo web",
      "programacion",
      "ingenieria de software",
      "mantenimiento de software",

      // Web y servicios digitales
      "pagina web",
      "portal web",
      "sitio web",
      "aplicacion web",
      "aplicaciones web",
      "servicios web",

      // Software y sistemas
      "software",
      "programa informatico",
      "sistema informatico",
      "sistemas de informacion",
      "aplicaciones informaticas",
      "plataforma digital",

      // Inteligencia artificial
      "inteligencia artificial",
      "machine learning",
      "aprendizaje automatico",
      "chatbot",
      "algoritmo",
    ];

    const candidatasTematicas: any[] = [];

    // Códigos CPV relacionados con software, desarrollo web y tecnología
    const cpvRelevantes = [
      "48000000", // Paquetes de software y sistemas de información
      "48100000", // Paquetes de software específico de un sector
      "48200000", // Paquetes de software de redes, Internet e intranet
      "48300000", // Paquetes de creación de documentos, dibujo, imágenes y planificación
      "48400000", // Paquetes de software para transacciones comerciales y personales
      "48500000", // Paquetes de software de comunicación y multimedia
      "48600000", // Paquetes de software de bases de datos y sistemas operativos
      "48700000", // Utilidades de software
      "48800000", // Sistemas y servidores de información
      "48900000", // Paquetes de software diversos
      "72200000", // Servicios de programación de software y consultoría
      "72300000", // Servicios relacionados con datos
      "72400000", // Servicios de Internet
      "72500000", // Servicios informáticos
      "72600000", // Servicios de apoyo informático
    ];

    // Guardamos la primera fecha de convocatoria de cada expediente y órgano
    const fechaPrimeraConvocatoria = new Map<string, string>();

    // Primera pasada: revisamos todo el histórico
    for (const archivo of archivosAtom) {
      const xml = await readFile(path.join(carpeta, archivo), "utf-8");
      const datos = parser.parse(xml);

      const entradas = datos.feed?.entry ?? [];
      const listaEntradas = Array.isArray(entradas) ? entradas : [entradas];

      for (const entrada of listaEntradas) {
        const carpetaLicitacion = entrada["cac-place-ext:ContractFolderStatus"];

        const expediente = carpetaLicitacion?.["cbc:ContractFolderID"];

        if (!expediente) continue;

        const organo =
          carpetaLicitacion?.["cac-place-ext:LocatedContractingParty"]?.[
          "cac:Party"
          ]?.["cac:PartyName"]?.["cbc:Name"] ?? "SIN_ORGANO";

        const avisos =
          carpetaLicitacion?.["cac-place-ext:ValidNoticeInfo"] ?? [];

        const listaAvisos = Array.isArray(avisos) ? avisos : [avisos];

        for (const aviso of listaAvisos) {
          const codigo = aviso?.["cbc-place-ext:NoticeTypeCode"];
          const tipo = typeof codigo === "object" ? codigo?.["#text"] : codigo;

          const fecha =
            aviso?.["cac-place-ext:AdditionalPublicationStatus"]?.[
            "cac-place-ext:AdditionalPublicationDocumentReference"
            ]?.["cbc:IssueDate"] ?? null;

          if (tipo !== "DOC_CN" || !fecha) continue;

          const clave = `${expediente}|${organo}`;
          const fechaTexto = String(fecha);
          const fechaAnterior = fechaPrimeraConvocatoria.get(clave);

          if (!fechaAnterior || fechaTexto < fechaAnterior) {
            fechaPrimeraConvocatoria.set(clave, fechaTexto);
          }
        }
      }
    }

    // Recorremos todos los archivos
    for (const archivo of archivosAtom) {
      const rutaArchivo = path.join(carpeta, archivo);

      // Leemos el contenido XML
      const xml = await readFile(rutaArchivo, "utf-8");

      // Convertimos el XML en un objeto JavaScript
      const datos = parser.parse(xml);

      const entradas = datos.feed?.entry ?? [];

      const listaEntradas = Array.isArray(entradas) ? entradas : [entradas];

      totalEntradas += listaEntradas.length;

      // Guardamos algunos ejemplos para comprobar la estructura
      for (const entrada of listaEntradas) {
        const carpetaLicitacion = entrada["cac-place-ext:ContractFolderStatus"];

        const avisos =
          carpetaLicitacion?.["cac-place-ext:ValidNoticeInfo"] ?? [];

        const listaAvisos = Array.isArray(avisos) ? avisos : [avisos];

        for (const aviso of listaAvisos) {
          const fecha =
            aviso?.["cac-place-ext:AdditionalPublicationStatus"]?.[
            "cac-place-ext:AdditionalPublicationDocumentReference"
            ]?.["cbc:IssueDate"] ?? null;

          const codigo = aviso?.["cbc-place-ext:NoticeTypeCode"];
          const tipo = typeof codigo === "object" ? codigo?.["#text"] : codigo;

          if (fecha === "2026-11-24") {
            const nombreTipo = String(tipo ?? "SIN_TIPO");

            // Contamos los anuncios publicados ese día por tipo
            tiposAnuncios[nombreTipo] = (tiposAnuncios[nombreTipo] ?? 0) + 1;

            // Conservamos algunos ejemplos de todos los anuncios
            if (ejemplosDia24.length < 10) {
              ejemplosDia24.push({
                expediente: carpetaLicitacion?.["cbc:ContractFolderID"] ?? null,
                titulo:
                  carpetaLicitacion?.["cac:ProcurementProject"]?.["cbc:Name"] ??
                  entrada.title ??
                  null,
                fecha,
                tipoAnuncio: nombreTipo,
              });
            }

            // Filtramos las convocatorias publicadas ese día
            if (nombreTipo === "DOC_CN") {
              const expediente = carpetaLicitacion?.["cbc:ContractFolderID"];

              if (expediente) {
                const expedienteTexto = String(expediente);

                // Obtenemos el órgano de contratación
                const organoContratacion =
                  carpetaLicitacion?.[
                  "cac-place-ext:LocatedContractingParty"
                  ]?.["cac:Party"]?.["cac:PartyName"]?.["cbc:Name"] ?? null;

                // Guardamos los órganos asociados a cada número de expediente
                if (!expedientesPorOrgano.has(expedienteTexto)) {
                  expedientesPorOrgano.set(expedienteTexto, new Set<string>());
                }

                if (organoContratacion) {
                  expedientesPorOrgano
                    .get(expedienteTexto)!
                    .add(String(organoContratacion));
                }

                // Combinamos expediente y órgano para evitar mezclar organismos
                const claveLicitacion = `${expedienteTexto}|${organoContratacion ?? "SIN_ORGANO"}`;

                // Comprobamos cuándo se publicó por primera vez la convocatoria
                const primeraFecha =
                  fechaPrimeraConvocatoria.get(claveLicitacion);

                // Si no se publicó originalmente el día 24, la descartamos
                if (primeraFecha !== "2026-11-24") {
                  continue;
                }

                if (!expedientesDOC_CN.has(claveLicitacion)) {
                  expedientesDOC_CN.add(claveLicitacion);
                  const titulo =
                    carpetaLicitacion?.["cac:ProcurementProject"]?.[
                    "cbc:Name"
                    ] ??
                    entrada.title ??
                    "";

                  // Obtenemos el título y la descripción del contrato
                  const proyecto =
                    carpetaLicitacion?.["cac:ProcurementProject"];
                  if (expedienteTexto === "2026-065") {
                    console.log("DATOS DEL PROYECTO:", Object.keys(proyecto ?? {}));
                    console.log("DESCRIPCIÓN:", proyecto?.["cbc:Description"]);
                  }
                  const descripcion = proyecto?.["cbc:Description"] ?? "";

                  // Unimos ambos textos para buscar palabras clave
                  const textoBusqueda = `${titulo} ${descripcion}`;

                  const textoNormalizado = String(textoBusqueda)
                    .toLowerCase()
                    .normalize("NFD")
                    .replace(/[\u0300-\u036f]/g, "");

                  // Extraemos los códigos CPV del contrato
                  const clasificaciones =
                    proyecto?.["cac:RequiredCommodityClassification"] ?? [];

                  const listaClasificaciones = Array.isArray(clasificaciones)
                    ? clasificaciones
                    : [clasificaciones];

                  const cpv = listaClasificaciones
                    .map((clasificacion: any) => {
                      const codigo =
                        clasificacion?.["cbc:ItemClassificationCode"];

                      return typeof codigo === "object"
                        ? (codigo?.["#text"] ?? null)
                        : (codigo ?? null);
                    })
                    .filter(Boolean)
                    .map((codigo: any) => String(codigo).trim());

                  // Guardamos las palabras clave que han coincidido
                  const coincidenciasTexto = palabrasClave.filter((palabra) =>
                    textoNormalizado.includes(
                      palabra.normalize("NFD").replace(/[\u0300-\u036f]/g, ""),
                    ),
                  );

                  // Guardamos los códigos CPV que han coincidido
                  const coincidenciasCPV = cpv.filter((codigo: string) =>
                    cpvRelevantes.some((familia) => codigo.startsWith(familia)),
                  );

                  // Basta con que coincida el texto o el CPV
                  const coincide =
                    coincidenciasTexto.length > 0 ||
                    coincidenciasCPV.length > 0;
                  if (coincide) {
                    // Presupuesto base sin IVA y con IVA
                    const presupuesto = proyecto?.["cac:BudgetAmount"];

                    const presupuestoSinIVA =
                      presupuesto?.["cbc:TaxExclusiveAmount"]?.["#text"] ??
                      null;

                    const presupuestoConIVA =
                      presupuesto?.["cbc:TotalAmount"]?.["#text"] ?? null;

                    // Enlace al expediente
                    const enlaces = Array.isArray(entrada.link)
                      ? entrada.link
                      : [entrada.link];

                    const enlace =
                      enlaces.find(
                        (link: any) => link?.["@_rel"] === "alternate",
                      )?.["@_href"] ??
                      enlaces[0]?.["@_href"] ??
                      null;
                    // Clasificamos el tipo de contratación
                    const tipoContratacion = clasificarContratacion(
                      titulo,
                      String(descripcion ?? ""),
                      cpv,
                    );
                    // Extraemos los documentos PCAP y PPT de la licitación
                    const extraerDocumentos = (referencias: any) => {
                      const lista = Array.isArray(referencias)
                        ? referencias
                        : referencias
                          ? [referencias]
                          : [];

                      return lista
                        .map((referencia: any) => ({
                          nombre: referencia?.["cbc:ID"] ?? null,
                          url:
                            referencia?.["cac:Attachment"]?.[
                            "cac:ExternalReference"
                            ]?.["cbc:URI"] ?? null,
                        }))
                        .filter((documento: any) => documento.nombre && documento.url);
                    };

                    // Pliego de cláusulas administrativas
                    const documentosPCAP = extraerDocumentos(
                      carpetaLicitacion?.["cac:LegalDocumentReference"],
                    );

                    // Pliego de prescripciones técnicas
                    const documentosPPT = extraerDocumentos(
                      carpetaLicitacion?.["cac:TechnicalDocumentReference"],
                    );

                    // Documentos adicionales (anexos, modelos, etc.)
                    const documentosAdicionales = extraerDocumentos(
                      carpetaLicitacion?.["cac:AdditionalDocumentReference"],
                    );
                    console.log(
                      "DOCUMENTOS ADICIONALES:",
                      JSON.stringify(
                        carpetaLicitacion?.["cac:AdditionalDocumentReference"],
                        null,
                        2,
                      ),
                    );
                    candidatasTematicas.push({
                      expediente: expedienteTexto,
                      titulo,
                      descripcion,
                      tipoContratacion,
                      organoContratacion,
                      presupuestoSinIVA,
                      presupuestoConIVA,
                      cpv,
                      coincidenciasTexto,
                      coincidenciasCPV,
                      enlace,
                      pcap: documentosPCAP,
                      ppt: documentosPPT,
                      adicionales: documentosAdicionales,
                      cumpleLimiteSinIVA:
                        presupuestoSinIVA !== null &&
                        Number(presupuestoSinIVA) < 70000,

                      cumpleLimiteConIVA:
                        presupuestoConIVA !== null &&
                        Number(presupuestoConIVA) < 70000,
                    });
                  }

                  if (ejemplosDOC_CN.length < 10) {
                    ejemplosDOC_CN.push({
                      expediente: expedienteTexto,
                      titulo:
                        carpetaLicitacion?.["cac:ProcurementProject"]?.[
                        "cbc:Name"
                        ] ??
                        entrada.title ??
                        null,
                    });
                  }
                }
              }
            }
          }
        }

        const fechas = listaAvisos.map(
          (aviso: any) =>
            aviso?.["cac-place-ext:AdditionalPublicationStatus"]?.[
            "cac-place-ext:AdditionalPublicationDocumentReference"
            ]?.["cbc:IssueDate"] ?? null,
        );

        if (fechas.every((fecha: any) => fecha === null)) {
          entradasSinFecha++;
        }

        if (ejemplos.length < 5) {
          ejemplos.push({
            expediente: carpetaLicitacion?.["cbc:ContractFolderID"] ?? null,
            titulo:
              carpetaLicitacion?.["cac:ProcurementProject"]?.["cbc:Name"] ??
              entrada.title ??
              null,
            fechasPublicacion: fechas,
          });
        }
      }
    }

    // Detectamos números de expediente asociados a varios órganos
    const expedientesDuplicados = Array.from(expedientesPorOrgano.entries())
      .filter(([, organos]) => organos.size > 1)
      .map(([expediente, organos]) => ({
        expediente,
        organos: Array.from(organos),
      }));

    // Guardamos las candidatas para poder probar la clasificación sin releer el histórico
    const rutaCandidatas = path.join(
      process.cwd(),
      "datos",
      "candidatas-base.json",
    );

    await writeFile(
      rutaCandidatas,
      JSON.stringify(candidatasTematicas, null, 2),
      "utf-8",
    );

    // Filtramos las licitaciones con presupuesto inferior a 70.000 € sin IVA
    const licitacionesFiltradas = candidatasTematicas.filter(
      (candidata: any) => candidata.cumpleLimiteSinIVA,
    );

    res.json({
      totalCandidatasTematicas: candidatasTematicas.length,
      totalLicitaciones: licitacionesFiltradas.length,
      limitePresupuesto: 70000,
      criterioPresupuesto: "Sin IVA",
      licitaciones: licitacionesFiltradas,
    });
  } catch (error) {
    console.error("Error al leer el histórico:", error);

    res.status(500).json({
      error: "No se pudieron leer los archivos históricos",
      detalle: error instanceof Error ? error.message : "Error desconocido",
    });
  }
});


app.get("/api/historico/plataformas-agregadas", async (req, res) => {
  try {
    // Localizamos la carpeta de las plataformas agregadas
    const carpeta = path.resolve(
      "datos/plataformas-agregadas-noviembre-2026",
    );

    const archivos = await readdir(carpeta);
    const archivosAtom = archivos.filter((archivo) =>
      archivo.toLowerCase().endsWith(".atom"),
    );

    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_",
    });

    const palabrasClave = [
      "desarrollo de software",
      "desarrollo de aplicaciones",
      "desarrollo web",
      "programacion",
      "ingenieria de software",
      "mantenimiento de software",
      "pagina web",
      "portal web",
      "sitio web",
      "aplicacion web",
      "aplicaciones web",
      "servicios web",
      "software",
      "programa informatico",
      "sistema informatico",
      "sistemas de informacion",
      "aplicaciones informaticas",
      "plataforma digital",
      "inteligencia artificial",
      "machine learning",
      "aprendizaje automatico",
      "chatbot",
      "algoritmo",
    ];

    const cpvRelevantes = [
      "48000000", "48100000", "48200000", "48300000",
      "48400000", "48500000", "48600000", "48700000",
      "48800000", "48900000", "72200000", "72300000",
      "72400000", "72500000", "72600000",
    ];

    const normalizar = (texto: string) =>
      texto
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");

    const obtenerLista = (valor: any): any[] => {
      if (valor === null || valor === undefined) return [];
      return Array.isArray(valor) ? valor : [valor];
    };

    const obtenerTexto = (valor: any): string | null => {
      if (valor === null || valor === undefined) return null;

      if (typeof valor === "object") {
        return valor["#text"] !== undefined
          ? String(valor["#text"])
          : null;
      }

      return String(valor);
    };

    const candidatas: any[] = [];
    const expedientesProcesados = new Set<string>();
    const tiposAnuncios: Record<string, number> = {};

    let totalEntradas = 0;
    // Guardamos la primera fecha de convocatoria de cada expediente y órgano
    const fechaPrimeraConvocatoria = new Map<string, string>();
    let totalConvocatoriasDia24 = 0;

    // Primera pasada: buscamos la fecha más antigua de convocatoria
    // de cada expediente y órgano de contratación
    for (const archivo of archivosAtom) {
      const xml = await readFile(
        path.join(carpeta, archivo),
        "utf-8",
      );

      const datos = parser.parse(xml);
      const entradas = obtenerLista(datos.feed?.entry);

      for (const entrada of entradas) {
        const carpetaLicitacion =
          entrada["cac-place-ext:ContractFolderStatus"];

        if (!carpetaLicitacion) continue;

        const expediente = obtenerTexto(
          carpetaLicitacion["cbc:ContractFolderID"],
        );

        if (!expediente) continue;

        const organo =
          obtenerTexto(
            carpetaLicitacion[
            "cac-place-ext:LocatedContractingParty"
            ]?.["cac:Party"]?.["cac:PartyName"]?.["cbc:Name"],
          ) ?? "SIN_ORGANO";

        const avisos = obtenerLista(
          carpetaLicitacion["cac-place-ext:ValidNoticeInfo"],
        );

        for (const aviso of avisos) {
          const tipo = obtenerTexto(
            aviso?.["cbc-place-ext:NoticeTypeCode"],
          );

          const fecha = obtenerTexto(
            aviso?.["cac-place-ext:AdditionalPublicationStatus"]?.[
            "cac-place-ext:AdditionalPublicationDocumentReference"
            ]?.["cbc:IssueDate"],
          );

          if (tipo !== "DOC_CN" || !fecha) continue;

          const clave = `${expediente}|${organo}`;
          const fechaAnterior = fechaPrimeraConvocatoria.get(clave);

          if (!fechaAnterior || fecha < fechaAnterior) {
            fechaPrimeraConvocatoria.set(clave, fecha);
          }
        }
      }
    }

    for (const archivo of archivosAtom) {
      const xml = await readFile(
        path.join(carpeta, archivo),
        "utf-8",
      );

      const datos = parser.parse(xml);
      const entradas = obtenerLista(datos.feed?.entry);

      totalEntradas += entradas.length;

      for (const entrada of entradas) {
        const carpetaLicitacion =
          entrada["cac-place-ext:ContractFolderStatus"];

        if (!carpetaLicitacion) continue;

        const avisos = obtenerLista(
          carpetaLicitacion["cac-place-ext:ValidNoticeInfo"],
        );

        for (const aviso of avisos) {
          const tipo = obtenerTexto(
            aviso?.["cbc-place-ext:NoticeTypeCode"],
          );

          const fecha = obtenerTexto(
            aviso?.["cac-place-ext:AdditionalPublicationStatus"]?.[
            "cac-place-ext:AdditionalPublicationDocumentReference"
            ]?.["cbc:IssueDate"],
          );

          if (!tipo) continue;

          // Contamos los anuncios publicados el 24 de noviembre
          if (fecha === "2026-11-24") {
            tiposAnuncios[tipo] = (tiposAnuncios[tipo] ?? 0) + 1;
          }

          // Solo analizamos convocatorias del 24 de noviembre
          // Solo analizamos convocatorias publicadas el 24 de noviembre
          if (tipo !== "DOC_CN" || fecha !== "2026-11-24") {
            continue;
          }

          const expediente = obtenerTexto(
            carpetaLicitacion["cbc:ContractFolderID"],
          );

          const proyecto =
            carpetaLicitacion["cac:ProcurementProject"];

          if (!expediente || !proyecto) continue;

          const titulo =
            obtenerTexto(proyecto["cbc:Name"]) ??
            obtenerTexto(entrada.title) ??
            "";

          const organo =
            obtenerTexto(
              carpetaLicitacion[
              "cac-place-ext:LocatedContractingParty"
              ]?.["cac:Party"]?.["cac:PartyName"]?.["cbc:Name"],
            ) ?? "SIN_ORGANO";

          const clave = `${expediente}|${organo}`;

          // Comprobamos que la primera convocatoria fue el 24 de noviembre
          const primeraFecha = fechaPrimeraConvocatoria.get(clave);

          if (primeraFecha !== "2026-11-24") {
            continue;
          }

          // Evitamos procesar varias veces el mismo expediente y órgano
          if (expedientesProcesados.has(clave)) continue;

          expedientesProcesados.add(clave);
          totalConvocatoriasDia24++;



          const descripcion =
            obtenerTexto(proyecto["cbc:Description"]) ?? "";

          const textoNormalizado = normalizar(
            `${titulo} ${descripcion}`,
          );

          const coincidenciasTexto = palabrasClave.filter(
            (palabra) =>
              textoNormalizado.includes(normalizar(palabra)),
          );

          const clasificaciones = obtenerLista(
            proyecto["cac:RequiredCommodityClassification"],
          );

          const cpv = clasificaciones
            .map((clasificacion: any) =>
              obtenerTexto(
                clasificacion?.["cbc:ItemClassificationCode"],
              ),
            )
            .filter((codigo): codigo is string => codigo !== null)
            .map((codigo) => codigo.trim());

          const coincidenciasCPV = cpv.filter((codigo) =>
            cpvRelevantes.some((familia) =>
              codigo.startsWith(familia),
            ),
          );

          if (
            coincidenciasTexto.length === 0 &&
            coincidenciasCPV.length === 0
          ) {
            continue;
          }

          const presupuesto =
            proyecto["cac:BudgetAmount"];

          const presupuestoSinIVA = obtenerTexto(
            presupuesto?.["cbc:TaxExclusiveAmount"],
          );

          const importe = Number(presupuestoSinIVA);

          // Solo incluimos presupuestos conocidos y menores de 70.000 €
          if (
            presupuestoSinIVA === null ||
            !Number.isFinite(importe) ||
            importe >= 70000
          ) {
            continue;
          }

          const enlaces = obtenerLista(entrada.link);

          const enlace =
            enlaces.find((link: any) =>
              link?.["@_rel"] === "alternate",
            )?.["@_href"] ??
            enlaces.find((link: any) => link?.["@_href"])?.["@_href"] ??
            null;


          // Extraemos los documentos asociados a la licitación
          const extraerDocumentos = (referencias: any) => {
            return obtenerLista(referencias)
              .map((referencia: any) => ({
                nombre: obtenerTexto(referencia?.["cbc:ID"]),
                url: obtenerTexto(
                  referencia?.["cac:Attachment"]?.[
                  "cac:ExternalReference"
                  ]?.["cbc:URI"],
                ),
              }))
              .filter(
                (documento: any) =>
                  documento.nombre && documento.url,
              );
          };

          // Pliego de cláusulas administrativas
          const documentosPCAP = extraerDocumentos(
            carpetaLicitacion["cac:LegalDocumentReference"],
          );

          // Pliego de prescripciones técnicas
          const documentosPPT = extraerDocumentos(
            carpetaLicitacion["cac:TechnicalDocumentReference"],
          );

          // Documentos adicionales
          const documentosAdicionales = extraerDocumentos(
            carpetaLicitacion["cac:AdditionalDocumentReference"],
          );


          candidatas.push({
            expediente,
            titulo,
            organoContratacion: organo,
            presupuestoSinIVA: importe,
            cpv,
            coincidenciasTexto,
            coincidenciasCPV,
            enlace,
            pcap: documentosPCAP,
            ppt: documentosPPT,
            adicionales: documentosAdicionales,
            archivoOrigen: archivo,
          });
        }
      }
    }

    // Guardamos los resultados en un archivo independiente
    const rutaCandidatas = path.join(
      process.cwd(),
      "datos",
      "candidatas-plataformas-agregadas.json",
    );

    await writeFile(
      rutaCandidatas,
      JSON.stringify(candidatas, null, 2),
      "utf-8",
    );

    res.json({
      archivosAnalizados: archivosAtom.length,
      totalEntradas,
      totalConvocatoriasDia24,
      tiposAnuncios,
      totalCandidatas: candidatas.length,
      limitePresupuesto: 70000,
      criterioPresupuesto: "Sin IVA",
      candidatas,
    });
  } catch (error) {
    console.error(
      "Error al analizar las plataformas agregadas:",
      error,
    );

    res.status(500).json({
      error: "No se pudieron analizar las plataformas agregadas",
      detalle:
        error instanceof Error
          ? error.message
          : "Error desconocido",
    });
  }
});


app.get("/api/debug/expediente/:id", async (req, res) => {
  try {
    const idBuscado = req.params.id;
    const carpeta = path.resolve("datos/noviembre-2026");
    const archivos = await readdir(carpeta);

    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_",
    });

    const resultados: any[] = [];

    for (const archivo of archivos.filter((a) =>
      a.toLowerCase().endsWith(".atom"),
    )) {
      const xml = await readFile(path.join(carpeta, archivo), "utf-8");
      const datos = parser.parse(xml);

      const entradas = datos.feed?.entry ?? [];
      const listaEntradas = Array.isArray(entradas) ? entradas : [entradas];

      for (const entrada of listaEntradas) {
        const carpetaContrato = entrada["cac-place-ext:ContractFolderStatus"];

        const expediente = carpetaContrato?.["cbc:ContractFolderID"];

        if (String(expediente) !== idBuscado) continue;

        const proyecto = carpetaContrato?.["cac:ProcurementProject"];
        const proceso =
          carpetaContrato?.["cac-place-ext:LocatedContractingParty"];

        const titulo =
          proyecto?.["cac:ProcurementProjectName"]?.["cbc:Name"] ??
          proyecto?.["cbc:Name"] ??
          null;

        const organoContratacion =
          proceso?.["cac:Party"]?.["cac:PartyName"]?.["cbc:Name"] ?? null;

        const avisos = carpetaContrato?.["cac-place-ext:ValidNoticeInfo"] ?? [];
        const listaAvisos = Array.isArray(avisos) ? avisos : [avisos];

        resultados.push({
          archivo,
          titulo,
          organoContratacion,
          idEntrada: entrada.id ?? null,
          actualizado: entrada.updated ?? null,
          enlaces: entrada.link ?? null,
          avisos: listaAvisos.map((aviso: any) => ({
            tipo: aviso["cbc-place-ext:NoticeTypeCode"]?.["#text"] ?? null,
            fecha:
              aviso["cac-place-ext:AdditionalPublicationStatus"]?.[
              "cac-place-ext:AdditionalPublicationDocumentReference"
              ]?.["cbc:IssueDate"] ?? null,
            referenciaPublicacion:
              aviso["cac-place-ext:AdditionalPublicationStatus"]?.[
              "cac-place-ext:AdditionalPublicationDocumentReference"
              ] ?? null,
            datosCompletos: aviso,
          })),
        });
      }
    }

    res.json({
      expediente: idBuscado,
      coincidencias: resultados.length,
      resultados,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "No se pudo inspeccionar el expediente",
    });
  }
});

// Endpoint para consultar las licitaciones de ambas fuentes
app.get("/api/licitaciones", async (req, res) => {
  try {
    // Cargamos las candidatas de perfiles directos
    const rutaCandidatas = path.join(
      process.cwd(),
      "datos",
      "candidatas-base.json",
    );

    const candidatas = JSON.parse(
      await readFile(rutaCandidatas, "utf-8"),
    );

    // Cargamos las candidatas de plataformas agregadas
    const rutaAgregadas = path.join(
      process.cwd(),
      "datos",
      "candidatas-plataformas-agregadas.json",
    );

    const agregadas = JSON.parse(
      await readFile(rutaAgregadas, "utf-8"),
    );

    // Cargamos los análisis manuales de los pliegos
    const rutaAnalisis = path.join(
      process.cwd(),
      "datos",
      "analisis-licitaciones.json",
    );

    const datosAnalisis = JSON.parse(
      await readFile(rutaAnalisis, "utf-8"),
    );

    // Relacionamos cada análisis con su expediente
    const analisisPorExpediente = new Map(
      datosAnalisis.licitaciones.map((analisis: any) => [
        analisis.expediente,
        analisis,
      ]),
    );

    // Identificamos las licitaciones por expediente y órgano
    const obtenerClave = (licitacion: any) =>
      `${licitacion.expediente}|${licitacion.organoContratacion}`;

    // Procesamos las candidatas de perfiles directos
    const resultados = candidatas.map((candidata: any) => ({
      ...candidata,
      tipoContratacion: clasificarContratacion(
        candidata.titulo,
        candidata.descripcion ?? "",
        candidata.cpv ?? [],
      ),
      analisis:
        analisisPorExpediente.get(candidata.expediente) ?? null,
    }));

    // Guardamos las claves para evitar duplicados
    const clavesProcesadas = new Set(
      resultados.map(obtenerClave),
    );

    // Incorporamos las candidatas de plataformas agregadas
    for (const candidata of agregadas) {
      const clave = obtenerClave(candidata);

      if (clavesProcesadas.has(clave)) continue;

      clavesProcesadas.add(clave);

      resultados.push({
        ...candidata,
        presupuestoConIVA: null,
        cumpleLimiteSinIVA:
          candidata.presupuestoSinIVA !== null &&
          Number(candidata.presupuestoSinIVA) < 70000,
        tipoContratacion: clasificarContratacion(
          candidata.titulo,
          candidata.descripcion ?? "",
          candidata.cpv ?? [],
        ),
        analisis:
          analisisPorExpediente.get(candidata.expediente) ?? null,
      });
    }

    // Filtramos por presupuesto inferior a 70.000 € sin IVA
    const licitacionesFiltradas = resultados.filter(
      (candidata: any) => candidata.cumpleLimiteSinIVA,
    );

    res.json({
      totalCandidatas: resultados.length,
      totalLicitaciones: licitacionesFiltradas.length,
      limitePresupuesto: 70000,
      criterioPresupuesto: "Sin IVA",
      licitaciones: licitacionesFiltradas,
    });
  } catch (error) {
    console.error("Error al cargar las licitaciones:", error);

    res.status(500).json({
      error: "No se pudieron cargar las licitaciones",
    });
  }
});
// Iniciamos el servidor
const PORT = process.env.PORT || 3000

app.listen(PORT, () => {
  console.log(`Servidor escuchando en el puerto ${PORT}`)
})
