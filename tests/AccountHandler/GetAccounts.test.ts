import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";

process.env.ACCOUNTS_TABLE = "accounts";
process.env.CUSTOMERS_TABLE = "customers";

describe("Get Accounts Lambda", function () {
    let sandbox: sinon.SinonSandbox;

    beforeEach(function () {
        sandbox = sinon.createSandbox();
    });

    afterEach(function () {
        sandbox.restore();
    });

    const customerEvent = {
        requestContext: {
            authorizer: {
                claims: {
                    sub: "cognito-sub-123",
                },
            },
        },
    } as any;

    const otherUserEvent = {
        requestContext: {
            authorizer: {
                claims: {},
            },
        },
    } as any;

    it("should retrieve active accounts for a customer", async function () {
        const customerLookup = sandbox.stub();

        customerLookup.onFirstCall().resolves({
            Items: [{ customerId: 1001 }],
        });

        customerLookup.onSecondCall().resolves({
            Items: [
                {
                    accountId: 2001,
                    customerId: 1001,
                    account_archived: false,
                },
            ],
        });

        const groupName = sandbox.stub().returns(["CUSTOMER"]);

        const { handler } = await esmock(
            "../../src/lambda/accounts/GetAccounts.js",
            {
                "../../src/services/dynamodbService.js": {
                    GSItableValues: customerLookup,
                },
                "../../src/utils/groupNameUtil.js": {
                    groupName,
                },
            },
        );

        const result = await handler(customerEvent);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(200);
        expect(responseBody.success).to.equal(true);
        expect(responseBody.message).to.equal(
            "Active accounts details retrieved successfully",
        );
        expect(responseBody.data).to.deep.equal([
            {
                accountId: 2001,
                customerId: 1001,
                account_archived: false,
            },
        ]);

        expect(customerLookup.calledTwice).to.equal(true);
        expect(customerLookup.firstCall.args).to.deep.equal([
            "customers",
            "CognitoSubIndex",
            "cognitoSub",
            "cognito-sub-123",
        ]);
        expect(customerLookup.secondCall.args).to.deep.equal([
            "accounts",
            "CustomerIdIndex",
            "customerId",
            1001,
            "account_archived = :archived",
            { ":archived": false },
        ]);
    });

    it("should return 404 when the customer is not found", async function () {
        const customerLookup = sandbox.stub().resolves({ Items: [] });
        const groupName = sandbox.stub().returns(["CUSTOMER"]);

        const { handler } = await esmock(
            "../../src/lambda/accounts/GetAccounts.js",
            {
                "../../src/services/dynamodbService.js": {
                    GSItableValues: customerLookup,
                },
                "../../src/utils/groupNameUtil.js": {
                    groupName,
                },
            },
        );

        const result = await handler(customerEvent);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(404);
        expect(responseBody.success).to.equal(false);
        expect(responseBody.message).to.equal("Customer not found");

        expect(customerLookup.calledOnce).to.equal(true);
    });

    it("should return 404 when the customer has no active accounts", async function () {
        const customerLookup = sandbox.stub();

        customerLookup.onFirstCall().resolves({
            Items: [{ customerId: 1001 }],
        });

        customerLookup.onSecondCall().resolves({
            Items: [],
        });

        const groupName = sandbox.stub().returns(["CUSTOMER"]);

        const { handler } = await esmock(
            "../../src/lambda/accounts/GetAccounts.js",
            {
                "../../src/services/dynamodbService.js": {
                    GSItableValues: customerLookup,
                },
                "../../src/utils/groupNameUtil.js": {
                    groupName,
                },
            },
        );

        const result = await handler(customerEvent);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(404);
        expect(responseBody.success).to.equal(false);
        expect(responseBody.message).to.equal("There are no active accounts");

        expect(customerLookup.calledTwice).to.equal(true);
    });

    it("should return 500 when the customer lookup fails", async function () {
        const customerLookup = sandbox
            .stub()
            .rejects(new Error("Customer lookup failed"));

        const groupName = sandbox.stub().returns(["CUSTOMER"]);

        const { handler } = await esmock(
            "../../src/lambda/accounts/GetAccounts.js",
            {
                "../../src/services/dynamodbService.js": {
                    GSItableValues: customerLookup,
                },
                "../../src/utils/groupNameUtil.js": {
                    groupName,
                },
            },
        );

        const result = await handler(customerEvent);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(500);
        expect(responseBody.success).to.equal(false);
        expect(responseBody.message).to.equal("Customer lookup failed");
    });

    it("should retrieve active accounts for a non-customer user", async function () {
        const accountLookup = sandbox.stub().resolves({
            Items: [
                {
                    accountId: 2001,
                    customerId: 1001,
                    account_archived: false,
                },
            ],
        });

        const groupName = sandbox.stub().returns(["ADMIN"]);

        const { handler } = await esmock(
            "../../src/lambda/accounts/GetAccounts.js",
            {
                "../../src/services/dynamodbService.js": {
                    tableValue: accountLookup,
                },
                "../../src/utils/groupNameUtil.js": {
                    groupName,
                },
            },
        );

        const result = await handler(otherUserEvent);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(200);
        expect(responseBody.success).to.equal(true);
        expect(responseBody.message).to.equal(
            "Active accounts details retrieved successfully",
        );
        expect(responseBody.data).to.deep.equal([
            {
                accountId: 2001,
                customerId: 1001,
                account_archived: false,
            },
        ]);

        expect(
            accountLookup.calledOnceWith(
                "accounts",
                "account_archived = :archived",
                { ":archived": false },
            ),
        ).to.equal(true);
    });

    it("should return 404 when a non-customer user has no active accounts", async function () {
        const accountLookup = sandbox.stub().resolves({ Items: [] });
        const groupName = sandbox.stub().returns(["ADMIN"]);

        const { handler } = await esmock(
            "../../src/lambda/accounts/GetAccounts.js",
            {
                "../../src/services/dynamodbService.js": {
                    tableValue: accountLookup,
                },
                "../../src/utils/groupNameUtil.js": {
                    groupName,
                },
            },
        );

        const result = await handler(otherUserEvent);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(404);
        expect(responseBody.success).to.equal(false);
        expect(responseBody.message).to.equal("There are no active accounts");
    });

    it("should return 500 when the account lookup fails", async function () {
        const accountLookup = sandbox
            .stub()
            .rejects(new Error("Account lookup failed"));

        const groupName = sandbox.stub().returns(["ADMIN"]);

        const { handler } = await esmock(
            "../../src/lambda/accounts/GetAccounts.js",
            {
                "../../src/services/dynamodbService.js": {
                    tableValue: accountLookup,
                },
                "../../src/utils/groupNameUtil.js": {
                    groupName,
                },
            },
        );

        const result = await handler(otherUserEvent);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(500);
        expect(responseBody.success).to.equal(false);
        expect(responseBody.message).to.equal("Account lookup failed");
    });
});