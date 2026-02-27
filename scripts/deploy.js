const { ethers } = require("ethers");
const fs = require("fs");
const path = require("path");

async function main() {
  console.log("=== Starting Secure Vault System Deployment ===\n");
  
  // Connect to local blockchain
  const RPC_URL = process.env.RPC_URL || "http://127.0.0.1:8545";
  const provider = new ethers.JsonRpcProvider(RPC_URL);
  
  // Get the private key from environment or use a default test key
  const privateKey = process.env.PRIVATE_KEY || 
    "0xac0974bec39a17e36ba4a6b4d238ff944bacb476c6b8d6c1f02960247590a6a3";
  
  const signer = new ethers.Wallet(privateKey, provider);
  console.log(`Deploying from account: ${signer.address}`);
  
  // Wait for the network to be ready
  let attempts = 0;
  const maxAttempts = 10;
  
  while (attempts < maxAttempts) {
    try {
      const blockNumber = await provider.getBlockNumber();
      console.log(`Connected to blockchain at block ${blockNumber}\n`);
      break;
    } catch (err) {
      console.log(`Waiting for blockchain... (attempt ${attempts + 1}/${maxAttempts})`);
      attempts++;
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
  
  if (attempts === maxAttempts) {
    throw new Error("Failed to connect to blockchain after multiple attempts");
  }
  
  // Read contract artifacts
  const authManagerArtifact = JSON.parse(
    fs.readFileSync(path.join(__dirname, "../artifacts/contracts/AuthorizationManager.sol/AuthorizationManager.json"), "utf8")
  );
  const vaultArtifact = JSON.parse(
    fs.readFileSync(path.join(__dirname, "../artifacts/contracts/SecureVault.sol/SecureVault.json"), "utf8")
  );
  
  // Deploy AuthorizationManager
  console.log("=== Deploying AuthorizationManager ===");
  let authManagerAddress;
  
  try {
    const authManagerFactory = new ethers.ContractFactory(
      authManagerArtifact.abi,
      authManagerArtifact.bytecode,
      signer
    );
    
    const authManager = await authManagerFactory.deploy();
    const deployTx = authManager.deploymentTransaction();
    await deployTx.wait();
    authManagerAddress = await authManager.getAddress();
    
    console.log(`✓ AuthorizationManager deployed at: ${authManagerAddress}\n`);
  } catch (error) {
    console.error("✗ Failed to deploy AuthorizationManager:", error.message);
    throw error;
  }
  
  // Deploy SecureVault with AuthorizationManager address
  console.log("=== Deploying SecureVault ===");
  let vaultAddress;
  
  try {
    const vaultFactory = new ethers.ContractFactory(
      vaultArtifact.abi,
      vaultArtifact.bytecode,
      signer
    );
    
    const vault = await vaultFactory.deploy(authManagerAddress);
    const deployTx = vault.deploymentTransaction();
    await deployTx.wait();
    vaultAddress = await vault.getAddress();
    
    console.log(`✓ SecureVault deployed at: ${vaultAddress}\n`);
  } catch (error) {
    console.error("✗ Failed to deploy SecureVault:", error.message);
    throw error;
  }
  
  // Get network information
  const network = await provider.getNetwork();
  const chainId = network.chainId;
  
  console.log("=== Deployment Summary ===");
  console.log(`Network: ${network.name}`);
  console.log(`ChainId: ${chainId}`);
  console.log(`Deployer Address: ${signer.address}`);
  console.log(`AuthorizationManager: ${authManagerAddress}`);
  console.log(`SecureVault: ${vaultAddress}`);
  console.log("");
  
  // Save deployment info to file
  const deploymentInfo = {
    network: "localhost",
    chainId: chainId,
    deployedAt: new Date().toISOString(),
    deployer: signer.address,
    contracts: {
      AuthorizationManager: authManagerAddress,
      SecureVault: vaultAddress
    }
  };
  
  const deploymentPath = path.join(__dirname, "../deployment.json");
  fs.writeFileSync(deploymentPath, JSON.stringify(deploymentInfo, null, 2));
  console.log(`✓ Deployment info saved to: ${deploymentPath}`);
  
  // Test basic functionality
  console.log("\n=== Testing Basic Functionality ===\n");
  
  try {
    // Create contract instances
    const vault = new ethers.Contract(vaultAddress, vaultArtifact.abi, signer);
    const authManager = new ethers.Contract(authManagerAddress, authManagerArtifact.abi, signer);
    
    // Test deposit
    console.log("Testing deposit...");
    const depositTx = await signer.sendTransaction({
      to: vaultAddress,
      value: ethers.parseEther("10")
    });
    await depositTx.wait();
    console.log("✓ Deposit successful: 10 ETH\n");
    
    // Check vault balance
    const balance = await vault.getBalance();
    console.log(`Current vault balance: ${ethers.formatEther(balance)} ETH\n`);
    
    // Generate authorization for withdrawal
    const recipient = signer.address;
    const amount = ethers.parseEther("5");
    const authorizationId = ethers.id("test-auth-1");
    
    console.log("Generating authorization for withdrawal...");
    const messageHash = ethers.keccak256(
      ethers.AbiCoder.defaultAbiCoder().encode(
        ["string", "address", "address", "uint256", "uint256", "bytes32"],
        ["AUTHORIZATION", vaultAddress, recipient, amount, chainId, authorizationId]
      )
    );
    
    const signature = await signer.signMessage(ethers.getBytes(messageHash));
    console.log(`✓ Authorization signature generated: ${signature.substring(0, 20)}...\n`);
    
    // Test withdrawal
    console.log("Testing withdrawal...");
    const withdrawTx = await vault.withdraw(recipient, amount, authorizationId, signature);
    await withdrawTx.wait();
    console.log(`✓ Withdrawal successful: ${ethers.formatEther(amount)} ETH\n`);
    
    // Check final balance
    const finalBalance = await vault.getBalance();
    console.log(`Final vault balance: ${ethers.formatEther(finalBalance)} ETH`);
    
  } catch (error) {
    console.warn("Note: Basic functionality test failed (may be expected in some environments)");
    console.warn(`Error: ${error.message}\n`);
  }
  
  console.log("=== Deployment Complete ===");
  process.exit(0);
}

main()
  .then(() => {
    process.exit(0);
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
