import {tableValue,getTableValue,IdList,PutOperation,updateTableValues} from "../services/dynamodbService.js";
import {sendEmailNotification,emailTemplates,} from "../helpers/emailNotifications.js";
import { Ids } from "../utils/utils.js";
import { calculateAverageBalance } from "../helpers/transactionHelper.js";
import { TRANSACTION_CONFIG } from "../constants/transactionConfig.js";
const CUSTOMERS_TABLE = process.env.CUSTOMERS_TABLE!;
const ACCOUNT_TABLE_NAME = process.env.ACCOUNTS_TABLE!;
const TRANSACTION_TABLE_NAME = process.env.TRANSACTIONS_TABLE!;
const PENDING_MAINTENANCES_TABLE_NAME =process.env.PENDING_MAINTENANCES_TABLE!;

interface AccountRecord {
    accountId: number;
    customerId: number;
    balance: number;
    status: string;
    account_archived: boolean;
    createdAt: string;
}

interface PendingMaintenanceRecord {
    accountId: number;
    customerId: number;
    amount: number;
    status: "PENDING";
}

export const runAccountMaintenance = async (): Promise<void> => {
    if ( !ACCOUNT_TABLE_NAME ||!TRANSACTION_TABLE_NAME || !PENDING_MAINTENANCES_TABLE_NAME) {
        throw new Error("One or more maintenance table environment variables are missing");
    }
    // Use UTC: the maintenance period is the previous UTC month.
    const now = new Date();
    // gets the current month date and time i.e 2026 dec(11) 1
    const currentMonthStart = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
    );
    // gets the previos month date and time i.e 2026 nov(10) 1 , also if the cureent month is jan then it will be like (2027 -1 1 ) which automatically becomes => 2026 dec(11) 1
    const previousMonthStart = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)
    );
    const previousMonthYear = previousMonthStart.getUTCFullYear();
    const previousMonth = previousMonthStart.getUTCMonth();

    console.log("Account maintenance started:", {
        startDate: previousMonthStart.toISOString(),
        endDate: currentMonthStart.toISOString()
    });  
    const accountResult = await tableValue(ACCOUNT_TABLE_NAME,
    "#status = :active AND #archived = :notArchived",
    {
        ":active": "ACTIVE",
        ":notArchived": false
    },
    {
        "#status": "status",
        "#archived": "account_archived"
    }
);

    const accounts = (accountResult.Items ?? []) as AccountRecord[];

    for (const account of accounts) {
        try {
            const createdAt = new Date(account.createdAt);

            if (Number.isNaN(createdAt.getTime())) {
                throw new Error(`Invalid createdAt for account ${account.accountId}`);
            }

            // If the account was created during the previous month,
            // calculate from its creation date; otherwise use month start.
            const createdInPreviousMonth =
                createdAt.getUTCFullYear() === previousMonthYear &&
                createdAt.getUTCMonth() === previousMonth;

            const startDate = createdInPreviousMonth
                ? createdAt
                : previousMonthStart;

            const endDate = currentMonthStart;

            const averageBalance = await calculateAverageBalance(
                account.accountId,
                startDate,
                endDate
            );

            console.log("Maintenance average balance:", {
                accountId: account.accountId,
                averageBalance,
                minimumBalance: TRANSACTION_CONFIG.MINIMUM_BALANCE
            });

            // Accounts meeting the minimum balance are not charged.
            if (averageBalance >= TRANSACTION_CONFIG.MINIMUM_BALANCE) {
                continue;
            }

            const maintenanceFee =
                TRANSACTION_CONFIG.ACCOUNT_MAINTENANCE_FEE;

            const currentBalance = Number(account.balance);

            if (!Number.isFinite(currentBalance)) {
                throw new Error(`Invalid balance for account ${account.accountId}`);
            }

            // Preserve the original code's insufficient-balance behavior:
            // the account balance may become negative.
            if (currentBalance < maintenanceFee) {
                const newBalance = currentBalance - maintenanceFee;

                // Match the original pending-amount calculation.
                const pendingAmount =
                    currentBalance > 0
                        ? maintenanceFee - currentBalance
                        : maintenanceFee;

                const pendingResult = await getTableValue(
                    PENDING_MAINTENANCES_TABLE_NAME,
                    "accountId",
                    account.accountId
                );

                const existingPending =
                    pendingResult.Item as PendingMaintenanceRecord | undefined;

                if (existingPending) {
                    // The table's primary key is accountId, so update its
                    // existing pending record rather than inserting another.
                    await updateTableValues(
                        PENDING_MAINTENANCES_TABLE_NAME,
                        { accountId: account.accountId },
                        {
                            amount: Number(existingPending.amount ?? 0) + pendingAmount,
                            status: "PENDING"
                        }
                    );

                    try {
                        const customerResult = await getTableValue(CUSTOMERS_TABLE,"customerId",account.customerId,);
                        if (customerResult.Item) {
                            const email = emailTemplates.maintenanceFeePending(account.accountId,pendingAmount,);
                            await sendEmailNotification(customerResult.Item.email,email.subject,email.message,);
                        }
                    } catch (error) {
                        console.error("Maintenance recorded as pending, but email failed:", error,);
                    }
                } else {
                    await PutOperation(
                        PENDING_MAINTENANCES_TABLE_NAME,
                        {
                            accountId: account.accountId,
                            customerId: account.customerId,
                            amount: pendingAmount,
                            status: "PENDING"
                        },
                        "accountId"
                    );
                }

                await updateTableValues(
                    ACCOUNT_TABLE_NAME,
                    { accountId: account.accountId },
                    { balance: newBalance }
                );

                console.log("Maintenance fee recorded as pending:", {
                    accountId: account.accountId,
                    previousBalance: currentBalance,
                    newBalance,
                    pendingAmount
                });

                continue;
            }

            // Generate a transaction ID using the existing project approach.
            const transactionIdResult = await IdList(
                TRANSACTION_TABLE_NAME,
                ["transactionId"]
            );

            const transactionId = await Ids(
                transactionIdResult.Items ?? [],
                "transactionId",
                99999999
            );

            const createdAtUTC = new Date().toISOString();

            // Deduct the fee and record the maintenance transaction.
            await updateTableValues(
                ACCOUNT_TABLE_NAME,
                { accountId: account.accountId },
                { balance: currentBalance - maintenanceFee }
            );

            await PutOperation(
                TRANSACTION_TABLE_NAME,
                {
                    transactionId,
                    customerId: account.customerId,
                    accountId: account.accountId,
                    transactionType: "MAINTENANCE",
                    transactionName: "DEBIT",
                    amount: maintenanceFee,
                    status: "SUCCESS",
                    createdAt: createdAtUTC
                },
                "transactionId"
            );

            console.log("Maintenance fee charged:", {
                accountId: account.accountId,
                transactionId,
                previousBalance: currentBalance,
                newBalance: currentBalance - maintenanceFee,
                maintenanceFee
            });
        } catch (error) {
            // Log the account-specific error and continue with other accounts.
            console.error("Maintenance failed for account:", {
                accountId: account.accountId,
                error
            });
        }
    }

    console.log("Account maintenance completed.");
};
























// import {tableValue,getTableValue,IdList,PutOperation,updateTableValues} from "../services/dynamodbService.js";

// import {
//     sendEmailNotification,
//     emailTemplates,
// } from "../helpers/emailNotifications.js";

// import { Ids } from "../utils/utils.js";

// import { calculateAverageBalance } from "../helpers/transactionHelper.js";

// import { TRANSACTION_CONFIG } from "../constants/transactionConfig.js";

// const CUSTOMERS_TABLE = process.env.CUSTOMERS_TABLE!;

// const ACCOUNT_TABLE_NAME = process.env.ACCOUNTS_TABLE!;
// const TRANSACTION_TABLE_NAME = process.env.TRANSACTIONS_TABLE!;
// const PENDING_MAINTENANCES_TABLE_NAME =process.env.PENDING_MAINTENANCES_TABLE!;

// interface AccountRecord {
//     accountId: number;
//     customerId: number;
//     balance: number;
//     status: string;
//     account_archived: boolean;
//     createdAt: string;
// }

// interface PendingMaintenanceRecord {
//     accountId: number;
//     customerId: number;
//     amount: number;
//     status: "PENDING";
// }

// export const runAccountMaintenance = async (): Promise<void> => {
//     if ( !ACCOUNT_TABLE_NAME ||!TRANSACTION_TABLE_NAME || !PENDING_MAINTENANCES_TABLE_NAME) {
//         throw new Error("One or more maintenance table environment variables are missing");
//     }

//     // Use UTC: the maintenance period is the previous UTC month.
//     const now = new Date();

//     // gets the current month date and time i.e 2026 dec(11) 1
//     const currentMonthStart = new Date(
//         Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
//     );
//     // gets the previos month date and time i.e 2026 nov(10) 1 , also if the cureent month is jan then it will be like (2027 -1 1 ) which automatically becomes => 2026 dec(11) 1
//     const previousMonthStart = new Date(
//         Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)
//     );

//     const previousMonthYear = previousMonthStart.getUTCFullYear();
//     const previousMonth = previousMonthStart.getUTCMonth();

//     console.log("Account maintenance started:", {
//         startDate: previousMonthStart.toISOString(),
//         endDate: currentMonthStart.toISOString()
//     });

   

//     const accountResult = await tableValue(ACCOUNT_TABLE_NAME,
//     "#status = :active AND #archived = :notArchived",
//     {
//         ":active": "ACTIVE",
//         ":notArchived": false
//     },
//     {
//         "#status": "status",
//         "#archived": "account_archived"
//     }
// );

//     const accounts = (accountResult.Items ?? []) as AccountRecord[];

//     for (const account of accounts) {
//         try {
//             const createdAt = new Date(account.createdAt);

//             if (Number.isNaN(createdAt.getTime())) {
//                 throw new Error(`Invalid createdAt for account ${account.accountId}`);
//             }

//             // If the account was created during the previous month,
//             // calculate from its creation date; otherwise use month start.
//             const createdInPreviousMonth =
//                 createdAt.getUTCFullYear() === previousMonthYear &&
//                 createdAt.getUTCMonth() === previousMonth;

//             const startDate = createdInPreviousMonth
//                 ? createdAt
//                 : previousMonthStart;

//             const endDate = currentMonthStart;

//             const averageBalance = await calculateAverageBalance(
//                 account.accountId,
//                 startDate,
//                 endDate
//             );

//             console.log("Maintenance average balance:", {
//                 accountId: account.accountId,
//                 averageBalance,
//                 minimumBalance: TRANSACTION_CONFIG.MINIMUM_BALANCE
//             });

//             // Accounts meeting the minimum balance are not charged.
//             if (averageBalance >= TRANSACTION_CONFIG.MINIMUM_BALANCE) {
//                 continue;
//             }

//             const maintenanceFee =
//                 TRANSACTION_CONFIG.ACCOUNT_MAINTENANCE_FEE;

//             const currentBalance = Number(account.balance);

//             if (!Number.isFinite(currentBalance)) {
//                 throw new Error(`Invalid balance for account ${account.accountId}`);
//             }

//             // Preserve the original code's insufficient-balance behavior:
//             // the account balance may become negative.
//             if (currentBalance < maintenanceFee) {
//                 const newBalance = currentBalance - maintenanceFee;

//                 // Match the original pending-amount calculation.
//                 const pendingAmount =
//                     currentBalance > 0
//                         ? maintenanceFee - currentBalance
//                         : maintenanceFee;

//                 const pendingResult = await getTableValue(
//                     PENDING_MAINTENANCES_TABLE_NAME,
//                     "accountId",
//                     account.accountId
//                 );

//                 const existingPending =
//                     pendingResult.Item as PendingMaintenanceRecord | undefined;

//                 if (existingPending) {
//                     // The table's primary key is accountId, so update its
//                     // existing pending record rather than inserting another.
//                     await updateTableValues(
//                         PENDING_MAINTENANCES_TABLE_NAME,
//                         { accountId: account.accountId },
//                         {
//                             amount: Number(existingPending.amount ?? 0) + pendingAmount,
//                             status: "PENDING"
//                         }
//                     );

//                     try {
//     const customerResult = await getTableValue(
//         CUSTOMERS_TABLE,
//         "customerId",
//         account.customerId,
//     );

//     if (customerResult.Item) {
//         const email = emailTemplates.maintenanceFeePending(
//             account.accountId,
//             pendingAmount,
//         );

//         await sendEmailNotification(
//             customerResult.Item.email,
//             email.subject,
//             email.message,
//         );
//     }
// } catch (error) {
//     console.error(
//         "Maintenance recorded as pending, but email failed:",
//         error,
//     );
// }
//                 } else {
//                     await PutOperation(
//                         PENDING_MAINTENANCES_TABLE_NAME,
//                         {
//                             accountId: account.accountId,
//                             customerId: account.customerId,
//                             amount: pendingAmount,
//                             status: "PENDING"
//                         },
//                         "accountId"
//                     );
//                 }

//                 await updateTableValues(
//                     ACCOUNT_TABLE_NAME,
//                     { accountId: account.accountId },
//                     { balance: newBalance }
//                 );

//                 console.log("Maintenance fee recorded as pending:", {
//                     accountId: account.accountId,
//                     previousBalance: currentBalance,
//                     newBalance,
//                     pendingAmount
//                 });

//                 continue;
//             }

//             // Generate a transaction ID using the existing project approach.
//             const transactionIdResult = await IdList(
//                 TRANSACTION_TABLE_NAME,
//                 ["transactionId"]
//             );

//             const transactionId = await Ids(
//                 transactionIdResult.Items ?? [],
//                 "transactionId",
//                 99999999
//             );

//             const createdAtUTC = new Date().toISOString();

//             // Deduct the fee and record the maintenance transaction.
//             await updateTableValues(
//                 ACCOUNT_TABLE_NAME,
//                 { accountId: account.accountId },
//                 { balance: currentBalance - maintenanceFee }
//             );

//             await PutOperation(
//                 TRANSACTION_TABLE_NAME,
//                 {
//                     transactionId,
//                     customerId: account.customerId,
//                     accountId: account.accountId,
//                     transactionType: "MAINTENANCE",
//                     transactionName: "DEBIT",
//                     amount: maintenanceFee,
//                     status: "SUCCESS",
//                     createdAt: createdAtUTC
//                 },
//                 "transactionId"
//             );

//             console.log("Maintenance fee charged:", {
//                 accountId: account.accountId,
//                 transactionId,
//                 previousBalance: currentBalance,
//                 newBalance: currentBalance - maintenanceFee,
//                 maintenanceFee
//             });
//         } catch (error) {
//             // Log the account-specific error and continue with other accounts.
//             console.error("Maintenance failed for account:", {
//                 accountId: account.accountId,
//                 error
//             });
//         }
//     }

//     console.log("Account maintenance completed.");
// };