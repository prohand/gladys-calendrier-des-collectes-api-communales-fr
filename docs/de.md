# Calendrier des collectes

Die Müllabfuhrtermine Ihrer Adresse in Gladys: Restmüll, Wertstoffe (Verpackungen und Papier), Grünabfall und Glas. Die Integration liest die Touren, die **Toulouse Métropole**, **Bordeaux Métropole** und **Nantes Métropole** als offene Daten veröffentlichen – französische Metropolen, die in den bestehenden Abfuhrkalendern fehlen. Anderswo in Frankreich geben Sie Ihre eigenen Regeln ein, ganz ohne Netzwerkzugriff.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store der externen Integrationen.
2. Suchen Sie **Calendrier des collectes** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container startet: Die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Reiter **Konfiguration** der Integration:

- **Postanschrift**: Hausnummer, Straße, Postleitzahl und Ort. Sie wird an den IGN-Geocoder (Géoplateforme) gesendet, danach gehen nur die Koordinaten an das Open-Data-Portal der Metropole. Kein Konto, kein API-Schlüssel.
- **Quelle des Kalenders**: _Automatisch_ wählt die Metropole anhand der Adresse. _Nur manuelle Regeln_ nutzt nie das Netzwerk.
- **Straßenseite**: In Toulouse haben manche Straßen auf jeder Seite einen anderen Tag („Lundi d'un côté de la voie ; Jeudi de l'autre“): Wählen Sie den ersten oder zweiten Tag.
- **Manuelle Regeln und Korrekturen**: Eine hier eingegebene Regel ersetzt die des Portals. Schreiben Sie Tage („Montag und Donnerstag“), eine ISO-Wochenparität („Mittwoch ungerade Woche“) oder Daten („2026-03-16, 2026-04-13“).
- **Tage ohne Abholung**: angekündigte Tage ohne Abholung (Streik, Bauarbeiten).
- **Feiertage**: Standardmäßig überspringen die Wochenregeln den 1. Januar, 1. Mai und 25. Dezember. Nachholtermine werden nicht veröffentlicht: Prüfen Sie den Kalender Ihrer Gemeinde.
- **Erinnerungen**: die Uhrzeit der Erinnerung am Vorabend (19 Uhr) und am Tag selbst (7 Uhr).
- **Sprache der Namen und Nachrichten**: Sprache des Geräts und der an Szenen gesendeten Nachrichten.

Klicken Sie auf **Kalender prüfen**: Die Integration zeigt die gefundene Adresse, die Regel jeder Abfallart und den nächsten Termin.

Die Termine werden lokal aus den Regeln berechnet; das Portal wird nur alle 12 Stunden erneut gelesen (einstellbar). Antwortet das Portal nicht, bleibt der letzte bekannte Kalender erhalten.

## Verwendung

Fügen Sie unter **Erkennung** das Gerät **Müllabfuhr** hinzu. Für jede Abfallart hat es zwei Funktionen: die Tage bis zur nächsten Abholung (0 = heute) und das Datum der nächsten Abholung (JJJJ-MM-TT).

## Szenen und Dashboards

Szenenauslöser:

- **Abholung morgen**: am Vorabend zur Erinnerungszeit, ein Ereignis pro Abfallart. Filter nach Abfallart; Variablen: Abfallart, Datum, alle Abfallarten des Tages und eine **fertige Nachricht**.
- **Abholung heute**: am Tag selbst zur Morgenstunde.
- **Abholregel geändert**: Das Portal veröffentlicht eine neue Tour für Ihre Adresse.
- **Kalender nicht verfügbar**: Adresse nicht gefunden oder nicht abgedeckt, Portal nicht erreichbar (einmal, nicht bei jedem Versuch).

Szenenaktionen:

- **Nächste Abholung abrufen**: einer Abfallart oder aller; liefert Datum, Anzahl der Tage, „heute“ und „morgen“.
- **Kalender aktualisieren**: liest das Portal sofort erneut.

Dashboard-Widget **Nächste Abholungen**: die nächste Abholung, die folgenden, die Quelle, die Gemeinde, die Aktualisierungszeit und eine Schaltfläche **Aktualisieren**. Die vollständige Adresse wird nie angezeigt.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/prohand/gladys-calendrier-des-collectes-api-communales-fr/issues).
