# syntax=docker/dockerfile:1
# shared: static-site.Dockerfile v1.0.1 (tamer196/tamer196.github.io/shared)
ARG NODE_IMAGE=node:24.23.0-alpine3.25
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:1.30.6-alpine3.24

FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build:pages

FROM ${NGINX_IMAGE} AS runtime
# Fix in v1.0.1 (PORT-11): the pinned base image lags behind fixed HIGH/CRITICAL Alpine and nginx CVEs, which fails the
# "Security scan" job. The base pins nginx in /etc/apk/world, so unpin it, drop the optional nginx modules (a static site
# does not use them) and upgrade; then run as non-root again (an explicit USER also satisfies Trivy rule DS-0002).
USER root
RUN apk del --no-cache nginx-module-geoip nginx-module-image-filter nginx-module-njs nginx-module-xslt \
 && sed -i 's/^nginx=.*/nginx/' /etc/apk/world \
 && apk upgrade --no-cache
USER 101
# BUILD_DIR: Pages artifact folder; BASE_PATH: "/" or "/<repo>/" (same values as in ci.yml)
ARG BUILD_DIR=dist
ARG BASE_PATH=/
ENV BASE_PATH=${BASE_PATH}
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/${BUILD_DIR} /usr/share/nginx/html${BASE_PATH}
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD ["sh", "-c", "wget -q -O /dev/null \"http://127.0.0.1:8080${BASE_PATH}\""]
