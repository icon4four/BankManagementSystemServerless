import type {   APIGatewayProxyEvent,  APIGatewayProxyResult,} from "aws-lambda";
import { response ,STATUSCODE} from "../../helpers/response.js";
import { getTableValue ,updateTableValues } from "../../services/dynamodbService.js";
import { role ,groupName } from "../../utils/utils.js";
import { validation } from "../../validations/validateEditDetails.js";
import {  sendEmailNotification, emailTemplates,} from "../../helpers/emailNotifications.js";
const CUSTOMER_TABLE_NAME = process.env.CUSTOMERS_TABLE!;

export const handler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  try {
    console.log("EditCustomer Lambda invoked");
    // Step 1: Get customer ID and authenticated user details
    const customerId = Number(event.pathParameters?.customerId);
    const claims = event.requestContext.authorizer?.claims;
    const groups= groupName(claims)
    // Step 2: Get the customer to be edited - dynamodbService
    const customerResult = await getTableValue(CUSTOMER_TABLE_NAME,"customerId",customerId)
    const correctRole=role(customerResult.Item,groups)
    if(correctRole===false){
      return response(STATUSCODE.FORBIDDEN,{
        success:false,
        message:"You are not authorised to edit this customer"
      })
    }
     // Step 4: Allow only specified fields to be updated
    const allowedFields = ["firstName","lastName","dateOfBirth","address","phone",]  
    const validationResult = validation(event.body, allowedFields);
   // Check whether validation failed
   if (!validationResult.success) {
     return validationResult.error;
    }
   const updates = validationResult.updates;
    // Step 6: Add updated date
    updates.updatedAt = new Date().toISOString();
    // Step 7: Update customer using reusable function
    const result = await updateTableValues(
      CUSTOMER_TABLE_NAME,
      { customerId },
      updates
    );
    try {
      const email = emailTemplates.customerEdited(result.Attributes?.firstName ?? customerResult.Item!.firstName,customerId,);
      await sendEmailNotification(customerResult.Item!.email,email.subject,email.message,);
    } catch (emailError) {
      console.error("Customer updated, but notification email failed:",emailError,);
    }
    // Step 8: Return updated customer details
    return response(STATUSCODE.OK, {
      message: "Customer updated successfully",
      success: true,
      customer: result.Attributes,
    });
    
  } catch (error) {
    console.error("EditCustomer failed:", error);

    return response(STATUSCODE.INTERNAL_SERVER_ERROR, {
      success: false,
      message: error instanceof Error ? error.message:"something went wrong"
    });
  }
};
