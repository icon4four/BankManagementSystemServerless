import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";

process.env.ACCOUNTS_TABLE = "accounts";

describe("Edit Account Lambda", function () {
    let sandbox: sinon.SinonSandbox;

    beforeEach(function () {
        sandbox = sinon.createSandbox();
    });

    afterEach(function () {
        sandbox.restore();
    });

    const event = {
        pathParameters: {
            accountId: "2001",
        },
        body: JSON.stringify({
            branch: "Mumbai",
        }),
        requestContext: {
            authorizer: {
                claims: {
                    sub: "cognito-sub-123",
                },
            },
        },
    } as any;

    it("should update the account branch when the user is authorized", async function () {
        const accountLookup = sandbox.stub().resolves({
            Item: {
                accountId: 2001,
                customerId: 1001,
                branch: "Delhi",
            },
        });

        const updateAccount = sandbox.stub().resolves({
            Attributes: {
                accountId: 2001,
                customerId: 1001,
                branch: "Mumbai",
                updatedAt: "2026-11-29T00:00:00.000Z",
            },
        });

        const groupName = sandbox.stub().returns(["CUSTOMER"]);
        const role = sandbox.stub().returns(true);
        const validation = sandbox.stub().returns({
            success: true,
            updates: {
                branch: "Mumbai",
            },
        });

        const { handler } = await esmock(
            "../../src/lambda/accounts/EditAccount.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue: accountLookup,
                    updateTableValues: updateAccount,
                },
                "../../src/utils/groupNameUtil.js": {
                    groupName,
                },
                "../../src/utils/groupByRoleUtil.js": {
                    role,
                },
                "../../src/validations/validateEditDetails.js": {
                    validation,
                },
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(200);
        expect(responseBody.success).to.equal(true);
        expect(responseBody.message).to.equal("Customer updated successfully");
        expect(responseBody.customer.branch).to.equal("Mumbai");

        expect(accountLookup.calledOnceWith("accounts", "accountId", 2001)).to.equal(true);
        expect(role.calledOnce).to.equal(true);
        expect(validation.calledOnceWith(event.body, ["branch"])).to.equal(true);

        expect(updateAccount.calledOnce).to.equal(true);
        expect(updateAccount.firstCall.args[0]).to.equal("accounts");
        expect(updateAccount.firstCall.args[1]).to.deep.equal({ accountId: 2001 });
        expect(updateAccount.firstCall.args[2].branch).to.equal("Mumbai");
        expect(updateAccount.firstCall.args[2].updatedAt).to.be.a("string");
    });

    it("should return 403 when the user is not authorized", async function () {
        const accountLookup = sandbox.stub().resolves({
            Item: {
                accountId: 2001,
                customerId: 1001,
            },
        });

        const updateAccount = sandbox.stub();
        const groupName = sandbox.stub().returns(["CUSTOMER"]);
        const role = sandbox.stub().returns(false);
        const validation = sandbox.stub();

        const { handler } = await esmock(
            "../../src/lambda/accounts/EditAccount.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue: accountLookup,
                    updateTableValues: updateAccount,
                },
                "../../src/utils/groupNameUtil.js": {
                    groupName,
                },
                "../../src/utils/groupByRoleUtil.js": {
                    role,
                },
                "../../src/validations/validateEditDetails.js": {
                    validation,
                },
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(403);
        expect(responseBody.success).to.equal(false);
        expect(responseBody.message).to.equal(
            "You are not authorized to edit this account",
        );

        expect(validation.called).to.equal(false);
        expect(updateAccount.called).to.equal(false);
    });

    it("should return the validation error when the request is invalid", async function () {
        const validationError = {
            statusCode: 400,
            body: JSON.stringify({
                success: false,
                message: "Invalid branch",
            }),
        };

        const accountLookup = sandbox.stub().resolves({
            Item: {
                accountId: 2001,
                customerId: 1001,
            },
        });

        const updateAccount = sandbox.stub();
        const groupName = sandbox.stub().returns(["CUSTOMER"]);
        const role = sandbox.stub().returns(true);
        const validation = sandbox.stub().returns({
            success: false,
            error: validationError,
        });

        const { handler } = await esmock(
            "../../src/lambda/accounts/EditAccount.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue: accountLookup,
                    updateTableValues: updateAccount,
                },
                "../../src/utils/groupNameUtil.js": {
                    groupName,
                },
                "../../src/utils/groupByRoleUtil.js": {
                    role,
                },
                "../../src/validations/validateEditDetails.js": {
                    validation,
                },
            },
        );

        const result = await handler(event);

        expect(result).to.deep.equal(validationError);
        expect(validation.calledOnceWith(event.body, ["branch"])).to.equal(true);
        expect(updateAccount.called).to.equal(false);
    });

    it("should return 500 when account lookup fails", async function () {
        const accountLookup = sandbox
            .stub()
            .rejects(new Error("Account lookup failed"));

        const updateAccount = sandbox.stub();
        const groupName = sandbox.stub().returns(["CUSTOMER"]);
        const role = sandbox.stub();
        const validation = sandbox.stub();

        const { handler } = await esmock(
            "../../src/lambda/accounts/EditAccount.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue: accountLookup,
                    updateTableValues: updateAccount,
                },
                "../../src/utils/groupNameUtil.js": {
                    groupName,
                },
                "../../src/utils/groupByRoleUtil.js": {
                    role,
                },
                "../../src/validations/validateEditDetails.js": {
                    validation,
                },
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(500);
        expect(responseBody.success).to.equal(false);
        expect(responseBody.message).to.equal("Account lookup failed");

        expect(updateAccount.called).to.equal(false);
    });

    it("should return 500 when updating the account fails", async function () {
        const accountLookup = sandbox.stub().resolves({
            Item: {
                accountId: 2001,
                customerId: 1001,
            },
        });

        const updateAccount = sandbox
            .stub()
            .rejects(new Error("Account update failed"));

        const groupName = sandbox.stub().returns(["CUSTOMER"]);
        const role = sandbox.stub().returns(true);
        const validation = sandbox.stub().returns({
            success: true,
            updates: {
                branch: "Mumbai",
            },
        });

        const { handler } = await esmock(
            "../../src/lambda/accounts/EditAccount.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue: accountLookup,
                    updateTableValues: updateAccount,
                },
                "../../src/utils/groupNameUtil.js": {
                    groupName,
                },
                "../../src/utils/groupByRoleUtil.js": {
                    role,
                },
                "../../src/validations/validateEditDetails.js": {
                    validation,
                },
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(500);
        expect(responseBody.success).to.equal(false);
        expect(responseBody.message).to.equal("Account update failed");
    });
});