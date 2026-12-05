# Build the React site, then serve it and the API from one Python process.
FROM node:20-alpine AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY *.py ./
COPY --from=web /web/dist ./web/dist
# Mount a persistent volume at /data so tickets and chats survive restarts.
ENV SUPPORT_DB=/data/support.db
# Hugging Face Spaces run the container as uid 1000, so /data must be writable by it.
RUN mkdir -p /data && chmod 777 /data
EXPOSE 8000
CMD ["sh", "-c", "uvicorn server:app --host 0.0.0.0 --port ${PORT:-8000}"]
