# The website, served by Caddy. Only what a visitor needs is copied (see .dockerignore).
FROM caddy:2-alpine
RUN apk add --no-cache nodejs
COPY Caddyfile /etc/caddy/Caddyfile
COPY index.html concepts.html 404.html index.md concepts.md llms.txt robots.txt sitemap.xml favicon.ico style.css app.js /srv/
COPY assets /srv/assets
COPY fonts /srv/fonts
COPY press /srv/press
# Made by docs/build.ts. Without it there is no image, so no deploy leaves the documentation out.
COPY docs/dist /srv/docs
COPY collect.ts start.sh /opt/
CMD ["sh", "/opt/start.sh"]
