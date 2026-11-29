import {GSItableValues,updateTableValues} from "../services/dynamodbService.js";

import { TRANSACTION_CONFIG } from "../utils/transactionConfigUtil.js";

const TRANSACTION_TABLE_NAME = process.env.TRANSACTIONS_TABLE!;
const ACCOUNT_TABLE_NAME = process.env.ACCOUNTS_TABLE!;

export const suspiciousTransaction = async (accountId: number): Promise<boolean> => {
    const currentTime = new Date();
    const timeLimit = new Date(
        currentTime.getTime() -
        TRANSACTION_CONFIG.SUSPICIOUS_TRANSACTION_WINDOW_MINUTES * 60 * 1000
    );

    // Find this account's WITHDRAW and TRANSFER transactions
    // created during the last 10 minutes.
    const result = await GSItableValues(
        TRANSACTION_TABLE_NAME,
        "AccountIdIndex",
        "accountId",
        accountId,
        "#transactionType IN (:withdraw, :transfer) AND #createdAt BETWEEN :timeLimit AND :currentTime",
        {
            ":withdraw": "WITHDRAW",
            ":transfer": "TRANSFER",
            ":timeLimit": timeLimit.toISOString(),
            ":currentTime": currentTime.toISOString()
        },
        undefined,
        {
            "#transactionType": "transactionType",
            "#createdAt": "createdAt"
        }
    );

    const transactions = result.Items ?? [];

    console.log("Suspicious transaction check:", {
        accountId,
        transactionCount: transactions.length,
        timeLimit: timeLimit.toISOString(),
        currentTime: currentTime.toISOString()
    });

    if (
        transactions.length >=TRANSACTION_CONFIG.SUSPICIOUS_TRANSACTION_LIMIT) {
        // Deactivate the account.
        await updateTableValues(
            ACCOUNT_TABLE_NAME,
            { accountId },
            { status: "INACTIVE" }
        );

        console.log(`Account ${accountId} deactivated due to suspicious activity.`);

        return true;
    }

    return false;
};