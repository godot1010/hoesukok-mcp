# 회수콕 MCP 서버 (외부 라이브러리 없음, Node.js 기본 기능만 사용)
FROM node:22-alpine
# 보안: 이 서버는 npm·yarn·corepack을 쓰지 않으므로 이미지에서 지운다
#       (npm 안에 들어 있는 cross-spawn 등 취약점 검사 대상 제거), 운영체제 패키지는 최신으로
RUN apk upgrade --no-cache \
 && rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx \
           /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-* \
           /root/.npm /tmp/*
WORKDIR /app
COPY server.mjs ./
COPY data ./data
ENV PORT=3000 NODE_ENV=production
EXPOSE 3000
USER node
CMD ["node", "server.mjs"]
