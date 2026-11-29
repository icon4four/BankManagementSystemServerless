import { GSItableValues } from "../services/dynamodbService.js";

const TRANSACTION_TABLE_NAME = process.env.TRANSACTIONS_TABLE!;
const DAILY_TRANSACTION_LIMIT = 10000;

export const lastTransactionAmount = async (
    accountId: number
): Promise<number> => {
    const now = new Date();

    // Lambda uses UTC for this calculation.
    const startOfDay = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );

    const startOfTomorrow = new Date(
        startOfDay.getTime() + 24 * 60 * 60 * 1000
    );

    const result = await GSItableValues(
        TRANSACTION_TABLE_NAME,
        "AccountIdIndex",
        "accountId",
        accountId,
        "#status = :success AND #transactionType IN (:withdraw, :transfer) AND #createdAt >= :startOfDay AND #createdAt < :startOfTomorrow",
        {
            ":success": "SUCCESS",
            ":withdraw": "WITHDRAW",
            ":transfer": "TRANSFER",
            ":startOfDay": startOfDay.toISOString(),
            ":startOfTomorrow": startOfTomorrow.toISOString()
        },
        undefined,
        {
            "#status": "status",
            "#transactionType": "transactionType",
            "#createdAt": "createdAt"
        }
    );

    const transactions = result.Items ?? [];

    const totalAmount = transactions.reduce(
        (total, transaction) => total + Number(transaction.amount ?? 0),
        0
    );

    console.log("Daily transaction limit check:", {
        accountId,
        transactionCount: transactions.length,
        totalAmount,
        dailyLimit: DAILY_TRANSACTION_LIMIT,
        startOfDay: startOfDay.toISOString(),
        startOfTomorrow: startOfTomorrow.toISOString()
    });

    return totalAmount;
};