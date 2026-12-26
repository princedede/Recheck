import {
  Contract,
  Keypair,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  xdr,
  rpc as SorobanRpc,
} from "@stellar/stellar-sdk";
import type { DeviceEventType, IssuerStatus } from "@prisma/client";
import { sha256Hex, ZERO_DIGEST_HEX } from "./crypto";
import { prisma } from "./prisma";

const DEFAULT_RPC_URL = "https://soroban-testnet.stellar.org";

export function getStellarConfig() {
  const network =
    process.env.STELLAR_NETWORK === "mainnet" ? "mainnet" : "testnet";
  const rpcUrl = process.env.STELLAR_RPC_URL || DEFAULT_RPC_URL;
  const networkPassphrase =
    process.env.STELLAR_NETWORK_PASSPHRASE ||
    (network === "mainnet" ? Networks.PUBLIC : Networks.TESTNET);
  const contractId = process.env.STELLAR_CONTRACT_ID || "";
  const relayerSecret = process.env.STELLAR_RELAYER_SECRET || "";

  return {
    network,
    rpcUrl,
    networkPassphrase,
    contractId,
    relayerSecret,
    isReadConfigured: Boolean(contractId),
    isWriteConfigured: Boolean(contractId && relayerSecret),
  };
}

export function hashTo32Bytes(input: string): Buffer {
  return Buffer.from(sha256Hex(input), "hex");
}

export function hexTo32Bytes(hex: string): Buffer {
  const clean = hex.replace(/^0x/i, "");
  const buf = Buffer.from(clean, "hex");
  if (buf.length !== 32) {
    throw new Error(`Expected 32-byte hex string, got ${buf.length} bytes.`);
  }
  return buf;
}

const EVENT_TYPE_SYMBOL: Record<DeviceEventType, string> = {
  REGISTERED: "REG",
  INSPECTED: "INSP",
  REPAIR_LOGGED: "REPAIR",
  TRANSFER_INITIATED: "XFER_INI",
  TRANSFER_ACCEPTED: "XFER_OK",
  DISPUTE_OPENED: "DISP_OPN",
  DISPUTE_RESOLVED: "DISP_RES",
  CORRECTION_APPENDED: "CORR",
  RECORD_REVOKED: "REVOKE",
};

function getServer(): SorobanRpc.Server {
  const { rpcUrl } = getStellarConfig();
  return new SorobanRpc.Server(rpcUrl, { allowHttp: rpcUrl.startsWith("http://") });
}

async function submitContractCall(
  method: string,
  args: xdr.ScVal[]
): Promise<{ txHash: string; ledgerSequence: number | null }> {
  const cfg = getStellarConfig();
  if (!cfg.isWriteConfigured) {
    throw new Error(
      "Stellar contract anchoring is not configured (missing STELLAR_CONTRACT_ID or STELLAR_RELAYER_SECRET)."
    );
  }

  const server = getServer();
  const relayer = Keypair.fromSecret(cfg.relayerSecret);
  const account = await server.getAccount(relayer.publicKey());
  const contract = new Contract(cfg.contractId);

  const tx = new TransactionBuilder(account, {
    fee: "100000",
    networkPassphrase: cfg.networkPassphrase,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(60)
    .build();

  const prepared = await server.prepareTransaction(tx);
  prepared.sign(relayer);

  const sendResp = await server.sendTransaction(prepared);
  if (sendResp.status === "ERROR") {
    throw new Error(
      `Soroban sendTransaction failed: ${JSON.stringify(sendResp.errorResult ?? sendResp)}`
    );
  }

  // Poll until confirmed (max ~30s)
  for (let i = 0; i < 15; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const txResp = await server.getTransaction(sendResp.hash);
    if (txResp.status === SorobanRpc.Api.GetTransactionStatus.SUCCESS) {
      return {
        txHash: sendResp.hash,
        ledgerSequence: txResp.ledger ?? null,
      };
    }
    if (txResp.status === SorobanRpc.Api.GetTransactionStatus.FAILED) {
      throw new Error(`Soroban transaction failed on-chain: ${sendResp.hash}`);
    }
  }

  return { txHash: sendResp.hash, ledgerSequence: null };
}

export async function registerIssuerOnChain(params: {
  issuerCode: string;
  publicKeyHex: string;
  issuerType: "TECHNICIAN" | "RETAILER";
}) {
  const issuerIdBytes = hashTo32Bytes(params.issuerCode);
  const pubKeyBytes = hexTo32Bytes(params.publicKeyHex);
  const sym = params.issuerType === "TECHNICIAN" ? "TECH" : "RETAIL";

  return submitContractCall("register_issuer", [
    nativeToScVal(issuerIdBytes, { type: "bytes" }),
    nativeToScVal(pubKeyBytes, { type: "bytes" }),
    nativeToScVal(sym, { type: "symbol" }),
  ]);
}

export async function setIssuerStatusOnChain(params: {
  issuerCode: string;
  status: IssuerStatus;
}) {
  const issuerIdBytes = hashTo32Bytes(params.issuerCode);
  const statusVal =
    params.status === "ACTIVE"
      ? 1
      : params.status === "SUSPENDED"
        ? 2
        : 3;

  return submitContractCall("set_issuer_status", [
    nativeToScVal(issuerIdBytes, { type: "bytes" }),
    nativeToScVal(statusVal, { type: "u32" }),
  ]);
}

export async function anchorCommitmentOnChain(params: {
  recheckId: string;
  eventDigest: string;
  prevDigest: string;
  eventType: DeviceEventType;
  issuerCode: string | null;
  requireActiveIssuer: boolean;
}) {
  const deviceIdHash = hashTo32Bytes(params.recheckId);
  const eventDigestBytes = hexTo32Bytes(params.eventDigest);
  const prevDigestBytes = hexTo32Bytes(params.prevDigest || ZERO_DIGEST_HEX);
  const issuerBytes = params.issuerCode
    ? hashTo32Bytes(params.issuerCode)
    : hexTo32Bytes(ZERO_DIGEST_HEX);
  const eventSym = EVENT_TYPE_SYMBOL[params.eventType] || "EVENT";

  return submitContractCall("anchor_commitment", [
    nativeToScVal(deviceIdHash, { type: "bytes" }),
    nativeToScVal(eventDigestBytes, { type: "bytes" }),
    nativeToScVal(prevDigestBytes, { type: "bytes" }),
    nativeToScVal(eventSym, { type: "symbol" }),
    nativeToScVal(issuerBytes, { type: "bytes" }),
    nativeToScVal(params.requireActiveIssuer, { type: "bool" }),
  ]);
}

/**
 * Read-only Soroban simulation to independently verify an event commitment on Stellar.
 */
export async function verifyCommitmentOnChain(
  recheckId: string,
  eventDigest: string
): Promise<{
  checked: boolean;
  verified: boolean;
  network: string;
  contractId: string | null;
  sequence?: number;
  anchoredAt?: number;
  error?: string;
}> {
  const cfg = getStellarConfig();
  if (!cfg.isReadConfigured) {
    return {
      checked: false,
      verified: false,
      network: `stellar-${cfg.network}`,
      contractId: null,
      error: "Soroban contract ID not configured.",
    };
  }

  try {
    const server = getServer();
    const contract = new Contract(cfg.contractId);
    // Use relayer pubkey or a random source for read-only simulation
    const sourcePublicKey = cfg.relayerSecret
      ? Keypair.fromSecret(cfg.relayerSecret).publicKey()
      : "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7";

    const sourceAccount = await server.getAccount(sourcePublicKey);
    const tx = new TransactionBuilder(sourceAccount, {
      fee: "100",
      networkPassphrase: cfg.networkPassphrase,
    })
      .addOperation(
        contract.call(
          "verify_commitment",
          nativeToScVal(hashTo32Bytes(recheckId), { type: "bytes" }),
          nativeToScVal(hexTo32Bytes(eventDigest), { type: "bytes" })
        )
      )
      .setTimeout(30)
      .build();

    const sim = await server.simulateTransaction(tx);
    if (!SorobanRpc.Api.isSimulationSuccess(sim) || !sim.result?.retval) {
      return {
        checked: true,
        verified: false,
        network: `stellar-${cfg.network}`,
        contractId: cfg.contractId,
      };
    }

    const decoded = scValToNative(sim.result.retval);
    if (!decoded) {
      return {
        checked: true,
        verified: false,
        network: `stellar-${cfg.network}`,
        contractId: cfg.contractId,
      };
    }

    return {
      checked: true,
      verified: true,
      network: `stellar-${cfg.network}`,
      contractId: cfg.contractId,
      sequence: Number(decoded.sequence ?? 0),
      anchoredAt: Number(decoded.anchored_at ?? 0),
    };
  } catch (err) {
    return {
      checked: false,
      verified: false,
      network: `stellar-${cfg.network}`,
      contractId: cfg.contractId,
      error: err instanceof Error ? err.message : "Simulation failed",
    };
  }
}

/**
 * Processes pending ChainAnchor outbox items in strict per-device sequence order.
 */
export async function processPendingAnchors(limit = 10) {
  const cfg = getStellarConfig();
  if (!cfg.isWriteConfigured) {
    return {
      processed: 0,
      confirmed: 0,
      failed: 0,
      skippedReason: "STELLAR_CONTRACT_ID or STELLAR_RELAYER_SECRET not set",
    };
  }

  const pending = await prisma.chainAnchor.findMany({
    where: {
      status: { in: ["PENDING", "FAILED"] },
      attempts: { lt: 5 },
    },
    include: {
      device: { select: { recheckId: true } },
      deviceEvent: {
        include: {
          issuer: {
            select: {
              id: true,
              issuerCode: true,
              publicKeyHex: true,
              issuerType: true,
              onChainTxHash: true,
            },
          },
        },
      },
    },
    orderBy: [{ deviceId: "asc" }, { deviceEvent: { sequenceNumber: "asc" } }],
    take: limit,
  });

  let confirmed = 0;
  let failed = 0;
  const syncedIssuers = new Set<string>();

  for (const item of pending) {
    try {
      const issuer = item.deviceEvent.issuer;
      if (issuer && !issuer.onChainTxHash && !syncedIssuers.has(issuer.id)) {
        try {
          const issRes = await registerIssuerOnChain({
            issuerCode: issuer.issuerCode,
            publicKeyHex: issuer.publicKeyHex,
            issuerType: issuer.issuerType,
          });
          await prisma.issuer.update({
            where: { id: issuer.id },
            data: { onChainTxHash: issRes.txHash },
          });
          syncedIssuers.add(issuer.id);
        } catch (issErr) {
          syncedIssuers.add(issuer.id);
          // Ignore if already registered on-chain; anchor_commitment will still validate status
          console.warn("[Stellar] Issuer on-chain sync notice:", issErr);
        }
      }

      const result = await anchorCommitmentOnChain({
        recheckId: item.device.recheckId,
        eventDigest: item.eventDigest,
        prevDigest: item.prevDigest,
        eventType: item.deviceEvent.eventType,
        issuerCode: issuer?.issuerCode ?? null,
        requireActiveIssuer: Boolean(issuer),
      });

      await prisma.chainAnchor.update({
        where: { id: item.id },
        data: {
          status: "CONFIRMED",
          contractId: cfg.contractId,
          txHash: result.txHash,
          ledgerSequence: result.ledgerSequence,
          attempts: { increment: 1 },
          lastError: null,
          anchoredAt: new Date(),
        },
      });
      confirmed += 1;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await prisma.chainAnchor.update({
        where: { id: item.id },
        data: {
          status: "FAILED",
          attempts: { increment: 1 },
          lastError: msg.slice(0, 500),
        },
      });
      failed += 1;
    }
  }

  return {
    processed: pending.length,
    confirmed,
    failed,
  };
}
