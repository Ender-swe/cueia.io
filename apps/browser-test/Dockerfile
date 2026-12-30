FROM oven/bun:1.3.10 AS probe
WORKDIR /test
COPY apps/browser-test/neo.ts apps/browser-test/fixture.html ./
RUN mkdir /results && chown bun:bun /results
USER bun
CMD ["bun", "neo.ts"]

FROM oven/bun:1.3.10 AS ui
WORKDIR /workspace
COPY package.json bun.lock tsconfig.base.json ./
COPY apps/dashboard/package.json apps/dashboard/package.json
COPY apps/browser-worker/package.json apps/browser-worker/package.json
COPY apps/browser-test/package.json apps/browser-test/package.json
COPY packages/ packages/
RUN bun install --frozen-lockfile --linker hoisted
WORKDIR /workspace/apps/browser-test
COPY apps/browser-test/ ./
RUN mkdir -p check node_modules/.vite && chown -R bun:bun node_modules check
USER bun
CMD ["bun", "--bun", "run", "dev", "--host", "0.0.0.0"]
