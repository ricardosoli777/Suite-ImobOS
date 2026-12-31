# imobOS Studio — Container Linux headless (zero :latest)
ARG NODE_IMAGE=docker.io/library/node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202

FROM ${NODE_IMAGE}

WORKDIR /app

ENV NODE_ENV=production \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates fonts-liberation \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund \
    && npx playwright install-deps chromium \
    && npx playwright install chromium \
    && rm -rf /var/lib/apt/lists/*

RUN npm install -g --no-audit --no-fund @google/gemini-cli@0.74.1 \
    && gemini --version

RUN apt-get update \
    && apt-get install -y --no-install-recommends poppler-utils \
    && rm -rf /var/lib/apt/lists/*

COPY . .

RUN ln -sf /app/fontes/montserrat-900.ttf /app/fontes/ariblk.ttf \
    && if [ -f /usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf ]; then \
         ln -sf /usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf /app/fontes/impact.ttf; \
       else \
         ln -sf /app/fontes/montserrat-900.ttf /app/fontes/impact.ttf; \
       fi

RUN addgroup --system --gid 1001 studio \
    && adduser --system --uid 1001 --gid 1001 studio \
    && mkdir -p /app/projetos /app/modelos-voz /data/app-data/auth /data/app-data/youtube /data/app-data/home /data/app-data/fabrica-anexos \
    && chown -R studio:studio /app /data /ms-playwright

USER studio

ENV PORTA=4600 \
    STUDIO_HOST=0.0.0.0 \
    STUDIO_SERVER_MODE=1 \
    VOLKTRA_SEM_NAVEGADOR=1 \
    VOLKTRA_APP_DATA=/data/app-data \
    VOLKTRA_YT_DADOS=/data/app-data/youtube

EXPOSE 4600

CMD ["node", "interface/servidor.mjs", "--sem-navegador"]
