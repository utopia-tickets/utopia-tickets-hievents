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

We don't maintain a fork of Hi.Events. Its code stays in the image as released, and a layer is applied on top every time the container starts:

- **It always starts from the originals.** `branding/patch.mjs` runs 11 idempotent steps against untouched copies of the image's files, so a restart never stacks changes.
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
| `receta/imagen/` | Recipe for the image our server runs: `Dockerfile` and `composer.lock.patch` |

Code comments and the detailed notes in [`branding/README.md`](branding/README.md) are in Spanish.

## Install

You need Docker, a domain, and a TLS proxy or tunnel in front of the app.

1. Put `receta/docker-compose.yml`, `receta/env.template`, `receta/setup.sh` and the `branding/` folder in the same directory.
2. In `env.template`, replace `tickets.example.com` with your domain and review the email, Stripe and `UTOPIA_AVISO_ALTAS` settings.
3. Choose the image in `docker-compose.yml`. Option 1, already set, is the official one. Option 2 is ours: copy `receta/imagen/` to the same directory too and swap the commented lines.
4. Run `sh setup.sh`. It creates `.env` with new secrets, builds the image if you chose option 2, and starts the containers. The app listens on `127.0.0.1:8080`.
5. Check the layer with `docker compose logs all-in-one | grep utopia-branding`. The last line should be `fin: 11 OK, 0 con aviso`.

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

### The image our server runs

Our server doesn't run the official image directly. It runs `v2.2.0-p4`, built from it with the recipe in `receta/imagen/`. The Hi.Events code is the same; what changes is newer releases of third-party packages while we wait for the next Hi.Events release:

- **Backend:** 50 of its 140 Composer packages, among them Laravel 13.47.0, Symfony 7.4.27, Guzzle 7.19.0, Carbon 3.15.2, email-validator 4.0.7 and html5 2.15.1.
- **Node.js web server:** Axios 1.22.0 and follow-redirects 1.16.2.
- **System:** PHP 8.5.14, nginx 1.30.9, OpenSSL 3.5.10, Node.js 24.24.0, Python 3.14.11, libxml2 and BusyBox.

To build it, on linux/amd64:

```sh
docker build -t utopia-tickets-hievents:v2.2.0-p4 receta/imagen
```

The build stops if a pinned package isn't the expected version. The `composer.lock` comes from the official image: the build drops the package authors' contact details, which Composer doesn't need to install, applies `composer.lock.patch` and checks the result by SHA-256. Alpine only keeps the latest revision of each package, so a pinned version may need updating if you build later.

`main` can be slightly ahead of the live site while a change is being tested.

## Licence

AGPL-3.0, the same as Hi.Events (see `LICENSE`). This is a **modified version of Hi.Events** `v2.2.0`: Hi.Events is © Hi.Events Ltd, and the modifications, made since November 2026, are © 2026 UTOPIA BOOKING S.L. The git history gives the date of each change, and the modified files are in `branding/overrides/`.

The notice required by Hi.Events under AGPL §7(b), "Powered by Utopia Tickets based on Hi.Events", stays visible on the website, tickets and emails with its link to [hi.events](https://hi.events). Removing it requires a [commercial licence](https://hi.events/licensing). The Chivo typeface is under the OFL (`branding/public/fonts/OFL-Chivo.txt`).
