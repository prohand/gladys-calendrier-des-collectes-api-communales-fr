# Security policy

## Supported versions

Only the latest release of the Calendrier des collectes integration receives security fixes. Update
the integration from Gladys before reporting a problem.

## Reporting a vulnerability

Please do **not** report a security problem in a public issue, pull request or
forum post.

Report it privately through GitHub: open the [Security tab](https://github.com/prohand/gladys-calendrier-des-collectes-api-communales-fr/security)
of this repository, then **Report a vulnerability**.

Include, when you can:

- the version of the integration and of Gladys;
- what an attacker can do, and the steps to reproduce it;
- the log lines that help (remove tokens, passwords and addresses first).

The fix ships as a new version of the integration, and the advisory is published
once users can update.

## Data handled

The integration stores no secret: it needs no account and no API key. The postal
address typed in the configuration is sent to the IGN geocoder
(`data.geopf.fr`); the open-data portals of the metropolises only receive its
coordinates. The address and the last schedule read are kept in
`/data/schedule.json`, the integration's own volume. The address is never written to the logs.

## Scope

In scope: the code of this repository and the Docker image it publishes.

Out of scope: Gladys Assistant itself (report to
[GladysAssistant/Gladys](https://github.com/GladysAssistant/Gladys/security)) and
the third-party services and APIs this integration talks to.
