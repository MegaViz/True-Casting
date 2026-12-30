<div align="center">

# ✅ @truecasting/validation

**Zero-dependency form validation rules shared by the True Casting web and mobile apps.**

[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Dependencies](https://img.shields.io/badge/dependencies-0-22C55E)](#)
[![License: ISC](https://img.shields.io/badge/License-ISC-F2A93B)](../../LICENSE)

</div>

## 📑 Table of Contents

- [About](#-about)
- [What's Inside](#-whats-inside)
- [Folder Structure](#️-folder-structure)
- [Usage](#-usage)
- [Testing](#-testing)
- [How It Connects](#-how-it-connects)

## 📖 About

One source of client-side field rules so web and mobile forms show the same plain-language errors. It is a source-only package (no `package.json`, no build): each app maps the import path to `src/index.ts`. The file must not import anything, because each app resolves its own `node_modules`. The API re-validates every request; these rules only give early feedback.

## ✨ What's Inside

| Export | Purpose |
| --- | --- |
| `FieldSpec`, `Rule` | A form is a spec of fields; `required` drives both the check and the label asterisk |
| `validateField`, `validateForm` | Run a spec against values |
| `email`, `indianMobile`, `password`, `passwordChecks`, `PASSWORD` | Common field rules and password policy |
| `matches`, `personName`, `length`, `url`, `number`, `date`, `pattern` | Rule builders |
| `createUseFieldErrors` | Hook factory for showing field errors in a form |

## 🗂️ Folder Structure

```text
packages/validation/
└─ src/
   ├─ index.ts        All rules and helpers
   └─ index.test.ts   Unit tests (run by the web app's Jest)
```

## 🚀 Usage

```ts
import { validateForm, email, password } from "@truecasting/validation";

const errors = validateForm(
  { email: { label: "Email", required: true, rules: [email] },
    password: { label: "Password", required: true, rules: [password] } },
  values,
);
```

## 🧪 Testing

Run `npm test` from the repo root (the web app's Jest picks up `index.test.ts`).

## 🔗 How It Connects

| Consumer | Wiring |
| --- | --- |
| Web app (`/`) | `tsconfig.json` path `@truecasting/validation` → `./packages/validation/src/index.ts` |
| Mobile app (`my-expo-app/`) | `tsconfig.json` path, `metro.config.js` watch folder, Jest `moduleNameMapper` |
| API (`nestjs-backend/`) | Not used; the API has its own zod DTOs |
