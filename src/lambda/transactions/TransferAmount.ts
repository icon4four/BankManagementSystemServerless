import { getTableValue , PutOperation , updateTableValues } from "../../services/dynamodbService.js";
import { response ,STATUSCODE } from "../../helpers/response.js";
import { getTransactionFee ,sendTransactionCompletedEmail } from "../../helpers/transactionHelper.js";
import { validateTransferDestination } from "../../validations/transactionValidation.js";


export const transferAmount = async(input:any,account:any,ACCOUNT_TABLE_NAME:string , transaction:any,TRANSACTION_TABLE_NAME:string)=>{

    const toAccount = await  getTableValue(ACCOUNT_TABLE_NAME,"accountId",input.toAccountID);

    const result = validateTransferDestination(toAccount.Item,account.Item.accountId)
    if(result!==null){
      const failedTransaction={...transaction,status:"FAILED"}
      await PutOperation(TRANSACTION_TABLE_NAME,failedTransaction,"transactionId");
      return response (result.statusCode,{
        success:false,
        message:result.message,
        data:failedTransaction
      })
    }
    let fee = 0;
    fee=await getTransactionFee();
    // update account value of from account
      await updateTableValues(ACCOUNT_TABLE_NAME,
        {accountId:transaction.accountId},
        {balance:account.Item.balance-transaction.amount-fee}
     )
     // update account value of to account
     await updateTableValues(ACCOUNT_TABLE_NAME,
        {accountId:toAccount.Item!.accountId},
        {balance:toAccount.Item!.balance +transaction.amount}
     )

     // create transaction

     const SuccessTransaction={...transaction,status:"SUCCESS"}
          await PutOperation(TRANSACTION_TABLE_NAME,{...SuccessTransaction,fee:fee},"transactionId");

    // sending email notification
    await sendTransactionCompletedEmail(transaction.customerId,transaction.transactionType,transaction.transactionId,transaction.amount);
    return response(STATUSCODE.CREATED,{
            success:true,
            message:`Withdrawal completed successfully.`,
            data:SuccessTransaction
        })

}