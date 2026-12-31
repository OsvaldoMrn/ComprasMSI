# ComprasMSI

ComprasMSI es una aplicación Android para registrar compras a meses sin intereses y entender cuánto debes, cuánto corresponde pagar cada mes y cuáles cargos ya están cubiertos.

Funciona de forma local y sin cuentas ni servicios en la nube. La información se almacena en SQLite dentro del dispositivo.

## Funciones

- Registrar compras con monto total, plazo y fecha del primer cargo.
- Consultar la deuda restante y los cargos cubiertos por compra.
- Marcar manualmente cargos pagados y distinguirlos de los cubiertos automáticamente al vencer.
- Consultar los cargos pendientes del mes y la proyección mensual.
- Buscar, filtrar y ordenar compras por categoría, tarjeta, estado y importe.
- Editar o eliminar compras permanentemente.
- Clasificar compras por tarjeta, comercio y categoría.

## Interfaz

La aplicación usa Expo Router y está diseñada para Android en modo oscuro, con navegación por pestañas y pantallas de detalle, edición y registro.

## Tecnologías

- Expo SDK 58
- React Native 0.88
- React 19
- Expo Router
- Expo SQLite
- TypeScript
- Vitest

## Descargar

Las versiones publicadas están disponibles en [GitHub Releases](https://github.com/OsvaldoMrn/ComprasMSI/releases).

Instala el APK desde Android permitiendo la instalación de orígenes externos si el sistema lo solicita.

## Desarrollo local

Requisitos:

- Node.js
- pnpm
- Android Studio o un dispositivo físico con conexión compatible

Instala las dependencias:

```powershell
pnpm install
```

Inicia Expo:

```powershell
pnpm expo start
```

Ejecuta las pruebas:

```powershell
pnpm test
```

## Builds

El proyecto incluye perfiles EAS para desarrollo, preview y producción.

```powershell
pnpm dlx eas-cli@latest build --profile preview --platform android
pnpm dlx eas-cli@latest build --profile production --platform android
```

## Privacidad y datos

ComprasMSI no usa un backend. Sus compras, categorías, comercios y tarjetas se guardan localmente mediante SQLite.

Eliminar la aplicación o borrar los datos de almacenamiento elimina la información guardada. Actualmente no existe una exportación ni sincronización a la nube.

## Licencia

Este proyecto está disponible bajo la [Licencia MIT](LICENSE).
