import { APIGatewayProxyEvent , APIGatewayProxyResult } from "aws-lambda";

import { getTableValue } from "../../services/dynamodbService.js";
import { response , STATUSCODE } from "../../helpers/response.js";

const ACCOUNT_TABLE_NAME=process.env.ACCOUNTS_TABLE!;

export const handler = async(
    event:APIGatewayProxyEvent
):Promise<APIGatewayProxyResult>=>{
    try{
        console.log("GetAccountById Lambda invoked");

        //step 1: Get account Id from the api path
        const accountId=Number(event.pathParameters?.accountId);

        const result = await getTableValue(ACCOUNT_TABLE_NAME,"accountId",accountId);

        if(!result.Item){
            return response(STATUSCODE.NOT_FOUND,{
                success:false,
                message:"account not found"
            })
        }
        return response(STATUSCODE.OK,{
            success:true,
            message:"account retrieved successfully",
            data:{
                account:result.Item
            }
        })

    }catch(error){
        console.error("GetCustomerById failed:", error);

        return response(STATUSCODE.INTERNAL_SERVER_ERROR, {
            success: false,
            message: error instanceof Error ? error.message:"something went wrong"
        });

    }
}