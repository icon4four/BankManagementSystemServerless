import type { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import { response , STATUSCODE } from "../../helpers/response.js";
import { GSItableValues, tableValue } from "../../services/dynamodbService.js";
import { groupName } from "../../utils/utils.js";
const ACCOUNT_TABLE_NAME = process.env.ACCOUNTS_TABLE!;
const CUSTOMER_TABLE = process.env.CUSTOMERS_TABLE!;

export const handler = async (
    event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
    try {
        console.log("GetAccounts lambda invoked");
        const claims = event.requestContext.authorizer?.claims;
        const cognitoSub = claims?.sub;
        const group = groupName(claims);
        // When the user is CUSTOMER
        if (group.includes("CUSTOMER")) {          
            // Step 1: Get customer details using Cognito Sub
            const result = await GSItableValues(
                CUSTOMER_TABLE,
                "CognitoSubIndex",
                "cognitoSub",
                cognitoSub
            );
            const customerId = result.Items?.[0]?.customerId;
            if (customerId === undefined) {
                return response(STATUSCODE.NOT_FOUND, {
                    success: false,
                    message: "Customer not found"
                });
            }
            // Step 2: Get active accounts belonging to the customer
            const accounts = await GSItableValues(
                ACCOUNT_TABLE_NAME,
                "CustomerIdIndex",
                "customerId",
                customerId,
                "account_archived = :archived",
                {
                    ":archived": false
                }
            );
            if (!accounts.Items || accounts.Items.length === 0) {
                return response(STATUSCODE.NOT_FOUND, {
                    success: false,
                    message: "There are no active accounts"
                });
            }
            return response(STATUSCODE.OK, {
                success: true,
                message: "Active accounts details retrieved successfully",
                data: accounts.Items
            });
        }
        // For other users
        else {
            const accounts = await tableValue(
                ACCOUNT_TABLE_NAME,
                "account_archived = :archived",
                {
                    ":archived": false
                }
            );
            if (!accounts.Items || accounts.Items.length === 0) {
                return response(STATUSCODE.NOT_FOUND, {
                    success: false,
                    message: "There are no active accounts"
                });
            }
            return response(STATUSCODE.OK, {
                success: true,
                message: "Active accounts details retrieved successfully",
                data: accounts.Items
            });
        }

    } catch (error) {

        console.error("Get accounts failed:", error);

        return response(STATUSCODE.INTERNAL_SERVER_ERROR, {
            success: false,
            message: error instanceof Error
                ? error.message
                : "Something went wrong"
        });
    }
};

