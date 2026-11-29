import { getTableValue , PutOperation , updateTableValues } from "../../services/dynamodbService.js";
import { response ,STATUSCODE } from "../../helpers/response.js";
import { getTransactionFee } from "../../helpers/TransactionFee.js";


export const transferAmount = async(input:any,account:any,ACCOUNT_TABLE_NAME:string , transaction:any,TRANSACTION_TABLE_NAME:string)=>{

    const toAccount = await  getTableValue(ACCOUNT_TABLE_NAME,"accountId",input.toAccountID);

    if(!toAccount.Item){
        const failedTransaction={...transaction,status:"FAILED"}
            await PutOperation(TRANSACTION_TABLE_NAME,failedTransaction,"transactionId");
        return response(STATUSCODE.NOT_FOUND,{
            success:false,
            message:`Unable to complete the transfer. No account was found with destination account ID ${input.toAccountID}.`,
            data:failedTransaction
        })
    }
     if (toAccount.Item!.status !== "ACTIVE"|| toAccount.Item!.account_archived===true) {
        const failedTransaction={...transaction,status:"FAILED"}
          await PutOperation(TRANSACTION_TABLE_NAME,failedTransaction,"transactionId");
        return response(STATUSCODE.NOT_FOUND,{
            success:false,
            message:`Unable to complete the transfer.The destination account is not active.`,
            data:failedTransaction
        })
     }
     if (toAccount.Item!.accountId === account.Item.accountId) {
        const failedTransaction={...transaction,status:"FAILED"}
            await PutOperation(TRANSACTION_TABLE_NAME,failedTransaction,"transactionId");
        return response(STATUSCODE.CONFLICT,{
            success:false,
            message:`Transfer cannot be completed. The source and destination accounts must be different.`,
            data:failedTransaction
        })
     }
    //  const fromAccountId=transaction.accountId;
    //  const toAccountId = toAccount.Item!.accountId;
    let fee = 0;
    fee=await getTransactionFee();
     const updateFromAccount = await updateTableValues(ACCOUNT_TABLE_NAME,
        {accountId:transaction.accountId},
        {balance:account.Item.balance-transaction.amount-fee}
     )
     const updateToAccount = await updateTableValues(ACCOUNT_TABLE_NAME,
        {accountId:toAccount.Item!.accountId},
        {balance:toAccount.Item!.balance +transaction.amount}
     )

     // create transaction

     const SuccessTransaction={...transaction,status:"SUCCESS"}
          await PutOperation(TRANSACTION_TABLE_NAME,{...SuccessTransaction,fee:fee},"transactionId");
        return response(STATUSCODE.CREATED,{
            success:true,
            message:`Withdrawal completed successfully.`,
            data:SuccessTransaction
        })

}