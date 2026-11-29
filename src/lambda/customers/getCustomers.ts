
import type {  APIGatewayProxyEvent,  APIGatewayProxyResult, } from "aws-lambda";

import { response ,STATUSCODE} from "../../helpers/response.js";

import { tableValue } from "../../services/dynamodbService.js";

import { groupName } from "../../utils/groupNameUtil.js";

const TABLE_NAME = process.env.CUSTOMERS_TABLE!;

export const handler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  try {
    console.log("GetCustomers Lambda invoked");

    // step 1: Get groups from the verified Cognito access token
    const claims = event.requestContext.authorizer?.claims;

    const groups = groupName(claims);

    // Only ADMIN can retrieve all customers
    if (!groups.includes("ADMIN")) {
      return response(STATUSCODE.FORBIDDEN, {
        success: false,
        message: "You are not authorised to view all customers.",
      });
    }

    // Retrieve all customers - it is in the dynamo table
    const result = await tableValue(TABLE_NAME)
   
    return response(STATUSCODE.OK, {
      success: true,
      message: "Customers retrieved successfully.",
      data: result.Items ?? [],
    });

  } catch (error) {
    console.error("GetCustomers failed:", error);

    return response(STATUSCODE.INTERNAL_SERVER_ERROR, {
      success: false,
      message: error instanceof Error ? error.message:"something went wrong"
    });
  }
};
