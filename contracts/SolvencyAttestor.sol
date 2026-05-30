// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@fhenixprotocol/cofhe-contracts/FHE.sol";

/// @title SolvencyAttestor
/// @notice Prove that encrypted assets >= encrypted liabilities ("solvency")
///         without ever revealing the underlying amounts. Only a single bit
///         (Solvent: true/false) is published on-chain. Auditors can be granted
///         selective access to decrypt the aggregate totals.
contract SolvencyAttestor {
    struct Attestation {
        uint256 solventHandle; // ctHash of the encrypted solvency bit
        uint64 timestamp; // when attest() was called
        bool revealed; // whether the bit has been published
        bool solvent; // published result (valid only when revealed)
    }

    address public issuer;

    // Encrypted components submitted by the issuer.
    euint64[] private assetComponents;
    euint64[] private liabilityComponents;

    // Latest encrypted aggregates + solvency bit.
    euint64 private totalAssets;
    euint64 private totalLiabilities;
    ebool private solvent;
    bool public hasAttestation;

    // History of attestations (most recent is last).
    Attestation[] public attestations;

    // Auditors allowed to decrypt aggregate totals (selective disclosure).
    mapping(address => bool) public isAuditor;
    address[] private auditorList;

    event AssetsSubmitted(uint256 count);
    event LiabilitiesSubmitted(uint256 count);
    event Attested(uint256 indexed index, uint256 solventHandle, uint64 timestamp);
    event SolvencyRevealed(uint256 indexed index, bool solvent, uint64 timestamp);
    event AuditorGranted(address indexed auditor);
    event AuditorRevoked(address indexed auditor);

    modifier onlyIssuer() {
        require(msg.sender == issuer, "Not issuer");
        _;
    }

    constructor() {
        issuer = msg.sender;
    }

    /// @notice Submit (replace) the encrypted asset components.
    function submitAssets(InEuint64[] calldata items) external onlyIssuer {
        delete assetComponents;
        for (uint256 i = 0; i < items.length; i++) {
            euint64 v = FHE.asEuint64(items[i]);
            FHE.allowThis(v);
            assetComponents.push(v);
        }
        emit AssetsSubmitted(items.length);
    }

    /// @notice Submit (replace) the encrypted liability components.
    function submitLiabilities(InEuint64[] calldata items) external onlyIssuer {
        delete liabilityComponents;
        for (uint256 i = 0; i < items.length; i++) {
            euint64 v = FHE.asEuint64(items[i]);
            FHE.allowThis(v);
            liabilityComponents.push(v);
        }
        emit LiabilitiesSubmitted(items.length);
    }

    /// @notice Aggregate the encrypted components and compute the solvency bit.
    ///         totalAssets = Σ assets, totalLiabilities = Σ liabilities,
    ///         solvent = totalAssets >= totalLiabilities. Only the bit is made
    ///         globally decryptable; the totals stay private (auditors only).
    function attest() external onlyIssuer {
        require(assetComponents.length > 0, "No assets");
        require(liabilityComponents.length > 0, "No liabilities");

        euint64 assetsSum = assetComponents[0];
        for (uint256 i = 1; i < assetComponents.length; i++) {
            assetsSum = FHE.add(assetsSum, assetComponents[i]);
        }

        euint64 liabSum = liabilityComponents[0];
        for (uint256 i = 1; i < liabilityComponents.length; i++) {
            liabSum = FHE.add(liabSum, liabilityComponents[i]);
        }

        totalAssets = assetsSum;
        totalLiabilities = liabSum;
        solvent = FHE.gte(assetsSum, liabSum);

        // Contract retains access to aggregates; only the boolean is public.
        FHE.allowThis(totalAssets);
        FHE.allowThis(totalLiabilities);
        FHE.allowThis(solvent);
        FHE.allowGlobal(solvent);

        // Re-grant aggregate access to existing auditors (handles changed).
        for (uint256 i = 0; i < auditorList.length; i++) {
            if (isAuditor[auditorList[i]]) {
                FHE.allow(totalAssets, auditorList[i]);
                FHE.allow(totalLiabilities, auditorList[i]);
            }
        }

        hasAttestation = true;
        uint256 handle = uint256(ebool.unwrap(solvent));
        attestations.push(
            Attestation({
                solventHandle: handle,
                timestamp: uint64(block.timestamp),
                revealed: false,
                solvent: false
            })
        );
        emit Attested(attestations.length - 1, handle, uint64(block.timestamp));
    }

    /// @notice Publish the verified solvency bit on-chain for the latest
    ///         attestation. `result` + `signature` come from the SDK's
    ///         decryptForTx flow; FHE.publishDecryptResult verifies the
    ///         Threshold Network signature (reverts if invalid).
    function publishSolvency(bool result, bytes calldata signature) external {
        require(hasAttestation, "No attestation");
        FHE.publishDecryptResult(solvent, result, signature);

        uint256 idx = attestations.length - 1;
        attestations[idx].revealed = true;
        attestations[idx].solvent = result;
        emit SolvencyRevealed(idx, result, uint64(block.timestamp));
    }

    /// @notice Grant an auditor selective access to decrypt aggregate totals.
    function grantAuditor(address auditor) external onlyIssuer {
        require(auditor != address(0), "Zero address");
        if (!isAuditor[auditor]) {
            isAuditor[auditor] = true;
            auditorList.push(auditor);
            emit AuditorGranted(auditor);
        }
        if (hasAttestation) {
            FHE.allow(totalAssets, auditor);
            FHE.allow(totalLiabilities, auditor);
        }
    }

    /// @notice Revoke an auditor's access (applies to future attestations).
    function revokeAuditor(address auditor) external onlyIssuer {
        if (isAuditor[auditor]) {
            isAuditor[auditor] = false;
            emit AuditorRevoked(auditor);
        }
    }

    // ----- Views -----

    /// @notice Encrypted solvency bit handle (globally decryptable after attest).
    function getSolvent() external view returns (ebool) {
        return solvent;
    }

    /// @notice Encrypted aggregate handles (decryptable only by allowed auditors).
    function getTotals() external view returns (euint64 assets, euint64 liabilities) {
        return (totalAssets, totalLiabilities);
    }

    function attestationsCount() external view returns (uint256) {
        return attestations.length;
    }

    /// @notice Convenience getter for the most recent attestation.
    function latestAttestation()
        external
        view
        returns (uint256 solventHandle, uint64 timestamp, bool revealed, bool solventResult)
    {
        require(attestations.length > 0, "No attestation");
        Attestation storage a = attestations[attestations.length - 1];
        return (a.solventHandle, a.timestamp, a.revealed, a.solvent);
    }

    function auditorCount() external view returns (uint256) {
        return auditorList.length;
    }
}
