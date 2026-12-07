import { getTableValue , PutOperation , updateTableValues } from "../../services/dynamodbService.js";
import { response , STATUSCODE} from "../../helpers/response.js";
import { getDepositFee ,sendTransactionCompletedEmail } from "../../helpers/transactionHelper.js";

export const depositAmount = async(account:any,transaction:any,ACCOUNT_TABLE_NAME:string,TRANSACTION_TABLE_NAME:string)=>{

    let fee=0;
    fee = await getDepositFee();
    //update table value
    await updateTableValues(ACCOUNT_TABLE_NAME,
        {accountId:transaction.accountId},
        {balance:account.Item.balance+transaction.amount-fee}
    )
    const SuccessTransaction ={...transaction,status:"SUCCESS"}
    await PutOperation(TRANSACTION_TABLE_NAME,{...SuccessTransaction,fee:fee},"transactionId");

    // sending the email notification
    await sendTransactionCompletedEmail(transaction.customerId,transaction.transactionType,transaction.transactionId,transaction.amount);
   
    return response(STATUSCODE.CREATED,{
        success:true,
        message:`Deposit completed successfully`,
        data:SuccessTransaction
    })
}
