# Use the official Node.js 24 image.
FROM node:24-bookworm-slim

# Set the application directory inside the container.
WORKDIR /app

# Copy dependency configuration.
COPY package.json package-lock.json ./

# Install dependencies using the lock file.
RUN npm ci --omit=dev

# Copy application source code and required data.
COPY src/ ./src/
COPY data/processed/ ./data/processed/
COPY data/vector-store/ ./data/vector-store/

# Prepare a secure, writable audit log directory.
RUN mkdir -p /app/logs \
    && chown node:node /app/logs \
    && chmod 700 /app/logs

# Run the application as a non-root user.
USER node

# Document the application port.
EXPOSE 3000

# Start the Express API.
CMD ["node", "src/api/app.js"]
