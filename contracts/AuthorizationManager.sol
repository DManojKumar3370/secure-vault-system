// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

/**
 * @title AuthorizationManager
 * @notice Responsible for validating withdrawal permissions using cryptographic signatures
 * @notice Tracks whether an authorization has already been consumed
 */
contract AuthorizationManager {
    
    // Maps authorization hash to whether it has been used
    mapping(bytes32 => bool) private usedAuthorizations;
    
    // Admin address for managing the contract
    address private admin;
    
    // Events
    event AuthorizationVerified(
        address indexed vault,
        address indexed recipient,
        uint256 amount,
        bytes32 authorizationId
    );
    
    event AuthorizationConsumed(bytes32 indexed authorizationId);
    
    modifier onlyAdmin() {
        require(msg.sender == admin, "Only admin can perform this action");
        _;
    }
    
    constructor() {
        admin = msg.sender;
    }
    
    /**
     * @notice Verifies and consumes an authorization for a withdrawal
     * @dev Authorization format includes vault, recipient, amount, chainId, and signature
     * @param vault Address of the vault contract
     * @param recipient Address to receive the funds
     * @param amount Amount to withdraw
     * @param authorizationId Unique identifier for this authorization
     * @param signature Signature data authorizing the withdrawal
     * @return bool indicating whether authorization is valid
     */
    function verifyAuthorization(
        address vault,
        address recipient,
        uint256 amount,
        bytes32 authorizationId,
        bytes calldata signature
    ) external returns (bool) {
        require(!usedAuthorizations[authorizationId], "Authorization already consumed");
        require(recipient != address(0), "Invalid recipient");
        require(amount > 0, "Invalid amount");
        
        // Construct authorization message with all context
        bytes32 messageHash = keccak256(
            abi.encodePacked(
                "AUTHORIZATION",
                vault,
                recipient,
                amount,
                block.chainid,
                authorizationId
            )
        );
        
        // Recover signer from signature
        address signer = recoverSigner(messageHash, signature);
        
        // Validate that signature comes from admin
        require(signer == admin, "Invalid authorization signature");
        
        // Mark authorization as consumed
        usedAuthorizations[authorizationId] = true;
        
        emit AuthorizationVerified(vault, recipient, amount, authorizationId);
        emit AuthorizationConsumed(authorizationId);
        
        return true;
    }
    
    /**
     * @notice Checks if an authorization has already been used
     * @param authorizationId The authorization ID to check
     * @return bool indicating if the authorization is used
     */
    function isAuthorizationUsed(bytes32 authorizationId) external view returns (bool) {
        return usedAuthorizations[authorizationId];
    }
    
    /**
     * @notice Recovers the signer address from a message hash and signature
     * @param messageHash The hash of the signed message
     * @param signature The signature data
     * @return address of the signer
     */
    function recoverSigner(
        bytes32 messageHash,
        bytes calldata signature
    ) public pure returns (address) {
        require(signature.length == 65, "Invalid signature length");
        
        bytes32 r;
        bytes32 s;
        uint8 v;
        
        assembly {
            r := calldataload(add(signature.offset, 0))
            s := calldataload(add(signature.offset, 32))
            v := byte(0, calldataload(add(signature.offset, 64)))
        }
        
        bytes32 ethSignedMessageHash = keccak256(
            abi.encodePacked(
                "\x19Ethereum Signed Message:\n32",
                messageHash
            )
        );
        
        address recovered = ecrecover(ethSignedMessageHash, v, r, s);
        require(recovered != address(0), "Invalid signature");
        
        return recovered;
    }
    
    /**
     * @notice Get the admin address
     * @return Address of the admin
     */
    function getAdmin() external view returns (address) {
        return admin;
    }
}
