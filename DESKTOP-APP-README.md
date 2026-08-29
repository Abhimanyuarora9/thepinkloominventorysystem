# The Pink Loom — Desktop App (Windows)

This turns the inventory & billing system into a **standalone Windows application** —
a proper desktop program with its own window, Start-menu entry, and desktop icon.
No browser, no terminal, works fully offline. Built with Electron.

---

## For the shop (installing the finished app)

Once the installer is built, you'll have a file like:

```
dist-app\The Pink Loom Setup 1.0.0.exe
```

Double-click it → choose an install location → Finish. The app appears in the
Start menu and on the desktop as **The Pink Loom** (lotus icon). Launch it like
any other program.

- Your data (products, purchases, invoices, full accounting history) is stored
  locally on that PC at:
  `C:\Users\<you>\AppData\Roaming\The Pink Loom\data\pinkloom.db`
- On first launch it seeds a starter catalogue you can edit or delete.
- **Back up** the `pinkloom.db` file above to keep your records safe. (In the app
  menu: File → Open Data Folder.)

---

## To build the installer (one time, on a Windows PC)

You need **Node.js 22.5 or newer** installed (https://nodejs.org — pick the LTS/Current
that is 22.5+). Then, in this project folder:

**Easiest:** double-click **`build-windows.bat`**.

**Or manually:**
```bat
npm install
npm install --prefix server
npm install --prefix client
npm run build-client
npx electron-builder --win
```

The finished installer lands in `dist-app\`.

> Note: the installer must be built **on Windows** (or with Wine on Linux). Building
> on a plain Mac/Linux box will stop at the Windows code-signing step.

---

## Try it without building an installer

To just run the desktop app straight from source (great for testing):
```bat
npm install
npm install --prefix server
npm install --prefix client
npm run build-client
npm run electron
```
This opens the app window immediately.

---

## Still want the web version?

It's all still here. Run `npm run web` (builds the UI and serves it at
http://localhost:4000), or `npm run dev` for hot-reload development. The same
SQLite database and code power both the web and desktop versions.

---

## What makes it "standalone"

- **Electron shell** (`electron/main.js`) starts the Express server on a free
  local port in the background and opens it in a native window — the user never
  sees a browser or a terminal.
- **Database path** is redirected to the Windows app-data folder so it stays
  writable and survives app updates (`PINKLOOM_DATA_DIR`).
- **Auto-seed** runs on first launch so the app is usable immediately.
- **Single-instance lock** stops two copies clashing over the database.
- Packaged with **electron-builder** into a standard NSIS installer with the
  lotus icon, desktop + Start-menu shortcuts, and an uninstaller.
