# Neural Charts Web

[English](#installation) · [Español](#español)

[Documentation and examples](https://charts.neuralui.org/)

TypeScript-source, JavaScript-distribution SVG renderer over the shared npm `@neural-charts/core` calculation engine. The renderer runs directly in JavaScript applications and is also used by the separate Angular adapter. Mathematical scales, layouts and derivations belong to Core.

[3D views and camera controls · Vistas 3D y controles de cámara](./docs/WEB-API.md#3d)

## Installation

Use compatible Node.js tooling starting at 22.22.3. npm installs `@neural-charts/core` as a dependency.

```sh
npm install @neural-charts/web
```

Explore the [showcase](https://charts.neuralui.org/) or see [Web API](./docs/WEB-API.md) and [Custom content](./docs/CUSTOM-CONTENT.md).

## Example

Add `<div id="chart"></div>` to your page and run this module after the container is mounted.

```js
import { createChart } from '@neural-charts/web';
const data = {
  type: 'line',
  axes: { x: { type: 'linear' }, y: { type: 'linear' } },
  series: [{ id: 'visits', name: 'Visits', data: [
    { id: 'a', x: 0, y: 29 }, { id: 'b', x: 1, y: 46 },
  ] }],
};
const result = createChart(document.getElementById('chart'), data, { title: 'Activity' }, { instanceId: 'activity' });
if (result.status === 'ok') {
  // result.value.update(nextData, nextOptions);
  // result.value.destroy() when the owning view is removed.
}
```

Typed custom content for titles, tooltips, legends, axis labels and data labels uses a separate capability port. Angular adds typed projected templates; portable text is shared by accessibility, SSR and exports. See [CUSTOM-CONTENT.md](./docs/CUSTOM-CONTENT.md) for ownership, validation, examples and export boundaries.

Use Node22.22.3 or newer compatible tooling. `npm ci`, `npm run build`, `npm test`, `npm run verify`. Package and catalogue evidence lives in artifacts; acceptance status and the exact next work are recorded in EXECUTION-LEDGER.md. No publication, deployment or human approval is implied by a build or generated example.

## Español

Neural Charts Web dibuja gráficas SVG con JavaScript o TypeScript. El paquete instala `@neural-charts/core` para calcular las geometrías y mantiene el renderizado y la interacción en el navegador. Usa Node.js 22.22.3 o posterior compatible para las herramientas del proyecto.

```sh
npm install @neural-charts/web
```

Añade un contenedor `<div id="chart"></div>` al HTML y llama a `createChart` desde el módulo de la aplicación después de montar el elemento. El [ejemplo en JavaScript](#example) incluye una serie de línea. Conserva el controlador para actualizar datos y llama a `destroy()` al desmontar el contenedor.

Consulta el [showcase](https://charts.neuralui.org/), la [API Web](https://github.com/PedroMorenoTrujillo/neural-charts-js/blob/main/docs/WEB-API.md) y la [guía de contenido personalizado](https://github.com/PedroMorenoTrujillo/neural-charts-js/blob/main/docs/CUSTOM-CONTENT.md).
