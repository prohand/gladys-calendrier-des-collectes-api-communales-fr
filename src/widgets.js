// -----------------------------------------------------------------------------
// Dashboard widgets (SDK v0.14+, Gladys 5.1+).
//
// `next_collections`: the next collection as a tile, the coming collections as
// a list, where the schedule comes from and a refresh button. The content is
// declarative (the core renders it with its own theme), localized from the
// `language` of the user viewing the dashboard.
//
// Each entry of WIDGETS is keyed by the widget `key` and exposes:
//   - get(ctx, { settings, language }): the content (`gladys.onWidgetGet`);
//   - action(ctx, { actionKey, params }): a tapped button
//     (`gladys.onWidgetAction`).
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { SOURCES } from './sources/index.js';
import {
  ERROR_TEXTS,
  LANGUAGES,
  STATUS_TEXTS,
  STREAM_LABELS,
  TEXTS,
  formatDate,
  pick,
  relativeDay,
  streamList,
} from './i18n.js';
import { TIME_ZONE } from './schedule.js';
import { dateFormatter } from './dateFormatter.js';

const logger = createLogger({ name: 'widgets' });

// Widget key, as declared in the manifest `widgets` field.
export const NEXT_COLLECTIONS_WIDGET = 'next_collections';

const ACTIONS = { REFRESH: 'refresh' };

// How many days the list looks ahead, and how many rows it shows (card-list cap).
const LIST_DAYS = 60;
const LIST_ROWS = 8;

const LABELS = {
  next: {
    en: 'Next collection',
    fr: 'Prochaine collecte',
    de: 'Nächste Abholung',
    es: 'Próxima recogida',
  },
  source: { en: 'Source', fr: 'Source', de: 'Quelle', es: 'Fuente' },
  town: { en: 'Town', fr: 'Commune', de: 'Gemeinde', es: 'Municipio' },
  updated: { en: 'Updated', fr: 'Mis à jour', de: 'Aktualisiert', es: 'Actualizado' },
  status: { en: 'Status', fr: 'État', de: 'Status', es: 'Estado' },
  refresh: { en: 'Refresh', fr: 'Actualiser', de: 'Aktualisieren', es: 'Actualizar' },
  never: { en: 'Never', fr: 'Jamais', de: 'Nie', es: 'Nunca' },
  empty: {
    en: 'No collection scheduled: type your address or your rules in the configuration of the integration.',
    fr: "Aucune collecte prévue : saisissez votre adresse ou vos règles dans la configuration de l'intégration.",
    de: 'Keine Abholung geplant: Adresse oder Regeln in der Konfiguration der Integration eingeben.',
    es: 'Ninguna recogida prevista: introduzca su dirección o sus reglas en la configuración de la integración.',
  },
  refreshed: {
    en: 'Schedule updated.',
    fr: 'Calendrier mis à jour.',
    de: 'Kalender aktualisiert.',
    es: 'Calendario actualizado.',
  },
};

const truncate = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

function urgencyColor(daysUntil) {
  if (daysUntil === 0) {
    return WIDGET_COLORS.DANGER;
  }
  return daysUntil === 1 ? WIDGET_COLORS.WARNING : WIDGET_COLORS.NEUTRAL;
}

function formatTime(ms, language) {
  return dateFormatter(language, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: TIME_ZONE,
  }).format(new Date(ms));
}

function statusRows(ctx, language) {
  const { config, service } = ctx;
  const { state } = service;
  if (config.source === 'manual') {
    return [
      {
        label: pick(LABELS.source, language),
        value: pick(TEXTS.manual, language),
        icon: 'edit-3',
        color: WIDGET_COLORS.NEUTRAL,
      },
    ];
  }
  const error = state.error?.reason;
  const rows = [
    {
      label: pick(LABELS.source, language),
      value: SOURCES[state.source]?.name ?? '—',
      icon: 'database',
      color: WIDGET_COLORS.NEUTRAL,
    },
  ];
  // The town, never the full address: a dashboard can hang on a public wall.
  if (state.location?.city) {
    rows.push({
      label: pick(LABELS.town, language),
      value: truncate(state.location.city, 40),
      icon: 'map-pin',
      color: WIDGET_COLORS.NEUTRAL,
    });
  }
  rows.push(
    {
      label: pick(LABELS.updated, language),
      value: state.fetched_at
        ? formatTime(state.fetched_at, language)
        : pick(LABELS.never, language),
      icon: 'clock',
      color: WIDGET_COLORS.NEUTRAL,
    },
    {
      label: pick(LABELS.status, language),
      value: pick(STATUS_TEXTS[error ?? 'ok'], language),
      icon: error ? 'alert-triangle' : 'check-circle',
      color: error ? WIDGET_COLORS.WARNING : WIDGET_COLORS.SUCCESS,
    },
  );
  return rows;
}

export function buildNextCollectionsContent(ctx, language) {
  const days = ctx.service.upcoming(ctx.config, ctx.today(), LIST_DAYS);
  const components = [];
  if (days.length === 0) {
    components.push({ type: 'text', variant: 'body', text: pick(LABELS.empty, language) });
  } else {
    const [first] = days;
    components.push({
      type: 'value',
      label: truncate(streamList(first.streams, language), 24),
      icon: 'trash-2',
      color: first.days_until <= 1 ? WIDGET_COLORS.WARNING : WIDGET_COLORS.PRIMARY,
      ...(first.days_until <= 1
        ? { value: relativeDay(first.days_until, language) }
        : { value: first.days_until, unit: pick(TEXTS.days, language) }),
    });
    components.push({
      type: 'card-list',
      display: 'list',
      items: days
        .flatMap((day) =>
          day.streams.map((stream) => ({
            title: pick(STREAM_LABELS[stream], language),
            subtitle: capitalize(formatDate(day.date, language)),
            badge: {
              text: truncate(relativeDay(day.days_until, language), 16),
              color: urgencyColor(day.days_until),
            },
          })),
        )
        .slice(0, LIST_ROWS),
    });
  }
  components.push({ type: 'status', items: statusRows(ctx, language) });
  if (ctx.config.source !== 'manual') {
    components.push({
      type: 'button',
      label: pick(LABELS.refresh, language),
      icon: 'refresh-cw',
      style: 'secondary',
      action: { key: ACTIONS.REFRESH },
    });
  }
  return {
    // The dates only move at midnight or after a refresh, and src/app.js
    // nudges the widget then: the TTL is a safety net.
    ttl_seconds: 3600,
    components,
  };
}

export const WIDGETS = {
  [NEXT_COLLECTIONS_WIDGET]: {
    async get(ctx, { language }) {
      logger.debug(`onWidgetGet <- ${NEXT_COLLECTIONS_WIDGET}`);
      return buildNextCollectionsContent(ctx, LANGUAGES.includes(language) ? language : 'en');
    },

    // Resolve a toast (≤ 200 characters). A failed refresh is not an error of
    // the button: the toast says why, the last known schedule stays shown.
    async action(ctx, { actionKey }) {
      logger.info(`onWidgetAction <- ${NEXT_COLLECTIONS_WIDGET}.${actionKey}`);
      if (actionKey !== ACTIONS.REFRESH) {
        // Throwing acks the action as failed: the message reaches the user.
        throw new Error(`Unknown widget action: ${actionKey}`);
      }
      const result = await ctx.refresh({ fireEvents: false });
      return result.ok ? LABELS.refreshed : ERROR_TEXTS[result.error.reason];
    },
  },
};

/**
 * Freshness nudge: ask the core to re-pull every widget now (after a refresh,
 * at midnight), instead of waiting for the content TTL.
 */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
