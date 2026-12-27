# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.2] - 2026-12-27

### Fixed

- Memory growth: the date formatters are now reused instead of being created again for every date, which could fill the memory of the container over time.

## [1.1.1] - 2026-12-22

- Maintenance release, no functional change.

## [1.1.0] - 2026-11-30

### Added

- First version of the Calendrier des collectes integration, created from the Gladys JavaScript template.
- Waste collection days read from the open data of Toulouse Métropole, Bordeaux Métropole and Nantes Métropole, from the postal address (IGN geocoder, no account, no API key).
- Manual rules (weekdays, ISO week parity, dates) to correct the portal or to use the integration anywhere else in France, without network access.
- Dates computed locally: public holidays (1 January, 1 May, 25 December by default), days without collection, last known schedule kept in `/data` when a portal is down.
- "Waste collections" device: days until the next collection and its date, for household waste, recycling, green waste and glass.
- Scene triggers "Collection tomorrow", "Collection today", "Collection rule changed" and "Schedule unavailable"; scene actions "Get the next collection" and "Refresh the schedule"; dashboard widget "Next collections"; "Check the schedule" button in the configuration.
- Manifest, messages and documentation in English, French, German and Spanish; cover image.

### Changed

- `@gladysassistant/integration-sdk` checked at its latest version (0.16.1, already the template's).
- The manifest declares `transports: ["cloud"]`, `countries: ["FR"]` and requires Gladys 5.3.0.

### Removed

- The template examples: demo devices, Open-Meteo driver, their actions, scene entries, widget, tests and documentation.

[Unreleased]: https://github.com/prohand/gladys-calendrier-des-collectes-api-communales-fr/compare/v1.1.2...HEAD
[1.1.2]: https://github.com/prohand/gladys-calendrier-des-collectes-api-communales-fr/compare/v1.1.1...v1.1.2
[1.1.1]: https://github.com/prohand/gladys-calendrier-des-collectes-api-communales-fr/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-calendrier-des-collectes-api-communales-fr/releases/tag/v1.1.0
