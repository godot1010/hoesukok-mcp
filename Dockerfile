# 회수콕 MCP 서버 (외부 라이브러리 없음)
FROM node:22-alpine
WORKDIR /app
COPY server.mjs ./
COPY data ./data
ENV PORT=3000
EXPOSE 3000
USER node
CMD ["node", "server.mjs"]
