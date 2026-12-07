import { PutOperation , updateTableValues } from "../../services/dynamodbService.js";
import { response ,STATUSCODE } from "../../helpers/response.js";
import { getWithdrawTransferFee ,sendTransactionCompletedEmail} from "../../helpers/transactionHelper.js";

export const withdrawAmount = async (account:any , transaction:any ,ACCOUNT_TABLE_NAME:string , TRANSACTION_TABLE_NAME:string)=>{

    const newBalance = account.Item.balance - transaction.amount;

console.log("WITHDRAW DEBUG:", {
    accountBalance: account.Item.balance,
    balanceType: typeof account.Item.balance,
    transactionAmount: transaction.amount,
    amountType: typeof transaction.amount,
    newBalance,
    isValidNumber: Number.isFinite(newBalance),
    transactionId: transaction.transactionId
});
    let fee =0;
    fee=await getWithdrawTransferFee(transaction.customerId);
    //update account value
    await updateTableValues(ACCOUNT_TABLE_NAME,
        {accountId:transaction.accountId},
        {balance:newBalance-fee}
    )
    const SuccessTransaction ={...transaction,status:"SUCCESS"}
   
    await PutOperation(TRANSACTION_TABLE_NAME,{...SuccessTransaction,fee:fee},"transactionId");
    // sending the email notification
    await sendTransactionCompletedEmail(transaction.customerId,transaction.transactionType,transaction.transactionId,transaction.amount);
    return response(STATUSCODE.CREATED,{
        success:true,
        message:`Withdrawal completed successfully.`,
        data:SuccessTransaction
    })
}
