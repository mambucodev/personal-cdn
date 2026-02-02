# Build stage
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci

# Copy source code
COPY . .

# Build argument for API URL (used at build time)
ARG VITE_API_URL
ENV VITE_API_URL=$VITE_API_URL

# Build the application
RUN npm run build

# Production stage
FROM nginx:alpine

RUN apk add --no-cache curl

# Copy built assets
COPY --from=builder /app/dist /usr/share/nginx/html/dashboard

# Create nginx config for SPA at /dashboard
RUN echo 'server { \
    listen 80; \
    root /usr/share/nginx/html; \
    \
    gzip on; \
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml text/javascript image/svg+xml; \
    gzip_min_length 256; \
    \
    location /dashboard/ { \
        alias /usr/share/nginx/html/dashboard/; \
        try_files $uri $uri/ /dashboard/index.html; \
    } \
    \
    location /dashboard { \
        return 301 /dashboard/; \
    } \
    \
    location /dashboard/assets/ { \
        alias /usr/share/nginx/html/dashboard/assets/; \
        expires 1y; \
        add_header Cache-Control "public, immutable"; \
    } \
    \
    location = /health { \
        access_log off; \
        return 200 "ok"; \
        add_header Content-Type text/plain; \
    } \
}' > /etc/nginx/conf.d/default.conf

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --retries=3 --start-period=5s \
  CMD curl -f http://localhost:80/health || exit 1

CMD ["nginx", "-g", "daemon off;"]
