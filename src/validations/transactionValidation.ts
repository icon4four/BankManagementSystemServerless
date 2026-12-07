import type {  APIGatewayProxyResult } from "aws-lambda";
import { response ,STATUSCODE } from "../helpers/response.js";
type replay={
    success:boolean,
    error?:APIGatewayProxyResult
}
export const validation =(input:any):replay =>{

    if(input.accountId===undefined){
        return {
        success:false,
            error:response(STATUSCODE.BAD_REQUEST,{
                 message: "transaction failed. Account ID is required",
                 success: false
            })
        }
    }
    if(typeof input.accountId!=="number"||!Number.isInteger(input.accountId)){
        return{
            success:false,
            error:response(STATUSCODE.BAD_REQUEST,{
                 message: "transaction failed. Transaction account Id must be a valid number",
                 success: false
            })
        }
    }
    if (input.transactionType === undefined){
        return{
            success:false,
            error:response(STATUSCODE.BAD_REQUEST,{
                 message: "transaction failed. Transaction type is required",
                 success: false
            })
        }
    }
     if (input.amount === undefined){
        return{
            success:false,
            error:response(STATUSCODE.BAD_REQUEST,{
                 message: "transaction failed. Amount to be transfered to be specified",
                 success: false
            })
        }
     }
    if (typeof input.amount !== "number" || !Number.isFinite(input.amount)||input.amount <= 0){
        return{
            success:false,
            error:response(STATUSCODE.UNPROCESSABLE_ENTITY,{
                 message: "transaction failed. Transaction amount must be a valid number and the amount should be more than zero",
                 success: false
            })
        }
     }
     if (input.transactionType === "TRANSFER" && input.toAccountID === undefined){
        return{
            success:false,
            error:response(STATUSCODE.BAD_REQUEST,{
                 message: "transaction failed.destination account id is required ",
                 success: false
            })
        }
     }
    if (input.transactionType === "TRANSFER" && (typeof input.toAccountID !== "number" || !Number.isInteger(input.toAccountID))){
       return{
            success:false,
            error:response(STATUSCODE.UNPROCESSABLE_ENTITY,{
                 message: "transaction failed.  Destination account ID must be a valid integer ",
                 success: false
            })
        } 

    }

     if(input.customerId!==undefined && (typeof input.customerId !=="number"||!Number.isInteger(input.customerId))){
        return{
            success:false,
            error:response(STATUSCODE.UNPROCESSABLE_ENTITY,{
                 message: "transaction failed.  Customer ID is required and it should be a number. ",
                 success: false
            })
        }
     }

     return {
        success:true
     }
    
    
    
}


// validation of transferAmount code 
// src/validations/transferAmountValidation.ts

export const validateTransferDestination = (toAccount: any,sourceAccountId: number) => {
    if (!toAccount) {
        return {
            statusCode: STATUSCODE.NOT_FOUND,
            message: "Destination account not found",
        };
    }

    if (toAccount.status !== "ACTIVE" ||toAccount.account_archived === true) {
        return {
            statusCode: STATUSCODE.NOT_FOUND,
            message: "Destination account is not active",
        };
    }

    if (toAccount.accountId === sourceAccountId) {
        return {
            statusCode: STATUSCODE.CONFLICT,
            message: "Source and destination accounts must be different",
        };
    }

    return null;
};