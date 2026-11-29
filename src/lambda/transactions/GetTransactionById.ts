import type {   APIGatewayProxyEvent,  APIGatewayProxyResult,} from "aws-lambda";

import { response ,STATUSCODE } from "../../helpers/response.js";
import { getTableValue } from "../../services/dynamodbService.js";

const TRANSACTION_TABLE_NAME=process.env.TRANSACTIONS_TABLE!

export const handler = async(
    event:APIGatewayProxyEvent
):Promise<APIGatewayProxyResult>=>{

    try{
        console.log("GetTransactionById Lambda invoked");
        const transactionId=Number(event.pathParameters?.transactionId);
        const result = await getTableValue(TRANSACTION_TABLE_NAME,"transactionId",transactionId);

        return response(STATUSCODE.OK,{
            success:true,
            message:`retrived the transaction done by accountId ${transactionId}`,
            data:result.Item
        })

    }catch(error){
        console.error("GetTransactionById failed:", error);

    return response(STATUSCODE.INTERNAL_SERVER_ERROR, {
      success: false,
      message: error instanceof Error ? error.message:"something went wrong",
    })

    }
}

