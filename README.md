# ComprasMSI

ComprasMSI is an Android app for tracking installment purchases and understanding how much you owe, how much is due each month, and which charges have already been covered.

It works locally without accounts or cloud services. Data is stored in SQLite on the device.

## Features

- Register purchases with a total amount, installment count, and first-charge date.
- View remaining debt and covered charges for each purchase.
- Mark charges manually as paid and distinguish them from charges automatically covered after their due date.
- View pending charges for the month and the monthly projection.
- Search, filter, and sort purchases by category, card, status, and amount.
- Permanently edit or delete purchases.
- Organize purchases by card, merchant, and category.

## Interface

The app uses Expo Router and is designed for Android in dark mode, with tab navigation and detail, edit, and registration screens.

## Technologies

- Expo SDK 58
- React Native 0.88
- React 19
- Expo Router
- Expo SQLite
- TypeScript
- Vitest

## Download

Published releases are available on [GitHub Releases](https://github.com/OsvaldoMrn/ComprasMSI/releases).

On Android, install the APK and allow installation from external sources if the system requests it.

## Local Development

Requirements:

- Node.js
- pnpm
- Android Studio or a compatible physical device

Install dependencies:

```powershell
pnpm install
```

Start Expo:

```powershell
pnpm expo start
```

Run tests:

```powershell
pnpm test
```

## Builds

The project includes EAS profiles for development, preview, and production.

```powershell
pnpm dlx eas-cli@latest build --profile preview --platform android
pnpm dlx eas-cli@latest build --profile production --platform android
```

## Privacy and Data

ComprasMSI does not use a backend. Purchases, categories, merchants, and cards are stored locally using SQLite.

Uninstalling the app or clearing its storage deletes the saved information. Export and cloud synchronization are not currently available.

## License

This project is available under the [MIT License](LICENSE).
