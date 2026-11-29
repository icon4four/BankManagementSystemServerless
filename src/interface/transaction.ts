export interface Transaction{
    transactionId:number,
    customerId:number,
    accountId: number,
    transactionType: "DEPOSIT" | "WITHDRAW" |"TRANSFER"|"MAINTENANCE",
    transactionName:"CREDIT"|"DEBIT",
    amount: number,
    status: "SUCCESS" | "FAILED",
    createdAt: string,
    toAccountID?:number,
    fee?:number
}