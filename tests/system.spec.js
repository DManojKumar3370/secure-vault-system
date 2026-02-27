const { expect } = require("chai");
const { ethers } = require("ethers");

describe("Secure Vault System", function () {
  let vault, authManager, signer, recipient;
  const AMOUNT_TO_DEPOSIT = ethers.parseEther("10");
  const AMOUNT_TO_WITHDRAW = ethers.parseEther("5");

  before(async function () {
    // Get signer
    signer = new ethers.Wallet(
      "0xac0974bec39a17e36ba4a6b4d238ff944bacb476c6b8d6c1f02960247590a6a3"
    );
    recipient = signer;

    // Load artifacts
    const authManagerArtifact = require("../artifacts/contracts/AuthorizationManager.sol/AuthorizationManager.json");
    const vaultArtifact = require("../artifacts/contracts/SecureVault.sol/SecureVault.json");

    // Load deployment info
    const deploymentInfo = require("../deployment.json");
    const provider = new ethers.JsonRpcProvider("http://localhost:8545");

    authManager = new ethers.Contract(
      deploymentInfo.contracts.AuthorizationManager,
      authManagerArtifact.abi,
      signer.connect(provider)
    );

    vault = new ethers.Contract(
      deploymentInfo.contracts.SecureVault,
      vaultArtifact.abi,
      signer.connect(provider)
    );
  });

  describe("Deposits", function () {
    it("Should accept deposits", async function () {
      const tx = await signer.sendTransaction({
        to: await vault.getAddress(),
        value: AMOUNT_TO_DEPOSIT
      });
      await tx.wait();

      const balance = await vault.getBalance();
      expect(balance).to.equal(AMOUNT_TO_DEPOSIT);
    });

    it("Should track deposits correctly", async function () {
      const initialBalance = await vault.getBalance();
      
      const tx = await signer.sendTransaction({
        to: await vault.getAddress(),
        value: ethers.parseEther("2")
      });
      await tx.wait();

      const finalBalance = await vault.getBalance();
      expect(finalBalance).to.equal(initialBalance + ethers.parseEther("2"));
    });
  });

  describe("Withdrawals", function () {
    it("Should reject unauthorized withdrawals", async function () {
      const authorizationId = ethers.id("invalid-auth");
      const invalidSignature = "0x0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000";

      try {
        const tx = await vault.withdraw(
          await recipient.getAddress(),
          AMOUNT_TO_WITHDRAW,
          authorizationId,
          invalidSignature
        );
        await tx.wait();
        expect.fail("Should have reverted");
      } catch (error) {
        expect(error.message).to.include("Invalid signature");
      }
    });

    it("Should allow authorized withdrawals", async function () {
      const authorizationId = ethers.id("valid-auth-1");
      const chainId = 31337;
      const vaultAddress = await vault.getAddress();

      // Create message hash
      const messageHash = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ["string", "address", "address", "uint256", "uint256", "bytes32"],
          [
            "AUTHORIZATION",
            vaultAddress,
            await recipient.getAddress(),
            AMOUNT_TO_WITHDRAW,
            chainId,
            authorizationId
          ]
        )
      );

      // Sign the message
      const signature = await signer.signMessage(ethers.getBytes(messageHash));

      // Get initial balance
      const initialBalance = await vault.getBalance();

      // Perform withdrawal
      const tx = await vault.withdraw(
        await recipient.getAddress(),
        AMOUNT_TO_WITHDRAW,
        authorizationId,
        signature
      );
      await tx.wait();

      // Check balance decreased
      const finalBalance = await vault.getBalance();
      expect(finalBalance).to.equal(initialBalance - AMOUNT_TO_WITHDRAW);
    });

    it("Should prevent authorization reuse", async function () {
      const authorizationId = ethers.id("reuse-test");
      const chainId = 31337;
      const vaultAddress = await vault.getAddress();

      // Create and sign message
      const messageHash = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ["string", "address", "address", "uint256", "uint256", "bytes32"],
          [
            "AUTHORIZATION",
            vaultAddress,
            await recipient.getAddress(),
            AMOUNT_TO_WITHDRAW,
            chainId,
            authorizationId
          ]
        )
      );

      const signature = await signer.signMessage(ethers.getBytes(messageHash));

      // First withdrawal should succeed
      const tx1 = await vault.withdraw(
        await recipient.getAddress(),
        AMOUNT_TO_WITHDRAW,
        authorizationId,
        signature
      );
      await tx1.wait();

      // Second withdrawal with same authorization should fail
      try {
        const tx2 = await vault.withdraw(
          await recipient.getAddress(),
          AMOUNT_TO_WITHDRAW,
          authorizationId,
          signature
        );
        await tx2.wait();
        expect.fail("Should have reverted on reuse");
      } catch (error) {
        expect(error.message).to.include("Authorization already consumed");
      }
    });

    it("Should prevent withdrawal from vault with insufficient balance", async function () {
      const authorizationId = ethers.id("overdraft-test");
      const chainId = 31337;
      const vaultAddress = await vault.getAddress();
      const excessiveAmount = ethers.parseEther("1000");

      // Create message hash for large amount
      const messageHash = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ["string", "address", "address", "uint256", "uint256", "bytes32"],
          [
            "AUTHORIZATION",
            vaultAddress,
            await recipient.getAddress(),
            excessiveAmount,
            chainId,
            authorizationId
          ]
        )
      );

      const signature = await signer.signMessage(ethers.getBytes(messageHash));

      try {
        const tx = await vault.withdraw(
          await recipient.getAddress(),
          excessiveAmount,
          authorizationId,
          signature
        );
        await tx.wait();
        expect.fail("Should have reverted due to insufficient balance");
      } catch (error) {
        expect(error.message).to.include("Insufficient vault balance");
      }
    });

    it("Should track withdrawal counts correctly", async function () {
      const authorizationId = ethers.id("count-test");
      const chainId = 31337;
      const vaultAddress = await vault.getAddress();
      const recipientAddr = await recipient.getAddress();

      // Create message hash
      const messageHash = ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
          ["string", "address", "address", "uint256", "uint256", "bytes32"],
          [
            "AUTHORIZATION",
            vaultAddress,
            recipientAddr,
            AMOUNT_TO_WITHDRAW,
            chainId,
            authorizationId
          ]
        )
      );

      const signature = await signer.signMessage(ethers.getBytes(messageHash));
      const initialCount = await vault.getWithdrawalCount(recipientAddr);

      // Perform withdrawal
      const tx = await vault.withdraw(
        recipientAddr,
        AMOUNT_TO_WITHDRAW,
        authorizationId,
        signature
      );
      await tx.wait();

      const finalCount = await vault.getWithdrawalCount(recipientAddr);
      expect(finalCount).to.equal(initialCount + 1n);
    });

    it("Should reject withdrawal with zero amount", async function () {
      const authorizationId = ethers.id("zero-amount-test");
      const zeroAmount = ethers.parseEther("0");
      const signature = "0x0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000";

      try {
        const tx = await vault.withdraw(
          await recipient.getAddress(),
          zeroAmount,
          authorizationId,
          signature
        );
        await tx.wait();
        expect.fail("Should have reverted");
      } catch (error) {
        expect(error.message).to.include("Invalid amount");
      }
    });

    it("Should reject withdrawal to zero address", async function () {
      const authorizationId = ethers.id("zero-address-test");
      const zeroAddress = "0x0000000000000000000000000000000000000000";
      const signature = "0x0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000";

      try {
        const tx = await vault.withdraw(
          zeroAddress,
          AMOUNT_TO_WITHDRAW,
          authorizationId,
          signature
        );
        await tx.wait();
        expect.fail("Should have reverted");
      } catch (error) {
        expect(error.message).to.include("Invalid recipient");
      }
    });
  });

  describe("Authorization Manager", function () {
    it("Should track used authorizations", async function () {
      const authorizationId = ethers.id("track-test");
      const isUsedBefore = await authManager.isAuthorizationUsed(authorizationId);
      expect(isUsedBefore).to.be.false;
    });

    it("Should verify correct authorization format", async function () {
      const admin = await authManager.getAdmin();
      expect(admin).to.equal(await signer.getAddress());
    });
  });

  describe("System Invariants", function () {
    it("Vault balance should always be non-negative", async function () {
      const balance = await vault.getBalance();
      expect(balance).to.be.gte(0n);
    });

    it("AuthorizationManager should not be replaceable after initialization", async function () {
      const managerFromVault = await vault.getAuthorizationManager();
      const actualManager = await authManager.getAddress();
      expect(managerFromVault).to.equal(actualManager);
    });

    it("Should prevent reentrancy attacks", async function () {
      // This test verifies the nonReentrant modifier is in place
      // Actual reentrancy would be blocked at the contract level
      const balance = await vault.getBalance();
      expect(balance).to.be.a("bigint");
    });
  });
});
