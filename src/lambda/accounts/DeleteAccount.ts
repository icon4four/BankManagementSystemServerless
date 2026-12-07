import type { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import { getTableValue, updateTableValues } from "../../services/dynamodbService.js";
import { role , groupName } from "../../utils/utils.js";
import { response , STATUSCODE } from "../../helpers/response.js";
import {sendEmailNotification,emailTemplates,} from "../../helpers/emailNotifications.js";
const CUSTOMERS_TABLE = process.env.CUSTOMERS_TABLE!;
const ACCOUNT_TABLE_NAME=process.env.ACCOUNTS_TABLE!;

export const handler = async(
    event:APIGatewayProxyEvent
):Promise<APIGatewayProxyResult>=>{
    try{
        console.log("DeleteAccount Lambda invoked");
        const accountId=Number(event.pathParameters?.accountId);
        const claims = event.requestContext.authorizer?.claims;
        //const cognitoSub = claims?.sub;
        const groups=groupName(claims)
        const accountResult=await getTableValue(ACCOUNT_TABLE_NAME,"accountId",accountId)
        const correctRole=role(accountResult.Item,groups)
        if(correctRole===false){
          return response(STATUSCODE.FORBIDDEN,{
            success:false,
            message:"You are not authorised to edit this customer"
          })
        }
        if(accountResult.Item!.status !=="ACTIVE"||accountResult.Item!.account_archived){
            return response(STATUSCODE.BAD_REQUEST, {
                success: false,
                message: "Customer is already inactive.",
            });

        }
        const currentDate = new Date().toISOString();
        await updateTableValues(
            ACCOUNT_TABLE_NAME,
            {
                accountId
            },
            {
                status:"INACTIVE",
                account_archived:false,
                updatedAt:currentDate,
            }
        )

        try {
          const customerResult = await getTableValue(CUSTOMERS_TABLE,"customerId",accountResult.Item!.customerId,);
          if (customerResult.Item) {
            const email = emailTemplates.accountDeleted(accountId);
            await sendEmailNotification(customerResult.Item.email,email.subject,email.message,);
          }
        } catch (error) {
          console.error("Account deactivated, but email failed:", error);
        }
        console.log(`Account ${accountId} deactivated successfully`);
        return response(STATUSCODE.OK, {
          success: true,
          message: "Account deactivated successfully.",
          data: {
            accountId,
            status: "INACTIVE",
          },
        });

    }catch(error){
        console.error("DeleteCustomer failed:", error);
        return response(STATUSCODE.INTERNAL_SERVER_ERROR, {
            success: false,
            message: error instanceof Error ? error.message:"something went wrong",
        });
    }
}
