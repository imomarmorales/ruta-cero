<div align="center">
  <img src="public/ruta-cero-logo.png" alt="Ruta Cero" width="154" />
  <h1>Ruta Cero</h1>
  <p><strong>Repartos con cobro por CoDi o efectivo, seguimiento de entregas y corte de caja por ruta.</strong></p>
  <p>Hackatón México 2026 · Next.js 15 · TypeScript · Supabase · CoDi con Pey</p>
  <p><a href="#capturas">Capturas</a> · <a href="#recorrido">Recorrido</a> · <a href="#inicio-local">Inicio local</a> · <a href="#configuración">Configuración</a> · <a href="#pruebas">Pruebas</a></p>
</div>

Al terminar el reparto, ¿cuánto efectivo debe entregar el conductor? Ruta Cero separa el dinero cobrado por banco, el efectivo recibido y los pedidos que siguen pendientes de entrega.

## Capturas

Vistas de la demo del hackatón con datos ficticios. Selecciona una imagen para ampliarla.

<p align="center">
  <a href="docs/capturas/jornada.png"><img src="docs/capturas/jornada.png" width="100%" alt="El panel de administración separa los cobros por CoDi del efectivo por liquidar." /></a>
  <br />
  <em>El panel de administración separa los cobros por CoDi del efectivo por liquidar.</em>
</p>

<p align="center">
  <a href="docs/capturas/ruta.png"><img src="docs/capturas/ruta.png" width="32%" alt="El repartidor consulta la siguiente parada y los pedidos pendientes." /></a>
  <a href="docs/capturas/pedido.png"><img src="docs/capturas/pedido.png" width="32%" alt="En cada pedido registra el cobro y confirma la entrega por separado." /></a>
  <br />
  <em>Desde el móvil, el repartidor consulta la ruta y abre cada pedido para registrar el cobro y la entrega.</em>
</p>

<p align="center">
  <a href="docs/capturas/cierre.png"><img src="docs/capturas/cierre.png" width="100%" alt="Al cerrar la ruta, el sistema compara el efectivo recibido con el esperado." /></a>
  <br />
  <em>Al cerrar la ruta, el sistema compara el efectivo recibido con el esperado.</em>
</p>

## Recorrido

| Quién | Pantalla | Qué puede hacer |
| --- | --- | --- |
| Despacho | `/admin/orders` | Prepara pedidos y asígnalos a una ruta. |
| Reparto | `/driver` | Abre la parada, elige el medio de cobro y registra la entrega. |
| Administración | `/admin/routes` | Revisa incidencias y compara el efectivo esperado con el recibido. |

### El cobro y la entrega

Si un cliente paga por CoDi y el repartidor no logra entregar, el cobro queda registrado y el pedido sigue pendiente. Esa distinción permite revisar la incidencia antes del corte.

```mermaid
flowchart LR
  A[Pedido] --> B{Medio de cobro}
  B --> C[CoDi confirmado]
  B --> D[Efectivo recibido]
  C --> E[Confirmar entrega]
  D --> E
  E --> F[Corte por ruta]
```

## Inicio local

Esta edición conserva el código del hackatón. La demo alojada se retiró. Para trabajar en local usa Node.js 24 y npm 11.

```bash
git clone https://github.com/imomarmorales/ruta-cero.git
cd ruta-cero
npm ci
npm test
```

Copia [`.env.example`](.env.example) a `.env.local`. Completa la configuración de Supabase antes de iniciar la aplicación. Las pruebas unitarias funcionan sin credenciales.

Ejecuta `npm run dev` y abre [localhost:3000](http://localhost:3000).

## Configuración

1. Crea un proyecto de desarrollo en Supabase. Añade a `.env.local` la URL y las claves que indica la plantilla. Reserva `SUPABASE_SERVICE_ROLE_KEY` para el servidor.
2. En el editor SQL ejecuta los archivos de [migraciones](supabase/migrations) en orden de nombre. Revisa [los datos de ejemplo](supabase/seed_demo.sql) antes de cargarlos en la base de desarrollo.
3. Crea dos usuarios en Auth. En `memberships` vincula cada `user_id` con el `business_id` de la semilla, uno con rol `admin` y otro con `driver`. Desde administración crea una ruta y asígnala al repartidor.
4. Reinicia el servidor y entra en [`/login`](http://localhost:3000/login) con la cuenta que creaste.

> [!IMPORTANT]
> Conserva `PAYMENTS_MODE=disabled` para explorar el proyecto. Los cobros reales requieren una cuenta de Pey propia, credenciales de servidor y un webhook HTTPS con firma verificada. Mantén las claves privadas fuera de `NEXT_PUBLIC_*` y de Git.

## Pruebas

```bash
npm test
npm run typecheck
npm run build
```

[Los casos de Vitest](tests/payments-p01-p14.test.ts) usan datos de prueba y firmas generadas en cada ejecución. Para revisar la implementación, empieza por las [pantallas y rutas API](src/app), la [lógica del servidor](src/lib) y las [políticas de acceso](supabase/migrations).

---

**También en el hackatón** · [Encore](https://github.com/imomarmorales/encore) · [Aprendio](https://github.com/imomarmorales/aprendio) · [Trato Hecho](https://github.com/imomarmorales/trato-hecho)
