# All-in Arena — Texas Hold'em vs a table of LLMs.
#   docker run -d -p 127.0.0.1:3095:3095 -v allin-arena:/data ghcr.io/qianyc/allin-arena
# then open http://127.0.0.1:3095 (first launch shows the setup wizard). Config, saves and hand history live in /data.
# Every client is treated as the host here, so publish the port on 127.0.0.1 only.
# Ollama on the host machine: use http://host.docker.internal:11434/v1 in the wizard.
FROM node:24-alpine
WORKDIR /app
COPY package.json characters.json config.example.json LICENSE ./
COPY src ./src
COPY public ./public
ENV HOLDEM_DATA=/data \
    HOLDEM_CONFIG=/data/config.json \
    HOLDEM_LISTEN_HOST=0.0.0.0 \
    HOLDEM_TRUST_ALL_CLIENTS=1 \
    NODE_ENV=production
RUN mkdir -p /data && chown node:node /data
VOLUME /data
EXPOSE 3095
USER node
CMD ["node", "src/server.js"]
