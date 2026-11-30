# Calendrier des collectes

Waste collection days of French metropolises missing from the existing collection calendars, in Gladys: **Toulouse Métropole**, **Bordeaux Métropole** and **Nantes Métropole** open data, or your own rules anywhere in France.

_Jours de collecte des déchets des métropoles de Toulouse, Bordeaux et Nantes pour Gladys Assistant, avec rappels._

- One device: days until the next collection and its date, per stream (household waste, recycling, green waste, glass).
- Scene triggers (collection tomorrow / today, rule changed, schedule unavailable), scene actions, dashboard widget.
- Dates computed locally from the weekly rules; the portal is only read every few hours.

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

> Status: in development. Follow the progress in the [issues](https://github.com/prohand/gladys-calendrier-des-collectes-api-communales-fr/issues).

## Install

From Gladys: **Integrations** → external integrations store → **Calendrier des collectes** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Edit in the browser: https://github.dev/prohand/gladys-calendrier-des-collectes-api-communales-fr · Open in a codespace: https://codespaces.new/prohand/gladys-calendrier-des-collectes-api-communales-fr

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-calendrier-des-collectes-api-communales-fr:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
