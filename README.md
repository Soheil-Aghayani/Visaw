# Visaw

Visaw is an unofficial community build of draw.io Desktop with **File → Export as → VSDX** enabled inside the editor. It is built from the [draw.io Desktop](https://github.com/jgraph/drawio-desktop) app and its [draw.io core](https://github.com/jgraph/drawio).

The export runs locally in the desktop app. It uses [`vsdx-kit`](https://github.com/TopLocalAI/vsdx-kit) as its conversion engine and writes an editable `.vsdx` file through the normal Save dialog.

## Run from source

Requirements: Node.js 22.12 or newer.

```powershell
git clone --depth 1 --recurse-submodules --shallow-submodules https://github.com/Soheil-Aghayani/Visaw.git
cd Visaw
npm ci
npm start
```

In draw.io, open **File → Export as → VSDX**. For diagrams with multiple pages, choose whether to export the current page or all pages.

## Build a Windows installer

```powershell
npm run release-win
```

The installer is written to `dist/`. Alternatively, run **Build Windows installer** from the repository's GitHub Actions tab to create a downloadable build artifact.

## Persian text and conversion limits

Visaw preserves draw.io font-family names and adds the `fa-IR` language identifier to Persian and other Arabic-script text. It does not embed fonts, and right-to-left rendering can vary by Visio version. Some draw.io shapes, images, or styling may be approximated during conversion; keep the `.drawio` source as the authoritative editable copy.

## Updates and licenses

Automatic updates are disabled so the custom export feature is not replaced by an upstream binary. Check this repository for future Visaw builds.

The desktop shell is licensed under GPL-3.0-only. The draw.io core submodule is Apache-2.0, and `vsdx-kit` is MIT-licensed. Visaw is not affiliated with JGraph, draw.io, diagrams.net, or Microsoft.
