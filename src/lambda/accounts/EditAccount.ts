import type { APIGatewayProxyEvent, APIGatewayProxyResult} from "aws-lambda";
import { getTableValue ,updateTableValues } from "../../services/dynamodbService.js";
import { role,groupName } from "../../utils/utils.js";
import { response , STATUSCODE } from "../../helpers/response.js";
import { validation } from "../../validations/validateEditDetails.js";
import {sendEmailNotification,emailTemplates,} from "../../helpers/emailNotifications.js";
const ACCOUNT_TABLE_NAME=process.env.ACCOUNTS_TABLE!;

export const handler = async(
    event:APIGatewayProxyEvent
):Promise<APIGatewayProxyResult>=>{
    try{
        console.log("EditAccount Lambda invoked");
        //step 1: Get account id from api
        const accountId = Number(event.pathParameters?.accountId);
        const claims = event.requestContext.authorizer?.claims;
        const groups =groupName(claims)
        const input = JSON.parse(event.body!);
        const accountResult = await getTableValue(ACCOUNT_TABLE_NAME,"accountId",accountId)
        const correctRole=role(accountResult.Item,groups)
        if(correctRole===false){
            return response(STATUSCODE.FORBIDDEN,{
                success:false,
                message:"You are not authorized to edit this account"
            })
        }
        const allowedFields=["branch"];
        const validationResult=validation(event.body,allowedFields);
        if(!validationResult.success){
            return validationResult.error;
        }
        const updates = validationResult.updates;
        updates.updatedAt = new Date().toISOString();
        const result = await updateTableValues(
              ACCOUNT_TABLE_NAME,
              { accountId },
              updates
            );

        try {
          const email = emailTemplates.accountEdited(input.firstName,accountResult.Item!.accountNumber,result.Attributes?.branch ?? accountResult.Item!.branch,);
           await sendEmailNotification(input.email,email.subject,email.message,);
          } catch (emailError) {
            console.error("Account updated, but notification email failed:",emailError,);
          }

         return response(STATUSCODE.OK, {
          message: "Customer updated successfully",
          success: true,
          customer: result.Attributes,
        });
    }catch(error){
    console.error("EditCustomer failed:", error);

    return response(STATUSCODE.INTERNAL_SERVER_ERROR, {
      success: false,
      message: error instanceof Error ? error.message:"something went wrong",
    });

    }
}