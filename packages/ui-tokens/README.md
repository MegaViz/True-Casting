<div align="center">

# 🎨 UI Tokens

**Density design tokens (control sizes, type, radius, spacing, motion, icons) for the True Casting web app.**

[![CSS](https://img.shields.io/badge/CSS-custom_properties-1572B6?logo=css3&logoColor=white)](#)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![License: ISC](https://img.shields.io/badge/License-ISC-F2A93B)](../../LICENSE)

</div>

## 📑 Table of Contents

- [About](#-about)
- [Folder Structure](#️-folder-structure)
- [Usage](#-usage)
- [How It Connects](#-how-it-connects)

## 📖 About

A single CSS file of `:root` custom properties: the source of truth for control heights and padding, type scale, radius, spacing, motion and icon sizes. Product **color** tokens are not here; they live in `src/styles/theme.css`. Source-only (no `package.json`, no build).

## 🗂️ Folder Structure

```text
packages/ui-tokens/
└─ src/
   └─ tokens.css     :root custom properties (e.g. --control-height-md)
```

## 🚀 Usage

Imported once by the web app's global stylesheet:

```css
/* src/styles/theme.css */
@import "../../packages/ui-tokens/src/tokens.css";
```

Then use the variables anywhere in CSS or Tailwind arbitrary values, e.g. `h-[var(--control-height-md)]`.

## 🔗 How It Connects

| Consumer | Wiring |
| --- | --- |
| Web app (`/`) | `@import` in `src/styles/theme.css` |
| Mobile app (`my-expo-app/`) | Not used; mobile has its own `src/theme/` |
| API (`nestjs-backend/`) | Not used |

Design rules: [`DESIGN.md`](../../DESIGN.md).
