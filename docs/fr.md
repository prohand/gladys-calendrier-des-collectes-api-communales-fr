# Calendrier des collectes

Les jours de collecte des déchets de votre adresse dans Gladys : ordures ménagères, emballages et papiers, déchets verts et verre. L'intégration lit les tournées publiées en open data par **Toulouse Métropole**, **Bordeaux Métropole** et **Nantes Métropole**, des métropoles absentes des calendriers de collecte existants. Ailleurs en France, vous saisissez vos propres règles, sans aucun accès réseau.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **Calendrier des collectes** et cliquez sur **Installer**.
3. Attendez que le conteneur démarre : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** de l'intégration :

- **Adresse postale** : numéro, rue, code postal et commune. Elle est envoyée au géocodeur de l'IGN (Géoplateforme), puis seules ses coordonnées sont envoyées au portail open data de la métropole. Aucun compte, aucune clé d'API.
- **Source du calendrier** : _Automatique_ choisit la métropole d'après l'adresse. _Règles manuelles uniquement_ n'utilise jamais le réseau.
- **Côté de la rue** : à Toulouse, certaines rues ont un jour différent de chaque côté (« Lundi d'un côté de la voie ; Jeudi de l'autre ») : choisissez le premier ou le second jour.
- **Règles manuelles et corrections** : une règle saisie remplace celle du portail pour sa collecte. Écrivez des jours (« Lundi et jeudi »), une parité de semaine ISO (« Mercredi semaine impaire ») ou des dates (« 16/03/2026, 2026-04-13 », utile pour les déchets verts).
- **Jours sans collecte** : dates annoncées sans passage (grève, travaux).
- **Jours fériés** : par défaut, les règles hebdomadaires sautent le 1er janvier, le 1er mai et le 25 décembre. Les rattrapages ne sont pas publiés : vérifiez le calendrier de votre commune.
- **Rappels** : l'heure du rappel de la veille (19 h par défaut) et celle du jour même (7 h).
- **Langue des noms et messages** : langue de l'appareil et des messages envoyés aux scènes.

Cliquez sur **Vérifier le calendrier** : l'intégration affiche l'adresse trouvée, la règle de chaque collecte et sa prochaine date.

Les dates sont calculées localement à partir des règles ; le portail n'est relu que toutes les 12 heures (réglable). Si le portail ne répond pas, le dernier calendrier connu est conservé.

## Utilisation

Dans **Découverte**, ajoutez l'appareil **Collectes des déchets**. Pour chaque collecte, il a deux fonctionnalités : le nombre de jours avant le prochain passage (0 = aujourd'hui) et la date du prochain passage (AAAA-MM-JJ).

## Scènes et tableaux de bord

Déclencheurs de scène :

- **Collecte demain** : la veille, à l'heure du rappel, un événement par collecte. Filtre par collecte ; variables : collecte, date, toutes les collectes du jour et un **message prêt à envoyer** (« Demain (mercredi 2 décembre) : Emballages et papiers. »).
- **Collecte aujourd'hui** : le jour même, à l'heure du matin.
- **Règle de collecte modifiée** : le portail publie une nouvelle tournée pour votre adresse (ancienne et nouvelle règle).
- **Calendrier indisponible** : adresse introuvable ou non couverte, portail injoignable (une seule fois, pas à chaque essai).

Actions de scène :

- **Lire la prochaine collecte** : pour une collecte ou toutes ; renvoie la date, le nombre de jours, « aujourd'hui » et « demain », à utiliser dans les conditions et messages de la scène.
- **Actualiser le calendrier** : relit le portail tout de suite.

Widget de tableau de bord **Prochaines collectes** : la prochaine collecte, la liste des suivantes, la source, la commune, la date de mise à jour et un bouton **Actualiser**. L'adresse complète n'y figure jamais.

Exemple : déclencheur **Collecte demain**, action « Envoyer un message » avec la variable **Message prêt à envoyer**.

## Aide

Une question ou un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-calendrier-des-collectes-api-communales-fr/issues).
