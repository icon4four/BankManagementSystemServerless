import {SESv2Client,SendEmailCommand,} from "@aws-sdk/client-sesv2";
const ses = new SESv2Client({
  region: process.env.AWS_REGION ?? "ap-southeast-2",
});

const FROM_EMAIL = process.env.SES_FROM_EMAIL!;

export const sendEmailNotification = async ( to: string,subject: string,message: string,): Promise<void> => {
  await ses.send(
    new SendEmailCommand({
      FromEmailAddress: FROM_EMAIL,
      Destination: {
        ToAddresses: [to],
      },
      Content: {
        Simple: {
          Subject: {
            Data: subject,
          },
          Body: {
            Text: {
              Data: message,
            },
          },
        },
      },
    }),
  );
};

export const emailTemplates = {
  customerCreated: (firstName: string, customerId: number) => ({
    subject: "Customer account created",
    message: `Hello ${firstName},

Your customer account has been created successfully.
Customer ID: ${customerId}`,
  }),

  customerEdited: (firstName: string, customerId: number) => ({
    subject: "Customer account updated",
    message: `Hello ${firstName},

Your customer account details have been updated successfully.
Customer ID: ${customerId}`,
  }),

  customerDeleted: (firstName: string, customerId: number) => ({
    subject: "Customer account deactivated",
    message: `Hello ${firstName},

Your customer account has been deactivated successfully.
Customer ID: ${customerId}`,
  }),

  accountCreated: (firstName: string,accountNumber: string, accountType: string, ) => ({
    subject: "Bank account created",
    message: `Hello ${firstName},

Your bank account has been created successfully.
Account number: ${accountNumber}
Account type: ${accountType}`,
  }),

  accountEdited: ( firstName: string, accountNumber: string, branch: string, ) => ({
    subject: "Bank account updated",
    message: `Hello ${firstName},

Your bank account details have been updated successfully.
Account number: ${accountNumber}
Branch: ${branch}`,
  }),

  accountDeleted: (accountId: number) => ({
    subject: "Bank account deactivated",
    message: `Your account ID ${accountId} has been deactivated.`,
  }),

  transactionCompleted: (transactionType: string, transactionId: number, amount: number, ) => ({
    subject: "Bank transaction completed",
    message: `Your ${transactionType.toLowerCase()} transaction (ID ${transactionId}) for ₹${amount} has been completed successfully.`,
  }),

  maintenanceFeeCharged: (accountId: number, amount: number) => ({
    subject: "Account maintenance fee charged",
    message: `The account maintenance fee of ₹${amount} has been charged to account ID ${accountId}.`,
  }),

  maintenanceFeePending: (accountId: number, amount: number) => ({
    subject: "Account maintenance fee pending",
    message: `The account maintenance fee of ₹${amount} is pending for account ID ${accountId} because the account balance was insufficient.`,
  }),
};