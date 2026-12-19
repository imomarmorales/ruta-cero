import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  LayoutDashboard,
  Lock,
  MapPin,
  PlayCircle,
  QrCode,
  ShieldCheck,
  Smartphone,
  Truck,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { getPaymentsMode, hasSupabaseServerConfig } from "@/lib/env";

const PREVIEW_G1_ORDER_ID = "33333333-3333-4333-8333-333333333302";
const SEEDED_G1_ORDER_ID = "33333333-3333-4333-8333-333333333301";

function RouteMapIllustration() {
  return (
    <div className="relative overflow-hidden rounded-[22px] border border-bosque/15 bg-bosque p-5 text-niebla shadow-[0_20px_50px_rgba(16,46,43,0.18)] sm:p-6">
      {/* Encabezado del mapa */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-lima">
          <span className="h-2 w-2 rounded-full bg-lima motion-safe:animate-pulse" />
          <span>Entrega en curso</span>
        </div>
        <span className="font-mono text-xs text-niebla/75">Ruta Norte · Hoy</span>
      </div>

      {/* Mapa vectorial estilizado con línea de ruta animada */}
      <div className="relative mt-4 overflow-hidden rounded-2xl border border-white/10 bg-[#0C2522] p-3">
        <svg
          viewBox="0 0 420 230"
          className="h-auto w-full"
          role="img"
          aria-label="Mapa ilustrativo de una ruta de entregas con tres paradas: una pagada, una en curso y una pendiente"
        >
          {/* Cuadrícula sutil de calles */}
          <g stroke="rgba(244,246,242,0.07)" strokeWidth="1.2">
            <line x1="0" y1="45" x2="420" y2="45" />
            <line x1="0" y1="105" x2="420" y2="105" />
            <line x1="0" y1="165" x2="420" y2="165" />
            <line x1="75" y1="0" x2="75" y2="230" />
            <line x1="170" y1="0" x2="170" y2="230" />
            <line x1="275" y1="0" x2="275" y2="230" />
            <line x1="360" y1="0" x2="360" y2="230" />
          </g>

          {/* Manzanas suaves */}
          <rect x="88" y="56" width="68" height="38" rx="8" fill="rgba(244,246,242,0.04)" />
          <rect x="184" y="116" width="78" height="38" rx="8" fill="rgba(244,246,242,0.04)" />
          <rect x="288" y="56" width="58" height="38" rx="8" fill="rgba(244,246,242,0.04)" />

          {/* Ruta base punteada */}
          <path
            d="M 52 178 C 110 178, 128 112, 206 112 C 278 112, 294 58, 366 58"
            fill="none"
            stroke="rgba(244,246,242,0.20)"
            strokeWidth="4"
            strokeDasharray="6 6"
            strokeLinecap="round"
          />

          {/* Línea de ruta que se dibuja suavemente */}
          <path
            d="M 52 178 C 110 178, 128 112, 206 112 C 278 112, 294 58, 366 58"
            fill="none"
            stroke="#C9FA73"
            strokeWidth="4.5"
            strokeLinecap="round"
            className="rc-route-line"
          />

          {/* Parada 1: Pagada y entregada */}
          <g transform="translate(52, 178)">
            <circle r="13" fill="#288C77" stroke="#F4F6F2" strokeWidth="2.5" />
            <path
              d="M -4.5 0.5 L -1.2 3.8 L 5 -3.2"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
          <g transform="translate(18, 198)">
            <rect width="106" height="22" rx="6" fill="rgba(16,46,43,0.92)" stroke="rgba(40,140,119,0.55)" />
            <text x="10" y="14.5" fill="#F4F6F2" fontSize="10" fontWeight="700">
              1. Pagado · CoDi
            </text>
          </g>

          {/* Parada 2: Entrega en curso */}
          <g transform="translate(206, 112)">
            <circle r="20" fill="rgba(201,250,115,0.18)" />
            <circle r="12" fill="#C9FA73" stroke="#102E2B" strokeWidth="3" />
          </g>
          <g transform="translate(148, 66)">
            <rect width="136" height="28" rx="8" fill="#102E2B" stroke="#C9FA73" strokeWidth="1.2" />
            <text x="12" y="18" fill="#C9FA73" fontSize="10.5" fontWeight="800">
              2. En curso · Café Bosque
            </text>
          </g>

          {/* Parada 3: Pendiente */}
          <g transform="translate(366, 58)">
            <circle r="11" fill="#102E2B" stroke="#F4F6F2" strokeWidth="2.5" strokeOpacity="0.65" />
            <circle r="4" fill="#F4F6F2" fillOpacity="0.7" />
          </g>
          <g transform="translate(306, 80)">
            <rect width="100" height="22" rx="6" fill="rgba(16,46,43,0.88)" stroke="rgba(244,246,242,0.2)" />
            <text x="12" y="14.5" fill="rgba(244,246,242,0.8)" fontSize="10" fontWeight="600">
              3. Pendiente
            </text>
          </g>
        </svg>
      </div>

      {/* Resumen vivo al pie del mapa */}
      <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-white/[0.07] p-3 text-center">
        <div>
          <p className="text-[11px] text-niebla/70">Avance</p>
          <p className="mt-0.5 font-display text-sm font-extrabold text-white">2 / 3 paradas</p>
        </div>
        <div className="border-x border-white/10">
          <p className="text-[11px] text-niebla/70">Cobro CoDi</p>
          <p className="mt-0.5 font-display text-sm font-extrabold text-lima">Confirmado</p>
        </div>
        <div>
          <p className="text-[11px] text-niebla/70">Diferencia</p>
          <p className="mt-0.5 font-display text-sm font-extrabold text-white">$0.00</p>
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  const paymentsMode = getPaymentsMode();
  const supabaseReady = hasSupabaseServerConfig();
  const showLocalDiagnostics = process.env.NODE_ENV === "development";

  return (
    <main className="min-h-screen bg-niebla">
      <header className="border-b border-bosque/10 bg-bosque text-niebla">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <Logo inverted />
          <Link
            href="/login"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-lima px-4 py-2 text-sm font-semibold text-bosque transition hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-lima focus:ring-offset-2 focus:ring-offset-bosque"
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
            <span>Iniciar sesión</span>
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        {/* Hero 2 columnas: copy directo + mapa de ruta en curso */}
        <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-6">
            <p className="inline-flex items-center gap-2 rounded-full border border-bosque/15 bg-white px-3 py-1 text-xs font-semibold text-bosque">
              <ShieldCheck className="h-3.5 w-3.5 text-esmeralda" aria-hidden="true" />
              <span>Ruta Cero · Cobro CoDi al entregar</span>
            </p>
            <h1 className="mt-4 font-display text-3xl font-extrabold leading-[1.1] tracking-tight text-bosque sm:text-5xl">
              Cada entrega cuenta. Cada pago cuadra.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-tinta/85 sm:text-lg">
              Organiza rutas, registra entregas y concilia los pagos en un solo lugar.
            </p>

            {/* CTA principal + Video secundario */}
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Link
                href="/login"
                className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-bosque px-6 py-3 text-sm font-bold text-lima shadow-sm transition hover:bg-bosque/95 focus:outline-none focus:ring-2 focus:ring-bosque focus:ring-offset-2"
              >
                <span>Probar la app</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a
                href="https://youtu.be/zTcuXLQr7GY"
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl border border-bosque/20 bg-white px-5 py-3 text-sm font-semibold text-bosque transition hover:border-esmeralda hover:bg-bosque/5 focus:outline-none focus:ring-2 focus:ring-esmeralda focus:ring-offset-2"
              >
                <PlayCircle className="h-4 w-4 text-esmeralda" aria-hidden="true" />
                <span>Mira el video de prueba</span>
                <ExternalLink className="h-3.5 w-3.5 opacity-60 transition group-hover:opacity-100" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="lg:col-span-6">
            <RouteMapIllustration />
          </div>
        </div>

        {/* Accesos por rol: Soy repartidor / Soy administrador */}
        <div className="mt-12">
          <h2 className="font-display text-lg font-extrabold text-bosque sm:text-xl">
            Elige cómo quieres probar Ruta Cero
          </h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <Link
              href="/driver"
              className="group flex min-h-[180px] flex-col justify-between rounded-card border-2 border-bosque bg-bosque p-6 text-niebla shadow-md transition hover:bg-bosque/95 focus:outline-none focus:ring-2 focus:ring-bosque focus:ring-offset-2"
            >
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-lima/15 px-3 py-1 text-xs font-semibold text-lima">
                  <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                  Vista móvil
                </span>
                <h3 className="mt-3 font-display text-2xl font-bold text-white">Soy repartidor</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-niebla/85">
                  Consulta tu ruta del día, cobra con QR CoDi o efectivo y confirma cada entrega
                  física en segundos.
                </p>
              </div>
              <div className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-lima">
                <span>Probar como repartidor</span>
                <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1 motion-reduce:transform-none" aria-hidden="true" />
              </div>
            </Link>

            <Link
              href="/admin"
              className="group flex min-h-[180px] flex-col justify-between rounded-card border border-bosque/20 bg-white p-6 shadow-sm transition hover:border-esmeralda focus:outline-none focus:ring-2 focus:ring-esmeralda focus:ring-offset-2"
            >
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-niebla px-3 py-1 text-xs font-semibold text-bosque">
                  <LayoutDashboard className="h-3.5 w-3.5 text-esmeralda" aria-hidden="true" />
                  Panel de escritorio
                </span>
                <h3 className="mt-3 font-display text-2xl font-bold text-bosque">
                  Soy administrador
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-tinta/80">
                  Crea pedidos, asigna rutas, sigue los cobros en tiempo real y cierra la caja sin
                  diferencias.
                </p>
              </div>
              <div className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-bosque">
                <span>Abrir administración</span>
                <ArrowRight className="h-4 w-4 text-esmeralda transition group-hover:translate-x-1 motion-reduce:transform-none" aria-hidden="true" />
              </div>
            </Link>
          </div>
        </div>

        {/* 3 pasos claros de flujo */}
        <div className="mt-10">
          <h2 className="font-display text-lg font-extrabold text-bosque sm:text-xl">
            Cómo funciona en 3 pasos
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {[
              {
                step: "1",
                icon: MapPin,
                title: "Asigna la ruta",
                desc: "Organiza los pedidos del día y asígnalos a cada repartidor desde el panel.",
              },
              {
                step: "2",
                icon: Truck,
                title: "Registra la entrega",
                desc: "El repartidor cobra con QR CoDi o efectivo y marca la entrega física al llegar.",
              },
              {
                step: "3",
                icon: ClipboardCheck,
                title: "Revisa el cierre",
                desc: "Concilia los pagos digitales confirmados y el efectivo contado en un recibo claro.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="rounded-card border border-bosque/10 bg-white p-5 shadow-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-niebla text-esmeralda">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-xs font-bold text-bosque/45">0{item.step}</span>
                  </div>
                  <h3 className="mt-3 font-display text-base font-bold text-bosque">{item.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-tinta/80">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Nota breve de respaldo técnico */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-bosque/10 bg-white/75 px-4 py-3 text-xs text-tinta/75">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-esmeralda" aria-hidden="true" />
            Cobros CoDi vía Pey confirmados automáticamente en servidor, con entrega física registrada por separado.
          </span>
          <span className="font-semibold text-bosque">Hackatón México 2026</span>
        </div>

        {paymentsMode !== "live" && (
          <p className="mt-4 rounded-xl border border-bosque/10 bg-white px-4 py-3 text-sm text-bosque">
            La versión de evaluación permite probar el flujo completo con efectivo. CoDi está pendiente de validación bancaria.
          </p>
        )}

        {showLocalDiagnostics && (
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="rounded-card border border-bosque/15 bg-white p-5 shadow-sm">
              <h2 className="font-display text-sm font-bold text-bosque">
                Estado de configuración local
              </h2>
              <ul className="mt-3 space-y-2 text-sm text-tinta">
                <li className="flex items-center justify-between">
                  <span>
                    Modo de pagos (<code>PAYMENTS_MODE</code>)
                  </span>
                  <span className="rounded-md bg-niebla px-2.5 py-0.5 font-mono text-xs font-semibold text-bosque">
                    {paymentsMode}
                  </span>
                </li>
                <li className="flex items-center justify-between">
                  <span>Supabase servidor</span>
                  <span className="rounded-md bg-niebla px-2.5 py-0.5 font-mono text-xs font-semibold text-bosque">
                    {supabaseReady ? "configurado" : "pendiente"}
                  </span>
                </li>
              </ul>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-card border border-bosque/15 bg-white p-5 shadow-sm">
              <div>
                <h2 className="font-display text-sm font-bold text-bosque">
                  Prueba técnica Gate G1 ($0.01 MXN)
                </h2>
                <p className="mt-1 text-xs text-tinta/75">
                  Acceso directo a la pantalla de cobro CoDi de 1 centavo.
                </p>
              </div>
              <Link
                href={`/driver/orders/${supabaseReady ? SEEDED_G1_ORDER_ID : PREVIEW_G1_ORDER_ID}/collect`}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-bosque px-3.5 py-2 text-xs font-semibold text-niebla hover:bg-bosque/90"
              >
                <QrCode className="h-4 w-4 text-lima" aria-hidden="true" />
                <span>Cobro G1</span>
              </Link>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
