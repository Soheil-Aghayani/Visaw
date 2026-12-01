# Visaw

Visaw converts draw.io diagrams (`.drawio` or `.xml`) into editable Microsoft Visio files (`.vsdx`). It is a standalone local tool, not a fork or a plugin for draw.io Desktop.

## Run on Windows

1. Install Node.js 20 or newer.
2. In this folder, run `npm install` once.
3. Run `npm start`.
4. Open [http://127.0.0.1:4173](http://127.0.0.1:4173), choose a diagram, and select **تبدیل و دانلود VSDX**.
5. Press `Ctrl+C` in the terminal to stop Visaw.

The server binds only to `127.0.0.1`. It processes the selected input in memory, does not write it to server-side disk, and does not send it to a remote service. The converted VSDX is returned directly to your browser as a download. AI conversion is not used.

## Persian text and fonts

Visaw preserves draw.io font-family names and marks Arabic-script text with the `fa-IR` language identifier. It does not embed fonts in the Visio file, and the language identifier does not guarantee right-to-left rendering in every Visio version. Install the same font on the computer that opens the VSDX and check Persian text in Visio.

## Conversion limits

Conversion is best-effort; VSDX output is not a lossless round trip. Some draw.io-specific shape libraries, remote images, and advanced styling may not transfer as expected. Visaw displays warnings reported by the converter when available. Keep the `.drawio` source as the editable original.

## Development

```powershell
npm install
npm start
```

The conversion engine is [`vsdx-kit`](https://github.com/TopLocalAI/vsdx-kit), pinned to version `0.1.1` under its MIT license. `scripts/patch-vsdx-kit.mjs` applies a small, version-checked compatibility patch to preserve font names and add Persian language metadata.

Visaw is not affiliated with draw.io, diagrams.net, or Microsoft.
