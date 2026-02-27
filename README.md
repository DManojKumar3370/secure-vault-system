# Secure Vault System - Authorization-Governed Vault for Controlled Asset Withdrawals

## Overview

This project implements an authorization-governed vault system where fund movement is permitted only after an explicit authorization flow is validated on-chain. The system consists of two smart contracts:

1. **AuthorizationManager** - Validates withdrawal permissions using cryptographic signatures
2. **SecureVault** - Holds funds and executes withdrawals based on authorization

## Architecture

### System Components

```
┌─────────────────────────────────────┐
│ SecureVault Contract                │
│ ├─ Hold native blockchain currency  │
│ ├─ Accept deposits                  │
│ └─ Execute authorized withdrawals   │
└────────────┬────────────────────────┘
             │ requests validation
             ▼
┌──────────────────────────────────────┐
│ AuthorizationManager Contract        │
│ ├─ Validate signatures               │
│ ├─ Track authorization usage         │
│ └─ Prevent authorization reuse       │
└──────────────────────────────────────┘
```

## Key Features

✓ **Separation of Concerns** - Vault and authorization logic are decoupled  
✓ **One-Time Use Authorizations** - Each authorization can only be used once  
✓ **Cryptographic Verification** - Uses ECDSA signatures for authorization  
✓ **Reentrancy Protection** - Implements checks-effects-interactions pattern  
✓ **Event Tracking** - All deposits and withdrawals are logged  
✓ **Deterministic Behavior** - Authorization bound to vault, network, and recipient  

## Prerequisites

- Node.js 18+
- Docker and Docker Compose (for containerized deployment)
- npm or yarn package manager
- Hardhat and ethers.js

## Installation

### 1. Clone and Setup

```bash
cd secure-vault-system
npm install
```

### 2. Compile Smart Contracts

```bash
npm run compile
```

## Deployment

### Option A: Docker Compose (Recommended)

```bash
docker-compose up
```

This will:
- Start a local Ganache blockchain node
- Compile all smart contracts
- Deploy both AuthorizationManager and SecureVault contracts
- Output deployed contract addresses to logs and deployment.json

### Option B: Manual Deployment

Start a local blockchain:

```bash
npx ganache-cli --mnemonic "test test test test test test test test test test test junk" --accounts 20
```

Deploy contracts:

```bash
npm run deploy
```

## Usage

### Deployment Information

After deployment, contract addresses are saved in `deployment.json`:

```json
{
  "network": "localhost",
  "chainId": 31337,
  "deployedAt": "2025-02-27T19:00:00.000Z",
  "deployer": "0x...",
  "contracts": {
    "AuthorizationManager": "0x...",
    "SecureVault": "0x..."
  }
}
```

### Making a Deposit

Send ETH directly to the vault contract:

```javascript
const tx = await signer.sendTransaction({
  to: vaultAddress,
  value: ethers.parseEther("10")
});
await tx.wait();
```

### Creating an Authorization

Authorizations are cryptographically signed messages that encode:
- Vault address
- Recipient address
- Withdrawal amount
- Chain ID (prevents cross-chain replay)
- Unique authorization ID

```javascript
const authorizationId = ethers.id("unique-id-123");
const messageHash = ethers.keccak256(
  ethers.AbiCoder.defaultAbiCoder().encode(
    ["string", "address", "address", "uint256", "uint256", "bytes32"],
    [
      "AUTHORIZATION",
      vaultAddress,
      recipientAddress,
      withdrawalAmount,
      chainId,
      authorizationId
    ]
  )
);

const signature = await signingWallet.signMessage(
  ethers.getBytes(messageHash)
);
```

### Executing a Withdrawal

```javascript
const tx = await vault.withdraw(
  recipientAddress,
  withdrawalAmount,
  authorizationId,
  signature
);
await tx.wait();
```

## Contract API

### SecureVault

**Functions:**
- `receive()` - Accept ETH deposits (payable)
- `withdraw(address recipient, uint256 amount, bytes32 authorizationId, bytes signature)` - Execute authorized withdrawal
- `getBalance()` - Get current vault balance
- `getWithdrawalCount(address recipient)` - Get withdrawal count for an address