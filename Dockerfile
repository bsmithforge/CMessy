FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

# The finished image holds Node and the built app, without npm or any installed packages.
FROM alpine:3.25
RUN apk add --no-cache libatomic libstdc++
COPY --from=build /usr/local/bin/node /usr/local/bin/node
# Stops the build if Node is missing a library, which can differ between kinds of processor.
RUN node --version
WORKDIR /app
COPY package.json LICENSE ./
COPY --from=build /app/dist dist
RUN chmod +x dist/server/main.js && ln -s /app/dist/server/main.js /usr/local/bin/pocketorganizer

# RUN_AS is the ordinary user the app becomes once it can use the data folder.
ENV NODE_ENV=production DATA_DIR=/data PORT=3000 RUN_AS=1000
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=15s \
  CMD wget -q -O /dev/null "http://127.0.0.1:$PORT/api/v1/health" || exit 1
ENTRYPOINT ["pocketorganizer"]
