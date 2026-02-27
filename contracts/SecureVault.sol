// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

import "./AuthorizationManager.sol";

/**
 * @title SecureVault
 * @notice Holds pooled funds and executes withdrawals based on authorization
 * @notice Does not perform cryptographic signature verification itself
 */
contract SecureVault {
    
    // Reference to the AuthorizationManager contract
    AuthorizationManager private authorizationManager;
    
    // Total balance in the vault
    uint256 private totalBalance;
    
    // Flag to prevent reentrancy
    bool private locked;
    
    // Withdrawal tracking for accounting
    mapping(address => uint256) private withdrawalCounts;
    
    // Events
    event Deposit(address indexed depositor, uint256 amount);
    event WithdrawalInitiated(
        address indexed recipient,
        uint256 amount,
        bytes32 authorizationId
    );
    event WithdrawalCompleted(
        address indexed recipient,
        uint256 amount,
        bytes32 authorizationId
    );
    event WithdrawalFailed(
        address indexed recipient,
        uint256 amount,
        bytes32 authorizationId,
        string reason
    );
    
    modifier nonReentrant() {
        require(!locked, "No reentrancy");
        locked = true;
        _;
        locked = false;
    }
    
    /**
     * @notice Initialize the vault with an authorization manager
     * @param _authorizationManager Address of the AuthorizationManager contract
     */
    constructor(address _authorizationManager) {
        require(_authorizationManager != address(0), "Invalid authorization manager");
        authorizationManager = AuthorizationManager(_authorizationManager);
        totalBalance = 0;
        locked = false;
    }
    
    /**
     * @notice Accept deposits into the vault
     * @dev Called via receive() function for ETH transfers
     */
    receive() external payable {
        require(msg.value > 0, "Deposit amount must be greater than 0");
        
        totalBalance += msg.value;
        
        emit Deposit(msg.sender, msg.value);
    }
    
    /**
     * @notice Withdraw funds from the vault with authorization
     * @param recipient Address to receive the funds
     * @param amount Amount to withdraw
     * @param authorizationId Unique authorization identifier
     * @param signature Signature authorizing the withdrawal
     * @return bool indicating success
     */
    function withdraw(
        address recipient,
        uint256 amount,
        bytes32 authorizationId,
        bytes calldata signature
    ) external nonReentrant returns (bool) {
        // Validate inputs
        require(recipient != address(0), "Invalid recipient");
        require(amount > 0, "Invalid amount");
        require(totalBalance >= amount, "Insufficient vault balance");
        
        emit WithdrawalInitiated(recipient, amount, authorizationId);
        
        // Request authorization validation from AuthorizationManager
        try authorizationManager.verifyAuthorization(
            address(this),
            recipient,
            amount,
            authorizationId,
            signature
        ) returns (bool isAuthorized) {
            require(isAuthorized, "Withdrawal not authorized");
        } catch Error(string memory reason) {
            emit WithdrawalFailed(recipient, amount, authorizationId, reason);
            revert(string(abi.encodePacked("Authorization failed: ", reason)));
        }
        
        // Update internal accounting BEFORE transferring value (Checks-Effects-Interactions pattern)
        totalBalance -= amount;
        withdrawalCounts[recipient]++;
        
        // Transfer funds to recipient
        (bool success, ) = payable(recipient).call{value: amount}("");
        require(success, "Transfer failed");
        
        // Emit completion event
        emit WithdrawalCompleted(recipient, amount, authorizationId);
        
        return true;
    }
    
    /**
     * @notice Get the current balance of the vault
     * @return Current total balance
     */
    function getBalance() external view returns (uint256) {
        return totalBalance;
    }
    
    /**
     * @notice Get the number of withdrawals made to an address
     * @param recipient The recipient address
     * @return Number of withdrawals
     */
    function getWithdrawalCount(address recipient) external view returns (uint256) {
        return withdrawalCounts[recipient];
    }
    
    /**
     * @notice Get the authorization manager address
     * @return Address of the AuthorizationManager
     */
    function getAuthorizationManager() external view returns (address) {
        return address(authorizationManager);
    }
}
