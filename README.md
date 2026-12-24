<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="logo/utopia-tickets-negativo.svg">
    <img src="logo/utopia-tickets-positivo.svg" alt="Utopia Tickets" width="300">
  </picture>
</p>

# Utopia Tickets

A ticketing platform for concerts and events in Spain, live at **[tickets.utopiabooking.com](https://tickets.utopiabooking.com)**. It runs on [Hi.Events](https://hi.events), the open-source ticketing system, and this repository holds everything we change in it.

*[Léelo en español](README.es.md)*

## Customised without a fork

We don't maintain a fork of Hi.Events. The original image stays as it is, and a layer is applied on top every time the container starts:

- **It always starts from the originals.** `branding/patch.mjs` runs 10 idempotent steps against untouched copies of the image's files, so a restart never stacks changes.
- **It won't overwrite what it doesn't recognise.** Each replaced PHP or Blade file is tied to the SHA-256 of the original it was written for. If a new Hi.Events version changes that file, the step is skipped and logged, and the upstream file stays.
- **It doesn't block the start.** If the layer fails, the app starts with its original look and the log says why.

Updating Hi.Events then comes down to reading the warnings and reviewing those files.

## What the layer adds

- Spanish throughout: interface, emails, tickets, dates and prices.
- Our own brand, home page, 404 page, legal pages, help and promoter guides.
- Promoter sign-up that records which version of the terms was accepted.
- Content Security Policy with nonces, security headers and long-lived caching for static files.
- Event data for search engines, share images and descriptions.
- Delivery receipts for ticket emails, through Brevo.

Fixes that are useful to everyone go upstream: Hi.Events merged our security update in [#1525](https://github.com/HiEventsDev/Hi.Events/pull/1525).

## What's inside

| Folder | Contents |
|---|---|
| `branding/` | The layer: `patch.mjs`, styles, fonts, email theme, nginx rules and static pages |
| `branding/overrides/` | Modified Hi.Events files, with the original hashes in `manifest.json` |
| `branding/i18n/` | Spanish translations for the frontend and the backend |
| `branding/paginas/` | Generator for the legal, help and promoter pages |
| `branding/test/` | Tests for the layer |
| `logo/` | Logo files and usage rules |
| `receta/` | Install recipe: `docker-compose.yml`, `env.template` (placeholders only) and `setup.sh` |

Code comments and the detailed notes in [`branding/README.md`](branding/README.md) are in Spanish.

## Install

You need Docker, a domain, and a TLS proxy or tunnel in front of the app.

1. Put `receta/docker-compose.yml`, `receta/env.template`, `receta/setup.sh` and the `branding/` folder in the same directory.
2. In `env.template`, replace `tickets.example.com` with your domain and review the email, Stripe and `UTOPIA_AVISO_ALTAS` settings.
3. Run `sh setup.sh`. It creates `.env` with new secrets and starts the containers. The app listens on `127.0.0.1:8080`.
4. Check the layer with `docker compose logs all-in-one | grep utopia-branding`. The last line should be `fin: 10 OK, 0 con aviso`.

## Tests

```sh
node --test branding/test/*.test.mjs
```

They need Node.js and Python 3. Outside the container, the four that check files from the Hi.Events image are skipped.

## Base version

| | |
|---|---|
| Image | `daveearley/hi.events-all-in-one:v2.2.0` |
| Digest | `sha256:435728539250541d69f4161804056aeb52e5b9d99ecd44960f7a1a2fb44e3b74` |
| Hi.Events source | [HiEventsDev/hi.events](https://github.com/HiEventsDev/hi.events), tag `v2.2.0` |

Our own server uses an image built from that one, with newer releases of third-party packages (among them Laravel, Symfony, Guzzle, nginx, OpenSSL and Node.js) while we wait for the next Hi.Events release. `main` can be slightly ahead of the live site while a change is being tested.

## Licence

AGPL-3.0, the same as Hi.Events (see `LICENSE`). This is a **modified version of Hi.Events** `v2.2.0`: Hi.Events is © Hi.Events Ltd, and the modifications, made since November 2026, are © 2026 UTOPIA BOOKING S.L. The git history gives the date of each change, and the modified files are in `branding/overrides/`.

The notice required by Hi.Events under AGPL §7(b), "Powered by Utopia Tickets based on Hi.Events", stays visible on the website, tickets and emails with its link to [hi.events](https://hi.events). Removing it requires a [commercial licence](https://hi.events/licensing). The Chivo typeface is under the OFL (`branding/public/fonts/OFL-Chivo.txt`).
