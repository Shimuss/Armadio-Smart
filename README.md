# Armadio

Guardaroba digitale personale: Armadio, Outfit e Profilo. Web app installabile (PWA), tutti i dati restano nel browser del telefono.

## Pubblicare su GitHub Pages

1. Crea un repository **pubblico** su github.com (es. `armadio`).
2. Carica il **contenuto** della cartella `dist` (non la cartella stessa) con "Add file → Upload files".
3. Settings → Pages → Source: "Deploy from a branch", Branch: `main`, cartella `/ (root)` → Save.
4. Dopo 1–2 minuti l'app è su `https://<tuo-utente>.github.io/armadio/`.

## Installare sul telefono

- **iPhone:** apri il link in Safari → Condividi → Aggiungi alla schermata Home.
- **Android:** apri il link in Chrome → menu ⋮ → Installa app.

## Sviluppo

```bash
npm install
npm run dev      # anteprima locale
npm run build    # crea la cartella dist
```

Tecnologie: React + TypeScript + Vite, Konva per l'editor outfit, IndexedDB per i dati, `@imgly/background-removal` per lo scontorno nel browser (licenza AGPL-3.0; il modello si scarica la prima volta e poi resta in cache).

Per l'APK Android e l'app nativa iPhone il passo successivo è aggiungere Capacitor a questo stesso progetto.
