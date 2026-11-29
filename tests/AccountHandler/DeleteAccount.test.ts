import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";

process.env.ACCOUNTS_TABLE = "accounts";

describe("Delete Account Lambda", function () {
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
        requestContext: {
            authorizer: {
                claims: {
                    sub: "cognito-sub-123",
                },
            },
        },
    } as any;

    it("should deactivate the account when the user is authorized", async function () {
        const accountLookup = sandbox.stub().resolves({
            Item: {
                accountId: 2001,
                customerId: 1001,
                status: "ACTIVE",
                account_archived: false,
            },
        });

        const updateAccount = sandbox.stub().resolves({
            Attributes: {
                accountId: 2001,
                status: "INACTIVE",
                account_archived: false,
                updatedAt: "2026-11-29T00:00:00.000Z",
            },
        });

        const groupName = sandbox.stub().returns(["CUSTOMER"]);
        const role = sandbox.stub().returns(true);

        const { handler } = await esmock(
            "../../src/lambda/accounts/DeleteAccount.js",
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
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(200);
        expect(responseBody.success).to.equal(true);
        expect(responseBody.message).to.equal("Account deactivated successfully.");
        expect(responseBody.data).to.deep.equal({
            accountId: 2001,
            status: "INACTIVE",
        });

        expect(accountLookup.calledOnceWith("accounts", "accountId", 2001)).to.equal(true);
        expect(groupName.calledOnce).to.equal(true);
        expect(role.calledOnce).to.equal(true);

        expect(updateAccount.calledOnce).to.equal(true);
        expect(updateAccount.firstCall.args[0]).to.equal("accounts");
        expect(updateAccount.firstCall.args[1]).to.deep.equal({ accountId: 2001 });
        expect(updateAccount.firstCall.args[2].status).to.equal("INACTIVE");
        expect(updateAccount.firstCall.args[2].account_archived).to.equal(false);
        expect(updateAccount.firstCall.args[2].updatedAt).to.be.a("string");
    });

    it("should return 403 when the user is not authorized", async function () {
        const accountLookup = sandbox.stub().resolves({
            Item: {
                accountId: 2001,
                customerId: 1001,
                status: "ACTIVE",
                account_archived: false,
            },
        });

        const updateAccount = sandbox.stub();
        const groupName = sandbox.stub().returns(["CUSTOMER"]);
        const role = sandbox.stub().returns(false);

        const { handler } = await esmock(
            "../../src/lambda/accounts/DeleteAccount.js",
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
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(403);
        expect(responseBody.success).to.equal(false);
        expect(responseBody.message).to.equal(
            "You are not authorised to edit this customer",
        );

        expect(updateAccount.called).to.equal(false);
    });

    it("should return 400 when the account is already inactive", async function () {
        const accountLookup = sandbox.stub().resolves({
            Item: {
                accountId: 2001,
                customerId: 1001,
                status: "INACTIVE",
                account_archived: false,
            },
        });

        const updateAccount = sandbox.stub();
        const groupName = sandbox.stub().returns(["CUSTOMER"]);
        const role = sandbox.stub().returns(true);

        const { handler } = await esmock(
            "../../src/lambda/accounts/DeleteAccount.js",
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
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(400);
        expect(responseBody.success).to.equal(false);
        expect(responseBody.message).to.equal("Customer is already inactive.");

        expect(updateAccount.called).to.equal(false);
    });

    it("should return 500 when account lookup fails", async function () {
        const accountLookup = sandbox
            .stub()
            .rejects(new Error("Account lookup failed"));

        const updateAccount = sandbox.stub();
        const groupName = sandbox.stub().returns(["CUSTOMER"]);
        const role = sandbox.stub();

        const { handler } = await esmock(
            "../../src/lambda/accounts/DeleteAccount.js",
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
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(500);
        expect(responseBody.success).to.equal(false);
        expect(responseBody.message).to.equal("Account lookup failed");

        expect(updateAccount.called).to.equal(false);
    });

    it("should return 500 when account deactivation fails", async function () {
        const accountLookup = sandbox.stub().resolves({
            Item: {
                accountId: 2001,
                customerId: 1001,
                status: "ACTIVE",
                account_archived: false,
            },
        });

        const updateAccount = sandbox
            .stub()
            .rejects(new Error("Account update failed"));

        const groupName = sandbox.stub().returns(["CUSTOMER"]);
        const role = sandbox.stub().returns(true);

        const { handler } = await esmock(
            "../../src/lambda/accounts/DeleteAccount.js",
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
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(500);
        expect(responseBody.success).to.equal(false);
        expect(responseBody.message).to.equal("Account update failed");
    });
});