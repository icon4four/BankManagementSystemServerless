import { tableValue } from "../services/dynamodbService.js";
import { TRANSACTION_CONFIG } from "../utils/transactionConfigUtil.js";

const TRANSACTION_TABLE_NAME = process.env.TRANSACTIONS_TABLE!;

export const getDepositFee = (): number => {
    return TRANSACTION_CONFIG.DEPOSIT_FEE;
};

export const getTransactionFee = (): number => {
    return TRANSACTION_CONFIG.TRANSFER_FEE;
};

export const getWithdrawTransferFee = async (
    customerId: number
): Promise<number> => {
    const now = new Date();

    // Current calendar month, using UTC boundaries.
    const startOfMonth = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
    ).toISOString();

    const startOfNextMonth = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)
    ).toISOString();

    const result = await tableValue(
        TRANSACTION_TABLE_NAME,
        "#customerId = :customerId AND #transactionType = :transactionType AND #status = :status AND #createdAt >= :startOfMonth AND #createdAt < :startOfNextMonth",
        {
            ":customerId": customerId,
            ":transactionType": "WITHDRAW",
            ":status": "SUCCESS",
            ":startOfMonth": startOfMonth,
            ":startOfNextMonth": startOfNextMonth
        },
        {
            "#customerId": "customerId",
            "#transactionType": "transactionType",
            "#status": "status",
            "#createdAt": "createdAt"
        }
    );

    const successfulWithdrawals = result.Items ?? [];

    console.log("Withdrawal fee calculation:", {
        customerId,
        successfulWithdrawalCount: successfulWithdrawals.length,
        startOfMonth,
        startOfNextMonth
    });

    if (
        successfulWithdrawals.length <
        TRANSACTION_CONFIG.WITHDRAWAL_FREE_LIMIT
    ) {
        return 0;
    }

    return TRANSACTION_CONFIG.WITHDRAWAL_FEE;
};
