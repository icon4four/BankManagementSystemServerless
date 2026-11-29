
import type {   APIGatewayProxyEvent,  APIGatewayProxyResult,} from "aws-lambda";

import { response ,STATUSCODE } from "../../helpers/response.js";

import { getTableValue ,GSItableValues } from "../../services/dynamodbService.js";

const TABLE_NAME = process.env.CUSTOMERS_TABLE!;
const ACCOUNT_TABLE_NAME = process.env.ACCOUNTS_TABLE!;

export const handler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  try {
    console.log("GetCustomerById Lambda invoked");

    // step 1: Get customer ID from API path
    const customerId = Number(event.pathParameters?.customerId);

    //step 2: Retrieve customer from DynamoDB - in the dynamodbService
   const result = await getTableValue(TABLE_NAME,"customerId",customerId);
    
    if (!result.Item) {
      return response(STATUSCODE.NOT_FOUND, {
        success: false,
        message: "There are no customer.",
      });
    }
    //stwp 3: Retriving account from dynamoDB -retriving value by using primary key using GSI
    const account = await GSItableValues(ACCOUNT_TABLE_NAME,"CustomerIdIndex","customerId",customerId)

    return response(STATUSCODE.OK, {
      success: true,
      message: "Customer retrieved successfully.",
      data: {
        customer:result.Item,
        accounts:account.Items ?? []
      }
    });

  } catch (error) {
    console.error("GetCustomerById failed:", error);

    return response(STATUSCODE.INTERNAL_SERVER_ERROR, {
      success: false,
      message: error instanceof Error ? error.message:"something went wrong"
    });
  }
};
