# Frontend image: Nginx with the static interface.
FROM nginx:stable-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY api_proxy.inc /etc/nginx/api_proxy.inc
COPY public/ /usr/share/nginx/html/

EXPOSE 80
HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --start-interval=1s --retries=5 CMD wget -qO /dev/null http://127.0.0.1/ || exit 1
