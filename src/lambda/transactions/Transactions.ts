import type { APIGatewayProxyEvent , APIGatewayProxyResult } from "aws-lambda";
import type { Transaction } from "../../interface/transaction.js";
import { response ,STATUSCODE} from "../../helpers/response.js";
import { getTableValue, IdList, PutOperation } from "../../services/dynamodbService.js";
import { Ids} from "../../utils/utils.js";
import { validation } from "../../validations/transactionValidation.js";
import { transferAmount } from "./TransferAmount.js";
import { depositAmount } from "./DepositAmount.js";
import { withdrawAmount } from "./WithdrawAmount.js";
import { suspiciousTransaction , lastTransactionAmount } from "../../helpers/transactionHelper.js";
import { TRANSACTION_CONFIG } from "../../constants/transactionConfig.js";

const TRANSACTION_TABLE_NAME=process.env.TRANSACTIONS_TABLE!
const ACCOUNT_TABLE_NAME=process.env.ACCOUNTS_TABLE!

export const handler = async(
    event:APIGatewayProxyEvent
):Promise<APIGatewayProxyResult>=>{

    try{
        console.log("transaction started")

        // Get the transactions detail
        const input = JSON.parse(event.body!);

        const Validate = validation(input);
        if(Validate.success==false){
            return Validate.error!;
        }

        // generate the next transaction Id
        const result = await IdList(TRANSACTION_TABLE_NAME,["transactionId"]);
        const transactionId= await Ids(result.Items??[],"transactionId",99999999);

        // date to add
        const currentDate = new Date().toISOString();
        const transaction:Transaction={
            transactionId,
            customerId:input.customerId,
            accountId:input.accountId,
            transactionType:input.transactionType,
            transactionName:input.transactionName,
            amount:input.amount,
            status:"SUCCESS",
            createdAt:currentDate,
            ...(input.toAccountID !== undefined && {
                toAccountID: input.toAccountID
            }),
            ...(input.fee !== undefined && {
                fee: input.fee
            })
        }

        //get the account details using account Id
        const accounts = await getTableValue(ACCOUNT_TABLE_NAME,"accountId",input.accountId);

        console.log("TRANSACTION DEBUG:", {
            inputAccountId: input.accountId,
            inputAmount: input.amount,
            transactionId,
            accountItem: accounts.Item,
            accountBalance: accounts.Item?.balance,
            balanceType: typeof accounts.Item?.balance
        });
        if (!accounts.Item) {
            return response(STATUSCODE.NOT_FOUND, {
                 success: false,
                  message: "Account not found"
                 });
        }

        if(input.transactionType==="WITHDRAW"){

            const isSuspicious = await suspiciousTransaction(input.accountId);
            if (isSuspicious) {
                return response(STATUSCODE.UNPROCESSABLE_ENTITY, {
                    success: false,
                    message:"Transaction declined. Your account has been temporarily deactivated due to suspicious transaction activity."
                });
            }
            if(input.amount>accounts.Item!.balance){
                const failedTransaction={...transaction,status:"FAILED"}
                 await PutOperation(TRANSACTION_TABLE_NAME,failedTransaction,"transactionId");
            return response(STATUSCODE.UNPROCESSABLE_ENTITY,{
                message:`Withdrawal declined. Your available account balance is ₹${accounts.Item!.balance}. `,
                data:failedTransaction
            })
        }
        return await withdrawAmount(accounts,transaction,ACCOUNT_TABLE_NAME,TRANSACTION_TABLE_NAME)

        }
        if (input.transactionType === "WITHDRAW" ||input.transactionType === "TRANSFER") {
            const dailyTransactionAmount = await lastTransactionAmount(input.accountId);
             if (dailyTransactionAmount + input.amount > TRANSACTION_CONFIG.DAILY_TRANSACTION_LIMIT) {
                return response(STATUSCODE.UNPROCESSABLE_ENTITY, {
                  success: false,
                  message:
                          `Transaction declined. The daily transaction limit of ${ TRANSACTION_CONFIG.DAILY_TRANSACTION_LIMIT} has been exceeded.`
                });
            }
        }
        if(input.transactionType==="TRANSFER"){
            const isSuspicious = await suspiciousTransaction(input.accountId);
            if (isSuspicious) {
                return response(STATUSCODE.UNPROCESSABLE_ENTITY, {
                    success: false,
                    message:"Transaction declined. Your account has been temporarily deactivated due to suspicious transaction activity."
                });
            }

            if(input.amount>accounts.Item!.balance){
                const failedTransaction={...transaction,status:"FAILED"}
                 await PutOperation(TRANSACTION_TABLE_NAME,failedTransaction,"transactionId");
            return response(STATUSCODE.UNPROCESSABLE_ENTITY,{
                message:`Withdrawal declined. Your available account balance is ₹${accounts.Item!.balance}. `,
                data:failedTransaction
            })
        }
        return await transferAmount(input,accounts,ACCOUNT_TABLE_NAME,transaction,TRANSACTION_TABLE_NAME);      

        }
        if(input.transactionType==="DEPOSIT"){
            return await depositAmount(accounts,transaction,ACCOUNT_TABLE_NAME,TRANSACTION_TABLE_NAME)

        }

        return response(STATUSCODE.UNPROCESSABLE_ENTITY,{
            success:false,
            message:`Unable to process the transaction. Transaction type must be DEPOSIT, WITHDRAW, or TRANSFER`
        })



    }catch(error){
        console.error("transaction failed:",error)

        return response(STATUSCODE.INTERNAL_SERVER_ERROR,{
            success:false,
            message :error instanceof Error ? error.message:"something went wrong"
        });
    }
}
