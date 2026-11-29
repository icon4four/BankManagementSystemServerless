import {getTableValue,GSItableValues} from "../services/dynamodbService.js";

const ACCOUNT_TABLE_NAME = process.env.ACCOUNTS_TABLE!;
const TRANSACTION_TABLE_NAME = process.env.TRANSACTIONS_TABLE!;

interface TransactionRecord {
    transactionId: number;
    accountId: number;
    transactionName: "CREDIT" | "DEBIT";
    amount: number;
    fee?: number;
    status: "SUCCESS" | "FAILED";
    createdAt: string;
}

/**
 * Returns the UTC midnight at the start of the supplied date.
 */
const utcStartOfDay = (date: Date): Date => {
    return new Date(
        Date.UTC(
            date.getUTCFullYear(),
            date.getUTCMonth(),
            date.getUTCDate()
        )
    );
};

export const calculateAverageBalance = async (accountId: number,startDate: Date,endDate: Date): Promise<number> => {
    // 1. Validate input
    if (
        !Number.isFinite(accountId) ||
        accountId <= 0 ||
        Number.isNaN(startDate.getTime()) ||
        Number.isNaN(endDate.getTime()) ||
        startDate >= endDate
    ) {
        throw new Error("Invalid accountId or maintenance date range");
    }

    if (!ACCOUNT_TABLE_NAME || !TRANSACTION_TABLE_NAME) {
        throw new Error(
            "Account or transaction table environment variable is missing"
        );
    }

    const startDateUTC = utcStartOfDay(startDate);
    const endDateUTC = utcStartOfDay(endDate);

    if (startDateUTC >= endDateUTC) {
        throw new Error(
            "The maintenance date range must contain at least one UTC calendar day"
        );
    }

    // 2. Retrieve the account using the reusable helper
    const accountResult = await getTableValue(
        ACCOUNT_TABLE_NAME,
        "accountId",
        accountId
    );

    const account = accountResult.Item;

    if (!account || account.account_archived !== false) {
        throw new Error(`Account ${accountId} not found or archived`);
    }

    const currentAccountBalance = Number(account.balance);

    if (
        !Number.isFinite(currentAccountBalance) ||
        currentAccountBalance < 0
    ) {
        throw new Error(`Invalid balance for account ${accountId}`);
    }
//when the balance is 0 what will happen?
    // 3. Retrieve all successful transactions from startDate onward.
    //
    // We intentionally do not add an endDate filter here:
    // transactions after endDate must also be reversed when reconstructing
    // the balance at the beginning of the maintenance period.

    const result = await GSItableValues(
    TRANSACTION_TABLE_NAME,
    "AccountIdIndex",
    "accountId",
    accountId,
    "#status = :status AND #createdAt >= :startDate",
    {
        ":status": "SUCCESS",
        ":startDate": startDate.toISOString()
    },
    undefined,
    {
        "#status": "status",
        "#createdAt": "createdAt"
    }
);

const transactions: TransactionRecord[] =
    (result.Items ?? []) as TransactionRecord[];

    // const transactions: TransactionRecord[] = [];

    // let lastEvaluatedKey: Record<string, unknown> | undefined;

    // do {
    //     const result = await GSItableValues(
    //         TRANSACTION_TABLE_NAME,
    //         "AccountIdIndex",
    //         "accountId",
    //         accountId,
    //         "#status = :status AND #createdAt >= :startDate",
    //         {
    //             ":status": "SUCCESS",
    //             ":startDate": startDate.toISOString()
    //         },
    //         lastEvaluatedKey,
    //         {
    //             "#status": "status",
    //             "#createdAt": "createdAt"
    //         }
    //     );

    //     transactions.push(
    //         ...((result.Items ?? []) as TransactionRecord[])
    //     );

    //     lastEvaluatedKey = result.LastEvaluatedKey;
    // } while (lastEvaluatedKey);

    // 4. Validate and sort the retrieved transactions
    for (const transaction of transactions) {
        const transactionDate = new Date(transaction.createdAt);
        const amount = Number(transaction.amount);
        const fee = Number(transaction.fee ?? 0);

        if (
            !Number.isFinite(transaction.transactionId) ||
            !Number.isFinite(transaction.accountId) ||
            Number.isNaN(transactionDate.getTime()) ||
            !Number.isFinite(amount) ||
            amount < 0 ||
            !Number.isFinite(fee) ||
            fee < 0 ||
            (transaction.transactionName !== "CREDIT" &&
                transaction.transactionName !== "DEBIT")
        ) {
            throw new Error(
                `Invalid transaction data: ${transaction.transactionId}`
            );
        }
    }

    transactions.sort((a, b) => {
        const dateDifference =
            new Date(a.createdAt).getTime() -
            new Date(b.createdAt).getTime();

        // Deterministic ordering when transaction timestamps are identical.
        return dateDifference !== 0
            ? dateDifference
            : a.transactionId - b.transactionId;
    });

    // 5. Reconstruct the balance at startDate.
    //
    // Current balance = opening balance + credits - debits - debit fees
    //
    // Therefore:
    // Opening balance = current balance - credits + debits + debit fees

    let openingBalance = currentAccountBalance;

    for (const transaction of transactions) {
        const amount = Number(transaction.amount);
        const fee = Number(transaction.fee ?? 0);

        if (transaction.transactionName === "CREDIT") {
            openingBalance -= amount;
        } else {
            openingBalance += amount + fee;
        }
    }

    if (!Number.isFinite(openingBalance)) {
        throw new Error(
            `Could not reconstruct opening balance for account ${accountId}`
        );
    }

    // 6. Calculate each UTC calendar day's closing balance.
    //
    // The first calendar day is counted as a full day, even if startDate
    // is later than midnight. Transactions before the exact startDate
    // are excluded by the query.

    let currentBalance = openingBalance;
    let totalBalance = 0;
    let numberOfDays = 0;
    let transactionIndex = 0;

    let currentDate = new Date(startDateUTC);

    while (currentDate < endDateUTC) {
        const nextDate = new Date(currentDate);
        nextDate.setUTCDate(nextDate.getUTCDate() + 1);

        // Apply transactions occurring on this calendar day.
        while (transactionIndex < transactions.length) {
            const transaction = transactions[transactionIndex];
            const transactionDate = new Date(transaction.createdAt);

            // Transactions on or after the next day are for a later day.
            if (transactionDate >= nextDate) {
                break;
            }

            // Apply only transactions from this day's start onward.
            if (transactionDate >= currentDate) {
                const amount = Number(transaction.amount);
                const fee = Number(transaction.fee ?? 0);

                if (transaction.transactionName === "CREDIT") {
                    currentBalance += amount;
                } else {
                    currentBalance -= amount;
                    currentBalance -= fee;
                }
            }

            transactionIndex++;
        }

        totalBalance += currentBalance;
        numberOfDays++;

        currentDate = nextDate;
    }

    // 7. Calculate average daily balance
    const averageBalance =
        numberOfDays > 0
            ? totalBalance / numberOfDays
            : 0;

    console.log("Monthly average balance calculation:", {
        accountId,
        currentAccountBalance,
        openingBalance,
        totalBalance,
        numberOfDays,
        averageBalance,
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        transactionCount: transactions.length
    });

    return averageBalance;
};