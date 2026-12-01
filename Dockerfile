# Self-hosted XUtil: the same static build the live site serves, behind nginx.
#   docker build -t xutil .
#   docker run -d --name xutil --restart unless-stopped -p 8080:80 xutil
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build
# The live site's Cloudflare analytics beacon has no place in a self-hosted
# copy: strip it from every page.
RUN find dist -name '*.html' -exec sed -i '/<!-- Cloudflare Web Analytics/,/><\/script>/d' {} + \
 && ! grep -rl cloudflareinsights dist --include='*.html'

FROM nginx:1.27-alpine
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY nginx/redirects.conf /etc/nginx/xutil-redirects.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK CMD wget -qO /dev/null http://127.0.0.1/ || exit 1
