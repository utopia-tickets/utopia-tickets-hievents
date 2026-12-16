# carteles/

`alt.json` guarda, por evento, el texto alternativo revisado por una persona de la imagen que se comparte (`og:image:alt`, `twitter:image:alt` y su `og:locale`). Lo lee `_utopiaCartelOg` (paso 8 de `patch.mjs`, en `overrides/js-textos.json`) en cada petición; explicación completa en `../README.md`, «Texto alternativo de la imagen del evento al compartir».

En este repositorio no está `alt.json`: son datos de eventos reales (artistas, sala, organizador), no código. `alt.example.json` es un ejemplo inventado con el mismo formato. Para usarlo en tu instalación, cópialo a `alt.json` y pon los ids y las portadas de tus eventos. Sin `alt.json`, cada evento sale con «Portada del evento: <título>» y la página funciona igual.

`test/cartel-alt.test.mjs` comprueba `alt.json` si existe y, si no, `alt.example.json`.
