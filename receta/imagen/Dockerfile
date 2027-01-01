# Utopia Tickets: imagen propia sobre Hi.Events v2.2.0 (v2.2.0-p4) · linux/amd64
# Es la imagen oficial, fijada por su huella, con versiones más nuevas de paquetes de terceros. No cambia el código de
# Hi.Events: nuestros cambios van aparte, en branding/, y se aplican al arrancar.
#
# Construir, desde la raíz del repositorio:
#   docker build -t utopia-tickets-hievents:v2.2.0-p4 receta/imagen
#
# Las versiones van fijadas y se comprueban: si una ya no está disponible, la construcción se para. Alpine solo guarda
# la última revisión de cada paquete; si retira una de las de abajo, hay que poner la nueva.
# Se retira o se rehace cuando salga la próxima versión de Hi.Events.

FROM php:8.5.14-fpm-alpine3.24@sha256:a2e3eff0287fa0ad8a5758f9d3d732e46099feaea05847271ccbf3acc909abcf AS php8514

# Etapa auxiliar: nuestro composer.lock sale del que trae la imagen oficial, sin los datos de contacto de los autores
# (Composer no los usa para instalar), más composer.lock.patch. Se comprueba la huella del original y la del resultado.
FROM daveearley/hi.events-all-in-one:v2.2.0@sha256:435728539250541d69f4161804056aeb52e5b9d99ecd44960f7a1a2fb44e3b74 AS lock
USER root
COPY composer.lock.patch /tmp/composer.lock.patch
RUN set -eux; \
    apk add --no-cache patch; \
    cd /app/backend; \
    echo "27f76d0e1e8820a534d3c2a2ff07a7ca847f5a9b5d36b06ad3bddb52d4929d38  composer.lock" | sha256sum -c -; \
    sed -i '/^            "authors": \[$/,/^            \],\{0,1\}$/d; /^                "email": "/d' composer.lock; \
    patch -p1 < /tmp/composer.lock.patch; \
    echo "c126f9366fca7ac709522b611eb53a1410312fc8d2c95b1986fec7f02de21ac2  composer.lock" | sha256sum -c -

FROM daveearley/hi.events-all-in-one:v2.2.0@sha256:435728539250541d69f4161804056aeb52e5b9d99ecd44960f7a1a2fb44e3b74

USER root

# 1. libxml2 con el arreglo de CVE-2026-86144 (revisión r3 o posterior).
RUN set -eux; \
    apk upgrade --no-cache libxml2; \
    apk list -I libxml2 | grep -Eq '^libxml2-2\.13\.9-r([3-9]|[1-9][0-9]) '

# 2. follow-redirects 1.16.2 (CVE-2026-116689) en el servidor web de Node, del registro de npm y con su sha512.
ARG FR_URL=https://registry.npmjs.org/follow-redirects/-/follow-redirects-1.16.2.tgz
ARG FR_SHA512=fe454fd94f33e7de886b483016bc3221ea3be2d6b9695992794d457c050c0267043f910fef3c9d99a83748b88deb835a44a79fde5c6cabb8bf83b96d2500c6a3
WORKDIR /app/frontend
RUN set -eux; \
    curl -fsSL -o /tmp/fr.tgz "$FR_URL"; \
    echo "$FR_SHA512  /tmp/fr.tgz" | sha512sum -c -; \
    rm -rf node_modules/follow-redirects; \
    mkdir node_modules/follow-redirects; \
    tar -xzf /tmp/fr.tgz -C node_modules/follow-redirects --strip-components=1 --no-same-owner; \
    rm -f /tmp/fr.tgz; \
    grep -q '"version": "1.16.2"' node_modules/follow-redirects/package.json

# 3. Paquetes de Alpine 3.24: nginx, openssl, nodejs, python3 y busybox, con sus subpaquetes. Solo esos, y se comprueba
#    la versión exacta de cada uno.
RUN set -eux; \
    apk upgrade --no-cache nginx openssl libssl3 libcrypto3 nodejs python3 python3-pyc python3-pycache-pyc0 pyc \
        python3-ndbm busybox busybox-binsh ssl_client; \
    for pv in nginx=1.30.9-r0 openssl=3.5.10-r0 libssl3=3.5.10-r0 libcrypto3=3.5.10-r0 nodejs=24.24.0-r0 \
              python3=3.14.11-r0 python3-pyc=3.14.11-r0 python3-pycache-pyc0=3.14.11-r0 pyc=3.14.11-r0 \
              python3-ndbm=3.14.11-r0 busybox=1.37.0-r35 busybox-binsh=1.37.0-r35 ssl_client=1.37.0-r35; do \
        p=${pv%%=*}; v=${pv#*=}; apk list -I "$p" | cut -d ' ' -f1 | grep -Fxq "$p-$v" || { echo "APK $p no es $v"; apk list -I "$p"; exit 1; }; \
    done; \
    test "$(apk info 2>/dev/null | wc -l)" -eq 101; \
    nginx -v; node --version; openssl version

# 4. Axios 1.22.0 en el servidor web de Node: solo ese paquete, sin recompilar el frontend. Se comprueba que sus
#    dependencias son las que ya trae la imagen.
RUN set -eu; \
    curl -fsSL -o /tmp/axios.tgz https://registry.npmjs.org/axios/-/axios-1.22.0.tgz; \
    echo '9556aca04d18bc8e9ea7b8e8d5d02cba407b955e953bbbaa419bf4df294873883b63655a9a79741629be1013e0a76e2050f82a6c35d100cbf29c05b828ad75f6  /tmp/axios.tgz' | sha512sum -c -; \
    rm -rf node_modules/axios; mkdir node_modules/axios; \
    tar -xzf /tmp/axios.tgz -C node_modules/axios --strip-components=1 --no-same-owner; \
    rm -f /tmp/axios.tgz; \
    node -e 'const assert = require("node:assert/strict"); \
      const pkg = require("./node_modules/axios/package.json"); \
      const fromAxios = require("node:module").createRequire(require.resolve("axios")); \
      const pins = {"form-data":"4.0.6", "follow-redirects":"1.16.2", "https-proxy-agent":"5.0.1"}; \
      assert.equal(pkg.version, "1.22.0"); \
      assert.deepEqual(Object.keys(pkg.dependencies).sort(), Object.keys(pins).sort()); \
      for (const [name, version] of Object.entries(pins)) { \
        assert.equal(pkg.dependencies[name], "^" + version); \
        assert.equal(fromAxios.resolve(name), require.resolve(name)); \
        assert.equal(require("./node_modules/" + name + "/package.json").version, version, name); \
      } \
      assert.equal(require("axios").VERSION, pkg.version);'; \
    node --input-type=module -e 'import axios from "axios"; if (axios.VERSION !== "1.22.0") process.exit(1);'

# 5. PHP 8.5.14: solo los ejecutables (consola y FPM). Extensiones, php.ini, pools y arranque siguen siendo los de la
#    imagen oficial. Primero se apunta cómo es el PHP que trae, para comparar después.
RUN set -eu -o pipefail; \
    test "$(apk --print-arch)" = x86_64; grep -q '^3\.24\.' /etc/alpine-release; \
    mkdir /tmp/php-base; php --ini > /tmp/php-base/ini; \
    for bin in php php-fpm; do \
        "$bin" -m > "/tmp/php-base/$bin.modules"; \
        "$bin" -i | grep -E '^(PHP API|PHP Extension Build|Zend Extension Build|Thread Safety|Configuration File \(php.ini\) Path|Loaded Configuration File|Scan this dir for additional .ini files|extension_dir) =>' > "/tmp/php-base/$bin.api"; \
    done

COPY --from=php8514 /usr/local/bin/php /usr/local/bin/php
COPY --from=php8514 /usr/local/sbin/php-fpm /usr/local/sbin/php-fpm
ENV PHP_VERSION=8.5.14
# Misma API, mismos módulos y ninguna biblioteca que falte. «-R» solo en esta prueba: el usuario del pool se añade al
# arrancar el contenedor.
RUN set -eu -o pipefail; \
    php --ini > /tmp/php-base/ini.new; cmp /tmp/php-base/ini /tmp/php-base/ini.new; \
    for bin in php php-fpm; do \
        ldd "$(command -v "$bin")" > /tmp/php-base/libs 2>&1 || { cat /tmp/php-base/libs; exit 1; }; \
        if grep -Ei 'not found|error loading|error relocating|no such file' /tmp/php-base/libs; then exit 1; fi; \
        "$bin" -v | grep -E '^PHP 8\.5\.14 '; \
        "$bin" -i | grep -E '^(PHP API|PHP Extension Build|Zend Extension Build|Thread Safety|Configuration File \(php.ini\) Path|Loaded Configuration File|Scan this dir for additional .ini files|extension_dir) =>' > /tmp/php-base/new.api; \
        grep -Fxq 'PHP API => 20250925' /tmp/php-base/new.api; \
        grep -Fxq 'PHP Extension Build => API20250925,NTS' /tmp/php-base/new.api; \
        diff -u "/tmp/php-base/$bin.api" /tmp/php-base/new.api; \
        "$bin" -d display_startup_errors=1 -d display_errors=stderr -m > /tmp/php-base/new.modules 2> /tmp/php-base/err; \
        test ! -s /tmp/php-base/err || { cat /tmp/php-base/err; exit 1; }; \
        diff -u "/tmp/php-base/$bin.modules" /tmp/php-base/new.modules; \
        for mod in gd intl pcntl pdo_mysql pdo_pgsql redis sodium 'Zend OPcache' zip; do grep -Fxq "$mod" /tmp/php-base/new.modules; done; \
    done; \
    php-fpm -t -R; \
    rm -rf /tmp/php-base

# 6. Paquetes de PHP: 50 de los 140 suben sin cambiar de versión mayor (Laravel 13.47.0, Symfony 7.4.27, Guzzle
#    7.19.0, Carbon 3.15.2, email-validator 4.0.7, php-generator 4.2.7, html5 2.15.1…). composer.json no cambia.
#    lcobucci/jwt se queda en 5.6.1: la 5.7 pide PHP 8.4 y Hi.Events fija la plataforma en 8.3.
#    Se descarga de codeload.github.com, adonde redirige api.github.com, para no gastar su cupo anónimo; después se
#    repone el composer.lock.
COPY --from=lock /app/backend/composer.lock /tmp/composer.lock.nuevo
WORKDIR /app/backend
ARG LOCK_SHA256=c126f9366fca7ac709522b611eb53a1410312fc8d2c95b1986fec7f02de21ac2
ARG JSON_SHA256=41d08064c8b8ff2d1d37bd91391c689a2c76da90b6d27edda0779db9efb385dd
RUN set -eu; \
    echo "$LOCK_SHA256  /tmp/composer.lock.nuevo" | sha256sum -c -; \
    echo "$JSON_SHA256  composer.json" | sha256sum -c -; \
    cp bootstrap/cache/packages.php /tmp/packages.antes.php; \
    sed -E 's#https://api\.github\.com/repos/([^/]+)/([^/]+)/zipball/#https://codeload.github.com/\1/\2/legacy.zip/#g' \
        /tmp/composer.lock.nuevo > composer.lock; \
    composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader --no-scripts --no-progress; \
    cp /tmp/composer.lock.nuevo composer.lock; \
    chown www-data:www-data composer.lock; \
    echo "$LOCK_SHA256  composer.lock" | sha256sum -c -; \
    php artisan package:discover --quiet >/dev/null 2>&1 || { echo "Fallo en package:discover" >&2; exit 1; }; \
    if cmp -s /tmp/packages.antes.php bootstrap/cache/packages.php; then echo "packages.php igual"; \
      else echo "packages.php CAMBIA"; diff /tmp/packages.antes.php bootstrap/cache/packages.php || true; fi; \
    php -r '$l=json_decode(file_get_contents("vendor/composer/installed.json"),true); $v=[]; foreach($l["packages"] as $p) $v[$p["name"]]=$p["version"]; \
      $w=["laravel/framework"=>"v13.47.0","nesbot/carbon"=>"3.15.2","symfony/http-kernel"=>"v7.4.27","symfony/routing"=>"v7.4.27","symfony/http-client"=>"v7.4.27","guzzlehttp/guzzle"=>"7.19.0","egulias/email-validator"=>"4.0.7","nette/php-generator"=>"v4.2.7","masterminds/html5"=>"2.15.1"]; \
      foreach($w as $n=>$x) if(($v[$n]??"")!==$x){fwrite(STDERR,"$n ".($v[$n]??"-")." != $x\n"); exit(1);} echo count($v)," paquetes\n";'; \
    php artisan --version; \
    rm -rf /composer/cache /tmp/composer.lock.nuevo /tmp/packages.antes.php

WORKDIR /app

LABEL org.opencontainers.image.title="Utopia Tickets (Hi.Events v2.2.0-p4)" \
      org.opencontainers.image.version="v2.2.0-p4" \
      org.opencontainers.image.base.name="daveearley/hi.events-all-in-one:v2.2.0@sha256:435728539250541d69f4161804056aeb52e5b9d99ecd44960f7a1a2fb44e3b74" \
      org.opencontainers.image.description="Hi.Events v2.2.0 oficial con Laravel 13.47.0, Symfony 7.4.27, Guzzle 7.19.0, Carbon 3.15.2, email-validator 4.0.7, php-generator 4.2.7, html5 2.15.1, PHP 8.5.14, Axios 1.22.0, follow-redirects 1.16.2 y nginx, OpenSSL, Node.js, Python, libxml2 y BusyBox al día"
