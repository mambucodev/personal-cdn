# Build stage
FROM rust:1.75-bookworm AS builder

WORKDIR /app

# Install SQLx CLI for migrations
RUN cargo install sqlx-cli --no-default-features --features sqlite

# Copy manifests
COPY Cargo.toml Cargo.lock* ./

# Create dummy main.rs to cache dependencies
RUN mkdir src && echo "fn main() {}" > src/main.rs

# Build dependencies (this layer will be cached)
RUN cargo build --release && rm -rf src

# Copy actual source code
COPY src ./src
COPY migrations ./migrations

# Touch main.rs to ensure it gets rebuilt
RUN touch src/main.rs

# Build the application
RUN cargo build --release

# Runtime stage
FROM debian:bookworm-slim

WORKDIR /app

# Install runtime dependencies
RUN apt-get update && apt-get install -y \
    ca-certificates \
    curl \
    libsqlite3-0 \
    && rm -rf /var/lib/apt/lists/*

# Create non-root user
RUN useradd -m -u 1000 cdn

# Create directories for data and storage
RUN mkdir -p /data /storage/files && chown -R cdn:cdn /data /storage

# Copy binary from builder
COPY --from=builder /app/target/release/personal-cdn-backend /app/cdn-backend

# Copy migrations for runtime execution
COPY --from=builder /app/migrations /app/migrations

# Set ownership
RUN chown -R cdn:cdn /app

USER cdn

EXPOSE 8080

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:8080/health || exit 1

CMD ["/app/cdn-backend"]
