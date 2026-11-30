# Calendrier des collectes

The waste collection days of your address in Gladys: household waste, recycling (packaging and paper), green waste and glass. The integration reads the rounds published as open data by **Toulouse Métropole**, **Bordeaux Métropole** and **Nantes Métropole**, French metropolises missing from the existing collection calendars. Elsewhere in France, you type your own rules, without any network access.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **Calendrier des collectes** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab of the integration:

- **Postal address**: number, street, postcode and town. It is sent to the IGN geocoder (Géoplateforme), then only its coordinates are sent to the open-data portal of the metropolis. No account, no API key.
- **Schedule source**: _Automatic_ picks the metropolis from the address. _Manual rules only_ never uses the network.
- **Side of the street**: in Toulouse, some streets have a different day on each side ("Lundi d'un côté de la voie ; Jeudi de l'autre"): choose the first or the second day.
- **Manual rules and corrections**: a rule typed here replaces the one of the portal for its stream. Write days ("Monday and Thursday"), an ISO week parity ("Wednesday odd week") or dates ("2026-03-16, 2026-04-13", handy for green waste), in French, English, German or Spanish.
- **Days without collection**: dates announced without collection (strike, works).
- **Public holidays**: by default, the weekly rules skip 1 January, 1 May and 25 December. Catch-up days are not published: check the calendar of your town.
- **Reminders**: the hour of the reminder on the eve (7 pm by default) and on the day itself (7 am).
- **Language of names and messages**: language of the device and of the messages sent to scenes.

Click **Check the schedule**: the integration shows the address found, the rule of every stream and its next date.

The dates are computed locally from the rules; the portal is only read again every 12 hours (configurable). When the portal does not answer, the last known schedule is kept.

## Usage

In **Discovery**, add the **Waste collections** device. For every stream it has two features: the number of days until the next collection (0 = today) and the date of the next collection (YYYY-MM-DD).

## Scenes and dashboards

Scene triggers:

- **Collection tomorrow**: on the eve, at the reminder hour, one event per stream. Filter by stream; variables: stream, date, all the streams of the day and a **ready-to-send message**.
- **Collection today**: on the day itself, at the morning hour.
- **Collection rule changed**: the portal publishes a new round for your address (previous and new rule).
- **Schedule unavailable**: address not found or not covered, portal unreachable (once, not at every retry).

Scene actions:

- **Get the next collection**: of one stream or of any; returns the date, the number of days, "today" and "tomorrow", for the conditions and messages of the scene.
- **Refresh the schedule**: reads the portal again right away.

Dashboard widget **Next collections**: the next collection, the list of the following ones, the source, the town, the update time and a **Refresh** button. The full address is never shown.

Example: trigger **Collection tomorrow**, action "Send a message" with the **Ready-to-send message** variable.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/prohand/gladys-calendrier-des-collectes-api-communales-fr/issues).
