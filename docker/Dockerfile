FROM node:18-alpine

WORKDIR /app

# Copy package files
COPY package.json package-lock.json ./

# Install dependencies
RUN npm install

# Copy the entire project
COPY . .

# Compile contracts
RUN npm run compile

# Set the entrypoint
CMD ["sh", "./docker/entrypoint.sh"]
