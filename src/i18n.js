// -----------------------------------------------------------------------------
// Texts shown by the code (widget, action messages, scene variables, device
// names), in the four languages of the integration. Multi-language objects
// `{ en, fr, de, es }` go to Gladys as is where it picks the user's language
// (action messages, widget texts); a scene variable or a device name is a
// plain string, written in the language chosen in the configuration.
// -----------------------------------------------------------------------------

import { dateFormatter } from './dateFormatter.js';

export const LANGUAGES = ['en', 'fr', 'de', 'es'];

export const DEFAULT_LANGUAGE = 'fr';

/** The text of `language` in a multi-language object, English as fallback. */
export function pick(texts, language) {
  return texts[language] ?? texts.en;
}

/** Build `{ en, fr, de, es }` from a function of the language. */
export function translate(build) {
  return Object.fromEntries(LANGUAGES.map((language) => [language, build(language)]));
}

// Waste streams: the keys are stored in scenes (trigger filters, action
// fields) and feature external ids, so they never change.
export const STREAM_LABELS = {
  household: {
    en: 'Household waste',
    fr: 'Ordures ménagères',
    de: 'Restmüll',
    es: 'Residuos domésticos',
  },
  recycling: {
    en: 'Recycling',
    fr: 'Emballages et papiers',
    de: 'Wertstoffe',
    es: 'Reciclaje',
  },
  green: {
    en: 'Green waste',
    fr: 'Déchets verts',
    de: 'Grünabfall',
    es: 'Restos de poda',
  },
  glass: {
    en: 'Glass',
    fr: 'Verre',
    de: 'Glas',
    es: 'Vidrio',
  },
};

export const TEXTS = {
  deviceName: {
    en: 'Waste collections',
    fr: 'Collectes des déchets',
    de: 'Müllabfuhr',
    es: 'Recogida de residuos',
  },
  daysUntil: {
    en: 'days until next collection',
    fr: 'jours avant la collecte',
    de: 'Tage bis zur Abholung',
    es: 'días hasta la recogida',
  },
  nextDate: {
    en: 'next collection date',
    fr: 'date de la prochaine collecte',
    de: 'nächster Abholtermin',
    es: 'próxima fecha de recogida',
  },
  today: { en: 'Today', fr: "Aujourd'hui", de: 'Heute', es: 'Hoy' },
  tomorrow: { en: 'Tomorrow', fr: 'Demain', de: 'Morgen', es: 'Mañana' },
  days: { en: 'days', fr: 'jours', de: 'Tage', es: 'días' },
  manual: {
    en: 'Manual rules',
    fr: 'Règles manuelles',
    de: 'Manuelle Regeln',
    es: 'Reglas manuales',
  },
  noRule: {
    en: 'no schedule',
    fr: 'pas de calendrier',
    de: 'kein Kalender',
    es: 'sin calendario',
  },
  // Bordeaux publishes night rounds: the bin goes out the evening before.
  night: {
    en: 'night round, put the bin out the evening before',
    fr: 'collecte de nuit, sortir le bac la veille au soir',
    de: 'Nachtabholung, Tonne am Vorabend rausstellen',
    es: 'recogida nocturna, sacar el cubo la víspera por la noche',
  },
};

/** "Today", "Tomorrow" or "In 3 days", in one language. */
export function relativeDay(days, language) {
  if (days === 0) {
    return pick(TEXTS.today, language);
  }
  if (days === 1) {
    return pick(TEXTS.tomorrow, language);
  }
  return pick(
    {
      en: `In ${days} days`,
      fr: `Dans ${days} jours`,
      de: `In ${days} Tagen`,
      es: `En ${days} días`,
    },
    language,
  );
}

/** A calendar date ('YYYY-MM-DD') written out: "Tuesday 1 December". */
export function formatDate(iso, language) {
  const locale = LANGUAGES.includes(language) ? language : 'en';
  return dateFormatter(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00Z`));
}

/** The labels of several streams, joined: "Household waste, Glass". */
export function streamList(streams, language) {
  return streams.map((stream) => pick(STREAM_LABELS[stream], language)).join(', ');
}

/**
 * The ready-to-send reminder of a scene trigger:
 * "Tomorrow (Tuesday 1 December): Household waste, Glass."
 */
export function reminderMessage(days, date, streams, language) {
  // French typography puts a space before the colon.
  const colon = language === 'fr' ? ' :' : ':';
  return `${relativeDay(days, language)} (${formatDate(date, language)})${colon} ${streamList(streams, language)}.`;
}

// Why the schedule could not be read (CollectionError reasons), shown in the
// Configuration screen (connection status, action message).
export const ERROR_TEXTS = {
  not_configured: {
    en: 'Type your address in the configuration, or choose manual rules.',
    fr: 'Saisissez votre adresse dans la configuration, ou choisissez les règles manuelles.',
    de: 'Geben Sie Ihre Adresse in der Konfiguration ein oder wählen Sie manuelle Regeln.',
    es: 'Introduzca su dirección en la configuración o elija las reglas manuales.',
  },
  address_not_found: {
    en: 'Address not found: check the number, street, postcode and town.',
    fr: 'Adresse introuvable : vérifiez le numéro, la rue, le code postal et la commune.',
    de: 'Adresse nicht gefunden: Hausnummer, Straße, Postleitzahl und Ort prüfen.',
    es: 'Dirección no encontrada: revise el número, la calle, el código postal y el municipio.',
  },
  not_covered: {
    en: 'No supported metropolis publishes a schedule for this address: use manual rules.',
    fr: 'Aucune métropole prise en charge ne publie de calendrier pour cette adresse : utilisez les règles manuelles.',
    de: 'Keine unterstützte Metropole veröffentlicht einen Kalender für diese Adresse: manuelle Regeln verwenden.',
    es: 'Ninguna metrópoli compatible publica un calendario para esta dirección: use las reglas manuales.',
  },
  source_error: {
    en: 'The open-data portal did not answer: the last known schedule is kept, new attempt within the hour.',
    fr: "Le portail open data n'a pas répondu : le dernier calendrier connu est conservé, nouvel essai dans l'heure.",
    de: 'Das Open-Data-Portal antwortet nicht: Der letzte Kalender bleibt erhalten, neuer Versuch innerhalb einer Stunde.',
    es: 'El portal de datos abiertos no respondió: se mantiene el último calendario, nuevo intento en una hora.',
  },
};

// The same reasons, short enough for a widget status row (≤ 40 characters).
export const STATUS_TEXTS = {
  ok: { en: 'Up to date', fr: 'À jour', de: 'Aktuell', es: 'Actualizado' },
  not_configured: {
    en: 'Not configured',
    fr: 'Non configuré',
    de: 'Nicht konfiguriert',
    es: 'Sin configurar',
  },
  address_not_found: {
    en: 'Address not found',
    fr: 'Adresse introuvable',
    de: 'Adresse nicht gefunden',
    es: 'Dirección no encontrada',
  },
  not_covered: {
    en: 'Address not covered',
    fr: 'Adresse non couverte',
    de: 'Adresse nicht abgedeckt',
    es: 'Dirección no cubierta',
  },
  source_error: {
    en: 'Portal unreachable',
    fr: 'Portail injoignable',
    de: 'Portal nicht erreichbar',
    es: 'Portal inaccesible',
  },
};
