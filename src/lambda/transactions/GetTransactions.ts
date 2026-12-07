import type { APIGatewayProxyEvent , APIGatewayProxyResult } from "aws-lambda";
//import { groupName } from "../../utils/groupNameUtil.js";
import { groupName } from "../../utils/utils.js";
import { GSItableValues , tableValue } from "../../services/dynamodbService.js";
import { response , STATUSCODE } from "../../helpers/response.js";

const TRANSACTION_TABLE_NAME=process.env.TRANSACTIONS_TABLE!
const CUSTOMER_TABLE_NAME=process.env.CUSTOMERS_TABLE!

export const handler = async(
    event:APIGatewayProxyEvent
):Promise<APIGatewayProxyResult>=>{
    try{
        console.log("Get Transactions lambda invoked")
        const claims = event.requestContext.authorizer?.claims
        const cognitoSub = claims?.sub;
        const group = groupName(claims)
        if(group.includes("CUSTOMER")){
            // i want customer Id to retrive all the transactions
            const result = await GSItableValues(CUSTOMER_TABLE_NAME,"CognitoSubIndex","cognitoSub",cognitoSub)
            const customerId = result.Items?.[0]?.customerId;
            if (customerId === undefined) {
                return response(STATUSCODE.NOT_FOUND, {
                    success: false,
                    message: "Customer not found"
                    });
            }

            const transactions = await tableValue(
                TRANSACTION_TABLE_NAME,
                "customerId = :customerId",
                {
                    ":customerId": customerId
                }
            );

            if (!transactions.Items || transactions.Items.length === 0) {
                return response(STATUSCODE.NOT_FOUND, {
                    success: false,
                    message: "No transactions found for this customer"
                });
            }

            return response(STATUSCODE.OK, {
                success: true,
                message: " Transactions retrieved successfully",
                data: transactions.Items
            });
        }
        
            const transactions = await tableValue(TRANSACTION_TABLE_NAME);
            if (!transactions.Items || transactions.Items.length === 0) {
                return response(STATUSCODE.NOT_FOUND, {
                    success: false,
                    message: "No transactions found for this customer"
                });
            }
            return response(STATUSCODE.OK, {
                success: true,
                message: "Transaction record retrived successfully",
                data: transactions.Items
            });
    }catch(error){
        console.error("Get Transaction failed:", error);

        return response(STATUSCODE.INTERNAL_SERVER_ERROR, {
            success: false,
            message: error instanceof Error ? error.message : "Something went wrong"
        });
        
    }
}

