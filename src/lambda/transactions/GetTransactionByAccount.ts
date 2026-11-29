import type {   APIGatewayProxyEvent,  APIGatewayProxyResult,} from "aws-lambda";

import { response ,STATUSCODE} from "../../helpers/response.js";
import { getTableValue, GSItableValues } from "../../services/dynamodbService.js";

const TRANSACTION_TABLE_NAME=process.env.TRANSACTIONS_TABLE!

export const handler = async(
    event:APIGatewayProxyEvent
):Promise<APIGatewayProxyResult>=>{

    try{
        console.log("GetTransactionById Lambda invoked");
        const accountId=Number(event.pathParameters?.accountId);
        //const result = await getTableValue(TRANSACTION_TABLE_NAME,"accountId",accountId);
        const result = await GSItableValues(TRANSACTION_TABLE_NAME,"AccountIdIndex","accountId",accountId)

        return response(STATUSCODE.OK,{
            success:true,
            message:`retrived the transaction done by accountId ${accountId}`,
            data:result.Items
        })




    }catch(error){
        console.error("GetTransactionById failed:", error);

    return response(500, {
      success: false,
      message: error instanceof Error ? error.message:"something went wrong",
    })

    }
}











