#!/bin/sh

set -e

echo "=== Secure Vault System - Container Started ==="
echo ""

# Wait for blockchain node to be ready
echo "Waiting for blockchain node..."
BLOCKCHAIN_URL=${RPC_URL:-http://blockchain:8545}
RETRIES=30

until curl -s "$BLOCKCHAIN_URL" > /dev/null 2>&1 || [ $RETRIES -eq 0 ]; do
  echo "Connecting to blockchain... ($RETRIES retries left)"
  RETRIES=$((RETRIES - 1))
  sleep 2
done

if [ $RETRIES -eq 0 ]; then
  echo "ERROR: Failed to connect to blockchain"
  exit 1
fi

echo "Connected to blockchain at $BLOCKCHAIN_URL"
echo ""

# Export environment variables
export RPC_URL=$BLOCKCHAIN_URL
export NODE_ENV=production

# Run deployment script
echo "=== Starting Deployment ==="
node scripts/deploy.js

DEPLOYMENT_STATUS=$?

if [ $DEPLOYMENT_STATUS -eq 0 ]; then
  echo ""
  echo "=== Deployment Successful ==="
  echo "Deployment information saved to deployment.json"
  cat deployment.json
else
  echo ""
  echo "=== Deployment Failed ==="
  exit 1
fi
