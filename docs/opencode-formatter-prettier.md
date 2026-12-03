# OpenCode: el formatter (Prettier) no formatea tras escribir o editar

## Problema

Tienes configurado el formatter en `opencode.json` (o `.opencode/opencode.json`), pero al
usar las herramientas `write`, `edit` o `patch` los ficheros no se formatean. No aparece
ningún error: **OpenCode omite en silencio los formatters integrados cuya detección falla**.

```json
{
  "$schema": "https://opencode.ai/config.json",
  "formatter": {
    "prettier": { "extensions": [".ts"] }
  }
}
```

La configuración anterior es correcta (`"formatter": true` habilita todos los integrados
disponibles). El problema suele estar en los requisitos de detección.

## Causas (formatter integrado `prettier`)

OpenCode solo ejecuta `prettier` si se cumplen **dos condiciones**:

1. **El ejecutable está disponible**: las dependencias deben estar instaladas
   (`npm install`). Si no existe `node_modules`, la detección falla.
2. **`prettier` está declarado como dependencia en `package.json`**: la detección busca con
   `findUp("package.json", ...)` **hacia arriba** desde el directorio raíz del proyecto,
   nunca hacia abajo. En monorepos con workspaces (npm/pnpm/yarn), declararlo solo en un
   subpaquete (`packages/api/package.json`) **no es suficiente**: debe constar en el
   `package.json` de la raíz.

## Solución

1. En monorepos, añade `prettier` a `devDependencies` del `package.json` **raíz**.
2. Ejecuta `npm install` (o el gestor que uses) para instalar y sincronizar el lockfile.
3. Comprueba que el binario existe: `node_modules/.bin/prettier --version`.
4. Prueba escribiendo un fichero `.ts` desformateado con la herramienta `write`/`edit`:
   debe quedar formateado al releerlo.
5. Si el servicio de OpenCode ya estaba corriendo cuando instalaste las dependencias,
   fuerza la recarga con `/reload` en la TUI.

## Nota adicional

- Prettier aplica el `.prettierrc.json` más cercano al fichero editado. Verifica que sus
  opciones (`semi`, `tabWidth`, `singleQuote`...) coinciden con el estilo del código
  **antes** de activar el formatter: en cuanto toque un fichero existente, lo reformateará
  entero y el diff de git será enorme.
- Cuando varios formatters coinciden por extensión, OpenCode los prueba en orden de
  registro y se detiene en el primero que termina con éxito; los fallos quedan en el log
  (`~/.local/share/opencode/log/opencode.log`).
- Referencia oficial: <https://opencode.ai/docs/formatters>
