
import { useEffect, useState } from 'react'
import './App.css'
import { FileText, Wallet, Scale, CalendarClock } from 'lucide-react'


interface CriterioBaremo {
  criterio: string
  puntos: number
  comoSeCalcula: string
}

interface AnalisisLicitacion {
  relevancia: {
    nivel: string
    explicacion: string
  }
  quePiden: string
  cuantoPagan: {
    presupuestoSinIVA: number
    presupuestoConIVA: number
    duracion: string
    prorrogas: string
    formaPago: string
  }
  baremo: {
    criterios: CriterioBaremo[]
    formulaPrecio: string
    ofertaAnormal: string
  }
  cierre: {
    fecha: string
    hora: string
    plataforma: string
    presentacion: string
    confirmado: boolean
  }
}

interface Licitacion {
  expediente: string
  titulo: string
  tipoContratacion: string
  organoContratacion: string
  presupuestoSinIVA: number | string | null
  presupuestoConIVA: number | string | null
  enlace: string | null
  analisis: AnalisisLicitacion | null
}

// Formateamos los importes en euros con el formato español
function formatearImporte(importe: number | string | null): string {
  if (importe === null) return 'No disponible'

  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
  }).format(Number(importe))
}

// Calculamos si el plazo de presentación sigue abierto
function obtenerEstadoCierre(
  fecha: string,
  hora: string,
  confirmado: boolean
): string {
  if (!confirmado) return 'Fecha pendiente de confirmar'

  const fechaCierre = new Date(`${fecha}T${hora}:00`)
  const ahora = new Date()

  return fechaCierre < ahora ? 'Plazo vencido' : 'Plazo abierto'
}

function App() {

  const [temaOscuro, setTemaOscuro] = useState(
    () => localStorage.getItem('tema') === 'oscuro'
  )

  // Guardamos la preferencia del usuario
  useEffect(() => {
    localStorage.setItem('tema', temaOscuro ? 'oscuro' : 'claro')
  }, [temaOscuro])
  const [licitaciones, setLicitaciones] = useState<Licitacion[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  // Guardamos la licitación cuyo detalle se está consultando
  const [licitacionSeleccionada, setLicitacionSeleccionada] =
    useState<Licitacion | null>(null)

  // Consultamos las licitaciones al backend
  useEffect(() => {
    const obtenerLicitaciones = async () => {
      try {
        const respuesta = await fetch(
          'https://licitaciones-backend-8mkl.onrender.com/api/licitaciones'
        )
        if (!respuesta.ok) {
          throw new Error('No se pudieron obtener las licitaciones')
        }

        const datos = await respuesta.json()
        setLicitaciones(datos.licitaciones)
      } catch {
        setError('No se ha podido conectar con el servidor')
      } finally {
        setCargando(false)
      }
    }

    obtenerLicitaciones()
  }, [])


  return (
    <main className={temaOscuro ? 'tema-oscuro' : 'tema-claro'}>      <header>
      <h1>Licitaciones públicas</h1>
      <p>
        Contratos publicados el 24 de noviembre de 2026 relacionados con
        desarrollo web, software e inteligencia artificial.
      </p>
      <button
        className="boton-tema"
        onClick={() => setTemaOscuro(!temaOscuro)}
      >
        {temaOscuro ? '☀️ Tema claro' : '🌙 Tema oscuro'}
      </button>
    </header>

      {cargando && <p>Cargando licitaciones...</p>}

      {error && <p>{error}</p>}

      {!cargando && !error && (
        <>
          <div className="criterios-busqueda">
            <span>Publicación: <strong>24/11/2026</strong></span>
            <span>Presupuesto: <strong>Menos de 70.000 € sin IVA</strong></span>
            <span>Resultados: <strong>{licitaciones.length}</strong></span>
          </div>
          <section>

            {licitaciones.map((licitacion) => (

              <article
                key={`${licitacion.expediente}-${licitacion.organoContratacion}`}
                className="tarjeta-licitacion"
              >                <span className="etiqueta-tipo">
                  {licitacion.tipoContratacion}
                </span>

                <h3 className="titulo-licitacion">
                  {licitacion.titulo}
                </h3>
                <p className="expediente">
                  Expediente: {licitacion.expediente}
                </p>

                <div className="datos-licitacion">
                  <p>
                    <strong>Órgano de contratación</strong>
                    <span>{licitacion.organoContratacion}</span>
                  </p>

                  <div className="presupuestos">
                    <div>
                      <span>Presupuesto sin IVA</span>
                      <strong>
                        {formatearImporte(licitacion.presupuestoSinIVA)}
                      </strong>
                    </div>

                    <div>
                      <span>Presupuesto con IVA</span>
                      <strong>
                        {formatearImporte(licitacion.presupuestoConIVA)}
                      </strong>
                    </div>
                  </div>
                </div>

                {licitacion.analisis && (
                  <div className="relevancia">
                    <strong>
                      Relevancia: {licitacion.analisis.relevancia.nivel}
                    </strong>
                    <p>{licitacion.analisis.relevancia.explicacion}</p>
                  </div>
                )}

                {!licitacion.analisis && (
                  <p className="analisis-pendiente">
                    Análisis de los pliegos pendiente de completar.
                  </p>
                )}

                <button
                  className="boton-detalles"
                  onClick={() => setLicitacionSeleccionada(licitacion)}
                >
                  Ver detalles
                </button>

                {licitacion.enlace && (
                  <a
                    href={licitacion.enlace}
                    target="_blank"
                    rel="noreferrer"
                    className="enlace-expediente"
                  >
                    Consultar expediente →
                  </a>
                )}
              </article>

            ))}
          </section>

          {licitacionSeleccionada && (
            <div
              className="fondo-modal"
              onClick={() => setLicitacionSeleccionada(null)}
            >
              <div
                className="ventana-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="titulo-modal"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="cabecera-modal">
                  <div>
                    <span className="expediente">
                      Expediente: {licitacionSeleccionada.expediente}
                    </span>
                    <h2 id="titulo-modal">{licitacionSeleccionada.titulo}</h2>
                  </div>

                  <button
                    className="boton-cerrar-modal"
                    onClick={() => setLicitacionSeleccionada(null)}
                    aria-label="Cerrar ventana"
                  >
                    ×
                  </button>
                </div>

                <div className="contenido-modal">
                  <p>
                    <strong>Órgano de contratación:</strong>{' '}
                    {licitacionSeleccionada.organoContratacion}
                  </p>

                  <div className="presupuestos">
                    <div>
                      <span>Presupuesto sin IVA</span>
                      <strong>
                        {formatearImporte(licitacionSeleccionada.presupuestoSinIVA)}
                      </strong>
                    </div>
                    <div>
                      <span>Presupuesto con IVA</span>
                      <strong>
                        {formatearImporte(licitacionSeleccionada.presupuestoConIVA)}
                      </strong>
                    </div>
                  </div>

                  {licitacionSeleccionada.analisis && (
                    <>
                      <div className="relevancia">
                        <strong>
                          Relevancia: {licitacionSeleccionada.analisis.relevancia.nivel}
                        </strong>
                        <p>{licitacionSeleccionada.analisis.relevancia.explicacion}</p>
                      </div>

                      <details className="apartado-modal" open>
                        <summary>
                          <FileText size={21} />
                          <span>Qué piden</span>
                        </summary>
                        <p>{licitacionSeleccionada.analisis.quePiden}</p>
                      </details>
                      <details className="apartado-modal">
                        <summary>
                          <Wallet size={21} />
                          <span>Cuánto pagan</span>
                        </summary>
                        <p>
                          <strong>Duración:</strong>{' '}
                          {licitacionSeleccionada.analisis.cuantoPagan.duracion}
                        </p>
                        <p>
                          <strong>Prórrogas:</strong>{' '}
                          {licitacionSeleccionada.analisis.cuantoPagan.prorrogas}
                        </p>
                        <p>
                          <strong>Forma de pago:</strong>{' '}
                          {licitacionSeleccionada.analisis.cuantoPagan.formaPago}
                        </p>
                      </details>

                      <details className="apartado-modal">
                        <summary>
                          <Scale size={21} />
                          <span>Baremo de adjudicación</span>
                        </summary>
                        <table>
                          <thead>
                            <tr>
                              <th>Criterio</th>
                              <th>Puntos</th>
                              <th>Cómo se calcula</th>
                            </tr>
                          </thead>
                          <tbody>
                            {licitacionSeleccionada.analisis.baremo.criterios.map(
                              (criterio, indice) => (
                                <tr key={indice}>
                                  <td>{criterio.criterio}</td>
                                  <td>{criterio.puntos}</td>
                                  <td>{criterio.comoSeCalcula}</td>
                                </tr>
                              )
                            )}
                          </tbody>
                        </table>

                        <p>
                          <strong>Fórmula del precio:</strong>{' '}
                          {licitacionSeleccionada.analisis.baremo.formulaPrecio}
                        </p>
                        <p>
                          <strong>Ofertas anormales:</strong>{' '}
                          {licitacionSeleccionada.analisis.baremo.ofertaAnormal}
                        </p>
                      </details>

                      <details className="apartado-modal">
                        <summary>
                          <CalendarClock size={21} />
                          <span>Plazo y presentación</span>
                        </summary>
                        <p>
                          <strong>Fecha:</strong>{' '}
                          {licitacionSeleccionada.analisis.cierre.fecha}
                        </p>
                        <p>
                          <strong>Hora:</strong>{' '}
                          {licitacionSeleccionada.analisis.cierre.hora}
                        </p>
                        <p>
                          <strong>Presentación:</strong>{' '}
                          {licitacionSeleccionada.analisis.cierre.presentacion}
                        </p>
                        <p>
                          <strong>Plataforma:</strong>{' '}
                          {licitacionSeleccionada.analisis.cierre.plataforma}
                        </p>
                        <strong>
                          {obtenerEstadoCierre(
                            licitacionSeleccionada.analisis.cierre.fecha,
                            licitacionSeleccionada.analisis.cierre.hora,
                            licitacionSeleccionada.analisis.cierre.confirmado
                          )}
                        </strong>
                      </details>
                    </>
                  )}

                  {licitacionSeleccionada.enlace && (
                    <a
                      href={licitacionSeleccionada.enlace}
                      target="_blank"
                      rel="noreferrer"
                      className="enlace-expediente"
                    >
                      Consultar expediente en PLACSP →
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}

        </>
      )}
    </main>
  )

}

export default App
