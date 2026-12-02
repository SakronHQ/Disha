# Disha Mobile App (Flutter)

Supports **Wearer**, **Guardian**, and **Community Relay** roles on Android & iOS.

## Setup

1. Run `flutterfire configure` (or place `google-services.json` / `GoogleService-Info.plist`).
2. Ensure Android `AndroidManifest.xml` has `ACCESS_FINE_LOCATION`, `BLUETOOTH_SCAN`, `BLUETOOTH_CONNECT`, `FOREGROUND_SERVICE` and iOS `Info.plist` has `NSBluetoothAlwaysUsageDescription`, `NSLocationWhenInUseUsageDescription`, `UIBackgroundModes` (`bluetooth-central`).

## Run & Test

```powershell
flutter pub get
flutter test
flutter run
```
