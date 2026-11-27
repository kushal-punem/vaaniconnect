# ---------- build stage: compile the React client and the server ----------
FROM node:22-slim AS build
WORKDIR /app

COPY client/package*.json client/
RUN cd client && npm ci

COPY server/package*.json server/
RUN cd server && npm ci

COPY client client
COPY server server
RUN cd client && npm run build
RUN cd server && npm run build

# ---------- run stage: only what is needed to run ----------
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

COPY server/package*.json server/
RUN cd server && npm ci --omit=dev

COPY --from=build /app/server/dist server/dist
COPY --from=build /app/server/forms server/forms
COPY --from=build /app/client/dist client/dist
RUN mkdir -p /app/data

EXPOSE 3000
CMD ["node", "server/dist/index.js"]
