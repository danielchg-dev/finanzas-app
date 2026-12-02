# Finanzas App

Aplicación de finanzas personales para controlar gastos, ingresos, cuentas y presupuestos. Funciona en Android y en la web con un solo código.

## Funciones

**Versión 1 (en construcción)**
- Inicio de sesión con Google o correo, y desbloqueo con huella
- Varias cuentas (ahorros, Nequi, efectivo, tarjeta) con su saldo
- Registro de gastos, ingresos y transferencias
- Categorías personalizables
- Presupuestos mensuales por categoría con alertas
- Resumen del mes con gráficas

**Próximas versiones**
- Pagos recurrentes, metas de ahorro, tarjetas de crédito y deudas
- Importar extractos bancarios
- Presupuestos de viaje con varias monedas y gastos compartidos
- Categorización automática, lectura de facturas y asistente con IA

## Tecnologías

- [Expo](https://expo.dev) (React Native + TypeScript) con Expo Router
- [Supabase](https://supabase.com): base de datos PostgreSQL, autenticación y almacenamiento
- [EAS Update](https://docs.expo.dev/eas-update/introduction/): actualizaciones sin recompilar la app

## Cómo ejecutarla

1. Instala las dependencias:
   ```bash
   npm install
   ```
2. Copia `.env.example` como `.env.local` y completa la URL y la clave pública de tu proyecto Supabase.
3. Inicia el servidor de desarrollo:
   ```bash
   npx expo start
   ```
   Presiona `w` para abrirla en el navegador, o escanea el código QR con la app de desarrollo instalada en tu Android.

## Actualizaciones sin recompilar

La app usa EAS Update. Los cambios de código (pantallas, lógica, estilos) se publican sin generar un APK nuevo:

```bash
npm run update:preview      # publica en el canal de pruebas
npm run update:production   # publica en el canal de producción
```

Al cerrar y volver a abrir la app, descarga la actualización. Solo hace falta un build nuevo cuando se agregan librerías con código nativo; la política `fingerprint` detecta esos casos y evita enviar una actualización incompatible.

| Comando | Para qué sirve |
|---|---|
| `npm run build:dev` | APK de desarrollo (recarga en vivo mientras se programa) |
| `npm run build:preview` | APK para usar la app en el celular y recibir actualizaciones |
| `npm run typecheck` | Revisa los tipos de TypeScript |
| `npm run lint` | Revisa el estilo del código |

## Licencia

MIT
