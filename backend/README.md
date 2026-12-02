# Disha Firebase Backend

Firebase Security Rules (Firestore + RTDB) and TypeScript Cloud Functions.

## Setup & Test

```powershell
cd functions
npm install
npm test
npm run build
```

## Deploy

```powershell
firebase deploy --only firestore:rules,database,functions
```
