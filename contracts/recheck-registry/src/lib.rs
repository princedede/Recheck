#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, symbol_short, Address, BytesN, Env,
    Symbol,
};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    IssuerAlreadyExists = 3,
    IssuerNotFound = 4,
    IssuerNotActive = 5,
    InvalidPreviousDigest = 6,
    CommitmentAlreadyExists = 7,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum IssuerStatus {
    Active = 1,
    Suspended = 2,
    Revoked = 3,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct IssuerRecord {
    pub issuer_id: BytesN<32>,
    pub public_key: BytesN<32>,
    pub issuer_type: Symbol,
    pub status: IssuerStatus,
    pub key_version: u32,
    pub registered_at: u64,
    pub status_changed_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CommitmentRecord {
    pub sequence: u64,
    pub device_id_hash: BytesN<32>,
    pub event_digest: BytesN<32>,
    pub prev_digest: BytesN<32>,
    pub event_type: Symbol,
    pub issuer_id: BytesN<32>,
    pub anchored_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DeviceHead {
    pub sequence: u64,
    pub latest_digest: BytesN<32>,
    pub updated_at: u64,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Admin,
    Issuer(BytesN<32>),
    DeviceHead(BytesN<32>),
    Commitment(BytesN<32>, BytesN<32>),
    TotalCommitments,
}

#[contract]
pub struct ReCheckRegistryContract;

fn require_admin(env: &Env) -> Result<Address, Error> {
    let admin: Address = env
        .storage()
        .instance()
        .get(&DataKey::Admin)
        .ok_or(Error::NotInitialized)?;
    admin.require_auth();
    Ok(admin)
}

#[contractimpl]
impl ReCheckRegistryContract {
    /// Initialize the contract once with an administrator / platform relayer address.
    pub fn initialize(env: Env, admin: Address) -> Result<(), Error> {
        if env.storage().instance().has(&DataKey::Admin) {
            return Err(Error::AlreadyInitialized);
        }
        admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::TotalCommitments, &0u64);
        env.events().publish((symbol_short!("init"),), admin);
        Ok(())
    }

    /// Return the configured admin address.
    pub fn admin(env: Env) -> Result<Address, Error> {
        env.storage()
            .instance()
            .get(&DataKey::Admin)
            .ok_or(Error::NotInitialized)
    }

    /// Register a new approved technician or retailer issuer identity.
    /// Stores only opaque issuer_id hash and Ed25519 public key — no PII.
    pub fn register_issuer(
        env: Env,
        issuer_id: BytesN<32>,
        public_key: BytesN<32>,
        issuer_type: Symbol,
    ) -> Result<IssuerRecord, Error> {
        require_admin(&env)?;
        let key = DataKey::Issuer(issuer_id.clone());
        if env.storage().persistent().has(&key) {
            return Err(Error::IssuerAlreadyExists);
        }

        let now = env.ledger().timestamp();
        let record = IssuerRecord {
            issuer_id: issuer_id.clone(),
            public_key,
            issuer_type,
            status: IssuerStatus::Active,
            key_version: 1,
            registered_at: now,
            status_changed_at: now,
        };
        env.storage().persistent().set(&key, &record);
        env.events().publish(
            (symbol_short!("iss_reg"), issuer_id),
            (record.issuer_type.clone(), record.key_version, now),
        );
        Ok(record)
    }

    /// Rotate an active issuer's Ed25519 signing public key.
    pub fn rotate_issuer_key(
        env: Env,
        issuer_id: BytesN<32>,
        new_public_key: BytesN<32>,
    ) -> Result<IssuerRecord, Error> {
        require_admin(&env)?;
        let key = DataKey::Issuer(issuer_id.clone());
        let mut record: IssuerRecord = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(Error::IssuerNotFound)?;

        if record.status != IssuerStatus::Active {
            return Err(Error::IssuerNotActive);
        }

        let now = env.ledger().timestamp();
        record.public_key = new_public_key;
        record.key_version = record.key_version.saturating_add(1);
        record.status_changed_at = now;
        env.storage().persistent().set(&key, &record);
        env.events().publish(
            (symbol_short!("iss_rot"), issuer_id),
            (record.key_version, now),
        );
        Ok(record)
    }

    /// Update an issuer's authorization state (Active, Suspended, Revoked).
    pub fn set_issuer_status(
        env: Env,
        issuer_id: BytesN<32>,
        status: IssuerStatus,
    ) -> Result<IssuerRecord, Error> {
        require_admin(&env)?;
        let key = DataKey::Issuer(issuer_id.clone());
        let mut record: IssuerRecord = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(Error::IssuerNotFound)?;

        let now = env.ledger().timestamp();
        record.status = status;
        record.status_changed_at = now;
        env.storage().persistent().set(&key, &record);
        env.events()
            .publish((symbol_short!("iss_sts"), issuer_id), (status, now));
        Ok(record)
    }

    /// Look up an issuer record by opaque issuer_id hash.
    pub fn get_issuer(env: Env, issuer_id: BytesN<32>) -> Option<IssuerRecord> {
        env.storage().persistent().get(&DataKey::Issuer(issuer_id))
    }

    /// Anchor a compact cryptographic commitment to a device lifecycle event.
    /// Enforces append-only hash-chain continuity via `prev_digest` without storing
    /// any raw IMEI, serial number, PII, or full report on-chain.
    pub fn anchor_commitment(
        env: Env,
        device_id_hash: BytesN<32>,
        event_digest: BytesN<32>,
        prev_digest: BytesN<32>,
        event_type: Symbol,
        issuer_id: BytesN<32>,
        require_active_issuer: bool,
    ) -> Result<CommitmentRecord, Error> {
        require_admin(&env)?;

        if require_active_issuer {
            let issuer: IssuerRecord = env
                .storage()
                .persistent()
                .get(&DataKey::Issuer(issuer_id.clone()))
                .ok_or(Error::IssuerNotFound)?;
            if issuer.status != IssuerStatus::Active {
                return Err(Error::IssuerNotActive);
            }
        }

        let commit_key = DataKey::Commitment(device_id_hash.clone(), event_digest.clone());
        if env.storage().persistent().has(&commit_key) {
            return Err(Error::CommitmentAlreadyExists);
        }

        let head_key = DataKey::DeviceHead(device_id_hash.clone());
        let zero_digest = BytesN::from_array(&env, &[0u8; 32]);
        let next_sequence = match env.storage().persistent().get::<DataKey, DeviceHead>(&head_key) {
            Some(head) => {
                if head.latest_digest != prev_digest {
                    return Err(Error::InvalidPreviousDigest);
                }
                head.sequence.saturating_add(1)
            }
            None => {
                if prev_digest != zero_digest {
                    return Err(Error::InvalidPreviousDigest);
                }
                1
            }
        };

        let now = env.ledger().timestamp();
        let record = CommitmentRecord {
            sequence: next_sequence,
            device_id_hash: device_id_hash.clone(),
            event_digest: event_digest.clone(),
            prev_digest,
            event_type: event_type.clone(),
            issuer_id: issuer_id.clone(),
            anchored_at: now,
        };

        let head = DeviceHead {
            sequence: next_sequence,
            latest_digest: event_digest.clone(),
            updated_at: now,
        };

        env.storage().persistent().set(&commit_key, &record);
        env.storage().persistent().set(&head_key, &head);

        let total: u64 = env
            .storage()
            .instance()
            .get(&DataKey::TotalCommitments)
            .unwrap_or(0);
        env.storage()
            .instance()
            .set(&DataKey::TotalCommitments, &(total.saturating_add(1)));

        env.events().publish(
            (symbol_short!("anchor"), device_id_hash),
            (next_sequence, event_digest, event_type, issuer_id, now),
        );

        Ok(record)
    }

    /// Verify whether a specific event digest is anchored for a device.
    pub fn verify_commitment(
        env: Env,
        device_id_hash: BytesN<32>,
        event_digest: BytesN<32>,
    ) -> Option<CommitmentRecord> {
        env.storage()
            .persistent()
            .get(&DataKey::Commitment(device_id_hash, event_digest))
    }

    /// Get the latest sequence and head digest for a device passport.
    pub fn get_device_head(env: Env, device_id_hash: BytesN<32>) -> Option<DeviceHead> {
        env.storage()
            .persistent()
            .get(&DataKey::DeviceHead(device_id_hash))
    }

    /// Return the total number of commitments anchored across all devices.
    pub fn total_commitments(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&DataKey::TotalCommitments)
            .unwrap_or(0)
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::Address as _;
    use soroban_sdk::Env;

    fn bytes32(env: &Env, val: u8) -> BytesN<32> {
        BytesN::from_array(env, &[val; 32])
    }

    #[test]
    fn test_issuer_lifecycle_and_anchored_chain() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register(ReCheckRegistryContract, ());
        let client = ReCheckRegistryContractClient::new(&env, &contract_id);

        let admin = Address::generate(&env);
        client.initialize(&admin);
        assert_eq!(client.admin(), admin);

        let issuer_id = bytes32(&env, 7);
        let pub_key_v1 = bytes32(&env, 11);
        let pub_key_v2 = bytes32(&env, 12);

        let issuer = client.register_issuer(&issuer_id, &pub_key_v1, &symbol_short!("TECH"));
        assert_eq!(issuer.status, IssuerStatus::Active);
        assert_eq!(issuer.key_version, 1);

        let rotated = client.rotate_issuer_key(&issuer_id, &pub_key_v2);
        assert_eq!(rotated.key_version, 2);
        assert_eq!(rotated.public_key, pub_key_v2);

        // Anchor event 1: device registration (seller declaration, issuer not required)
        let device_hash = bytes32(&env, 99);
        let zero = bytes32(&env, 0);
        let digest1 = bytes32(&env, 1);
        let rec1 = client.anchor_commitment(
            &device_hash,
            &digest1,
            &zero,
            &symbol_short!("REG"),
            &zero,
            &false,
        );
        assert_eq!(rec1.sequence, 1);

        // Anchor event 2: independent inspection by active technician
        let digest2 = bytes32(&env, 2);
        let rec2 = client.anchor_commitment(
            &device_hash,
            &digest2,
            &digest1,
            &symbol_short!("INSP"),
            &issuer_id,
            &true,
        );
        assert_eq!(rec2.sequence, 2);
        assert_eq!(client.total_commitments(), 2);

        let verified = client.verify_commitment(&device_hash, &digest2).unwrap();
        assert_eq!(verified.prev_digest, digest1);

        let head = client.get_device_head(&device_hash).unwrap();
        assert_eq!(head.sequence, 2);
        assert_eq!(head.latest_digest, digest2);

        // Revoke issuer and confirm subsequent inspection anchor fails
        let revoked = client.set_issuer_status(&issuer_id, &IssuerStatus::Revoked);
        assert_eq!(revoked.status, IssuerStatus::Revoked);

        let digest3 = bytes32(&env, 3);
        let res = client.try_anchor_commitment(
            &device_hash,
            &digest3,
            &digest2,
            &symbol_short!("INSP"),
            &issuer_id,
            &true,
        );
        assert!(res.is_err());
    }

    #[test]
    fn test_rejects_broken_chain_and_duplicate_commitments() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register(ReCheckRegistryContract, ());
        let client = ReCheckRegistryContractClient::new(&env, &contract_id);
        let admin = Address::generate(&env);
        client.initialize(&admin);

        let device_hash = bytes32(&env, 42);
        let zero = bytes32(&env, 0);
        let digest1 = bytes32(&env, 10);
        let wrong_prev = bytes32(&env, 88);

        // First event must reference zero digest
        assert!(client
            .try_anchor_commitment(
                &device_hash,
                &digest1,
                &wrong_prev,
                &symbol_short!("REG"),
                &zero,
                &false
            )
            .is_err());

        client.anchor_commitment(
            &device_hash,
            &digest1,
            &zero,
            &symbol_short!("REG"),
            &zero,
            &false,
        );

        // Duplicate event digest rejected
        assert!(client
            .try_anchor_commitment(
                &device_hash,
                &digest1,
                &digest1,
                &symbol_short!("REG"),
                &zero,
                &false
            )
            .is_err());

        // Broken previous digest rejected
        let digest2 = bytes32(&env, 20);
        assert!(client
            .try_anchor_commitment(
                &device_hash,
                &digest2,
                &wrong_prev,
                &symbol_short!("REPAIR"),
                &zero,
                &false
            )
            .is_err());
    }
}
